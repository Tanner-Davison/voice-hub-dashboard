import { Redis } from "@upstash/redis";

// Upstash Redis client
// Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in .env.local
// Get free credentials at https://console.upstash.com
export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

export type EventType = "keyword" | "status" | "error";

export interface BoardEvent {
  id: string;
  type: EventType;
  label: string;       // e.g. "lights on", "connected", "error"
  confidence?: number; // 0-1 for keyword events
  ip?: string;         // board IP address
  ts: number;          // unix timestamp ms
}

export interface PendingCommand {
  id: string;
  command: string;     // e.g. "reboot", "mute", custom string
  ts: number;
}

export const KEYS = {
  events:   "vh:events",    // list of last 100 BoardEvents (JSON)
  commands: "vh:commands",  // list of pending commands for board to pick up
  status:   "vh:status",    // hash: { ip, connected, lastSeen, ssid }
};
