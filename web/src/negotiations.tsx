import { useState } from "preact/hooks";
import { api, type Approval, type Me, type Thread } from "./api.ts";
import { ago, has, left, money, t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { Rope, RopeLegend } from "./Rope.tsx";
import { accept, act, toast } from "./state.ts";
import { Thing } from "./thing.tsx";
import { Button, Form, MoneyField, Pic, Sheet } from "./ui.tsx";

export function threadStatus(x: Thread) {
  const name = x.with.name;
  if (x.status === "open") return x.currentOffer === null ? t("chat") : x.yourTurn ? t("s_open_you") : t("s_open_them", { name });
  if (x.status === "agreed") return t("s_agreed", { x: money(x.currentOffer!, x.currency) });
  return t(`s_${x.status}` as "s_declined");
}

export function ThreadRow({ x }: { x: Thread }) {
  return (
    <a class="row neg" href={`/n/${x.id}`}>
      <Pic src={x.photo} category={x.category} />
      <b class="row-title">{x.title}</b><small class="row-status">{x.role === "buyer" ? t("buying") : t("selling")} · {threadStatus(x)}</small>
      {x.currentOffer !== null && <span class="row-rope"><Rope small moves={x.moves} asking={x.askingPrice} role={x.role} currency={x.currency} them={x.with.name} agreed={x.status === "agreed"} ended={!["open", "agreed"].includes(x.status)} /></span>}
      {x.currentOffer !== null && <span class="row-num">{money(x.currentOffer, x.currency)}</span>}
    </a>
  );
}

/** The question the owner has to answer. Everything needed for the decision is on the card. */
export function Ask({ a, thread, bare }: { a: Approval; thread?: Thread; bare?: boolean }) {
  const [other, setOther] = useState(false);
  const buying = a.role === "buyer";
  const question = a.kind === "accept" ? (buying ? t("askBuy", { name: a.with }) : t("askSell")) : a.kind === "offer" ? t("askOffer") : t("askCounter");
  const yes = a.kind === "accept" ? (buying ? "yesBuy" : "yesSell") : "yesOffer";
  const reasons = a.reasons.filter((r) => r !== "accept_needs_ok");
  const mine = thread?.moves.filter((m) => m.by === "you" && m.amount !== null).at(-1)?.amount ?? (buying ? a.amount * 0.9 : a.askingPrice);
  const middle = Math.round((mine + a.amount) / 2);
  return (
    <article class="ask">
      {!bare && <Thing title={a.title} category={a.category} item={a.item} name={buying || thread ? a.with : ""} reputation={a.reputation} />}
      {thread && thread.moves.some((m) => m.amount !== null) && <Rope moves={thread.moves} asking={thread.askingPrice} role={thread.role} currency={thread.currency} them={thread.with.name} floor={thread.minPrice} />}
      {thread && <RopeLegend them={thread.with.name} seller={!buying} />}
      <h2 class="question">{question}</h2>
      <p class="ask-price"><strong>{money(a.amount, a.currency)}</strong><span>{t("asks", { x: money(a.askingPrice, a.currency) })}{a.minPrice !== undefined && <><br />{t("yourMin", { x: money(a.minPrice, a.currency) })}</>}</span></p>
      {reasons.length > 0 && <ul class="reasons">{reasons.map((r) => <li key={r}><Icon name="alert" size={16} />{has(`r_${r}`) && t(`r_${r}` as "r_below_floor")}</li>)}</ul>}
      <div class="actions two-up">
        <Button onClick={() => act(`/approvals/${a.id}/yes`)}>{t(yes, { x: money(a.amount, a.currency) })}</Button>
        <Button kind="soft" onClick={() => setOther(true)}>{t("no")}</Button>
      </div>
      <p class="fine">{buying && a.kind === "accept" && `${t("payNext")} `}{sentence(t("timeLeft", { x: left(a.expiresAt!) }))}</p>
      {thread && !bare && <a class="text more" href={`/n/${thread.id}`}>{t("chat")}</a>}
      {other && (
        <Sheet title={t("otherTitle")} onClose={() => setOther(false)}>
          <Form submit={t("otherSend")} onSubmit={async (v) => { accept(await api(`/approvals/${a.id}/change`, { amount: v.amount })); setOther(false); toast(t("otherSent", { x: money(Number(v.amount.replace(",", ".")), a.currency) })); }}>
            {a.with && <p>{t("otherText", { name: a.with })}</p>}
            <MoneyField label={t("otherField")} name="amount" currency={a.currency} value={middle} />
          </Form>
          <button class="text danger" onClick={async () => { if (await act(`/approvals/${a.id}/no`, {}, t("ended"))) setOther(false); }}>{t("endTalks")}</button>
        </Sheet>
      )}
    </article>
  );
}
const sentence = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}.`;

export function Negotiation({ me, id }: { me: Me; id: string }) {
  const x = me.threads.find((n) => n.id === id);
  if (!x) return null;
  const ask = me.approvals.find((a) => a.threadId === id);
  const deal = me.deals.find((d) => d.threadId === id);
  const agreed = x.status === "agreed";
  return (
    <div class="detail">
      <div>
        <Thing big title={x.title} category={x.category} item={x.item} name={x.with.name} reputation={x.with} />
        {ask ? <Ask a={ask} thread={x} bare /> : x.currentOffer !== null && (
          <section class="card chart">
            <h2>{threadStatus(x)}</h2>
            <Rope moves={x.moves} asking={x.askingPrice} role={x.role} currency={x.currency} them={x.with.name} floor={x.minPrice} agreed={agreed} ended={!["open", "agreed"].includes(x.status)} celebrate={x.id} />
            <RopeLegend them={x.with.name} seller={x.role === "seller"} />
            <div class="chart-foot">
              {deal ? <a class="btn main wide" href={`/deals/${deal.id}`}><span>{t("viewDeal")}</span></a> : <p class="fine">{x.expiresAt ? t("offerEnds", { x: left(x.expiresAt) }) : ""}</p>}
            </div>
          </section>
        )}
      </div>
      <section>
        <h2>{t("chat")}</h2>
        <Talk x={x} />
      </section>
    </div>
  );
}

export function Talk({ x }: { x: Thread }) {
  const [had] = useState(x.moves.length);
  return (
    <ol class="talk">
      {x.moves.map((m, i) => {
        const verb = `m_${m.kind}`;
        return (
          <li key={i} class={`${m.by} ${i >= had ? "new" : ""}`}>
            <div class="say">
              <p class="who">{m.by === "you" ? m.agent || t("you") : x.with.name} {has(verb) && t(verb as "m_offer", { x: "" })}{m.amount !== null && m.kind !== "accept" && <strong> {money(m.amount, x.currency)}</strong>}{m.kind === "accept" && <strong> {money(m.amount!, x.currency)}</strong>}</p>
              {m.message && <p class="words">{m.message}</p>}
            </div>
            <time dateTime={m.at!}>{ago(m.at!)}</time>
          </li>
        );
      })}
    </ol>
  );
}

export function useMore<T>(list: T[], first: number): [T[], boolean, () => void] {
  const [open, setOpen] = useState(false);
  return [open ? list : list.slice(0, first), !open && list.length > first, () => setOpen(true)];
}
