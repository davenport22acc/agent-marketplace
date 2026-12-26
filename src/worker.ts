import { agentManual, openapi } from "./http/rest.ts";
import { json } from "./http/util.ts";

export { MarketStore } from "./market-store.ts";

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/agent.txt") return new Response(agentManual(url.origin), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
    if (path === "/openapi.json") return json(openapi(url.origin), 200, { "Cache-Control": "public, max-age=300" });

    const market = env.MARKET.getByName("global");
    if (path.startsWith("/l/")) return listingPage(request, env, market, url);
    if (request.method === "GET" && path.startsWith("/photos/")) {
      const cache = caches.default;
      const hit = await cache.match(request);
      if (hit) return hit;
      const fresh = await market.fetch(request);
      if (fresh.ok) ctx.waitUntil(cache.put(request, fresh.clone()));
      return fresh;
    }
    return market.fetch(request);
  },
} satisfies ExportedHandler<Env>;

/** The app shell with the item's title and photo filled in, so a shared link shows what it is. */
async function listingPage(request: Request, env: Env, market: DurableObjectStub, url: URL) {
  const shell = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: request.headers }));
  const id = url.pathname.slice(3);
  if (!/^\w+$/.test(id)) return shell;
  const response = await market.fetch(new Request(new URL(`/api/public/${id}`, url)));
  if (!response.ok) return new Response(shell.body, { status: 404, headers: shell.headers });
  const l = (await response.json()) as { title: string; price: number; currency: string; location: string; description: string; photos: string[] };
  const title = `${l.title}, ${l.price} ${l.currency}`;
  const set = (value: string) => ({ element: (e: Element) => void e.setAttribute("content", value) });
  let out = new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(title) })
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(`${l.location}. ${l.description}`.slice(0, 180)))
    .on('meta[name="description"]', set(`${l.location}. ${l.description}`.slice(0, 180)));
  if (l.photos[0]) out = out.on('meta[property="og:image"]', set(url.origin + l.photos[0]));
  return out.transform(shell);
}
