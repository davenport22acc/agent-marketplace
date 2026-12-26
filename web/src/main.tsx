import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./style.css";
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Deal, Me, News } from "./api.ts";
import { AgentPage, Connect } from "./agent.tsx";
import { Consent } from "./consent.tsx";
import { DealPage, Deals, dealLine, dealTodo } from "./deals.tsx";
import { ago, has, money, t } from "./i18n.ts";
import { Icon, type IconName } from "./icons.tsx";
import { Items, PublicItem } from "./items.tsx";
import { Ask, Negotiation, ThreadRow, useMore } from "./negotiations.tsx";
import { api } from "./api.ts";
import { connect, go, refresh, signOut, useApp } from "./state.ts";
import { Button, Mark, Pic, Sheet, Toast } from "./ui.tsx";
import { AuthSheet, Welcome, type AuthMode } from "./welcome.tsx";

const TABS: [string, "now" | "deals" | "items" | "agent", IconName][] = [["/", "now", "now"], ["/deals", "deals", "handshake"], ["/items", "items", "tag"], ["/agent", "agent", "bot"]];

function App() {
  const { me, ready, path, online, failed } = useApp();
  const [auth, setAuth] = useState<AuthMode | null>(null);
  useEffect(() => { void refresh(); }, []);
  useEffect(() => { if (me) connect(); }, [me?.user.id]);
  const waiting = me ? me.approvals.length + me.deals.filter((d) => dealTodo(d) && d.status !== "completed").length : 0;
  const [leaving, setLeaving] = useState(false);
  const tab = TABS.find(([href]) => href === path);
  const about = me && (me.threads.find((x) => path === `/n/${x.id}`) ?? me.deals.find((d) => path === `/deals/${d.id}`))?.title;
  useEffect(() => { if (!path.startsWith("/l/")) document.title = `${waiting ? `(${waiting}) ` : ""}${about ?? (me && tab ? t(tab[1]) : "")}${about || (me && tab) ? " · " : ""}Feilsch`; }, [waiting, path, about, me?.user.locale]);
  // Screen readers and keyboards continue at the new page's heading.
  const shown = useRef(path);
  useEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [path]);

  if (path === "/oauth/authorize") return ready ? <Consent me={me} /> : null;
  const item = path.match(/^\/l\/(\w+)$/);
  if (failed) return <main class="consent"><h1>{t("failedLoad")}</h1><Button onClick={refresh}>{t("retry")}</Button></main>;
  if (!ready && !item) return <Shell />;

  if (!me) {
    return (
      <>
        <header class="top out"><a class="brand" href="/"><Mark /><b>Feilsch</b></a><Button kind="plain" onClick={() => setAuth("in")}>{t("signIn")}</Button></header>
        <main class="wide-main">{item ? <PublicItem id={item[1]} me={null} /> : <Welcome onAuth={setAuth} />}</main>
        {auth && <AuthSheet start={auth} onClose={() => setAuth(null)} />}
        <Toast />
      </>
    );
  }

  const sub = path.match(/^\/(n|deals)\/(\w+)$/);
  const parent = sub?.[1] === "deals" ? "/deals" : "/";
  const current = sub ? parent : path;
  const known = TABS.some(([href]) => href === path) || item;
  const found = sub && (sub[1] === "n" ? me.threads.some((x) => x.id === sub[2]) : me.deals.some((d) => d.id === sub[2]));
  return (
    <div class="app">
      <nav class="nav" aria-label="Feilsch">
        <a class="brand" href="/"><Mark /><b>Feilsch</b></a>
        {TABS.map(([href, key, icon]) => (
          <a key={key} class="tab" href={href} aria-current={current === href ? "page" : undefined}>
            <span class="tab-icon"><Icon name={icon} size={24} />{key === "now" && waiting > 0 && <em aria-label={`${waiting}`}>{waiting}</em>}</span><span>{t(key)}</span>
          </a>
        ))}
      </nav>
      <div class="page">
        {me.user.practice && <p class="practice"><span>{t("practiceBar")}</span><button class="text" onClick={() => setLeaving(true)}>{t("practiceEnd")}</button></p>}
        {!online && <p class="practice off">{t("offline")}</p>}
        <main key={path}>
          {(sub || item) && <button class="back" onClick={() => (history.length > 1 ? history.back() : go(parent))}><Icon name="back" />{t("back")}</button>}
          {!sub && !item && known && <h1 class="title" tabIndex={-1}>{t(TABS.find(([h]) => h === path)![1])}</h1>}
          {path === "/" && <Now me={me} />}
          {path === "/deals" && <Deals me={me} />}
          {path === "/items" && <Items me={me} />}
          {path === "/agent" && <AgentPage me={me} />}
          {found && sub[1] === "n" && <Negotiation me={me} id={sub[2]} />}
          {found && sub[1] === "deals" && <DealPage me={me} id={sub[2]} />}
          {item && <PublicItem id={item[1]} me={me} />}
          {!known && !found && <><p class="empty">{t("notFound")}</p><a class="btn soft" href="/"><span>{t("home")}</span></a></>}
        </main>
      </div>
      {leaving && <Sheet title={t("practiceEnd")} onClose={() => setLeaving(false)}><p>{t("practiceSure")}</p><div class="actions"><Button onClick={async () => { setLeaving(false); await signOut(); }}>{t("practiceEnd")}</Button><Button kind="soft" onClick={() => setLeaving(false)}>{t("stay")}</Button></div></Sheet>}
      <Toast />
    </div>
  );
}

function Shell() {
  return <div class="shell" aria-label={t("loading")}><Mark size={44} /></div>;
}

function Now({ me }: { me: Me }) {
  const todo = me.deals.filter((d) => dealTodo(d));
  const urgent = todo.filter((d) => d.status !== "completed"), later = todo.filter((d) => d.status === "completed");
  const asked = new Set(me.approvals.map((a) => a.threadId));
  const running = me.threads.filter((x) => x.status === "open" && !asked.has(x.id));
  // One line per item: its latest news. The full story is on the negotiation page.
  const events = [...me.events].sort((a, b) => b.at.localeCompare(a.at));
  const latest = events.filter((e, i) => !e.data.listingId || events.findIndex((x) => x.data.listingId === e.data.listingId) === i);
  const [news, more, showMore] = useMore(latest, 8);
  const [seenUntil] = useState(() => me.events.find((e) => e.seen)?.seq ?? 0);
  useEffect(() => { if (me.events.some((e) => !e.seen)) void api("/seen", {}).catch(() => {}); }, [me.events[0]?.seq]);
  // Stays until the person leaves the page: the access text is shown only once and must not vanish.
  const [empty] = useState(!me.agents.length && !me.threads.length && !me.listings.length);
  if (empty) {
    return (
      <section class="start">
        <h2>{t("noAgentTitle")}</h2>
        <p>{t("noAgentText")}</p>
        <div class="card"><Connect /></div>
        <h2>{t("sayTitle")}</h2>
        <ul class="says"><li>{t("say1")}</li><li>{t("say2")}</li><li>{t("say3")}</li></ul>
      </section>
    );
  }
  return (
    <div class="now">
      <div>
        {(me.approvals.length > 0 || urgent.length > 0) ? (
          <section>
            <h2>{me.approvals.length ? t("needsYou") : t("todo")}</h2>
            <div class="stack">
              {me.approvals.map((a) => <Ask key={a.id} a={a} thread={me.threads.find((x) => x.id === a.threadId)} />)}
              {urgent.length > 0 && <div class="rows">{urgent.map((d) => <TodoRow key={d.id} d={d} />)}</div>}
            </div>
          </section>
        ) : <p class="empty calm">{t("nothingNeeded")}</p>}
        {me.threads.length === 0 && me.listings.length === 0 && <section><h2>{t("sayTitle")}</h2><ul class="says"><li>{t("say1")}</li><li>{t("say2")}</li></ul></section>}
      </div>
      <div>
        <section>
          <h2>{t("running")}</h2>
          {running.length ? <div class="rows">{running.map((x) => <ThreadRow key={x.id} x={x} />)}</div> : <p class="empty">{t("nothingRunning")}</p>}
        </section>
        {later.length > 0 && <section><h2>{t("toRate")}</h2><div class="rows">{later.map((d) => <TodoRow key={d.id} d={d} />)}</div></section>}
        {news.length > 0 && (
          <section>
            <h2>{t("history")}</h2>
            <ul class="news">{news.map((e) => <NewsLine key={e.seq} e={e} fresh={e.seq > seenUntil} />)}</ul>
            {more && <button class="text" onClick={showMore}>{t("more")}</button>}
          </section>
        )}
      </div>
    </div>
  );
}

function TodoRow({ d }: { d: Deal }) {
  return (
    <a class="row" href={`/deals/${d.id}`}>
      <Pic src={d.photo} category={d.category} />
      <span class="row-main"><b>{d.title}</b><small>{d.status === "completed" ? t("d_completed") : dealLine(d)}</small></span>
      <span class="row-cta">{dealTodo(d)}</span>
    </a>
  );
}

function NewsLine({ e, fresh }: { e: News; fresh: boolean }) {
  const key = `e_${e.kind}`;
  if (!has(key)) return null;
  const d = e.data;
  const href = d.dealId ? `/deals/${d.dealId}` : d.threadId ? `/n/${d.threadId}` : e.kind === "search_match" ? `/l/${d.listingId}` : null;
  const body = <><span>{t(key, { title: d.title, x: d.amount !== undefined ? money(d.amount, d.currency) : "" })}</span><time dateTime={e.at}>{ago(e.at)}</time></>;
  return <li class={fresh ? "fresh" : ""}>{href ? <a href={href}>{body}</a> : <div>{body}</div>}</li>;
}

render(<App />, document.getElementById("app")!);
