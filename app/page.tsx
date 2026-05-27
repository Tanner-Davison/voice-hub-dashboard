"use client";

import { useEffect, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────
type EventType = "keyword" | "status" | "error";

interface BoardEvent {
  id: string;
  type: EventType;
  label: string;
  confidence?: number;
  ip?: string;
  ts: number;
}

interface BoardStatus {
  connected: boolean;
  ip: string | null;
  ssid: string | null;
  lastSeen: number | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (ts: number) =>
  new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const pct = (n?: number) =>
  n !== undefined ? `${Math.round(n * 100)}%` : "—";

const eventColor: Record<EventType, string> = {
  keyword: "text-emerald-400",
  status:  "text-sky-400",
  error:   "text-rose-400",
};

const eventBg: Record<EventType, string> = {
  keyword: "border-emerald-500/30 bg-emerald-500/5",
  status:  "border-sky-500/30 bg-sky-500/5",
  error:   "border-rose-500/30 bg-rose-500/5",
};

// ─── Component ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [events, setEvents]   = useState<BoardEvent[]>([]);
  const [status, setStatus]   = useState<BoardStatus>({ connected: false, ip: null, ssid: null, lastSeen: null });
  const [cmd, setCmd]         = useState("");
  const [sending, setSending] = useState(false);
  const [flash, setFlash]     = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  // ── Fetch initial events + status ──
  useEffect(() => {
    fetch("/api/event").then((r) => r.json()).then((d) => setEvents(d.events ?? []));
    fetch("/api/status").then((r) => r.json()).then((d) => setStatus(d));
  }, []);

  // ── SSE stream for new events ──
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = (e) => {
      try {
        const event: BoardEvent = JSON.parse(e.data);
        setEvents((prev) => [event, ...prev].slice(0, 100));
        // If it's a status event, refresh board status too
        if (event.type === "status") {
          fetch("/api/status").then((r) => r.json()).then((d) => setStatus(d));
        }
      } catch { /* ignore parse errors */ }
    };
    return () => es.close();
  }, []);

  // ── Poll board status every 15 s ──
  useEffect(() => {
    const id = setInterval(() => {
      fetch("/api/status").then((r) => r.json()).then((d) => setStatus(d));
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  // ── Send command ──
  const sendCommand = async () => {
    if (!cmd.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cmd.trim() }),
      });
      if (res.ok) {
        setFlash(`✓ Command "${cmd.trim()}" queued`);
        setCmd("");
      } else {
        setFlash("✗ Failed to send command");
      }
    } catch {
      setFlash("✗ Network error");
    } finally {
      setSending(false);
      setTimeout(() => setFlash(null), 3000);
    }
  };

  const sinceLastSeen = status.lastSeen
    ? Math.round((Date.now() - status.lastSeen) / 1000)
    : null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-mono p-6 flex flex-col gap-6 max-w-4xl mx-auto">

      {/* ── Header ── */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Voice Hub Dashboard
          </h1>
          <p className="text-zinc-500 text-xs mt-0.5">Arduino Giga R1 WiFi</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-block w-2.5 h-2.5 rounded-full ${
              status.connected ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-zinc-600"
            }`}
          />
          <span className={`text-sm ${status.connected ? "text-emerald-400" : "text-zinc-500"}`}>
            {status.connected ? "Online" : "Offline"}
          </span>
        </div>
      </header>

      {/* ── Status Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "IP Address",  value: status.ip   ?? "—" },
          { label: "Network",     value: status.ssid ?? "—" },
          { label: "Last Seen",   value: sinceLastSeen !== null ? `${sinceLastSeen}s ago` : "—" },
          { label: "Events",      value: String(events.length) },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
            <p className="text-zinc-500 text-xs mb-1">{label}</p>
            <p className="text-white text-sm font-semibold truncate">{value}</p>
          </div>
        ))}
      </div>

      {/* ── Send Command ── */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <p className="text-zinc-400 text-xs mb-2 uppercase tracking-widest">Send Command</p>
        <div className="flex gap-2">
          <input
            className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
            placeholder='e.g. "reboot", "mute", "lights_on"'
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendCommand()}
          />
          <button
            onClick={sendCommand}
            disabled={sending || !cmd.trim()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm rounded transition-colors"
          >
            {sending ? "…" : "Send"}
          </button>
        </div>
        {flash && (
          <p className={`mt-2 text-xs ${flash.startsWith("✓") ? "text-emerald-400" : "text-rose-400"}`}>
            {flash}
          </p>
        )}

        {/* Quick command buttons */}
        <div className="flex flex-wrap gap-2 mt-3">
          {["reboot", "mute", "unmute", "status"].map((preset) => (
            <button
              key={preset}
              onClick={() => { setCmd(preset); }}
              className="px-2 py-1 rounded border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 text-xs transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* ── Event Log ── */}
      <div className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800">
          <p className="text-zinc-400 text-xs uppercase tracking-widest">Event Log</p>
          <button
            onClick={() => setEvents([])}
            className="text-zinc-600 hover:text-zinc-400 text-xs transition-colors"
          >
            Clear
          </button>
        </div>

        <div ref={logRef} className="overflow-y-auto max-h-[480px] p-3 flex flex-col gap-2">
          {events.length === 0 ? (
            <p className="text-zinc-600 text-sm text-center py-8">
              Waiting for events from the board…
            </p>
          ) : (
            events.map((ev) => (
              <div
                key={ev.id}
                className={`rounded border px-3 py-2 flex items-start justify-between gap-2 ${eventBg[ev.type]}`}
              >
                <div className="flex items-start gap-3">
                  <span className={`text-xs font-bold uppercase mt-0.5 w-14 shrink-0 ${eventColor[ev.type]}`}>
                    {ev.type}
                  </span>
                  <div>
                    <span className="text-white text-sm">{ev.label}</span>
                    {ev.confidence !== undefined && (
                      <span className="ml-2 text-zinc-500 text-xs">
                        {pct(ev.confidence)}
                      </span>
                    )}
                    {ev.ip && (
                      <span className="ml-2 text-zinc-600 text-xs">{ev.ip}</span>
                    )}
                  </div>
                </div>
                <span className="text-zinc-600 text-xs shrink-0">{fmt(ev.ts)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Arduino HTTP Reference ── */}
      <details className="rounded-lg border border-zinc-800 bg-zinc-900 text-xs">
        <summary className="px-4 py-3 text-zinc-400 cursor-pointer hover:text-zinc-200 transition-colors select-none uppercase tracking-widest">
          Board API Reference
        </summary>
        <div className="px-4 pb-4 pt-1 space-y-3 text-zinc-400">
          <div>
            <p className="text-zinc-300 mb-1">POST /api/event — send keyword detection</p>
            <pre className="bg-zinc-950 rounded p-2 overflow-x-auto">{`{
  "type": "keyword",
  "label": "lights on",
  "confidence": 0.97,
  "ip": "192.168.1.42",
  "ssid": "YourNetwork"
}`}</pre>
          </div>
          <div>
            <p className="text-zinc-300 mb-1">POST /api/status — heartbeat</p>
            <pre className="bg-zinc-950 rounded p-2 overflow-x-auto">{`{ "ip": "192.168.1.42", "ssid": "YourNetwork" }`}</pre>
          </div>
          <div>
            <p className="text-zinc-300 mb-1">GET /api/command — poll for pending commands</p>
            <pre className="bg-zinc-950 rounded p-2 overflow-x-auto">{`// Returns: { "command": { "id": "...", "command": "reboot", "ts": 1234 } }
// or:      { "command": null }`}</pre>
          </div>
        </div>
      </details>

    </div>
  );
}
