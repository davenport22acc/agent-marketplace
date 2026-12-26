import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/worker.js" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "agent-marketplace",
    compatibilityDate: "2026-12-18",
    entrypoint,
    env: {
      MARKET: bindings.durableObject({
        worker: "agent-marketplace",
        exportName: "MarketStore",
      }),
    },
    exports: {
      MarketStore: exports.durableObject({ storage: "sqlite" }),
    },
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
  },
});
