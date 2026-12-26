# Changelog — comms-mcp

## Unreleased

- Closing the desktop app left its backend server running, and the next start used that old server, also after
  an update (fleet BUG-136). The app now stops the whole backend on exit, and at startup removes a server that an
  earlier run left behind. Dev servers and services on the port are not touched.

- **Installed app port**: the Tauri app's backend is now 11286 (was 11238, which
  the fleet registry gave to fleet-launcher-mcp). Registered as
  `comms-mcp-native`. Installed copies keep 11238 until a new installer is built.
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
