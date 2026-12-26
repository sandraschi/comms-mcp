# Changelog — comms-mcp

## [0.9.3] - 2026-12-27

- In a small window the whole app scrolled instead of the page, so a page opened from the lower part of the menu
  looked empty, and the menu itself could scroll out of view. The page and the menu scroll separately now.
- Switching channels no longer shows the previous channel's status while the new page loads.
- Installer test: it opens all 15 pages. The test of 0.9.2 opened ten of them.

## [0.9.2] - 2026-12-26

First release with a Windows installer.

- **Desktop app data**: settings, tokens, model keys and the message database are kept in
  `%LOCALAPPDATA%\com.sandraschi.comms-mcp`. The packaged backend used to write settings to a temporary folder that
  Windows deletes, so a saved token was gone at the next start.
- **Desktop app skills**: the Skills page and the chat's skill prompt work in the installed app (the files were missing).
- **First page after the start**: the console repeats its reads until the backend answers instead of staying empty.
- **Desktop app start**: helper programs no longer flash windows, the app no longer asks for admin rights when its port
  is busy, and start errors are written to the app's log.
- `GET /api/v1/request-log`: count and the last 200 requests (method, path, status only), used by the installer test.
- The packaged backend also works as an MCP server over stdio.
- Claude Desktop bundle: the start command used a placeholder Claude Desktop does not replace, so the server did not start.
- WhatsApp needs the Node sidecar from a source checkout; the installer does not contain it.
- Closing the desktop app left its backend server running, and the next start used that old server, also after
  an update (fleet BUG-136). The app now stops the whole backend on exit, and at startup removes a server that an
  earlier run left behind. Dev servers and services on the port are not touched.

- **Installed app port**: the Tauri app's backend is now 11286 (was 11238, which
  the fleet registry gave to fleet-launcher-mcp). Registered as
  `comms-mcp-native`. Copies installed from an older build keep 11238.
- **Fix**: inside the Tauri window the console called the dev backend on 11205;
  it now calls the app's own backend on 11286. The served dashboard still uses
  11205.

## v0.9.1 — console gap fills (paths, hub, allowlists, accents)

- **Fix**: frontend called `GET/POST /api/v1/...` against an axios baseURL
  that already includes `/api`, so Settings channels/pairing/Teams auth,
  Outbox retry, Chat skill and the service pages 404d. All calls now use the
  single-`/api` form; verified by grep, no double prefix remains.
- **Allowlists**: `GET /api/v1/allowlists` returns every channel's send
  allowlist (no secrets); the Allowlist page shows one card per channel.
- **Dashboard hub**: Services section with one status card per channel
  (configured dot, detail, allowlist count, deep link); Test-send is
  channel-aware via the per-channel send endpoint.
- **Accents**: per-channel color theming (Telegram sky, WhatsApp green,
  Slack violet, Teams blue, Signal rose) on service pages and hub cards.

## v0.9.0 — per-service console pages + per-channel REST

- **Service pages**: the console has one page per channel (`/telegram`,
  `/whatsapp`, `/slack`, `/teams`, `/signal`) — status, thread picker,
  history, send box (thread replies + Telegram HTML where supported), and a
  per-channel outbox slice. Pairing/auth banners deep-link to Settings.
- **Per-channel REST** backing the pages: `GET
  /api/v1/channel/{channel}/threads`, `GET
  /api/v1/channel/{channel}/history?chat_id=&limit=`, `POST
  /api/v1/channel/{channel}/send` (`chat_id`, `text`, optional `thread_ts` /
  `parse_mode`); sends go through the outbox with the per-adapter allowlist
  gate. Listed in `GET /api/capabilities`.
- **Fix**: console production base URL pointed at the wrong port (11238);
  now 11205, the backend that serves it.

## v0.8.0 — gap fills (auto-resurrect, outbox retry, Teams channels)

- **Sidecar auto-resurrect on boot** (`COMMS_SIDECAR_AUTOSTART`, default on):
  adopt-if-alive always; auto-start WhatsApp when its allowlist is non-empty,
  Signal when its number is set._missing runtimes surface as failed phases.
- **Outbox retry**: failed rows keep `thread_ts`/`parse_mode` (schema
  migration), `POST /api/v1/outbox/retry` resends (new attempt row) and marks
  the old row `retried`; Outbox page has a Retry failed button.
- **Teams team/channel messages**: `team/{teamId}/channel/{channelId}` and
  bare `@thread.tacv2` addresses work for send/history/read_recent/edit/delete;
  `list_threads` also returns teams with channels. Needs
  ChannelMessage.Read.All (often admin-consented) for reads.
- **QR freshness**: pairing endpoints return `fetched_at`; Settings shows
  code age (codes rotate ~60s).
- **NSSM script**: passes `COMMS_INBOUND_SECRET` to the wa sidecar
  (was missing → 401 on inbound with a secret set); documents backend vs
  NSSM ownership and the Docker-managed Signal bridge.

## v0.7.0 — Signal lane (unofficial bridge, dedicated number!)

- 5th channel via bbernhard/signal-cli-rest-api (Docker-managed sidecar).
- Send (allowlist), poll-receive, link-QR, register/verify, Settings card,
  Help tab, docs guardrails. No history API — read_recent polls.

## v0.6.0 — text-only fatten (Telegram/Teams/WhatsApp)

- Telegram replies/HTML/edit/delete/getChat + offset-persisted polling.
- Teams live chats/history/replies/edit/delete. WhatsApp pairing in status.
- `edit`/`delete` ops.

## v0.5.0 — Slack depth

- Slack history/search/react/thread replies, live channel list.
