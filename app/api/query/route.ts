import { NextRequest, NextResponse } from "next/server";

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/query
//
// Receives a text prompt from the Arduino board (or dashboard UI),
// forwards it to Ollama running on the local machine, and returns
// the response as plain text the board can speak via TTS.
//
// Body: { "prompt": "what is the weather like today?" }
// Response: { "response": "I don't have real-time data but..." }
// ─────────────────────────────────────────────────────────────────────────────

const OLLAMA_HOST  = process.env.OLLAMA_HOST  ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "phi3:mini";

const SYSTEM_PROMPT = `You are a helpful voice assistant built into a custom Arduino device called Voice Hub.
Keep all responses under 2-3 sentences — they will be read aloud via text-to-speech.
Do not use markdown, bullet points, or special characters.
Be conversational and concise.`;

export async function POST(req: NextRequest) {
  let prompt: string;

  try {
    const body = await req.json();
    prompt = body.prompt?.trim();
    if (!prompt) {
      return NextResponse.json({ error: "Missing prompt" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const ollamaRes = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model:  OLLAMA_MODEL,
        stream: false,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: prompt },
        ],
      }),
    });

    if (!ollamaRes.ok) {
      const err = await ollamaRes.text();
      console.error("[/api/query] Ollama error:", err);
      return NextResponse.json({ error: "Ollama request failed" }, { status: 502 });
    }

    const data     = await ollamaRes.json();
    const response = (data.message?.content ?? "") as string;

    return NextResponse.json({ response });
  } catch (err) {
    console.error("[/api/query] Fetch error:", err);
    return NextResponse.json({ error: "Could not reach Ollama" }, { status: 503 });
  }
}
