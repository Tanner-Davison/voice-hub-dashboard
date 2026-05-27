import { redis, KEYS, BoardEvent } from "@/lib/redis";

export const runtime = "edge";

// GET — SSE stream; pushes new events to the browser in real-time
// Polls Redis every 1 s and sends any new events since the last check.
export async function GET() {
  let lastId: string | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const send = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };

      // Send a heartbeat comment every 25 s to keep the connection alive
      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(": heartbeat\n\n"));
      }, 25_000);

      try {
        while (true) {
          const raw: string[] = await redis.lrange(KEYS.events, 0, 49);
          const events: BoardEvent[] = raw.map((e) =>
            typeof e === "string" ? JSON.parse(e) : e
          );

          // Find events newer than what we last sent
          if (events.length > 0) {
            const newEvents = lastId
              ? events.filter((e) => e.id !== lastId && events.indexOf(e) < events.findIndex((x) => x.id === lastId))
              : events.slice(0, 1); // on first connect, just send the latest one

            if (newEvents.length > 0) {
              lastId = newEvents[0].id;
              for (const event of newEvents.reverse()) {
                send(JSON.stringify(event));
              }
            }
          }

          await new Promise((r) => setTimeout(r, 1_000));
        }
      } catch {
        clearInterval(heartbeat);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type":  "text/event-stream",
      "Cache-Control": "no-cache",
      Connection:      "keep-alive",
    },
  });
}
