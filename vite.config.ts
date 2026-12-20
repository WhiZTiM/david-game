import { defineConfig } from "vitest/config";

export default defineConfig({
  // A fixed address, so an open tab always finds the latest server and reloads itself.
  server: { port: 5180, strictPort: true },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
