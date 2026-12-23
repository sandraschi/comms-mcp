// Backend base URL. In dev it is empty so the Vite proxy handles /api.
// In production (Tauri webview or static serve) it must be absolute: the
// webview origin is tauri://localhost, so a relative /api would hit the
// webview. The installed app has its own backend on 11286 (comms-mcp-native);
// the served dashboard uses 11205. See TAURI_PRODUCTION_PITFALLS.md.
const IN_TAURI =
    typeof window !== "undefined" &&
    ("__TAURI__" in window || "__TAURI_INTERNALS__" in window);
const PROD_BASE = IN_TAURI
    ? "http://127.0.0.1:11286"
    : "http://127.0.0.1:11205";
export const API_BASE: string = import.meta.env.DEV ? "" : PROD_BASE;

export function apiUrl(path: string): string {
    return `${API_BASE}${path}`;
}
