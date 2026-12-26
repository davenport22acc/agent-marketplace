export { MarketStore } from "./market-store.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (
      url.pathname === "/health" ||
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/v1/") ||
      url.pathname.startsWith("/photos/")
    ) {
      return env.MARKET.getByName("global").fetch(request);
    }
    return new Response("Not found.", { status: 404 });
  },
};
