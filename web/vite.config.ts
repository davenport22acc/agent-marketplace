import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [preact()],
  build: { outDir: "../dist", emptyOutDir: true, target: "es2022", assetsInlineLimit: 0 },
  server: { proxy: Object.fromEntries(["/api", "/v1", "/mcp", "/oauth/token", "/oauth/register", "/photos", "/agent.txt"].map((p) => [p, { target: "http://localhost:8787", ws: true }])) },
});
