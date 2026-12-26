// Only for notifications. The app itself always loads fresh from the network.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let title = "Feilsch", body = "", url = "/";
    try {
      const me = await (await fetch("/api/me", { credentials: "include" })).json();
      const de = me.user.locale === "de";
      const money = (n, c) => new Intl.NumberFormat(de ? "de-AT" : "en-IE", { style: "currency", currency: c, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
      const ask = me.approvals[me.approvals.length - 1];
      const news = me.events.find((e) => !e.seen && e.data.title);
      if (ask) { title = de ? `${money(ask.amount, ask.currency)}: passt das?` : `${money(ask.amount, ask.currency)}: yes or no?`; body = ask.title; }
      else if (news) { title = de ? "Neues bei deinem Deal" : "News on your deal"; body = news.data.title; if (news.data.dealId) url = `/deals/${news.data.dealId}`; }
    } catch { body = "Open the app to see what is new."; }
    await self.registration.showNotification(title, { body, icon: "/icon-192.png", badge: "/icon-192.png", tag: "feilsch", data: { url } });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = event.notification.data?.url || "/";
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open[0]) { await open[0].focus(); return open[0].navigate(url); }
    return self.clients.openWindow(url);
  })());
});
