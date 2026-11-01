export type ChannelId = "telegram" | "whatsapp" | "slack" | "teams" | "signal";

export interface ChannelMeta {
    id: ChannelId;
    label: string;
    tagline: string;
    accent: string;
    sendPlaceholder: string;
    threadLabel: string;
    hint: string;
    helpAnchor: string;
    supportsThreadTs: boolean;
    supportsParseMode: boolean;
    extra?: "teams-auth" | "whatsapp-pairing" | "signal-setup";
}

export const CHANNELS: ChannelMeta[] = [
    {
        id: "telegram",
        label: "Telegram",
        tagline: "Bot API — replies + HTML formatting",
        accent: "sky",
        sendPlaceholder: "chat id (must be allowlisted)",
        threadLabel: "reply to message id (optional)",
        hint: "Message the bot once, then read_recent — the chat id appears there. Replies via thread_ts = message id; HTML via parse_mode.",
        helpAnchor: "telegram",
        supportsThreadTs: true,
        supportsParseMode: true,
    },
    {
        id: "whatsapp",
        label: "WhatsApp",
        tagline: "Baileys sidecar — phone-linked sends",
        accent: "green",
        sendPlaceholder: "+E.164 number (must be allowlisted)",
        threadLabel: "thread (not supported — leave empty)",
        hint: "Start the sidecar in Settings → Channels, then link via pairing code. History here is the local inbound store.",
        helpAnchor: "whatsapp",
        supportsThreadTs: false,
        supportsParseMode: false,
        extra: "whatsapp-pairing",
    },
    {
        id: "slack",
        label: "Slack",
        tagline: "Socket Mode — live channels, threads, reactions",
        accent: "violet",
        sendPlaceholder: "channel id (e.g. C123)",
        threadLabel: "thread_ts for reply (optional)",
        hint: "Invite the bot to each allowlisted channel. Thread replies via thread_ts; reactions from the thread view.",
        helpAnchor: "slack",
        supportsThreadTs: true,
        supportsParseMode: false,
    },
    {
        id: "teams",
        label: "Teams",
        tagline: "Graph device flow — chats + team channels",
        accent: "blue",
        sendPlaceholder: "recipient name, chat id, or team/{id}/channel/{id}",
        threadLabel: "replyTo message id (optional)",
        hint: "Device-code auth first (panel below). Team channels use team/{teamId}/channel/{channelId} or a bare @thread.tacv2 id.",
        helpAnchor: "teams",
        supportsThreadTs: true,
        supportsParseMode: false,
        extra: "teams-auth",
    },
    {
        id: "signal",
        label: "Signal",
        tagline: "Docker bridge — dedicated number, poll-only reads",
        accent: "amber",
        sendPlaceholder: "+E.164 number (must be allowlisted)",
        threadLabel: "thread (not supported — leave empty)",
        hint: "Use a DEDICATED number, never your personal primary. Link by QR or register by SMS/voice in Settings → Channels.",
        helpAnchor: "signal",
        supportsThreadTs: false,
        supportsParseMode: false,
        extra: "signal-setup",
    },
];

export const channelMeta = (id: string): ChannelMeta =>
    CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
