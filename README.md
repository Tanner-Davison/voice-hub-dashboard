# Voice Hub Dashboard

Real-time dashboard for the Arduino Giga R1 Voice Hub project. The board POSTs keyword detections and heartbeats here; the browser gets live updates via SSE.

## Stack

- **Next.js 16** (App Router)
- **Upstash Redis** — event log, board status, command queue
- **SSE** — push new events to the browser without polling
- **Tailwind CSS v4**

## Setup

### 1. Upstash Redis

1. Go to [console.upstash.com](https://console.upstash.com) and create a free database
2. Copy the **REST URL** and **REST Token** from the "REST API" tab
3. Create `.env.local` in the project root:

```bash
cp .env.local.example .env.local
# then fill in your values
```

```env
UPSTASH_REDIS_REST_URL=https://YOUR-DB.upstash.io
UPSTASH_REDIS_REST_TOKEN=YOUR_TOKEN_HERE
```

### 2. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 3. Deploy to Vercel

```bash
vercel deploy
```

Add the two env vars (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) in the Vercel project settings → Environment Variables.

---

## Board API

Point your Arduino sketch at your deployed URL (or `localhost:3000` for local dev).

### POST `/api/event` — keyword detection or status update

```json
{
  "type": "keyword",
  "label": "lights on",
  "confidence": 0.97,
  "ip": "192.168.1.42",
  "ssid": "YourNetwork"
}
```

`type` can be `"keyword"`, `"status"`, or `"error"`.

### POST `/api/status` — heartbeat (send every ~10 s)

```json
{ "ip": "192.168.1.42", "ssid": "YourNetwork" }
```

### GET `/api/command` — poll for pending commands

Call this from the board every few seconds. If a command is queued from the dashboard it will be returned (and removed from the queue):

```json
{ "command": { "id": "...", "command": "reboot", "ts": 1234567890 } }
// or if nothing is pending:
{ "command": null }
```

---

## Keeping the Arduino visible to WSL

After a DFU flash the board resets and `usbipd` drops the connection. Run this once in PowerShell (as Administrator) to keep it reattached automatically whenever the Arduino is plugged in:

```powershell
usbipd attach --wsl --busid 1-1 --auto-attach
```

This runs in the foreground and only actually does anything when the Arduino is physically connected — the rest of the time it just sleeps waiting. Memory footprint is basically nothing. Keep a minimized PowerShell window open with it while you're doing Arduino work.

To make it survive reboots, register a Task Scheduler task:

```powershell
$action   = New-ScheduledTaskAction -Execute "usbipd" -Argument "attach --wsl --busid 1-1 --auto-attach"
$trigger  = New-ScheduledTaskTrigger -AtLogon
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit 0
Register-ScheduledTask -TaskName "Arduino Giga R1 WSL" -Action $action -Trigger $trigger -Settings $settings -RunLevel Highest
```

### Uploading a sketch

```bash
# In WSL
arduino-cli compile --fqbn arduino:mbed_giga:giga ~/projects/arduino/voice-hub
arduino-cli upload  --fqbn arduino:mbed_giga:giga --port /dev/ttyACM0 ~/projects/arduino/voice-hub

# Monitor serial output
arduino-cli monitor --port /dev/ttyACM0 --config baudrate=115200
```

If you get a permission error on `/dev/ttyACM0`:
```bash
sudo usermod -a -G dialout $USER
# log out + back in, or for this session only:
sudo chmod 666 /dev/ttyACM0
```
