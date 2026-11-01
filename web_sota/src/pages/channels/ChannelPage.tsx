import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../App";
import { channelMeta } from "./channelConfig";

interface ChannelStatus {
    id: string;
    label: string;
    configured: boolean;
    detail: string;
    allowlist_count: number;
    setup_env: string;
    pairing_needed?: boolean;
    needs_auth?: boolean;
}

function threadId(t: unknown): string {
    if (typeof t === "string") return t;
    if (t && typeof t === "object") {
        const o = t as Record<string, unknown>;
        for (const k of ["id", "chat_id", "channel_id"]) {
            if (typeof o[k] === "string" && (o[k] as string))
                return o[k] as string;
        }
        return JSON.stringify(t).slice(0, 80);
    }
    return String(t ?? "");
}

function threadLabel(t: unknown): string {
    if (typeof t === "string") return t;
    if (t && typeof t === "object") {
        const o = t as Record<string, unknown>;
        const id = threadId(t);
        for (const k of ["name", "title", "topic", "displayName"]) {
            if (typeof o[k] === "string" && (o[k] as string)) {
                const v = o[k] as string;
                return v === id ? v : `${v} (${id.slice(0, 24)})`;
            }
        }
        const extra = typeof o.chatType === "string" ? ` · ${o.chatType}` : "";
        return `${id.slice(0, 40)}${extra}`;
    }
    return String(t ?? "");
}

function messageText(m: Record<string, unknown>): string {
    for (const k of ["text", "body", "content"]) {
        if (typeof m[k] === "string" && (m[k] as string)) return m[k] as string;
    }
    return JSON.stringify(m).slice(0, 500);
}

function messageMeta(m: Record<string, unknown>): string {
    const bits: string[] = [];
    for (const k of [
        "sender",
        "from",
        "user",
        "from_id",
        "chat_id",
        "channel",
    ]) {
        if (typeof m[k] === "string" && (m[k] as string))
            bits.push(m[k] as string);
    }
    for (const k of ["received_at", "createdDateTime", "created_at", "ts"]) {
        const v = m[k];
        if (typeof v === "string" && v) {
            const d = new Date(
                v.length < 20 && /^\d+\.\d+$/.test(v) ? Number(v) * 1000 : v,
            );
            bits.push(Number.isNaN(d.getTime()) ? v : d.toLocaleString());
            break;
        }
    }
    const extra =
        typeof m.thread_ts === "string" && m.thread_ts
            ? `thread ${m.thread_ts}`
            : typeof m.id === "number"
              ? `#${m.id}`
              : typeof m.id === "string"
                ? m.id.slice(0, 24)
                : "";
    if (extra) bits.push(extra);
    return bits.join(" · ");
}

function sendError(e: unknown): string {
    if (axios.isAxiosError(e)) {
        const data = e.response?.data as { error?: string } | undefined;
        return data?.error ?? e.message;
    }
    return e instanceof Error ? e.message : String(e);
}

export default function ChannelPage({ channel }: { channel: string }) {
    const meta = channelMeta(channel);
    const [status, setStatus] = useState<ChannelStatus | null>(null);
    const [threads, setThreads] = useState<unknown[]>([]);
    const [threadsSource, setThreadsSource] = useState("");
    const [threadsWarning, setThreadsWarning] = useState<string | null>(null);
    const [selected, setSelected] = useState("");
    const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
    const [historySource, setHistorySource] = useState("");
    const [historyError, setHistoryError] = useState<string | null>(null);
    const [chatId, setChatId] = useState("");
    const [text, setText] = useState("");
    const [threadTs, setThreadTs] = useState("");
    const [parseMode, setParseMode] = useState("");
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState<string | null>(null);
    const [outbox, setOutbox] = useState<Array<Record<string, unknown>>>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [ch, th, ob] = await Promise.all([
                api.get("/v1/channels"),
                api.get(`/v1/channel/${meta.id}/threads`),
                api.get("/v1/outbox", { params: { limit: 200 } }),
            ]);
            const list = (ch.data.channels ?? []) as ChannelStatus[];
            setStatus(list.find((c) => c.id === meta.id) ?? null);
            setThreads(Array.isArray(th.data.threads) ? th.data.threads : []);
            setThreadsSource(String(th.data.source ?? ""));
            setThreadsWarning(th.data.warning ? String(th.data.warning) : null);
            setOutbox(
                (
                    (ob.data.items ?? []) as Array<Record<string, unknown>>
                ).filter((o) => o.channel === meta.id),
            );
        } catch (e: unknown) {
            setError(sendError(e));
        }
        setLoading(false);
    }, [meta.id]);

    useEffect(() => {
        setSelected("");
        setChatId("");
        setText("");
        setThreadTs("");
        setResult(null);
        setHistory([]);
        setHistoryError(null);
        void loadAll();
    }, [loadAll]);

    const loadHistory = useCallback(
        async (target: string) => {
            if (!target) {
                setHistory([]);
                return;
            }
            setHistoryError(null);
            try {
                const r = await api.get(`/v1/channel/${meta.id}/history`, {
                    params: { chat_id: target, limit: 30 },
                });
                setHistory(
                    (r.data.messages ?? []) as Array<Record<string, unknown>>,
                );
                setHistorySource(String(r.data.source ?? ""));
            } catch (e: unknown) {
                setHistory([]);
                setHistorySource("");
                setHistoryError(sendError(e));
            }
        },
        [meta.id],
    );

    const pick = (id: string) => {
        setSelected(id);
        setChatId(id);
        void loadHistory(id);
    };

    const doSend = async () => {
        setSending(true);
        setResult(null);
        try {
            const body: Record<string, string> = {
                chat_id: chatId.trim(),
                text,
            };
            if (meta.supportsThreadTs && threadTs.trim())
                body.thread_ts = threadTs.trim();
            if (meta.supportsParseMode && parseMode)
                body.parse_mode = parseMode;
            const r = await api.post(`/v1/channel/${meta.id}/send`, body);
            setResult(`sent (outbox #${r.data.outbox_id ?? "?"})`);
            setText("");
            await loadAll();
            if (selected) await loadHistory(selected);
        } catch (e: unknown) {
            setResult(`error: ${sendError(e)}`);
        }
        setSending(false);
    };

    const counts = useMemo(() => {
        const by: Record<string, number> = {};
        for (const o of outbox) {
            const s = String(o.status ?? "unknown");
            by[s] = (by[s] ?? 0) + 1;
        }
        return by;
    }, [outbox]);

    return (
        <div className="space-y-6" data-testid={`${meta.id}-page`}>
            <div className={`border-t-2 ${meta.accent.topEdge} pt-4`}>
                <h1 className={`text-2xl font-bold ${meta.accent.text}`}>
                    {meta.label}
                </h1>
                <p className="mt-1 text-sm text-zinc-300">{meta.tagline}</p>
                <p className="mt-1 text-sm text-zinc-400">{meta.hint}</p>
            </div>

            {loading && <div className="text-sm text-zinc-300">Loading…</div>}
            {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">
                    Load failed ({error}){" "}
                    <button
                        type="button"
                        onClick={() => void loadAll()}
                        className="underline"
                    >
                        retry
                    </button>
                </div>
            )}

            {status && (
                <div
                    data-testid={`${meta.id}-status`}
                    className={`rounded-xl border border-zinc-800 border-t-2 ${meta.accent.topEdge} bg-zinc-900/40 p-5`}
                >
                    <div className="flex items-center gap-2 text-sm">
                        <span
                            data-testid={`${meta.id}-dot`}
                            className={`h-2 w-2 rounded-full ${status.configured ? "bg-green-500" : "bg-red-500"}`}
                        />
                        <span className="font-medium text-zinc-100">
                            {status.configured
                                ? "configured"
                                : "not configured"}
                        </span>
                        <span className="ml-auto text-sm text-zinc-400">
                            allowlist: {status.allowlist_count}
                        </span>
                    </div>
                    <div className="mt-1 text-sm text-zinc-300">
                        {status.detail}
                    </div>
                    <div className="mt-1 font-mono text-sm text-zinc-500">
                        {status.setup_env}
                    </div>
                    {status.pairing_needed && (
                        <div className="mt-2 text-sm text-amber-300">
                            Pairing needed —{" "}
                            <Link to="/settings" className="underline">
                                open Settings → Channels
                            </Link>
                        </div>
                    )}
                    {status.needs_auth && (
                        <div className="mt-2 text-sm text-amber-300">
                            Auth needed —{" "}
                            <Link to="/settings" className="underline">
                                open Settings → Channels → Teams
                            </Link>
                        </div>
                    )}
                    <div className="mt-2 flex gap-4 text-sm text-zinc-400">
                        <span>outbox: {outbox.length}</span>
                        {Object.entries(counts).map(([s, n]) => (
                            <span key={s}>
                                {s}: {n}
                            </span>
                        ))}
                        <Link
                            to="/help"
                            className={`ml-auto ${meta.accent.text} underline`}
                        >
                            Setup steps
                        </Link>
                    </div>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
                <div
                    data-testid={`${meta.id}-threads`}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5"
                >
                    <h2 className="text-sm font-semibold text-zinc-100">
                        Threads {threadsSource ? `(${threadsSource})` : ""}
                    </h2>
                    {threadsWarning && (
                        <div className="mt-1 text-sm text-amber-300">
                            {threadsWarning}
                        </div>
                    )}
                    {threads.length === 0 && !loading && (
                        <div className="mt-2 text-sm text-zinc-400">
                            No threads yet
                        </div>
                    )}
                    <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                        {threads.map((t, i) => {
                            const id = threadId(t);
                            return (
                                <button
                                    key={`${id}-${i}`}
                                    type="button"
                                    onClick={() => pick(id)}
                                    data-testid={`${meta.id}-thread-${i}`}
                                    className={`block w-full rounded-lg border border-transparent px-3 py-1.5 text-left font-mono text-sm ${
                                        selected === id
                                            ? `${meta.accent.badge} border-current`
                                            : `text-zinc-300 hover:bg-zinc-800/60 ${meta.accent.hoverBorder}`
                                    }`}
                                >
                                    {threadLabel(t)}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div
                    className={`rounded-xl border border-zinc-800 border-t-2 ${meta.accent.topEdge} bg-zinc-900/40 p-5`}
                >
                    <h2 className="text-sm font-semibold text-zinc-100">
                        Send via {meta.label}
                    </h2>
                    <div className="mt-3 space-y-2">
                        <input
                            value={chatId}
                            onChange={(e) => setChatId(e.target.value)}
                            placeholder={meta.sendPlaceholder}
                            data-testid={`${meta.id}-send-chat-id`}
                            className={`w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none ${meta.accent.inputFocus}`}
                        />
                        <textarea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            rows={3}
                            placeholder="message text"
                            data-testid={`${meta.id}-send-text`}
                            className={`w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none ${meta.accent.inputFocus}`}
                        />
                        {meta.supportsThreadTs && (
                            <input
                                value={threadTs}
                                onChange={(e) => setThreadTs(e.target.value)}
                                placeholder={meta.threadLabel}
                                data-testid={`${meta.id}-send-thread-ts`}
                                className={`w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none ${meta.accent.inputFocus}`}
                            />
                        )}
                        {meta.supportsParseMode && (
                            <select
                                value={parseMode}
                                onChange={(e) => setParseMode(e.target.value)}
                                data-testid={`${meta.id}-send-parse-mode`}
                                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-100"
                            >
                                <option value="">plain text</option>
                                <option value="HTML">HTML</option>
                            </select>
                        )}
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => void doSend()}
                                disabled={
                                    sending || !chatId.trim() || !text.trim()
                                }
                                data-testid={`${meta.id}-send`}
                                className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-40 ${meta.accent.button}`}
                            >
                                {sending
                                    ? "Sending…"
                                    : `Send via ${meta.label}`}
                            </button>
                            {result && (
                                <span
                                    data-testid={`${meta.id}-send-result`}
                                    className="text-sm text-zinc-300"
                                >
                                    {result}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div
                data-testid={`${meta.id}-history`}
                className={`rounded-xl border border-zinc-800 border-t-2 ${meta.accent.topEdge} bg-zinc-900/40 p-5`}
            >
                <h2 className="text-sm font-semibold text-zinc-100">
                    {selected
                        ? `History — ${selected.slice(0, 40)}`
                        : "History"}
                    {historySource ? ` (${historySource})` : ""}
                </h2>
                {!selected && (
                    <div className="mt-2 text-sm text-zinc-400">
                        Pick a thread above to load its messages
                    </div>
                )}
                {historyError && (
                    <div className="mt-2 text-sm text-red-300">
                        {historyError}
                    </div>
                )}
                <div className="mt-3 space-y-2">
                    {history.map((m, i) => (
                        <div key={i} className="rounded-lg bg-zinc-950/60 p-3">
                            <div className="text-sm text-zinc-400">
                                {messageMeta(m)}
                            </div>
                            <div className="mt-1 whitespace-pre-wrap text-sm text-zinc-100">
                                {messageText(m)}
                            </div>
                        </div>
                    ))}
                    {selected && history.length === 0 && !historyError && (
                        <div className="text-sm text-zinc-400">No messages</div>
                    )}
                </div>
            </div>

            <div
                data-testid={`${meta.id}-outbox`}
                className={`rounded-xl border border-zinc-800 border-t-2 ${meta.accent.topEdge} bg-zinc-900/40 p-5`}
            >
                <h2 className="text-sm font-semibold text-zinc-100">
                    {meta.label} outbox ({outbox.length})
                </h2>
                <div className="mt-2 space-y-2">
                    {outbox.slice(0, 20).map((o) => (
                        <div
                            key={String(o.id)}
                            className="flex items-baseline gap-3 text-sm"
                        >
                            <span className="text-zinc-500">
                                #{String(o.id)}
                            </span>
                            <span
                                className={`rounded px-1.5 py-0.5 text-sm ${
                                    o.status === "sent"
                                        ? "bg-green-500/10 text-green-400"
                                        : o.status === "failed"
                                          ? "bg-red-500/10 text-red-400"
                                          : "bg-amber-500/10 text-amber-300"
                                }`}
                            >
                                {String(o.status)}
                            </span>
                            <span className="font-mono text-amber-300/80">
                                {String(o.chat_id)}
                            </span>
                            <span className="truncate text-zinc-300">
                                {String(o.text).slice(0, 120)}
                            </span>
                        </div>
                    ))}
                    {outbox.length === 0 && (
                        <div className="text-sm text-zinc-400">
                            No sends yet on this channel
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
