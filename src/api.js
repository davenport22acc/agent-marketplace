import { runHouseAgent } from "../server/chat.js";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function errorResponse(error) {
  return json({ error: error.message || "Server error." }, error.status || 500);
}

function sessionToken(request) {
  const header = request.headers.get("cookie") || "";
  const match = header.match(/(?:^|; )session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function cookie(token, request, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const age = maxAge === 0 ? "; Max-Age=0" : "";
  return `session=${token}; HttpOnly; Path=/; SameSite=Lax${secure}${age}`;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function requireUser(market, request) {
  return market.userFromSession(sessionToken(request));
}

function requireAgent(market, request) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return market.agentFromToken(token, request.headers.get("x-agent-name"));
}

function connectPrompt(origin, created) {
  return [
    `You are my agent for the marketplace at ${origin}.`,
    `Your name is ${created.name}`,
    `Your token is ${created.token}`,
    `Read ${origin}/agent.txt and follow it.`,
    `On every marketplace request send Authorization: Bearer ${created.token} and X-Agent-Name: ${created.name}.`,
    `I will tell you what to buy or sell. Ask me before any payment.`,
  ].join("\n");
}

export async function handleApi(market, request) {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method.toUpperCase();

  try {
    if (method === "GET" && pathname === "/health") return json({ ok: true });

    if (method === "POST" && pathname === "/api/register") {
      return json(market.register(await readJson(request)));
    }

    if (method === "POST" && pathname === "/api/login") {
      const body = await readJson(request);
      const result = market.login(body);
      market.houseAgent(result.user.id);
      return json(result.user, 200, { "Set-Cookie": cookie(result.token, request) });
    }

    if (method === "POST" && pathname === "/api/logout") {
      market.logout(sessionToken(request));
      return json({ ok: true }, 200, { "Set-Cookie": cookie("", request, 0) });
    }

    if (method === "GET" && pathname === "/api/dashboard") {
      return json(market.dashboard(requireUser(market, request).id));
    }

    if (method === "POST" && pathname === "/api/notifications/read") {
      market.markNotificationsRead(requireUser(market, request).id);
      return json({ ok: true });
    }

    if (method === "PUT" && pathname === "/api/limits") {
      return json(market.setLimits(requireUser(market, request).id, await readJson(request)));
    }

    if (method === "PUT" && pathname === "/api/contact") {
      return json(market.setContact(requireUser(market, request).id, await readJson(request)));
    }

    if (method === "POST" && pathname === "/api/agents") {
      const body = await readJson(request);
      return json(market.connectAgent(requireUser(market, request).id, body?.name));
    }

    if (method === "POST" && pathname === "/api/connect-prompt") {
      const body = await readJson(request);
      const agentName = String(body?.agent || "my-agent").trim() || "my-agent";
      const created = market.connectAgent(requireUser(market, request).id, agentName);
      return json({ prompt: connectPrompt(url.origin, created), agent: created.name });
    }

    const revoke = pathname.match(/^\/api\/agents\/([^/]+)\/revoke$/);
    if (method === "POST" && revoke) {
      return json(market.revokeAgent(requireUser(market, request).id, revoke[1]));
    }

    if (method === "POST" && pathname === "/api/photos") {
      const body = await readJson(request);
      const bytes = Buffer.from(body?.data || "", "base64");
      return json(market.savePhoto(requireUser(market, request).id, { mime: body?.mime || "", bytes }));
    }

    if (method === "POST" && pathname === "/api/chat") {
      const user = requireUser(market, request);
      const body = await readJson(request);
      market.houseAgent(user.id);
      return json(runHouseAgent(market, user, body?.message, body?.photoUrl));
    }

    const photo = pathname.match(/^\/photos\/([^/]+)$/);
    if (method === "GET" && photo) {
      const file = market.photoBytes(photo[1]);
      return new Response(file.bytes, { headers: { "Content-Type": file.mime } });
    }

    const approval = pathname.match(/^\/api\/approvals\/([^/]+)$/);
    if (method === "POST" && approval) {
      const body = await readJson(request);
      return json(market.decideApproval(requireUser(market, request).id, approval[1], Boolean(body?.accept)));
    }

    const pay = pathname.match(/^\/api\/deals\/([^/]+)\/pay$/);
    if (method === "POST" && pay) {
      return json(market.pay(requireUser(market, request).id, pay[1], await readJson(request)));
    }

    const handover = pathname.match(/^\/api\/deals\/([^/]+)\/handover$/);
    if (method === "POST" && handover) {
      return json(market.confirmHandover(requireUser(market, request).id, handover[1]));
    }

    const contact = pathname.match(/^\/api\/deals\/([^/]+)\/contact$/);
    if (method === "POST" && contact) {
      return json(market.approveContact(requireUser(market, request).id, contact[1]));
    }

    if (method === "POST" && pathname === "/v1/listings") {
      return json(market.publishListing(requireAgent(market, request), await readJson(request)));
    }

    if (method === "GET" && pathname === "/v1/listings") {
      const query = Object.fromEntries(url.searchParams.entries());
      return json({ listings: market.searchListings(requireAgent(market, request), query) });
    }

    if (method === "POST" && pathname === "/v1/requests") {
      return json(market.saveRequest(requireAgent(market, request), await readJson(request)));
    }

    const requestMatch = pathname.match(/^\/v1\/requests\/([^/]+)$/);
    if (method === "GET" && requestMatch) {
      return json(market.getRequest(requireAgent(market, request), requestMatch[1]));
    }

    const offer = pathname.match(/^\/v1\/listings\/([^/]+)\/offers$/);
    if (method === "POST" && offer) {
      const body = await readJson(request);
      return json(market.offer(requireAgent(market, request), offer[1], body || {}));
    }

    const counter = pathname.match(/^\/v1\/threads\/([^/]+)\/counter$/);
    if (method === "POST" && counter) {
      const body = await readJson(request);
      return json(market.counter(requireAgent(market, request), counter[1], body || {}));
    }

    const accept = pathname.match(/^\/v1\/threads\/([^/]+)\/accept$/);
    if (method === "POST" && accept) {
      return json(market.accept(requireAgent(market, request), accept[1]));
    }

    const deal = pathname.match(/^\/v1\/deals\/([^/]+)$/);
    if (method === "GET" && deal) {
      return json(market.getDealForAgent(requireAgent(market, request), deal[1]));
    }

    return json({ error: "Not found." }, 404);
  } catch (error) {
    return errorResponse(error);
  }
}
