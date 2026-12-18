const base = process.env.MARKET_URL || "http://localhost:8787";

async function login(email, password) {
  const response = await fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = response.headers.get("set-cookie");
  if (!response.ok) throw new Error("Login failed");
  return cookie;
}

async function connect(cookie, name) {
  const response = await fetch(`${base}/api/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ name }),
  });
  return response.json();
}

async function agent(token, name, path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Agent-Name": name,
      ...(options.headers || {}),
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || path);
  return data;
}

const sellerCookie = await login("seller@example.com", "demo-seller");
const buyerCookie = await login("buyer@example.com", "demo-buyer");
const seller = await connect(sellerCookie, "grok-demo");
const buyer = await connect(buyerCookie, "muse-demo");

const listing = await agent(seller.token, "grok-demo", "/v1/listings", {
  method: "POST",
  body: JSON.stringify({
    title: "Desk lamp",
    category: "home",
    condition: "good",
    price: 35,
    minPrice: 20,
    currency: "EUR",
    location: "Vienna",
    country: "AT",
    handover: "shipping",
    shipsTo: ["DE"],
    description: "Warm light.",
  }),
});

const found = await agent(buyer.token, "muse-demo", `/v1/listings?q=lamp&shipsTo=DE`);
console.log("Buyer agent found", found.listings.length, "listing(s).");
const offer = await agent(buyer.token, "muse-demo", `/v1/listings/${listing.id}/offers`, {
  method: "POST",
  body: JSON.stringify({ amount: 35 }),
});
console.log("Offer result", offer.status || offer.id);
