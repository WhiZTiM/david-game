import { defineConfig } from "@playwright/test";

const PORT = 5199;
/** The remote server for the phone remote's tests. */
const REMOTE_PORT = 5198;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome", // the installed Chrome, so no browser download
    viewport: { width: 1280, height: 800 },
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      // --bypass-lock: run beside an open `make dev` server.
      command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${PORT}`,
      env: { REMOTE_PORT: String(REMOTE_PORT) },
      reuseExistingServer: true,
    },
    {
      command: "node server/main.ts",
      url: `http://localhost:${REMOTE_PORT}/health`,
      env: { PORT: String(REMOTE_PORT), HOST: "127.0.0.1" },
      reuseExistingServer: true,
    },
  ],
});
