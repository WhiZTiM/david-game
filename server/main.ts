/**
 * The remote-control server: serves the built games, and connects one TV with the phones
 * that control it over WebSockets at /ws.
 *
 *   PORT=5190 HOST=0.0.0.0 node server/main.ts
 *
 * PUBLIC_URL (such as https://games.example.home) replaces the addresses shown on the TV.
 * DIST is the built site, dist/ by default.
 */
import { randomBytes, randomInt } from "node:crypto";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { WebSocketServer } from "ws";
import { Hub } from "./hub.ts";
import { serveStatic } from "./static.ts";

const port = Number(process.env.PORT ?? 5190);
const host = process.env.HOST ?? "0.0.0.0";
const dist = resolve(process.env.DIST ?? resolve(import.meta.dirname, "../dist"));
const publicUrl = process.env.PUBLIC_URL?.replace(/\/+$/, "");

/** This machine's addresses on the network, where a phone can reach it. */
function hosts(): string[] {
  const found: string[] = [];
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) found.push(address.address);
    }
  }
  return found;
}

const hub = new Hub({
  newCode: () => String(randomInt(0, 10_000)).padStart(4, "0"),
  newToken: () => randomBytes(24).toString("base64url"),
  hosts,
  ...(publicUrl ? { publicUrl } : {}),
});

const server = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "text/plain" }).end("ok\n");
    return;
  }
  serveStatic(dist, request, response);
});

const sockets = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });
const alive = new WeakSet<object>();

sockets.on("connection", (socket) => {
  alive.add(socket);
  const connection = hub.join({
    send: (text) => socket.send(text),
    close: () => socket.close(),
  });
  socket.on("pong", () => alive.add(socket));
  socket.on("message", (data) => connection.receive(data.toString()));
  socket.on("close", () => connection.leave());
  socket.on("error", () => socket.terminate());
});

// Drops connections that stopped answering, such as a TV that went to sleep.
const heartbeat = setInterval(() => {
  for (const socket of sockets.clients) {
    if (!alive.has(socket)) {
      socket.terminate();
      continue;
    }
    alive.delete(socket);
    socket.ping();
  }
}, 30_000);

server.listen(port, host, () => {
  console.log(`Remote server on port ${port}, serving ${dist}`);
  const address = publicUrl ?? `http://${hosts()[0] ?? "localhost"}:${port}`;
  console.log(`On the TV, open ${address}/#/tv`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    clearInterval(heartbeat);
    for (const socket of sockets.clients) socket.terminate();
    server.close(() => process.exit(0));
  });
}
