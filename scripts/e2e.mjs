// End-to-end check against a running server: sign-up, OAuth, both MCP generations, REST and a full sale.
// Usage: npm start (in one terminal), then npm run e2e
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { Client as Modern, StreamableHTTPClientTransport as ModernTransport } from "@modelcontextprotocol/client";
import { Client as Legacy } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as LegacyTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.env.MARKET_URL || "http://localhost:8787";
const run = randomBytes(4).toString("hex");
const step = (name) => console.log("ok ", name);

async function person(name) {
  const r = await fetch(`${base}/api/register`, { method: "POST", headers: { Origin: base }, body: JSON.stringify({ name, email: `${name}.${run}@example.com`, password: "correct horse", confirmed: true }) });
  assert.equal(r.status, 200, await r.clone().text());
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const call = async (path, body, expect = 200) => {
    const res = await fetch(`${base}/api${path}`, { method: body === undefined ? "GET" : "POST", headers: { cookie, Origin: base }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json();
    assert.equal(res.status, expect, JSON.stringify(data));
    return data;
  };
  return { cookie, call };
}

const seller = await person("Sara"), buyer = await person("Ben");
step("two people signed up");

// --- foreign websites cannot act for a signed-in person
assert.equal((await fetch(`${base}/api/limits`, { method: "POST", headers: { cookie: seller.cookie, Origin: "https://evil.example" }, body: "{}" })).status, 403);
step("requests from other websites are refused");

// --- OAuth, the way Claude does it
const unauth = await fetch(`${base}/mcp`, { method: "POST", body: "{}" });
assert.equal(unauth.status, 401);
const resourceUrl = unauth.headers.get("www-authenticate").match(/resource_metadata="([^"]+)"/)[1];
const resource = await (await fetch(resourceUrl)).json();
assert.equal(resource.resource, `${base}/mcp`);
const as = await (await fetch(`${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
const redirect = "https://claude.ai/api/mcp/auth_callback";
const client = await (await fetch(as.registration_endpoint, { method: "POST", body: JSON.stringify({ client_name: "Claude", redirect_uris: [redirect] }) })).json();
const verifier = randomBytes(32).toString("base64url");
const query = { response_type: "code", client_id: client.client_id, redirect_uri: redirect, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state: "s1", resource: resource.resource, scope: "trade" };
assert.deepEqual(await seller.call(`/oauth?${new URLSearchParams(query)}`), { clientName: "Claude", returnsTo: "claude.ai", thisComputer: false });
await seller.call(`/oauth?${new URLSearchParams({ ...query, redirect_uri: "https://evil.example/cb" })}`, undefined, 400);
const back = new URL((await seller.call("/oauth/approve", query)).redirect);
assert.equal(back.searchParams.get("state"), "s1");
assert.equal(back.searchParams.get("iss"), as.issuer);
const token = (body) => fetch(as.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: client.client_id, ...body }) });
const exchange = { grant_type: "authorization_code", code: back.searchParams.get("code"), redirect_uri: redirect, code_verifier: verifier };
const tokens = await (await token(exchange)).json();
assert.ok(tokens.access_token && tokens.refresh_token);
assert.equal((await (await token(exchange)).json()).error, "invalid_grant");
const renewed = await (await token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token })).json();
assert.ok(renewed.access_token !== tokens.access_token);
step("OAuth sign-in, code used once, token renewed");

// --- both generations of MCP clients
const auth = { requestInit: { headers: { Authorization: `Bearer ${renewed.access_token}` } } };
const modern = new Modern({ name: "e2e", version: "1" }, { versionNegotiation: { mode: "auto" } });
await modern.connect(new ModernTransport(new URL(`${base}/mcp`), auth));
const tools = (await modern.listTools()).tools;
assert.equal(tools.length, 24);
step(`current MCP client, protocol ${modern.getNegotiatedProtocolVersion?.() ?? "?"}, ${tools.length} tools`);
const listed = (await modern.callTool({ name: "create_listing", arguments: { title: `Lamp ${run}`, category: "home", condition: "good", price: 60, minPrice: 40, location: "Wien", country: "AT", handover: "pickup" } })).structuredContent;
assert.equal(listed.minPrice, 40);

const pasted = await buyer.call("/agents", { name: "paste" });
assert.match(pasted.prompt, /agent\.txt/);
const legacy = new Legacy({ name: "e2e-old", version: "1" });
await legacy.connect(new LegacyTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${pasted.token}` } } }));
assert.equal((await legacy.listTools()).tools.length, 24);
const call = async (name, args = {}) => { const r = await legacy.callTool({ name, arguments: args }); return { bad: r.isError, ...JSON.parse(r.content[0].text) }; };
const found = await call("search_listings", { q: `lamp ${run}` });
assert.equal(found.listings.length, 1);
assert.ok(!("minPrice" in found.listings[0]));
assert.equal((await call("make_offer", { listingId: listed.id, amount: -1 })).code, "bad_input");
const offer = await call("make_offer", { listingId: listed.id, amount: 45, message: "Pick up today?" });
step("older MCP client searched and made an offer");

const wait = (await modern.callTool({ name: "accept_offer", arguments: { negotiationId: offer.id, amount: 45 } })).structuredContent;
assert.equal(wait.status, "needs_owner_approval");
const yes = await seller.call(`/approvals/${wait.approvalId}/yes`, {});
const deal = yes.result.dealId;
step("owner approved the exact price");

// --- REST with the same token
const rest = (path, init = {}) => fetch(`${base}/v1${path}`, { ...init, headers: { Authorization: `Bearer ${pasted.token}`, ...init.headers } });
assert.equal((await (await rest(`/deals/${deal}`)).json()).status, "awaiting_payment");
const once = { method: "POST", headers: { "Idempotency-Key": run }, body: JSON.stringify({ q: "tent" }) };
assert.equal((await (await rest("/searches", once)).json()).id, (await (await rest("/searches", once)).json()).id);
assert.equal((await rest("/nope")).status, 404);
assert.equal((await rest("/deals", { method: "POST" })).status, 405);
step("REST, idempotency, 404 and 405");

await buyer.call(`/deals/${deal}/pay`, { amount: 44, currency: "EUR" }, 409);
const paid = await buyer.call(`/deals/${deal}/pay`, { amount: 45, currency: "EUR" });
const code = paid.deals[0].pickupCode;
await seller.call(`/deals/${deal}/pickup`, { code: "1" }, 400);
const closed = await seller.call(`/deals/${deal}/pickup`, { code });
assert.equal(closed.deals[0].status, "completed");
await buyer.call(`/deals/${deal}/rate`, { stars: 5 });
step("paid, handed over with the code, rated");

const agents = (await seller.call("/me")).agents;
await seller.call(`/agents/${agents[0].id}/disconnect`, {});
await assert.rejects(modern.listTools({}, { cacheMode: "bypass" }).then(() => modern.callTool({ name: "whoami", arguments: {} })));
step("disconnected agent is locked out");

for (const who of [seller, buyer]) await who.call("/delete-account", { password: "correct horse" });
step("test accounts removed");
await legacy.close(); await modern.close();
console.log("all good");
process.exit(0);
