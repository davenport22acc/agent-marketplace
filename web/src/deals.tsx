import { useState } from "preact/hooks";
import type { Deal, Me } from "./api.ts";
import { api } from "./api.ts";
import { ago, has, left, money, t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { Nothing } from "./nothing.tsx";
import { Rope, RopeLegend } from "./Rope.tsx";
import { accept, act } from "./state.ts";
import { Thing } from "./thing.tsx";
import { Button, Empty, Field, Form, MoneyField, Pic, Sheet, Stars } from "./ui.tsx";

const RUNNING = ["awaiting_payment", "paid", "sent", "problem"];
export const isRunning = (d: Deal) => RUNNING.includes(d.status);
const first = (d: Deal) => d.with.name.split(" ")[0];

export function dealLine(d: Deal) {
  const key = isRunning(d) ? `d_${d.status}_${d.role}` : `d_${d.status}`;
  return t(key as "d_completed", { name: first(d) });
}
/** What the person has to do now, if anything. */
export function dealTodo(d: Deal): string | null {
  if (d.status === "awaiting_payment" && d.role === "buyer") return t("pay", { x: money(d.amount, d.currency) });
  if (d.status === "paid" && d.role === "seller") return d.handover === "shipping" ? t("markSent") : t("codeEnter");
  if (d.status === "sent" && d.role === "buyer") return t("gotIt");
  if (d.status === "problem" && (d.role === "seller" ? d.split?.by !== "you" : d.split?.by === "them")) return t("answer");
  if (d.status === "completed" && !d.yourRating) return t("rateTitle", { name: first(d) });
  return null;
}

export function DealRow({ d }: { d: Deal }) {
  return (
    <a class={`row ${isRunning(d) ? "" : "done"}`} href={`/deals/${d.id}`}>
      <Pic src={d.photo} category={d.category} />
      <span class="row-main"><b>{d.title}</b><small>{d.role === "buyer" ? t("buying") : t("selling")} · {dealLine(d)}</small></span>
      <span class="row-num">{money(d.amount, d.currency)}</span>
    </a>
  );
}

export function Deals({ me }: { me: Me }) {
  const running = me.deals.filter(isRunning), finished = me.deals.filter((d) => !isRunning(d));
  if (!me.deals.length) return <Nothing me={me} text={t("dealsEmpty")} say={t("say1")} />;
  return (
    <>
      {running.length > 0 && <section><h2>{t("active")}</h2><div class="rows">{running.map((d) => <DealRow key={d.id} d={d} />)}</div></section>}
      {finished.length > 0 && <section><h2>{t("finished")}</h2><div class="rows">{finished.map((d) => <DealRow key={d.id} d={d} />)}</div></section>}
    </>
  );
}

type Open = null | "pay" | "got" | "sent" | "problem" | "split" | "refund" | "cancel";

export function DealPage({ me, id }: { me: Me; id: string }) {
  const d = me.deals.find((x) => x.id === id);
  const [open, setOpen] = useState<Open>(null);
  if (!d) return null;
  const close = () => setOpen(null);
  const name = first(d);
  const sum = money(d.amount, d.currency);
  const thread = me.threads.find((x) => x.id === d.threadId);
  const buyer = d.role === "buyer";
  const run = async (path: string, body: unknown = {}) => { accept(await api(`/deals/${id}/${path}`, body)); close(); };

  // Right after the yes, the moment both prices meet comes first. Later it moves out of the way.
  const fresh = d.status === "awaiting_payment";
  const chart = thread && (
    <a class="card chart link" href={`/n/${thread.id}`} aria-label={t("negotiation")}>
      <Rope moves={thread.moves} asking={d.askingPrice} role={d.role} currency={d.currency} them={name} floor={thread.minPrice} agreed cancelled={["cancelled", "refunded"].includes(d.status)} celebrate={thread.id} />
      <RopeLegend them={name} seller={!buyer} />
    </a>
  );

  return (
    <div class={`detail ${fresh || !chart ? "solo" : ""}`}>
      <div>
      <header class="detail-head">
        {thread ? <Thing big title={d.title} category={d.category} item={thread.item} name={name} reputation={d.with} line={t(buyer ? "buyFrom" : "sellTo", { name })} /> : <h1 tabIndex={-1}>{d.title}</h1>}
      </header>
      <Steps d={d} />
      {isRunning(d) && !dealTodo(d) && <h2 class="wait">{dealLine(d)}</h2>}
      {fresh && chart}
      {!fresh && <p class="deal-sum"><strong>{sum}</strong>{d.refunded > 0 && d.status === "completed" && <span>{t("c_split", { x: money(d.refunded, d.currency) })}</span>}</p>}

      {d.status === "awaiting_payment" && (
        <section class="card do">
          {buyer ? <><p>{t("payHeld")}</p><div class="actions"><Button onClick={() => setOpen("pay")}>{t("pay", { x: sum })}</Button><Button kind="soft" onClick={() => setOpen("cancel")}>{t("cancelDeal")}</Button></div></>
            : <div class="actions"><Button kind="soft" onClick={() => setOpen("cancel")}>{t("cancelDeal")}</Button></div>}
          <p class="fine">{t("dueIn", { x: left(d.dueAt!) })}. {t("autoPay")}</p>
        </section>
      )}

      {d.status === "paid" && buyer && (
        <section class="card do">
          {d.pickupCode && <><h2>{t("codeTitle")}</h2><p class="code" aria-label={d.pickupCode.split("").join(" ")}>{d.pickupCode.slice(0, 3)} {d.pickupCode.slice(3)}</p><p>{t("codeText", { name })}</p></>}
          <div class="actions"><Button kind={d.pickupCode ? "soft" : "main"} onClick={() => setOpen("got")}>{t("receivedYes", { x: sum })}</Button></div>
          <button class="text" onClick={() => setOpen("problem")}>{t("problem")}</button>
          <p class="fine">{t("dueIn", { x: left(d.dueAt!) })}. {t("autoSend")}</p>
        </section>
      )}

      {d.status === "paid" && !buyer && (
        <section class="card do">
          {d.canUsePickupCode && (
            <Form submit={t("codeConfirm")} onSubmit={(v) => run("pickup", { code: v.code })}>
              <p>{t("codeEnterText", { name })}</p>
              <Field label={t("codeEnter")} name="code" inputMode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} class="code-in" required />
            </Form>
          )}
          <div class="actions">{d.handover !== "pickup" && <Button kind={d.canUsePickupCode ? "soft" : "main"} onClick={() => setOpen("sent")}>{t("markSent")}</Button>}<Button kind="soft" onClick={() => setOpen("refund")}>{t("refund")}</Button></div>
          <p class="fine">{t("dueIn", { x: left(d.dueAt!) })}. {t("autoSend")}</p>
        </section>
      )}

      {d.status === "sent" && (
        <section class="card do">
          {d.tracking && <p>{t("tracking").replace(/ \(.*/, "")}: <b class="mono">{d.tracking}</b></p>}
          <div class="actions">{buyer ? <><Button onClick={() => setOpen("got")}>{t("receivedYes", { x: sum })}</Button><Button kind="soft" onClick={() => setOpen("problem")}>{t("problem")}</Button></> : <Button kind="soft" onClick={() => setOpen("refund")}>{t("refund")}</Button>}</div>
          <p class="fine">{t("dueIn", { x: left(d.dueAt!) })}. {buyer ? t("autoRelease", { name }) : t("autoReleaseS", { name })}</p>
        </section>
      )}

      {d.status === "problem" && (
        <section class="card do">
          <blockquote>{d.problem}</blockquote>
          {d.split && <p>{d.split.by === "them" ? t("splitTheirs", { name, x: money(d.split.refund, d.currency) }) : t("splitMine", { name, x: money(d.split.refund, d.currency) })}</p>}
          <div class="actions">
            {d.split?.by === "them" && <Button onClick={() => act(`/deals/${id}/accept-split`, { refund: d.split!.refund })}>{t("splitYes")}</Button>}
            <Button kind="soft" onClick={() => setOpen("split")}>{t("split")}</Button>
            {buyer ? <Button kind="soft" onClick={() => setOpen("got")}>{t("release")}</Button> : <Button kind="soft" onClick={() => setOpen("refund")}>{t("refund")}</Button>}
          </div>
          <p class="fine">{t("problemHold")}</p>
        </section>
      )}

      {d.status === "completed" && !d.yourRating && <Rate d={d} name={name} />}
      {(d.yourRating || d.theirRating) && (
        <section class="card facts"><dl>
          {d.yourRating && <><dt>{t("yourRating")}</dt><dd><Stars n={d.yourRating.stars} />{d.yourRating.text && <p>{d.yourRating.text}</p>}</dd></>}
          {d.theirRating && <><dt>{t("theirRating", { name })}</dt><dd><Stars n={d.theirRating.stars} />{d.theirRating.text && <p>{d.theirRating.text}</p>}</dd></>}
        </dl></section>
      )}

      {isRunning(d) && d.status !== "awaiting_payment" && (
        <section class="card facts">
          <h2>{t("contact")}</h2>
          {d.contact ? <p class="contact"><b>{d.with.name}</b>{d.contact.phone && <a href={`tel:${d.contact.phone.replace(/[^+\d]/g, "")}`} data-out>{d.contact.phone}</a>}{d.contact.address && <span>{d.contact.address}</span>}</p> : <p>{t("contactNone", { name })}</p>}
          {d.youSharedContact ? <p class="fine">{t("sharedMine", { name })}</p>
            : me.user.phone || me.user.address ? <Button kind="soft" onClick={() => act(`/deals/${id}/contact`)}>{t("shareContact")}</Button>
              : <p><a class="text" href="/agent#profile">{t("contactFill")}</a></p>}
        </section>
      )}

      </div>
      {!fresh && chart && <section>{chart}</section>}

      {open === "pay" && <PaySheet d={d} onClose={close} />}
      {open === "got" && <Sheet title={t("releaseTitle", { x: sum, name })} onClose={close}><p>{t("releaseText")}</p><div class="actions"><Button onClick={() => act(`/deals/${id}/received`).then(close)}>{t("release")}</Button><Button kind="soft" onClick={close}>{t("cancel")}</Button></div></Sheet>}
      {open === "refund" && <Sheet title={t("refund")} onClose={close}><p>{t("refundSure", { x: sum, name: d.with.name })}</p><div class="actions"><Button kind="danger" onClick={() => act(`/deals/${id}/refund`).then(close)}>{t("refund")}</Button><Button kind="soft" onClick={close}>{t("cancel")}</Button></div></Sheet>}
      {open === "cancel" && <Sheet title={t("cancelDeal")} onClose={close}><p>{t("cancelSure")}</p><div class="actions"><Button kind="danger" onClick={() => act(`/deals/${id}/cancel`).then(close)}>{t("cancelDeal")}</Button><Button kind="soft" onClick={close}>{t("keep")}</Button></div></Sheet>}
      {open === "sent" && <Sheet title={t("markSent")} onClose={close}><Form submit={t("markSent")} onSubmit={(v) => run("sent", v)}><Field label={t("tracking")} name="tracking" autocomplete="off" maxLength={120} /></Form></Sheet>}
      {open === "problem" && <Sheet title={t("problem")} onClose={close}><Form submit={t("problemSend")} onSubmit={(v) => run("problem", v)}><Field label={t("problemText")} name="text" area rows={4} maxLength={1000} required /><p class="fine">{t("problemHold")}</p></Form></Sheet>}
      {open === "split" && <Sheet title={t("split")} onClose={close}><Form submit={t("splitSend")} onSubmit={(v) => run("split", { refund: v.refund })}><MoneyField label={t("splitAmount")} name="refund" currency={d.currency} /></Form></Sheet>}
    </div>
  );
}

function PaySheet({ d, onClose }: { d: Deal; onClose: () => void }) {
  const [paid, setPaid] = useState(false);
  const sum = money(d.amount, d.currency);
  const name = first(d);
  if (paid) {
    return (
      <Sheet title={t("held", { x: sum })} onClose={onClose}>
        <span class="done-mark"><Icon name="check" size={44} weight={2.5} /></span>
        <p>{d.handover === "shipping" ? t("heldSend", { name }) : t("heldText", { name })}</p>
        <Button wide onClick={onClose}>{t("onward")}</Button>
      </Sheet>
    );
  }
  return (
    <Sheet title={t("payTitle")} onClose={onClose}>
      <p class="pay-sum">{sum}</p>
      <dl class="receipt"><dt>{t("payTo")}</dt><dd>{d.with.name}</dd><dt>{t("payFor")}</dt><dd>{d.title}</dd></dl>
      <p class="fine">{t("payHeld")} <b>{t("payTest")}</b></p>
      <Form submit={t("pay", { x: sum })} onSubmit={async () => { const next = await api(`/deals/${d.id}/pay`, { amount: d.amount, currency: d.currency }); setPaid(true); accept(next); }}>{null}</Form>
    </Sheet>
  );
}

function Steps({ d }: { d: Deal }) {
  if (["cancelled", "refunded"].includes(d.status)) return <p class="closed">{closed(d)} · {ago(d.closedAt!)}</p>;
  const handed = d.sentAt ?? d.closedAt;
  const steps: [string, string | null][] = [
    [t("st_agreed"), d.createdAt], [t(d.paidAt ? "st_paid" : "next_paid"), d.paidAt],
    [t(d.sentAt ? "st_sent" : handed ? "st_handed" : "next_handed"), handed], [t(d.closedAt ? "st_done" : "next_done"), d.closedAt],
  ];
  const at = steps.findIndex(([, when]) => !when);
  return (
    <>
      <ol class={`steps ${d.status === "problem" ? "stuck" : ""}`}>
        {steps.map(([label, when], i) => <li key={i} class={when ? "ok" : i === at ? "next" : ""} aria-current={i === at ? "step" : undefined}><i>{when && <Icon name="check" size={14} weight={3} />}</i><span>{label}</span>{when && <small>{ago(when)}</small>}</li>)}
      </ol>
      {d.closedReason && d.closedReason !== "received" && <p class="closed">{closed(d)}</p>}
    </>
  );
}
const closed = (d: Deal) => { if (d.closedReason === `cancelled_by_${d.role}`) return t("c_you_cancelled"); const k = `c_${d.closedReason}`; return has(k) ? t(k, { x: money(d.refunded, d.currency) }) : ""; };

function Rate({ d, name }: { d: Deal; name: string }) {
  const [stars, setStars] = useState(0);
  return (
    <section class="card do">
      <h2>{t("rateTitle", { name })}</h2>
      <div class="rate" role="radiogroup" aria-label={t("rateTitle", { name })}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t("stars", { n })} class={n <= stars ? "on" : ""} onClick={() => setStars(n)}><Icon name="star" size={30} weight={1.5} /></button>)}
      </div>
      {stars > 0 && <Form submit={t("rateSend")} onSubmit={async (v) => accept(await api(`/deals/${d.id}/rate`, { stars, text: v.text }))}><Field label={t("rateText")} name="text" area rows={2} maxLength={400} /></Form>}
    </section>
  );
}

