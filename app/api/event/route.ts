import { NextRequest, NextResponse } from "next/server";
import { redis, KEYS, BoardEvent } from "@/lib/redis";
import { randomUUID } from "crypto";

// POST  — board sends a detected keyword or status update
// GET   — browser polls for latest events
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const event: BoardEvent = {
      id:         randomUUID(),
      type:       body.type       ?? "keyword",
      label:      body.label      ?? "unknown",
      confidence: body.confidence ?? undefined,
      ip:         body.ip         ?? req.headers.get("x-forwarded-for") ?? undefined,
      ts:         Date.now(),
    };

    // Push to front of list, trim to 100 entries
    await redis.lpush(KEYS.events, JSON.stringify(event));
    await redis.ltrim(KEYS.events, 0, 99);

    // Update board status
    if (body.ip || body.ssid) {
      await redis.hset(KEYS.status, {
        ip:        body.ip        ?? "",
        ssid:      body.ssid      ?? "",
        connected: "true",
        lastSeen:  Date.now().toString(),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function GET() {
  try {
    const raw    = await redis.lrange(KEYS.events, 0, 49);
    const events = raw.map((e) => (typeof e === "string" ? JSON.parse(e) : e));
    return NextResponse.json({ events });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
