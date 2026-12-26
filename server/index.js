import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMarket } from "./market.js";
import { runHouseAgent } from "./chat.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const market = createMarket(path.join(root, "..", "data", "db.json"));
const demo = process.env.SEED_DEMO === "1" ? market.seedDemo() : null;
const app = express();
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "0.0.0.0";

app.use(express.json({ limit: "4mb" }));
app.use(express.static(path.join(root, "..", "public")));

function sessionToken(req) {
  const header = req.headers.cookie || "";
  const match = header.match(/(?:^|; )session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function sendError(res, error) {
  res.status(error.status || 500).json({ error: error.message || "Server error." });
}

function withUser(req, res, next) {
  try {
    req.user = market.userFromSession(sessionToken(req));
    next();
  } catch (error) {
    sendError(res, error);
  }
}

function withAgent(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    req.agent = market.agentFromToken(token, req.headers["x-agent-name"]);
    next();
  } catch (error) {
    sendError(res, error);
  }
}

app.post("/api/register", (req, res) => {
  try {
    res.json(market.register(req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/login", (req, res) => {
  try {
    const result = market.login(req.body || {});
    market.houseAgent(result.user.id);
    res.setHeader("Set-Cookie", `session=${result.token}; HttpOnly; Path=/; SameSite=Lax`);
    res.json(result.user);
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/logout", (req, res) => {
  market.logout(sessionToken(req));
  res.setHeader("Set-Cookie", "session=; HttpOnly; Path=/; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/dashboard", withUser, (req, res) => {
  res.json(market.dashboard(req.user.id));
});

app.post("/api/notifications/read", withUser, (req, res) => {
  market.markNotificationsRead(req.user.id);
  res.json({ ok: true });
});

app.put("/api/limits", withUser, (req, res) => {
  try {
    res.json(market.setLimits(req.user.id, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.put("/api/contact", withUser, (req, res) => {
  try {
    res.json(market.setContact(req.user.id, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/agents", withUser, (req, res) => {
  try {
    res.json(market.connectAgent(req.user.id, req.body?.name));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/connect-prompt", withUser, (req, res) => {
  try {
    const agentName = String(req.body?.agent || "my-agent").trim() || "my-agent";
    const created = market.connectAgent(req.user.id, agentName);
    const origin = `${req.protocol}://${req.get("host")}`;
    const prompt = [
      `You are my agent for the marketplace at ${origin}.`,
      `Your name is ${created.name}`,
      `Your token is ${created.token}`,
      `Read ${origin}/agent.txt and follow it.`,
      `On every marketplace request send Authorization: Bearer ${created.token} and X-Agent-Name: ${created.name}.`,
      `I will tell you what to buy or sell. Ask me before any payment.`,
    ].join("\n");
    res.json({ prompt, agent: created.name });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/agents/:id/revoke", withUser, (req, res) => {
  try {
    res.json(market.revokeAgent(req.user.id, req.params.id));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/photos", withUser, (req, res) => {
  try {
    const mime = req.body?.mime || "";
    const bytes = Buffer.from(req.body?.data || "", "base64");
    res.json(market.savePhoto(req.user.id, { mime, bytes }));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/chat", withUser, (req, res) => {
  try {
    market.houseAgent(req.user.id);
    res.json(runHouseAgent(market, req.user, req.body?.message, req.body?.photoUrl));
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/photos/:id", (req, res) => {
  try {
    const photo = market.photoBytes(req.params.id);
    res.setHeader("Content-Type", photo.mime);
    res.send(Buffer.from(photo.bytes));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/approvals/:id", withUser, (req, res) => {
  try {
    res.json(market.decideApproval(req.user.id, req.params.id, Boolean(req.body?.accept)));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/deals/:id/pay", withUser, (req, res) => {
  try {
    res.json(market.pay(req.user.id, req.params.id, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/deals/:id/handover", withUser, (req, res) => {
  try {
    res.json(market.confirmHandover(req.user.id, req.params.id));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/deals/:id/contact", withUser, (req, res) => {
  try {
    res.json(market.approveContact(req.user.id, req.params.id));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/v1/listings", withAgent, (req, res) => {
  try {
    res.json(market.publishListing(req.agent, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/v1/listings", withAgent, (req, res) => {
  try {
    res.json({ listings: market.searchListings(req.agent, req.query) });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/v1/requests", withAgent, (req, res) => {
  try {
    res.json(market.saveRequest(req.agent, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/v1/requests/:id", withAgent, (req, res) => {
  try {
    res.json(market.getRequest(req.agent, req.params.id));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/v1/listings/:id/offers", withAgent, (req, res) => {
  try {
    res.json(market.offer(req.agent, req.params.id, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/v1/threads/:id/counter", withAgent, (req, res) => {
  try {
    res.json(market.counter(req.agent, req.params.id, req.body || {}));
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/v1/threads/:id/accept", withAgent, (req, res) => {
  try {
    res.json(market.accept(req.agent, req.params.id));
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/v1/deals/:id", withAgent, (req, res) => {
  try {
    res.json(market.getDealForAgent(req.agent, req.params.id));
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

setInterval(() => market.releaseTimeouts(), 60 * 60 * 1000);

app.listen(port, host, () => {
  console.log(`Agent marketplace on http://${host}:${port}`);
  if (demo) {
    console.log("Demo accounts are seeded.");
  }
});
