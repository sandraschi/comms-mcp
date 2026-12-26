# comms-mcp native build log

Running record for Tauri/NSIS builds. Newest entry first.

## 2026-12-27 - 0.9.3

- The 0.9.2 installer test passed with 10 of 15 pages opened: it could not scroll the menu, and did not say so.
  `cua-smoke.py` v26 fails in that case.
- The cause in the app: the page had no scroll area of its own, so scrolling moved the menu too. Fixed in `App.tsx`.

## 2026-12-26 - 0.9.2 (first released installer)

Problems found in the checklist run (TAURI_PRODUCTION_PITFALLS A-L) and their fixes:

- User data: `.env`, `data/llm_keys.json` and the skills folder were found relative to `__file__`, which in a onefile
  exe is a temp folder that is deleted on exit. `config.data_root()` and `config.bundle_root()` separate the two, and
  `run_server.py` makes the data folder the working directory.
- The spec had `console=False`, so stdio MCP had no pipes. It is `console=True` now; the shell starts it without a window.
- The spec dropped binaries by substring match; it compares the top-level package name now.
- `skills/` was not in the bundle.
- `build.ps1` had no check of the frozen backend. It now needs HTTP 200 from `/health`, a channel list from
  `/api/capabilities`, and a stdio MCP handshake (`scripts/smoke_stdio.py`), on a free port and with its own data folder.
- The frontend picked its port by looking for Tauri globals. `build.ps1` bakes it in as `VITE_API_BASE` now, read from
  `backend.rs`; a plain `bun run build` still uses 11205.
- PyInstaller was not a declared dependency; `build.ps1` added it to `pyproject.toml` during the build. It is in the dev
  extra now and a missing one stops the build.

Known gap: `wa-sidecar/` (Node) is not in the installer, so WhatsApp needs a source checkout.
