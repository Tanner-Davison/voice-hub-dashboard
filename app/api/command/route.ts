import { NextRequest, NextResponse } from "next/server";
import { redis, KEYS, PendingCommand } from "@/lib/redis";
import { randomUUID } from "crypto";

// POST — browser queues a command for the board to pick up
// GET  — board polls for pending commands (pops from list)
export async function POST(req: NextRequest) {
  try {
    const { command } = await req.json();
    if (!command) return NextResponse.json({ error: "command required" }, { status: 400 });

    const cmd: PendingCommand = {
      id:      randomUUID(),
      command: String(command),
      ts:      Date.now(),
    };

    await redis.rpush(KEYS.commands, JSON.stringify(cmd));
    return NextResponse.json({ ok: true, id: cmd.id });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function GET() {
  try {
    // Board calls this — pop the oldest pending command if any
    const raw = await redis.lpop(KEYS.commands);
    if (!raw) return NextResponse.json({ command: null });

    const cmd = typeof raw === "string" ? JSON.parse(raw) : raw;
    return NextResponse.json({ command: cmd });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
