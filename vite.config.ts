import { defineConfig } from "vitest/config";

/** Where the remote server listens in development: `make remote` starts it. */
const remote = `http://localhost:${process.env.REMOTE_PORT ?? 5190}`;

export default defineConfig({
  // A fixed address, so an open tab always finds the latest server and reloads itself.
  server: {
    port: 5180,
    strictPort: true,
    // The phone remote's WebSocket, passed on to the remote server.
    proxy: { "/ws": { target: remote, ws: true } },
  },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
