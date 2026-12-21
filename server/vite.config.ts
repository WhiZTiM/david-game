import { defineConfig } from "vite";

/**
 * The server as one plain JavaScript file, with `ws` inside, for Node 20 or newer:
 * `npm run build:server` writes build/server/main.mjs. A server with Debian's own Node
 * needs nothing else, not even npm. Run it from a folder that also holds dist/.
 */
export default defineConfig({
  build: {
    ssr: "server/main.ts",
    outDir: "build/server",
    emptyOutDir: true,
    target: "node20",
    minify: false,
    rollupOptions: {
      // Optional native speed-ups of ws. It works without them.
      external: ["bufferutil", "utf-8-validate"],
      output: { entryFileNames: "main.mjs" },
    },
  },
  ssr: { noExternal: true, target: "node" },
});
