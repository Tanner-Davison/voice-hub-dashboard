import { NextRequest, NextResponse } from "next/server";

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/speak
//
// Takes a text string, forwards it to the local Kokoro TTS server,
// and streams the WAV audio back to the caller (Arduino board).
//
// Body: { "text": "Hello world", "voice": "af_sky", "speed": 1.0 }
// Response: audio/wav binary
// ─────────────────────────────────────────────────────────────────────────────

const KOKORO_HOST  = process.env.KOKORO_HOST  ?? "http://localhost:8880";
const DEFAULT_VOICE = process.env.KOKORO_VOICE ?? "af_sky";

export async function POST(req: NextRequest) {
  let text: string;
  let voice: string;
  let speed: number;

  try {
    const body = await req.json();
    text  = body.text?.trim();
    voice = body.voice ?? DEFAULT_VOICE;
    speed = body.speed ?? 1.0;

    if (!text) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const kokoroRes = await fetch(`${KOKORO_HOST}/speak`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice, speed }),
    });

    if (!kokoroRes.ok) {
      const err = await kokoroRes.text();
      console.error("[/api/speak] Kokoro error:", err);
      return NextResponse.json({ error: "Kokoro request failed" }, { status: 502 });
    }

    // Stream the WAV bytes straight back to the board
    const audioBuffer = await kokoroRes.arrayBuffer();

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type":   "audio/wav",
        "Content-Length": String(audioBuffer.byteLength),
      },
    });

  } catch (err) {
    console.error("[/api/speak] Fetch error:", err);
    return NextResponse.json({ error: "Could not reach Kokoro" }, { status: 503 });
  }
}
