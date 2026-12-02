import { once } from "node:events";
import { createServer, type Server } from "node:http";

const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Keeps the tests independent of the production pakuvaraus. Here the van is
 * taken all of this week, so the calendar always has a reservation to show.
 */
export async function startFakePakuvaraus(): Promise<{
  url: string;
  server: Server;
}> {
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://x").pathname;
    const listed = request.method === "GET" && pathname === "/reservations";
    response.writeHead(listed ? 200 : 404, {
      "Content-Type": "application/json",
    });
    response.end(
      JSON.stringify(
        listed
          ? [
              {
                start_time: new Date(Date.now() - WEEK).toISOString(),
                end_time: new Date(Date.now() + WEEK).toISOString(),
                internal: false,
                approved: true,
              },
            ]
          : { error: "the requested resource was not found" },
      ),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Could not start the fake pakuvaraus");
  return { url: `http://127.0.0.1:${address.port}`, server };
}
