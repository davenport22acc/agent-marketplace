import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMarket } from "./market.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const market = createMarket(path.join(root, "..", "data", "db.json"));
const demo = market.seedDemo();
const app = express();
const port = Number(process.env.PORT || 8787);

app.use(express.json({ limit: "1mb" }));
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

app.post("/api/agents/:id/revoke", withUser, (req, res) => {
  try {
    res.json(market.revokeAgent(req.user.id, req.params.id));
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

app.listen(port, () => {
  console.log(`Agent marketplace on http://localhost:${port}`);
  if (demo) {
    console.log("Demo seller agent grok-demo and buyer agent muse-demo are ready.");
    console.log(`Seller token: ${demo.sellerAgent.token}`);
    console.log(`Buyer token: ${demo.buyerAgent.token}`);
  }
});
