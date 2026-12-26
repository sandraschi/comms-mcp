$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$RepoName = "comms-mcp"
$Triple = "x86_64-pc-windows-msvc"
$ResourceDir = "$PSScriptRoot\resources"
$DevDir = "$PSScriptRoot\binaries"
New-Item -ItemType Directory -Force -Path $ResourceDir, $DevDir | Out-Null

# Single source for the installed app's port and version: what the Rust shell and Tauri use.
$portMatch = [regex]::Match((Get-Content "$PSScriptRoot\src\backend.rs" -Raw), 'const BACKEND_PORT: u16 = (\d+);')
if (-not $portMatch.Success) { throw "BACKEND_PORT not found in native/src/backend.rs" }
$BackendPort = $portMatch.Groups[1].Value
$Version = (Get-Content "$PSScriptRoot\tauri.conf.json" -Raw | ConvertFrom-Json).version

Write-Host "=== $RepoName $Version Tauri Release Build (backend port $BackendPort) ===" -ForegroundColor Cyan
$env:Path = "$env:USERPROFILE\.bun\bin;$env:USERPROFILE\.cargo\bin;$env:Path"

# Step 1: frontend (web_sota) - bun + tsc gate
$frontend = Join-Path $Root "web_sota"
if (Test-Path "$frontend\package.json") {
    Write-Host "-> [1/4] Building frontend (web_sota)..." -ForegroundColor Yellow
    Push-Location $frontend
    & bun install
    if ($LASTEXITCODE -ne 0) { throw "bun install failed" }

    Write-Host "  tsc --noEmit..." -ForegroundColor Gray
    $tscOut = & bunx tsc --noEmit 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host $tscOut
        throw "TypeScript compilation failed - fix all errors before building NSIS"
    }
    # The installed app talks to its own backend port, never the dev daemon.
    $env:VITE_API_BASE = "http://127.0.0.1:$BackendPort"
    & bun run build
    $buildExit = $LASTEXITCODE
    Remove-Item Env:\VITE_API_BASE -ErrorAction SilentlyContinue
    if ($buildExit -ne 0) { throw "Frontend build failed" }
    if (-not (Select-String -Path "$frontend\dist\assets\*.js" -SimpleMatch "127.0.0.1:$BackendPort" -Quiet)) {
        throw "Frontend bundle does not contain the installed app's port $BackendPort"
    }
    Pop-Location
}

# Step 2: PyInstaller backend (onefile) - MUST use the project venv, never `uv run pyinstaller`
Write-Host "-> [2/4] PyInstaller backend..." -ForegroundColor Yellow
$specFile = "$Root\comms-mcp-backend.spec"
if (-not (Test-Path $specFile)) { throw "spec file not found at $specFile" }
$pyiExe = "$Root\.venv\Scripts\pyinstaller.exe"
if (-not (Test-Path $pyiExe)) { throw "pyinstaller missing at $pyiExe - run: uv sync --extra dev" }
Remove-Item "$Root\dist\$RepoName-backend.exe" -Force -ErrorAction SilentlyContinue
Push-Location $Root
& $pyiExe "$specFile" --clean --noconfirm
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed with exit code $LASTEXITCODE" }
Pop-Location

# Step 3: Embed in Tauri resources (+ dev fallback)
Write-Host "-> [3/4] Embedding backend..." -ForegroundColor Yellow
$src = "$Root\dist\$RepoName-backend.exe"
if (-not (Test-Path $src)) { throw "Backend exe not found at $src - PyInstaller step failed" }
$sizeMB = [math]::Round((Get-Item $src).Length / 1MB, 1)
if ($sizeMB -lt 5) { throw "Backend exe is only $sizeMB MB - PyInstaller produced a runt (see pitfall: build gate >=5 MB)" }
Write-Host "  Smoke-testing frozen binary (HTTP)..." -ForegroundColor Yellow
# Free ephemeral port and real answers: "still alive after 5 s" proved nothing.
$probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$probe.Start(); $testPort = $probe.LocalEndpoint.Port; $probe.Stop()
$crashLog = "$Root\dist\pyi-crash.log"
# LOCALAPPDATA: the backend keeps user data there, and the test must not touch the real folder.
$smokeHome = "$Root\dist\smoke-home"
New-Item -ItemType Directory -Force -Path $smokeHome | Out-Null
$smokeEnv = @{ PORT = "$testPort"; COMMS_MCP_TAURI = "1"; MCP_PORT = $null; LOCALAPPDATA = $smokeHome; COMMS_SIDECAR_AUTOSTART = "0" }
$oldEnv = @{}
foreach ($k in $smokeEnv.Keys) {
    $oldEnv[$k] = [Environment]::GetEnvironmentVariable($k)
    [Environment]::SetEnvironmentVariable($k, $smokeEnv[$k])
}
$testProc = Start-Process -FilePath $src -NoNewWindow -PassThru -RedirectStandardError $crashLog -RedirectStandardOutput "$crashLog.out"
foreach ($k in $oldEnv.Keys) { [Environment]::SetEnvironmentVariable($k, $oldEnv[$k]) }
$failure = "no HTTP 200 from /health on port $testPort"
try {
    for ($i = 0; $i -lt 90 -and -not $testProc.HasExited; $i++) {
        Start-Sleep -Seconds 1
        try {
            $r = Invoke-WebRequest "http://127.0.0.1:$testPort/health" -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -ne 200) { continue }
        } catch { continue }
        $caps = Invoke-RestMethod "http://127.0.0.1:$testPort/api/capabilities" -TimeoutSec 15
        if (@($caps.channels).Count -lt 1) { $failure = "/api/capabilities lists no channels" } else { $failure = $null }
        break
    }
} finally {
    if (-not $testProc.HasExited) { cmd.exe /c "taskkill /F /T /PID $($testProc.Id) >nul 2>&1" }  # /T: the onefile child too
}
if ($failure) { throw "Frozen binary smoke failed: ${failure}`n$(Get-Content $crashLog -Raw -ErrorAction SilentlyContinue)" }
Remove-Item $crashLog, "$crashLog.out" -Force -ErrorAction SilentlyContinue
Write-Host "  HTTP smoke PASSED (health and /api/capabilities on port $testPort)" -ForegroundColor Green

Write-Host "  Smoke-testing frozen binary (stdio MCP handshake)..." -ForegroundColor Yellow
# COMMS_DAEMON_URL: port 9 never answers, so the exe is tested itself, not as a proxy to a running daemon.
$smokeEnv = @{ PORT = $null; MCP_PORT = $null; LOCALAPPDATA = $smokeHome; COMMS_SIDECAR_AUTOSTART = "0"; COMMS_DAEMON_URL = "http://127.0.0.1:9/mcp" }
$oldEnv = @{}
foreach ($k in $smokeEnv.Keys) {
    $oldEnv[$k] = [Environment]::GetEnvironmentVariable($k)
    [Environment]::SetEnvironmentVariable($k, $smokeEnv[$k])
}
& "$Root\.venv\Scripts\python.exe" "$Root\scripts\smoke_stdio.py" $src
$stdioExit = $LASTEXITCODE
foreach ($k in $oldEnv.Keys) { [Environment]::SetEnvironmentVariable($k, $oldEnv[$k]) }
if ($stdioExit -ne 0) { throw "Frozen binary failed the stdio MCP handshake" }
Copy-Item $src "$ResourceDir\$RepoName-backend.exe" -Force
Copy-Item $src "$DevDir\$RepoName-backend-$Triple.exe" -Force
Write-Host "  Backend exe: $sizeMB MB" -ForegroundColor Green

# Step 4: Single NSIS installer
Write-Host "-> [4/4] Tauri NSIS bundle..." -ForegroundColor Yellow
Push-Location $PSScriptRoot
& bunx @tauri-apps/cli build --bundles nsis
if ($LASTEXITCODE -ne 0) { throw "Tauri build failed with exit code $LASTEXITCODE" }
Pop-Location

# Remove stale flat shadow copy (pitfall F: resources/ wins, flat copy confuses)
Remove-Item -Force "$PSScriptRoot\target\release\$RepoName-backend.exe" -ErrorAction SilentlyContinue

# Stage NSIS installer to repo dist/
$distDir = Join-Path $Root "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
$nsisDir = "$PSScriptRoot\target\release\bundle\nsis"
$installer = "$nsisDir\Comms MCP_${Version}_x64-setup.exe"
if (-not (Test-Path $installer)) { throw "Installer not found at $installer" }
Copy-Item $installer "$distDir\$RepoName-$Version-setup.exe" -Force

Write-Host "=== Build complete ===" -ForegroundColor Green
Write-Host "Ship: $distDir\$RepoName-$Version-setup.exe"
