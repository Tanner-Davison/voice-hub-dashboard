import { NextRequest, NextResponse } from "next/server";
import { redis, KEYS } from "@/lib/redis";

// POST — board sends a heartbeat with its current status
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    await redis.hset(KEYS.status, {
      ip:        body.ip        ?? "",
      ssid:      body.ssid      ?? "",
      connected: "true",
      lastSeen:  Date.now().toString(),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

// GET — browser polls for board status
export async function GET() {
  try {
    const status = await redis.hgetall(KEYS.status);
    if (!status) return NextResponse.json({ connected: false });

    const lastSeen  = parseInt(status.lastSeen as string ?? "0");
    const stale     = Date.now() - lastSeen > 30_000; // 30s timeout

    return NextResponse.json({
      connected: !stale && status.connected === "true",
      ip:        status.ip        ?? null,
      ssid:      status.ssid      ?? null,
      lastSeen:  lastSeen || null,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
