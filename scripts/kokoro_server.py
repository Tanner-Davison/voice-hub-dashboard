"""
kokoro_server.py  —  Local TTS server for Voice Hub
Serves Kokoro-82M (ONNX) as a simple HTTP API on port 8880.

Install deps:
  python -m pip install kokoro-onnx soundfile numpy

Run:
  python scripts/kokoro_server.py

Endpoints:
  POST /speak   { "text": "Hello world", "voice": "af_sky" }
                -> returns audio/wav binary

  GET  /voices  -> returns list of available voices
  GET  /health  -> returns { "ok": true }
"""

import io
import json
import numpy as np
import soundfile as sf
from http.server import BaseHTTPRequestHandler, HTTPServer
from kokoro_onnx import Kokoro

# ── Config ────────────────────────────────────────────────────────────────────
HOST          = "0.0.0.0"
PORT          = 8880
DEFAULT_VOICE = "af_sky"
SAMPLE_RATE   = 24000

VOICES = [
    "af_sky",       # American female — natural, clear
    "af_bella",     # American female — warm
    "am_adam",      # American male
    "am_michael",   # American male — deeper
    "bf_emma",      # British female
    "bm_george",    # British male
]

# ── Load model once at startup ────────────────────────────────────────────────
print("[Kokoro] Loading model...")
kokoro = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
print(f"[Kokoro] Ready. Listening on {HOST}:{PORT}")

# ── HTTP Handler ──────────────────────────────────────────────────────────────
class TTSHandler(BaseHTTPRequestHandler):

    def log_message(self, format, *args):
        print(f"[{self.address_string()}] {format % args}")

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"ok": True})
        elif self.path == "/voices":
            self._json(200, {"voices": VOICES})
        else:
            self._json(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/speak":
            self._json(404, {"error": "Not found"})
            return

        length = int(self.headers.get("Content-Length", 0))
        try:
            body  = json.loads(self.rfile.read(length))
        except Exception:
            self._json(400, {"error": "Invalid JSON"})
            return

        text  = body.get("text", "").strip()
        voice = body.get("voice", DEFAULT_VOICE)
        speed = float(body.get("speed", 1.0))

        if not text:
            self._json(400, {"error": "Missing text"})
            return

        if voice not in VOICES:
            voice = DEFAULT_VOICE

        print(f"[Kokoro] Generating: voice={voice} text={text[:80]}")

        try:
            samples, sample_rate = kokoro.create(text, voice=voice, speed=speed, lang="en-us")

            buf = io.BytesIO()
            sf.write(buf, samples, sample_rate, format="WAV")
            wav_bytes = buf.getvalue()

            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(wav_bytes)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(wav_bytes)

        except Exception as e:
            print(f"[Kokoro] Error: {e}")
            self._json(500, {"error": str(e)})

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def _json(self, code: int, data: dict):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    server = HTTPServer((HOST, PORT), TTSHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[Kokoro] Shutting down.")
        server.server_close()
