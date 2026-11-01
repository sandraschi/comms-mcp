import { Copy, Shield } from "lucide-react";
import { useEffect, useState } from "react";
import { api, useStatus } from "../App";
import { CHANNELS } from "./channels/channelConfig";

type AllowlistValue = string[] | Record<string, string>;

function entriesOf(v: AllowlistValue | undefined): string[] {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    return Object.entries(v).map(([k, t]) => (k === t ? k : `${k} = ${t}`));
}

export default function Allowlist() {
    const { status } = useStatus();
    const allow = status?.allowlist ?? [];
    const [lists, setLists] = useState<Record<string, AllowlistValue>>({});
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        api.get("/v1/allowlists")
            .then((r) => {
                setLists(r.data.allowlists ?? {});
                setError(null);
            })
            .catch((e: unknown) =>
                setError(e instanceof Error ? e.message : "load failed"),
            );
    }, []);

    const copy = (ids: string[]) => {
        navigator.clipboard.writeText(ids.join(","));
    };

    return (
        <div data-testid="allowlist-page">
            <h1 className="text-2xl font-bold">Allowlist</h1>
            <p
                data-testid="allowlist-blurb"
                className="mt-1 text-sm text-zinc-300"
            >
                Send is blocked outside these per-channel recipient lists
                (server-enforced).
            </p>

            {error && (
                <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
                    Per-channel lists unreachable ({error}) — showing the
                    Telegram allowlist from status only.
                </div>
            )}

            <div className="mt-4 space-y-3">
                {CHANNELS.map((c) => {
                    const entries = entriesOf(lists[c.id]);
                    const showEntries =
                        entries.length > 0 ||
                        (c.id === "telegram" && allow.length > 0);
                    const ids =
                        c.id === "telegram" && entries.length === 0
                            ? allow
                            : entries;
                    return (
                        <div
                            key={c.id}
                            data-testid={`allowlist-channel-${c.id}`}
                            className={`rounded-xl border border-zinc-800 border-t-2 bg-zinc-900/40 p-5 ${c.accent.topEdge}`}
                        >
                            <div className="flex items-center justify-between">
                                <h2
                                    className={`flex items-center gap-2 text-sm font-semibold ${c.accent.text}`}
                                >
                                    <Shield className="h-4 w-4" />
                                    {c.label}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => copy(ids)}
                                    data-testid={
                                        c.id === "telegram"
                                            ? "allowlist-copy"
                                            : `allowlist-copy-${c.id}`
                                    }
                                    className="flex items-center gap-1.5 rounded-lg border border-zinc-800 px-2 py-1 text-sm text-zinc-300 hover:text-white"
                                >
                                    <Copy className="h-3 w-3" /> copy
                                </button>
                            </div>
                            <div
                                data-testid={
                                    c.id === "telegram"
                                        ? "allowlist-ids"
                                        : `allowlist-ids-${c.id}`
                                }
                                className="mt-3 flex flex-wrap gap-2"
                            >
                                {!showEntries && (
                                    <div className="text-sm text-zinc-400">
                                        empty — set{" "}
                                        <span className="font-mono">
                                            {c.id === "telegram" &&
                                                "COMMS_TELEGRAM_CHAT_IDS"}
                                            {c.id === "whatsapp" &&
                                                "COMMS_WHATSAPP_ALLOW_NUMBERS"}
                                            {c.id === "slack" &&
                                                "COMMS_SLACK_CHANNEL_IDS"}
                                            {c.id === "teams" &&
                                                "COMMS_TEAMS_RECIPIENTS"}
                                            {c.id === "signal" &&
                                                "COMMS_SIGNAL_RECIPIENTS"}
                                        </span>
                                    </div>
                                )}
                                {ids.map((id) => (
                                    <span
                                        key={id}
                                        className="rounded-lg border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 font-mono text-sm text-zinc-100"
                                    >
                                        {id}
                                    </span>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/20 p-4 text-sm text-zinc-400">
                Allowlists are configuration, not state: edit them in{" "}
                <code className="text-zinc-300">.env</code> (comma-separated) or
                in Settings → Channels, then restart the backend. Telegram chat
                ids can be discovered by messaging the bot and checking{" "}
                <code className="text-zinc-300">read_recent</code>.
            </div>
        </div>
    );
}
