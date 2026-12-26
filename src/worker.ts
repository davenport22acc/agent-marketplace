import { agentManual, openapi } from "./http/rest.ts";
import { json } from "./http/util.ts";

export { MarketStore } from "./market-store.ts";

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/agent.txt") return new Response(agentManual(url.origin), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
    if (path === "/openapi.json") return json(openapi(url.origin), 200, { "Cache-Control": "public, max-age=300" });

    const market = env.MARKET.getByName("global");
    if (path.startsWith("/l/")) return listingPage(request, env, market, url);
    if (path === "/api/recent") {
      if (recent && Date.now() - recent.at < 60_000) return new Response(recent.body, { headers: recent.headers });
      const fresh = await market.fetch(request);
      if (fresh.ok) recent = { at: Date.now(), body: await fresh.clone().text(), headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" } };
      return fresh;
    }
    if (!request.body) return market.fetch(request);
    // Read here, with a limit, so slow or huge uploads never reach the one object everybody shares.
    const known = Boolean(request.headers.get("authorization") || /(^|; )session=/.test(request.headers.get("cookie") ?? ""));
    const body = await readAtMost(request.body, known ? 6_000_000 : 64_000);
    if (!body) return json({ error: "That is too much data.", code: "too_big" }, 413);
    return market.fetch(new Request(request.url, { method: request.method, headers: request.headers, body }));
  },
} satisfies ExportedHandler<Env>;

/** The front page list, shared by all visitors for a minute. */
let recent: { at: number; body: string; headers: Record<string, string> } | null = null;

async function readAtMost(stream: ReadableStream<Uint8Array>, max: number) {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    size += r.value.length;
    if (size > max) { await reader.cancel(); return null; }
    parts.push(r.value);
  }
  return Buffer.concat(parts);
}

/** The app shell with the item's title and photo filled in, so a shared link shows what it is. */
async function listingPage(request: Request, env: Env, market: DurableObjectStub, url: URL) {
  const shell = await env.ASSETS.fetch(new Request(new URL("/", url)));
  const headers = new Headers(shell.headers);
  headers.delete("ETag");
  headers.set("Cache-Control", "no-cache");
  const id = url.pathname.slice(3);
  if (!/^\w+$/.test(id)) return new Response(shell.body, { status: 404, headers });
  const response = await market.fetch(new Request(new URL(`/api/public/${id}`, url)));
  if (!response.ok) return new Response(shell.body, { status: 404, headers });
  const l = (await response.json()) as { title: string; price: number; currency: string; location: string; description: string; photos: string[] };
  const title = `${l.title}, ${l.price} ${l.currency}`;
  const set = (value: string) => ({ element: (e: Element) => void e.setAttribute("content", value) });
  let out = new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(title) })
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(`${l.location}. ${l.description}`.slice(0, 180)))
    .on('meta[name="description"]', set(`${l.location}. ${l.description}`.slice(0, 180)));
  if (l.photos[0]) out = out.on('meta[property="og:image"]', set(url.origin + l.photos[0]));
  return out.transform(new Response(shell.body, { headers }));
}
