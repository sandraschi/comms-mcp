import type { AxiosError, AxiosInstance } from "axios";

// Backend base URL. In dev it is empty so the Vite proxy handles /api.
// In production (Tauri webview or static serve) it must be absolute: the
// webview origin is tauri://localhost, so a relative /api would hit the
// webview. native/build.ps1 bakes the installed app's own backend (11286,
// comms-mcp-native) in as VITE_API_BASE; the served dashboard uses 11205.
// See TAURI_PRODUCTION_PITFALLS.md.
const PROD_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:11205";
export const API_BASE: string = import.meta.env.DEV ? "" : PROD_BASE;

export function apiUrl(path: string): string {
    return `${API_BASE}${path}`;
}

// The desktop window opens before its backend answers. Reads are repeated for
// the first 45 s, so a page does not stay on an error from that gap.
const STARTUP_MS = 45_000;
const loadedAt = Date.now();

export function retryReadsDuringStartup(client: AxiosInstance): void {
    client.interceptors.response.use(undefined, async (error: AxiosError) => {
        const config = error.config;
        const refused = !error.response && error.code === "ERR_NETWORK";
        const starting = Date.now() - loadedAt < STARTUP_MS;
        if (config?.method !== "get" || !refused || !starting) {
            throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return client.request(config);
    });
}
