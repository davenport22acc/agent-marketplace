import { fail, MarketError } from "../engine/errors.ts";
import { sha256 } from "../engine/crypto.ts";
import { ownerActs, type Market } from "../engine/market.ts";
import { RULES } from "../engine/catalog.ts";
import { startPractice } from "../engine/practice.ts";
import type { OAuth } from "./oauth.ts";
import { clientIp, cookie, json, limitHits, type RateLimit, readJson, sessionCookie } from "./util.ts";

export function connectPrompt(origin: string, agent: { name: string; token: string }, locale: string) {
  return locale === "de"
    ? `Du bist ab jetzt mein Agent auf Feilsch, einem Marktplatz für Gebrauchtes: ${origin}
Lies zuerst ${origin}/agent.txt und halte dich daran.
Schick bei jeder Anfrage diesen Header mit: Authorization: Bearer ${agent.token}
Ich sage dir, was du kaufen oder verkaufen sollst. Frag mich nach dem niedrigsten Preis, bevor du etwas einstellst. Bezahlen kann nur ich.`
    : `From now on you are my agent on Feilsch, a marketplace for used things: ${origin}
Read ${origin}/agent.txt first and follow it.
Send this header with every request: Authorization: Bearer ${agent.token}
I will tell you what to buy or sell. Ask me for my lowest price before you list something. Only I can pay.`;
}

/** Endpoints for the person, used by the control app. Signed in by cookie. */
export async function handleOwner(request: Request, url: URL, market: Market, oauth: OAuth, limits: RateLimit): Promise<Response> {
  const path = url.pathname.slice(4);
  const method = request.method;
  const ip = clientIp(request);
  const day = 86_400_000;

  if (method !== "GET") {
    // The cookie is SameSite=Lax already; this also stops requests from other sites that carry it.
    const from = request.headers.get("origin");
    if (from && from !== url.origin) fail(403, "wrong_origin", "Request from another website.");
    if (Number(request.headers.get("content-length") ?? 0) > 5_000_000) fail(413, "too_big", "That is too much data.");
  }
  const signIn = (userId: string) => json({ ok: true }, 200, { "Set-Cookie": sessionCookie(market.startSession(userId), url, RULES.sessionTtl / 1000) });

  if (method === "GET" && path === "/recent") return json({ listings: market.recentListings() });
  const pub = path.match(/^\/public\/([\w]+)$/);
  if (method === "GET" && pub) return json(market.publicListing(pub[1]));

  if (method === "POST" && path === "/register") {
    limitHits(market.db, `register:${ip}`, 10, 3_600_000);
    return signIn(market.register(await readJson(request)));
  }
  if (method === "POST" && path === "/login") {
    const body = await readJson(request);
    // Per address and account together, so nobody can lock someone else out.
    const key = `login:${ip}:${String(body.email).slice(0, 200).toLowerCase()}`;
    limitHits(market.db, `login:${ip}`, 60, 900_000);
    limitHits(market.db, key, 10, 900_000);
    const id = market.login(body);
    market.db.run(`DELETE FROM hits WHERE key = ?`, sha256(key));
    return signIn(id);
  }
  if (method === "POST" && path === "/recover") {
    limitHits(market.db, `recover:${ip}`, 10, 3_600_000);
    return signIn(market.recover(await readJson(request)));
  }
  if (method === "POST" && path === "/practice") {
    // Every visit writes a few hundred rows, and the free plan has 100,000 a day.
    limitHits(market.db, `practice:${ip}`, 15, day);
    try { limitHits(market.db, "practice", 120, day); } catch { fail(429, "practice_full", "Practice mode is full for today. Create an account or come back tomorrow."); }
    const body = await readJson(request);
    return signIn(startPractice(market.db, market, body.locale === "de" ? "de" : "en"));
  }

  const token = cookie(request, "session");
  if (method === "POST" && path === "/logout") {
    market.logout(token);
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", url, 0) });
  }

  if (method === "GET" && path === "/me" && !token) return json({ signedOut: true });
  const user = market.userFromSession(token);
  const me = user.id as string;
  if (method !== "GET") limits.check(`user:${me}`, 120, 60_000);
  const done = () => json(market.overview(me));

  if (method === "GET") {
    if (path === "/me") return done();
    if (path === "/export") return json(market.exportData(me), 200, { "Content-Disposition": `attachment; filename="feilsch-export.json"` });
    if (path === "/oauth") {
      const p = Object.fromEntries(url.searchParams);
      limits.check(`inspect:${me}`, 20, 60_000);
      return json(await oauth.inspect(p, url.origin));
    }
  }

  if (method === "POST") {
    const photo = path.match(/^\/listings\/(\w+)\/photos$/);
    if (photo) {
      market.addPhoto(me, photo[1], new Uint8Array(await request.arrayBuffer()));
      return done();
    }
    const body = await readJson(request);
    switch (path) {
      case "/seen": market.markSeen(me); return json({ ok: true });
      case "/limits": market.setLimits(me, body); return done();
      case "/profile": market.setProfile(me, body); return done();
      case "/password": market.changePassword(me, body, token); return done();
      case "/recovery-code": return json({ code: market.makeRecoveryCode(me) });
      case "/delete-account": market.deleteAccount(me, String(body.password ?? "")); return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", url, 0) });
      case "/agents": {
        const agent = market.connectAgent(me, body.name);
        return json({ agent: { id: agent.id, name: agent.name }, token: agent.token, prompt: connectPrompt(url.origin, agent, user.locale) });
      }
      case "/oauth/approve": return json({ redirect: await oauth.approve(me, body, url.origin) });
      case "/oauth/deny": await oauth.inspect(body, url.origin); return json({ redirect: oauth.deny(body, url.origin) });
      case "/push": {
        const endpoint = String(body.endpoint ?? "");
        const host = URL.canParse(endpoint) ? new URL(endpoint) : null;
        if (host?.protocol !== "https:" || host.port || !/\.(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com)$/.test(host.hostname) || endpoint.length > 1000) fail(400, "bad_push", "This browser's notification service is not supported.");
        market.db.run(`INSERT INTO push_subs (endpoint, user_id, at) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, at = excluded.at`, endpoint, me, market.now());
        return json({ ok: true });
      }
      case "/push/off": market.db.run(`DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?`, me, String(body.endpoint ?? "")); return json({ ok: true });
    }
    const [, area, id, verb] = path.match(/^\/(agents|approvals|deals|listings|searches|photos)\/(\w+)\/([\w-]+)$/) ?? [];
    const owner = ownerActs(me);
    switch (`${area}/${verb}`) {
      case "agents/disconnect": market.revokeAgent(me, id); return done();
      case "approvals/yes": { const r = market.decide(me, id, true); return json({ ...market.overview(me), result: r }); }
      case "approvals/no": market.decideEnd(me, id); return done();
      case "approvals/change": { const r = market.decideWith(me, id, body.amount); return json({ ...market.overview(me), result: r }); }
      case "deals/pay": market.pay(me, id, body); return done();
      case "deals/cancel": market.cancelDeal(me, id); return done();
      case "deals/sent": market.markSent(me, id, body.tracking); return done();
      case "deals/pickup": limits.check(`pickup:${id}`, 10, 600_000); market.confirmPickup(me, id, body.code); return done();
      case "deals/received": market.confirmReceived(me, id); return done();
      case "deals/problem": market.reportProblem(me, id, body.text); return done();
      case "deals/split": market.proposeSplit(me, id, body.refund); return done();
      case "deals/accept-split": market.acceptSplit(me, id, body.refund); return done();
      case "deals/refund": market.refund(me, id); return done();
      case "deals/contact": market.shareContact(me, id); return done();
      case "deals/rate": market.rate(me, id, body); return done();
      case "listings/edit": market.updateListing(owner, id, body); return done();
      case "listings/withdraw": market.withdrawListing(me, id); return done();
      case "searches/delete": market.deleteSearch(me, id); return done();
      case "photos/cover": market.makeCover(me, id); return done();
      case "photos/delete": market.removePhoto(me, id); return done();
    }
  }
  throw new MarketError(404, "no_such_path", "Not found.");
}
