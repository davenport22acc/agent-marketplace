interface Env {
  MARKET: DurableObjectNamespace<import("./market-store.ts").MarketStore>;
  ASSETS: Fetcher;
}
