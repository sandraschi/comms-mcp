export type ChannelId = "telegram" | "whatsapp" | "slack" | "teams" | "signal";

export interface ChannelAccent {
    /** Icon + headings, e.g. "text-sky-300" */
    text: string;
    /** Primary action button, e.g. "bg-sky-500 hover:bg-sky-400 text-zinc-950" */
    button: string;
    /** Soft badge, e.g. "bg-sky-500/10 text-sky-300" */
    badge: string;
    /** Card top edge, e.g. "border-t-sky-500/50" (paired with border-t-2) */
    topEdge: string;
    /** Input focus ring, e.g. "focus:border-sky-500/50" */
    inputFocus: string;
    /** Hover border for thread rows, e.g. "hover:border-sky-500/40" */
    hoverBorder: string;
}

export interface ChannelMeta {
    id: ChannelId;
    label: string;
    tagline: string;
    sendPlaceholder: string;
    threadLabel: string;
    hint: string;
    helpAnchor: string;
    supportsThreadTs: boolean;
    supportsParseMode: boolean;
    extra?: "teams-auth" | "whatsapp-pairing" | "signal-setup";
    accent: ChannelAccent;
}

export const CHANNELS: ChannelMeta[] = [
    {
        id: "telegram",
        label: "Telegram",
        tagline: "Bot API — replies + HTML formatting",
        sendPlaceholder: "chat id (must be allowlisted)",
        threadLabel: "reply to message id (optional)",
        hint: "Message the bot once, then read_recent — the chat id appears there. Replies via thread_ts = message id; HTML via parse_mode.",
        helpAnchor: "telegram",
        supportsThreadTs: true,
        supportsParseMode: true,
        accent: {
            text: "text-sky-300",
            button: "bg-sky-500 hover:bg-sky-400 text-zinc-950",
            badge: "bg-sky-500/10 text-sky-300",
            topEdge: "border-t-sky-500/50",
            inputFocus: "focus:border-sky-500/50",
            hoverBorder: "hover:border-sky-500/40",
        },
    },
    {
        id: "whatsapp",
        label: "WhatsApp",
        tagline: "Baileys sidecar — phone-linked sends",
        sendPlaceholder: "+E.164 number (must be allowlisted)",
        threadLabel: "thread (not supported — leave empty)",
        hint: "Start the sidecar in Settings → Channels, then link via pairing code. History here is the local inbound store.",
        helpAnchor: "whatsapp",
        supportsThreadTs: false,
        supportsParseMode: false,
        extra: "whatsapp-pairing",
        accent: {
            text: "text-green-300",
            button: "bg-green-500 hover:bg-green-400 text-zinc-950",
            badge: "bg-green-500/10 text-green-300",
            topEdge: "border-t-green-500/50",
            inputFocus: "focus:border-green-500/50",
            hoverBorder: "hover:border-green-500/40",
        },
    },
    {
        id: "slack",
        label: "Slack",
        tagline: "Socket Mode — live channels, threads, reactions",
        sendPlaceholder: "channel id (e.g. C123)",
        threadLabel: "thread_ts for reply (optional)",
        hint: "Invite the bot to each allowlisted channel. Thread replies via thread_ts; reactions from the thread view.",
        helpAnchor: "slack",
        supportsThreadTs: true,
        supportsParseMode: false,
        accent: {
            text: "text-violet-300",
            button: "bg-violet-500 hover:bg-violet-400 text-zinc-950",
            badge: "bg-violet-500/10 text-violet-300",
            topEdge: "border-t-violet-500/50",
            inputFocus: "focus:border-violet-500/50",
            hoverBorder: "hover:border-violet-500/40",
        },
    },
    {
        id: "teams",
        label: "Teams",
        tagline: "Graph device flow — chats + team channels",
        sendPlaceholder: "recipient name, chat id, or team/{id}/channel/{id}",
        threadLabel: "replyTo message id (optional)",
        hint: "Device-code auth first (panel below). Team channels use team/{teamId}/channel/{channelId} or a bare @thread.tacv2 id.",
        helpAnchor: "teams",
        supportsThreadTs: true,
        supportsParseMode: false,
        extra: "teams-auth",
        accent: {
            text: "text-blue-300",
            button: "bg-blue-500 hover:bg-blue-400 text-zinc-950",
            badge: "bg-blue-500/10 text-blue-300",
            topEdge: "border-t-blue-500/50",
            inputFocus: "focus:border-blue-500/50",
            hoverBorder: "hover:border-blue-500/40",
        },
    },
    {
        id: "signal",
        label: "Signal",
        tagline: "Docker bridge — dedicated number, poll-only reads",
        sendPlaceholder: "+E.164 number (must be allowlisted)",
        threadLabel: "thread (not supported — leave empty)",
        hint: "Use a DEDICATED number, never your personal primary. Link by QR or register by SMS/voice in Settings → Channels.",
        helpAnchor: "signal",
        supportsThreadTs: false,
        supportsParseMode: false,
        extra: "signal-setup",
        accent: {
            text: "text-rose-300",
            button: "bg-rose-500 hover:bg-rose-400 text-zinc-950",
            badge: "bg-rose-500/10 text-rose-300",
            topEdge: "border-t-rose-500/50",
            inputFocus: "focus:border-rose-500/50",
            hoverBorder: "hover:border-rose-500/40",
        },
    },
];

export const channelMeta = (id: string): ChannelMeta =>
    CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
