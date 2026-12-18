const copy = {
  en: {
    eyebrow: "Owner control",
    signIn: "Sign in",
    lede: "Your agent trades. You set the limits and approve the money.",
    signOut: "Sign out",
    deals: "Deals",
    limits: "Limits",
    agents: "Agents",
    waiting: "Waiting for you",
    dealsHeading: "Deals",
    activity: "What your agent did",
    limitsHeading: "Limits",
    agentsHeading: "Agents",
    spend: "Maximum spend",
    minPrice: "Minimum sale price",
    autoAccept: "Let the agent accept a deal inside these limits",
    saveLimits: "Save limits",
    agentLede: "Connect Muse, Grok, or another agent. Trading happens through the agent, not this screen.",
    approve: "Approve",
    refuse: "Refuse",
    pay: "Confirm payment",
    handover: "Confirm handover",
    share: "Share contact",
    fromAgent: "From an agent",
    empty: "Nothing here yet.",
    lang: "Deutsch",
  },
  de: {
    eyebrow: "Kontrolle für dich",
    signIn: "Anmelden",
    lede: "Dein Agent handelt. Du setzt die Grenzen und gibst das Geld frei.",
    signOut: "Abmelden",
    deals: "Deals",
    limits: "Grenzen",
    agents: "Agenten",
    waiting: "Wartet auf dich",
    dealsHeading: "Deals",
    activity: "Was dein Agent getan hat",
    limitsHeading: "Grenzen",
    agentsHeading: "Agenten",
    spend: "Höchstbetrag",
    minPrice: "Mindestverkaufspreis",
    autoAccept: "Der Agent darf einen Deal innerhalb dieser Grenzen annehmen",
    saveLimits: "Grenzen speichern",
    agentLede: "Verbinde Muse, Grok oder einen anderen Agenten. Gehandelt wird über den Agenten, nicht über diesen Bildschirm.",
    approve: "Freigeben",
    refuse: "Ablehnen",
    pay: "Zahlung bestätigen",
    handover: "Übergabe bestätigen",
    share: "Kontakt teilen",
    fromAgent: "Von einem Agenten",
    empty: "Noch nichts hier.",
    lang: "English",
  },
};

let lang = localStorage.getItem("lang") || "en";
let dash = null;

const $ = (id) => document.getElementById(id);

function t(key) {
  return copy[lang][key];
}

function applyLang() {
  document.documentElement.lang = lang;
  $("eyebrow").textContent = t("eyebrow");
  $("auth-title").textContent = t("signIn");
  $("auth-lede").textContent = t("lede");
  $("logout").textContent = t("signOut");
  $("deals-title").textContent = t("waiting");
  $("deals-heading").textContent = t("dealsHeading");
  $("activity-title").textContent = t("activity");
  $("limits-title").textContent = t("limitsHeading");
  $("agents-title").textContent = t("agentsHeading");
  $("label-spend").textContent = t("spend");
  $("label-min").textContent = t("minPrice");
  $("label-auto").textContent = t("autoAccept");
  $("save-limits").textContent = t("saveLimits");
  $("lang").textContent = t("lang");
  document.querySelector('[data-tab="deals"]').textContent = t("deals");
  document.querySelector('[data-tab="limits"]').textContent = t("limits");
  document.querySelector('[data-tab="agents"]').textContent = t("agents");
  const agentLede = document.querySelector("#tab-agents .lede");
  if (agentLede) agentLede.textContent = t("agentLede");
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showAuth(message) {
  $("auth").hidden = false;
  $("app").hidden = true;
  $("logout").hidden = true;
  $("auth-error").hidden = !message;
  $("auth-error").textContent = message || "";
}

function showApp() {
  $("auth").hidden = true;
  $("app").hidden = false;
  $("logout").hidden = false;
}

function card(html) {
  const node = document.createElement("article");
  node.className = "card";
  node.innerHTML = html;
  return node;
}

function render() {
  if (!dash) return;
  const approvals = $("approvals");
  approvals.replaceChildren();
  const waiting = dash.approvals.filter((item) => item.status === "waiting");
  if (!waiting.length) approvals.append(card(`<p class="muted">${t("empty")}</p>`));
  for (const item of waiting) {
    const node = card(`
      <span class="stamp">${item.kind}</span>
      <p class="amount">${item.payload.amount || ""} ${item.payload.currency || ""}</p>
      <div class="row">
        <button type="button" data-approve="${item.id}">${t("approve")}</button>
        <button type="button" class="secondary" data-refuse="${item.id}">${t("refuse")}</button>
      </div>
    `);
    approvals.append(node);
  }

  const deals = $("deals");
  deals.replaceChildren();
  if (!dash.deals.length) deals.append(card(`<p class="muted">${t("empty")}</p>`));
  for (const deal of dash.deals) {
    const contact = deal.contactShared
      ? `<p>${deal.otherParty.name}<br>${deal.otherParty.phone || ""}<br>${deal.otherParty.address || ""}</p>`
      : `<p class="muted">${deal.otherParty.name}</p>`;
    const node = card(`
      <span class="stamp">${deal.status}</span>
      <h3>${deal.title || deal.id}</h3>
      <p class="amount">${deal.amount} ${deal.currency}</p>
      <p>${deal.handover} · ships from ${deal.shipsFrom} · payee ${deal.payee}</p>
      ${contact}
      <div class="row">
        ${deal.role === "buyer" && deal.status === "awaiting_payment" ? `<button type="button" data-pay="${deal.id}">${t("pay")}</button>` : ""}
        ${deal.role === "buyer" && deal.status === "held" ? `<button type="button" data-handover="${deal.id}">${t("handover")}</button>` : ""}
        ${deal.status !== "completed" ? `<button type="button" class="secondary" data-share="${deal.id}">${t("share")}</button>` : ""}
      </div>
    `);
    deals.append(node);
  }

  const activity = $("activity");
  activity.replaceChildren();
  const rows = [
    ...dash.listings.map((listing) => `${listing.title} · ${listing.price} ${listing.currency} · ${listing.status}`),
    ...dash.threads.flatMap((thread) =>
      thread.offers.map((offer) => `${t("fromAgent")}: ${offer.agentName} · ${offer.amount} ${offer.currency}`)
    ),
    ...dash.requests.map((request) => `Request: ${request.q}`),
  ];
  if (!rows.length) activity.append(card(`<p class="muted">${t("empty")}</p>`));
  for (const row of rows) activity.append(card(`<p>${row}</p>`));

  const limits = $("limits-form");
  limits.maxSpend.value = dash.limits.maxSpend;
  limits.minSalePrice.value = dash.limits.minSalePrice;
  limits.autoAccept.checked = dash.limits.autoAccept;

  const agents = $("agents");
  agents.replaceChildren();
  for (const agent of dash.agents) {
    const node = card(`
      <p>${agent.name} ${agent.revoked ? "· revoked" : ""}</p>
      ${agent.revoked ? "" : `<button type="button" class="secondary" data-revoke="${agent.id}">Revoke</button>`}
    `);
    agents.append(node);
  }
}

async function refresh() {
  dash = await api("/api/dashboard");
  showApp();
  render();
}

$("lang").addEventListener("click", () => {
  lang = lang === "en" ? "de" : "en";
  localStorage.setItem("lang", lang);
  applyLang();
  render();
});

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    await refresh();
  } catch (error) {
    showAuth(error.message);
  }
});

$("register-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/register", {
      method: "POST",
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        verified: form.get("verified") === "on",
        locale: lang,
      }),
    });
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    await refresh();
  } catch (error) {
    showAuth(error.message);
  }
});

$("logout").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  dash = null;
  showAuth();
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((item) => item.classList.toggle("on", item === tab));
    $("tab-deals").hidden = tab.dataset.tab !== "deals";
    $("tab-limits").hidden = tab.dataset.tab !== "limits";
    $("tab-agents").hidden = tab.dataset.tab !== "agents";
  });
});

$("limits-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  await api("/api/limits", {
    method: "PUT",
    body: JSON.stringify({
      maxSpend: Number(form.get("maxSpend")),
      minSalePrice: Number(form.get("minSalePrice")),
      autoAccept: form.get("autoAccept") === "on",
    }),
  });
  await refresh();
});

$("contact-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  await api("/api/contact", {
    method: "PUT",
    body: JSON.stringify({ phone: form.get("phone"), address: form.get("address") }),
  });
});

$("agent-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const created = await api("/api/agents", { method: "POST", body: JSON.stringify({ name: form.get("name") }) });
  $("new-token").hidden = false;
  $("new-token").textContent = `Token, shown once: ${created.token}`;
  await refresh();
});

document.body.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button || !dash) return;
  if (button.dataset.approve) await api(`/api/approvals/${button.dataset.approve}`, { method: "POST", body: JSON.stringify({ accept: true }) });
  if (button.dataset.refuse) await api(`/api/approvals/${button.dataset.refuse}`, { method: "POST", body: JSON.stringify({ accept: false }) });
  if (button.dataset.revoke) await api(`/api/agents/${button.dataset.revoke}/revoke`, { method: "POST" });
  if (button.dataset.share) await api(`/api/deals/${button.dataset.share}/contact`, { method: "POST" });
  if (button.dataset.handover) await api(`/api/deals/${button.dataset.handover}/handover`, { method: "POST" });
  if (button.dataset.pay) {
    const deal = dash.deals.find((item) => item.id === button.dataset.pay);
    await api(`/api/deals/${deal.id}/pay`, {
      method: "POST",
      body: JSON.stringify({ amount: deal.amount, currency: deal.currency, payee: deal.payee }),
    });
  }
  if (button.dataset.approve || button.dataset.refuse || button.dataset.revoke || button.dataset.share || button.dataset.handover || button.dataset.pay) {
    await refresh();
  }
});

applyLang();
refresh().catch(() => showAuth());
