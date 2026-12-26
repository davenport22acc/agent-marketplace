import { useEffect, useRef, useState } from "preact/hooks";
import { api, type Listing } from "./api.ts";
import { LangSwitch } from "./agent.tsx";
import { money, t, lang } from "./i18n.ts";
import { Rope, RopeLegend, type RopeMove } from "./Rope.tsx";
import { refresh, startPractice } from "./state.ts";
import { Button, Check, Field, Form, Pic, Sheet } from "./ui.tsx";

const SCRIPT: { by: "you" | "them"; amount: number; kind: string; en: string; de: string }[] = [
  { by: "you", amount: 320, kind: "offer", en: "I can pick it up on Saturday. Would 320 work?", de: "Ich könnte am Samstag abholen. Passen 320?" },
  { by: "them", amount: 400, kind: "counter", en: "The fabric is almost new. 400.", de: "Der Stoff ist fast neu. 400." },
  { by: "you", amount: 350, kind: "counter", en: "There is a mark on the back. 350.", de: "Hinten ist eine Macke. 350." },
  { by: "them", amount: 378, kind: "counter", en: "Fair point. 378.", de: "Stimmt schon. 378." },
  { by: "you", amount: 360, kind: "counter", en: "Similar ones go for about 360.", de: "Ähnliche gehen für etwa 360 weg." },
  { by: "them", amount: 368, kind: "counter", en: "368 and it is yours.", de: "368 und es gehört dir." },
];

/** An example negotiation that plays once when it comes into view. */
function Demo() {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [n, setN] = useState(still ? SCRIPT.length : 1);
  const [yes, setYes] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { threshold: 0.4 });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || n >= SCRIPT.length) return;
    const timer = setTimeout(() => setN(n + 1), n === 1 ? 1500 : 2100);
    return () => clearTimeout(timer);
  }, [seen, n]);
  const line = SCRIPT[n - 1];
  const moves: RopeMove[] = SCRIPT.slice(0, n);
  const done = n === SCRIPT.length;
  const name = "Mara";
  return (
    <div class="demo" ref={ref}>
      <header><img src="/practice/chair.jpg" width="960" height="720" alt="" /><div><b>{lang === "de" ? "Samtsessel in Orange" : "Velvet lounge chair, orange"}</b><small>{t("asking")} {money(420)}</small></div></header>
      <Rope moves={moves} asking={420} role="buyer" currency="EUR" them={name} agreed={yes} />
      <RopeLegend them={name} seller={false} />
      <p class={`demo-line ${line.by}`} key={n}><b>{line.by === "you" ? (lang === "de" ? "Dein Agent" : "Your agent") : (lang === "de" ? "Maras Agent" : "Mara's agent")}</b>{line[lang]}</p>
      <div class={`demo-ask ${done ? "in" : ""}`}>
        {!done ? <p class="fine">{t("stillTalking")}</p> : yes ? <p class="met">{t("s_agreed", { x: money(368) })}</p> : <button class="btn main" onClick={() => setYes(true)}><span>{t("yesBuy", { x: money(368) })}</span></button>}
      </div>
    </div>
  );
}

export function Welcome({ onAuth }: { onAuth: (mode: AuthMode) => void }) {
  const [recent, setRecent] = useState<Listing[]>([]);
  useEffect(() => { api<{ listings: Listing[] }>("/recent").then((r) => setRecent(r.listings), () => {}); }, []);
  return (
    <div class="welcome">
      <section class="hero">
        <div class="hero-text">
          <h1 tabIndex={-1}>{t("heroTitle")}</h1>
          <p class="lede">{t("heroText")}</p>
          <div class="actions"><Button onClick={startPractice}>{t("tryIt")}</Button><Button kind="soft" onClick={() => onAuth("up")}>{t("signUp")}</Button></div>
          <p class="fine">{t("tryNote")}</p>
        </div>
        <Demo />
      </section>
      <section class="explain">
        <h2>{t("how")}</h2>
        <ol>
          {([["how1", "how1t"], ["how2", "how2t"], ["how3", "how3t"]] as const).map(([a, b]) => <li key={a}><h3>{t(a)}</h3><p>{t(b)}</p></li>)}
        </ol>
      </section>
      <section class="explain cannot">
        <h2>{t("safe")}</h2>
        <ul>{(["safe1", "safe2", "safe3", "safe4"] as const).map((k) => { const [head, ...rest] = t(k).split(/(?<=\.) /); return <li key={k}><b>{head}</b> {rest.join(" ")}</li>; })}</ul>
      </section>
      {recent.length > 0 && (
        <section class="explain">
          <h2>{t("recent")}</h2>
          <div class="grid">{recent.map((l) => <a key={l.id} class="tile" href={`/l/${l.id}`}><span class="hero-pic">{l.photos[0] ? <img src={l.photos[0]} alt="" loading="lazy" /> : <Pic category={l.category} size="l" />}</span><b>{l.title}</b><small>{money(l.price, l.currency)} · {l.location}</small></a>)}</div>
        </section>
      )}
      <footer class="foot"><p>{t("footTest")} <a href="/practice/CREDITS.txt" data-out>{t("credits")}</a></p><p><a href="/agent.txt" data-out>{t("forAgents")}</a><a href="/openapi.json" data-out>{t("forDevs")}</a></p><LangSwitch /></footer>
    </div>
  );
}

export type AuthMode = "in" | "up" | "lost";
export function AuthForm({ mode, setMode, onDone }: { mode: AuthMode; setMode: (m: AuthMode) => void; onDone?: () => void }) {
  const [adult, setAdult] = useState(false);
  const finish = async () => { await refresh(); onDone?.(); };
  return (
    <div class="auth" key={mode}>
      {mode === "up" && (
        <Form submit={t("signUp")} onSubmit={async (v) => { await api("/register", { ...v, confirmed: adult, locale: lang }); await finish(); }}>
          <Field label={t("name")} name="name" autocomplete="name" maxLength={60} required />
          <Field label={t("email")} name="email" type="email" autocomplete="username" required />
          <Field label={t("password")} name="password" type="password" autocomplete="new-password" minLength={8} hint={t("passwordHint")} required />
          <Check checked={adult} onChange={(e: any) => setAdult(e.currentTarget.checked)} required>{t("adult")}</Check>
        </Form>
      )}
      {mode === "in" && (
        <Form submit={t("signIn")} onSubmit={async (v) => { await api("/login", v); await finish(); }}>
          <Field label={t("email")} name="email" type="email" autocomplete="username" required />
          <Field label={t("password")} name="password" type="password" autocomplete="current-password" required />
        </Form>
      )}
      {mode === "lost" && (
        <Form submit={t("recover")} onSubmit={async (v) => { await api("/recover", v); await finish(); }}>
          <p>{t("recoverText")}</p>
          <Field label={t("email")} name="email" type="email" autocomplete="username" required />
          <Field label={t("recoveryCode")} name="code" autocomplete="off" autocapitalize="characters" spellcheck={false} required />
          <Field label={t("passwordNew")} name="password" type="password" autocomplete="new-password" minLength={8} hint={t("passwordHint")} required />
        </Form>
      )}
      <p class="alt">
        {mode !== "in" && <button class="text" onClick={() => setMode("in")}>{t("haveAccount")}</button>}
        {mode !== "up" && <button class="text" onClick={() => setMode("up")}>{t("noAccount")}</button>}
        {mode === "in" && <button class="text" onClick={() => setMode("lost")}>{t("forgot")}</button>}
      </p>
    </div>
  );
}
export function AuthSheet({ start, onClose }: { start: AuthMode; onClose: () => void }) {
  const [mode, setMode] = useState(start);
  return <Sheet title={mode === "up" ? t("signUp") : mode === "in" ? t("signIn") : t("forgot")} onClose={onClose}><AuthForm mode={mode} setMode={setMode} onDone={onClose} /></Sheet>;
}
