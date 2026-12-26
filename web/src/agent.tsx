import { useEffect, useState } from "preact/hooks";
import { api, type Me } from "./api.ts";
import { ago, country, money, setLang, t, type Lang } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { accept, act, disconnect, go, set, signOut, toast } from "./state.ts";
import { Button, Check, CopyBox, Field, Form, MoneyField, Sheet } from "./ui.tsx";

export function Connect() {
  const [way, setWay] = useState<"claude" | "other">("claude");
  const [prompt, setPrompt] = useState("");
  return (
    <div class="connect">
      <div class="switch" role="tablist">
        {(["claude", "other"] as const).map((w) => <button key={w} role="tab" aria-selected={way === w} onClick={() => setWay(w)}>{w === "claude" ? t("connectClaude") : t("connectOther")}</button>)}
      </div>
      {way === "claude" ? (
        <ol class="how">
          <li>{t("claude1")}</li>
          <li>{t("claude2")}<CopyBox text={`${location.origin}/mcp`} /></li>
          <li>{t("claude3")}<p class="fine">{t("claudeNote")}</p></li>
        </ol>
      ) : prompt ? (
        <div class="how-text"><p>{t("other3")}</p><CopyBox text={prompt} long /><p class="fine">{t("otherNote")}</p></div>
      ) : (
        <Form submit={t("other2")} onSubmit={async (v) => { const r = await api("/agents", { name: v.name }); setPrompt(r.prompt); }}>
          <p>{t("other1")}</p>
          <Field label={t("agentName")} name="name" maxLength={40} autocomplete="off" placeholder="ChatGPT" required />
        </Form>
      )}
    </div>
  );
}

const NEAR = ["AT", "DE", "CH", "LI", "IT"];
const Chip = ({ on, pick, children }: { on: boolean; pick: () => void; children: string }) => <button type="button" class="chip" aria-pressed={on} onClick={pick}>{on && <Icon name="check" size={15} weight={2.5} />}{children}</button>;

export function AgentPage({ me }: { me: Me }) {
  const [sheet, setSheet] = useState<null | "connect" | "password" | "recovery" | "delete" | { drop: string; name: string }>(null);
  const [code, setCode] = useState("");
  const close = () => { setSheet(null); setCode(""); };
  const l = me.limits;
  const setCountries = (countries: string[]) => act("/limits", { countries }, t("saved"));
  useEffect(() => { if (location.hash === "#profile") document.getElementById("profile")?.scrollIntoView(); }, []);
  const used = Math.min(1, l.spentLast30Days / l.maxMonth);
  return (
    <div class="settings">
      <section>
        <h2>{t("agents")}</h2>
        <div class="rows">
          {me.agents.map((a) => (
            <div class="row flat" key={a.id}>
              <span class="pic s"><Icon name="bot" size={22} /></span>
              <span class="row-main"><b>{a.name}</b><small>{a.lastSeenAt ? t("agentSeen", { x: ago(a.lastSeenAt) }) : a.kind === "practice" ? t("practiceBar").split(".")[0] : t("agentNever")}</small></span>
              <Button kind="plain" onClick={() => setSheet({ drop: a.id, name: a.name })}>{t("disconnect")}</Button>
            </div>
          ))}
        </div>
        <Button kind={me.agents.length ? "soft" : "main"} onClick={() => setSheet("connect")}>{t("connectAgent")}</Button>
      </section>

      <section>
        <h2>{t("limits")}</h2>
        <div class="card">
          <div class="meter" aria-hidden="true"><i style={{ width: `${used * 100}%` }} /></div>
          <p class="fine">{t("spent", { x: money(l.spentLast30Days, l.currency), y: money(l.maxMonth, l.currency) })}</p>
          <Check checked={l.autoAccept} onChange={(e: any) => act("/limits", { autoAccept: e.currentTarget.checked }, t("saved"))}>{t("auto")}<small>{t("autoText")}</small></Check>
          <fieldset class="chips">
            <legend>{t("countries")}</legend>
            {NEAR.map((c) => <Chip key={c} on={l.countries.includes(c)} pick={() => setCountries(l.countries.includes(c) ? l.countries.filter((x) => x !== c) : [...l.countries, c])}>{country(c)}</Chip>)}
            {l.countries.filter((c) => !NEAR.includes(c)).map((c) => <Chip key={c} on pick={() => setCountries(l.countries.filter((x) => x !== c))}>{country(c)}</Chip>)}
            <Chip on={!l.countries.length} pick={() => setCountries([])}>{t("everywhere")}</Chip>
          </fieldset>
          <Form key={`${l.maxDeal}-${l.maxMonth}`} submit={t("save")} kind="soft" onSubmit={async (v) => { accept(await api("/limits", { maxDeal: v.maxDeal, maxMonth: v.maxMonth })); toast(t("saved")); }}>
            <div class="two pair"><MoneyField label={t("maxDeal")} name="maxDeal" currency={l.currency} value={l.maxDeal} /><MoneyField label={t("maxMonth")} name="maxMonth" currency={l.currency} value={l.maxMonth} /></div>
          </Form>
        </div>
      </section>

      {!me.user.practice && <Notifications />}

      <section id="profile">
        <h2>{t("profile")}</h2>
        <div class="card">
          <Form submit={t("save")} kind="soft" onSubmit={async (v) => { accept(await api("/profile", v)); toast(t("saved")); }}>
            <Field label={t("name")} name="name" defaultValue={me.user.name} maxLength={60} autocomplete="name" required />
            <div class="two"><Field label={t("phone")} name="phone" type="tel" defaultValue={me.user.phone} maxLength={40} autocomplete="tel" /><Field label={t("address")} name="address" defaultValue={me.user.address} maxLength={200} autocomplete="street-address" /></div>
            <p class="fine">{t("profileNote")}</p>
          </Form>
          <LangSwitch onPick={(x) => act("/profile", { locale: x })} />
        </div>
      </section>

      <section>
        <h2>{t("account")}</h2>
        <div class="rows">
          {!me.user.practice && <>
            {!me.user.hasRecovery && <p class="note"><Icon name="alert" size={18} />{t("recoveryWarn")}</p>}
            <button class="row flat act" onClick={() => setSheet("recovery")}><span class="row-main"><b>{t("makeRecovery")}</b></span><Icon name="next" /></button>
            <button class="row flat act" onClick={() => setSheet("password")}><span class="row-main"><b>{t("changePassword")}</b></span><Icon name="next" /></button>
            <a class="row flat act" href="/api/export" download><span class="row-main"><b>{t("exportData")}</b></span><Icon name="next" /></a>
            <button class="row flat act" onClick={() => setSheet("delete")}><span class="row-main"><b>{t("deleteAccount")}</b></span><Icon name="next" /></button>
          </>}
          <button class="row flat act" onClick={signOut}><span class="row-main"><b>{me.user.practice ? t("practiceEnd") : t("signOut")}</b></span><Icon name="next" /></button>
        </div>
      </section>

      {sheet === "connect" && <Sheet title={t("connectAgent")} onClose={close}><Connect /></Sheet>}
      {sheet === "password" && <Sheet title={t("changePassword")} onClose={close}><Form submit={t("save")} onSubmit={async (v) => { accept(await api("/password", v)); toast(t("saved")); close(); }}><Field label={t("passwordNow")} name="current" type="password" autocomplete="current-password" required /><Field label={t("passwordNew")} name="next" type="password" autocomplete="new-password" minLength={8} hint={t("passwordHint")} required /></Form></Sheet>}
      {sheet === "recovery" && <Sheet title={t("recoveryCode")} onClose={close}>{code ? <><p>{t("recoveryShow")}</p><CopyBox text={code} /></> : <><p>{t("recoveryWarn")}</p><Button onClick={async () => { setCode((await api("/recovery-code", {})).code); }}>{t("makeRecovery")}</Button></>}</Sheet>}
      {sheet === "delete" && <Sheet title={t("deleteAccount")} onClose={close}><Form kind="danger" submit={t("deleteAccount")} onCancel={close} onSubmit={async (v) => { await api("/delete-account", v); disconnect(); set({ me: null }); go("/"); }}><p>{t("deleteSure")}</p><Field label={t("passwordNow")} name="password" type="password" autocomplete="current-password" required /></Form></Sheet>}
      {sheet && typeof sheet === "object" && <Sheet title={t("disconnect")} onClose={close}><p>{t("disconnectSure", { name: sheet.name })}</p><div class="actions"><Button kind="danger" onClick={() => act(`/agents/${sheet.drop}/disconnect`).then(close)}>{t("disconnect")}</Button><Button kind="soft" onClick={close}>{t("cancel")}</Button></div></Sheet>}
    </div>
  );
}

export function LangSwitch({ onPick }: { onPick?: (l: Lang) => void }) {
  const now = document.documentElement.lang;
  return (
    <div class="lang" role="group" aria-label={t("language")}>
      {(["de", "en"] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={now === l} onClick={() => { setLang(l); onPick ? onPick(l) : set({}); }}>{l === "de" ? "Deutsch" : "English"}</button>)}
    </div>
  );
}

function Notifications() {
  const can = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const ios = /iphone|ipad/i.test(navigator.userAgent) && !(navigator as any).standalone;
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { if (can) void navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setOn(Boolean(s)), () => setOn(false)); }, []);
  const enable = async () => {
    try {
      if ((await Notification.requestPermission()) !== "granted") return;
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: (await api("/push-key")).key });
      await api("/push", { endpoint: sub.endpoint });
      setOn(true);
    } catch (e) { toast((e as Error).message || t("errGeneric"), undefined, true); }
  };
  const disable = async () => {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (sub) { await api("/push/off", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    setOn(false);
  };
  return (
    <section>
      <h2>{t("notify")}</h2>
      <div class="card">
        {!can ? <p>{ios ? t("notifyIos") : t("notifyDenied")}</p> : Notification.permission === "denied" ? <p>{t("notifyDenied")}</p>
          : on ? <div class="split"><p>{t("notifyActive")}</p><Button kind="soft" onClick={disable}>{t("notifyOff")}</Button></div>
            : <div class="split"><p>{t("notifyText")}</p><Button kind="soft" onClick={enable}>{t("notifyOn")}</Button></div>}
      </div>
    </section>
  );
}
