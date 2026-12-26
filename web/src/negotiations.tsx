import { useState } from "preact/hooks";
import type { Approval, Me, Thread } from "./api.ts";
import { ago, has, left, money, t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { Rope, RopeLegend } from "./Rope.tsx";
import { act } from "./state.ts";
import { Button, Pic } from "./ui.tsx";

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
  const buying = a.role === "buyer";
  const question = a.kind === "accept" ? (buying ? t("askBuy", { name: a.with }) : t("askSell")) : a.kind === "offer" ? t("askOffer") : t("askCounter");
  const yes = a.kind === "accept" ? (buying ? "yesBuy" : "yesSell") : "yesOffer";
  const reasons = a.reasons.filter((r) => r !== "accept_needs_ok" || a.reasons.length === 1);
  return (
    <article class="ask">
      {bare ? <h2>{question}</h2> : (
        <header>
          <Pic src={a.photo} category={a.category} />
          <div><h3>{thread ? <a href={`/n/${thread.id}`}>{a.title}</a> : a.title}</h3><small>{question}</small></div>
        </header>
      )}
      {thread && thread.moves.some((m) => m.amount !== null) && <Rope moves={thread.moves} asking={thread.askingPrice} role={thread.role} currency={thread.currency} them={thread.with.name} floor={thread.minPrice} />}
      {thread && thread.role === "seller" && <RopeLegend them={thread.with.name} seller />}
      <p class="ask-price"><strong>{money(a.amount, a.currency)}</strong><span>{t("asks", { x: money(a.askingPrice, a.currency) })}{a.minPrice !== undefined && <><br />{t("yourMin", { x: money(a.minPrice, a.currency) })}</>}</span></p>
      <ul class="reasons">
        {reasons.map((r) => <li key={r} class={r === "accept_needs_ok" ? "" : "warn"}>{r !== "accept_needs_ok" && <Icon name="alert" size={16} />}{has(`r_${r}`) && t(`r_${r}` as "r_below_floor")}</li>)}
        <li>{t("timeLeft", { x: left(a.expiresAt!) })}</li>
      </ul>
      <div class="actions">
        <Button onClick={() => act(`/approvals/${a.id}/yes`)}>{t(yes, { x: money(a.amount, a.currency) })}</Button>
        <Button kind="soft" onClick={() => act(`/approvals/${a.id}/no`)}>{t("no")}</Button>
      </div>
    </article>
  );
}

export function Negotiation({ me, id }: { me: Me; id: string }) {
  const x = me.threads.find((n) => n.id === id);
  if (!x) return null;
  const ask = me.approvals.find((a) => a.threadId === id);
  const deal = me.deals.find((d) => d.threadId === id);
  const agreed = x.status === "agreed";
  return (
    <div class="detail">
      <header class="detail-head">
        <Pic src={x.photo} category={x.category} />
        <div>
          <h1>{x.title}</h1>
          <p>{x.role === "buyer" ? t("buying") : t("selling")} · {threadStatus(x)}{x.expiresAt && x.currentOffer !== null && <> · {t("offerEnds", { x: left(x.expiresAt) })}</>}</p>
        </div>
      </header>
      {ask ? <Ask a={ask} thread={x} bare /> : x.currentOffer !== null && (
        <section class="card chart">
          <Rope moves={x.moves} asking={x.askingPrice} role={x.role} currency={x.currency} them={x.with.name} floor={x.minPrice} agreed={agreed} ended={!["open", "agreed"].includes(x.status)} celebrate={x.id} />
          <RopeLegend them={x.with.name} seller={x.role === "seller"} />
        </section>
      )}
      {deal && <a class="btn main wide" href={`/deals/${deal.id}`}><span>{t("viewDeal")}</span></a>}
      {!me.user.practice && !deal && <a class="btn soft" href={`/l/${x.listingId}`}><span>{t("viewItem")}</span></a>}
      <section>
        <h2>{t("chat")}</h2>
        <Talk x={x} />
      </section>
    </div>
  );
}

export function Talk({ x }: { x: Thread }) {
  return (
    <ol class="talk">
      {x.moves.map((m, i) => {
        const verb = `m_${m.kind}`;
        return (
          <li key={i} class={m.by}>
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
