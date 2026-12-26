import { useEffect, useRef, useState } from "preact/hooks";
import { api, shrinkPhoto, type Listing, type Me } from "./api.ts";
import { ago, country, money, t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { accept, act, toast } from "./state.ts";
import { Connect } from "./agent.tsx";
import { Nothing } from "./nothing.tsx";
import { conditionName, ThingSheet, Thumbs, trust } from "./thing.tsx";
import { Button, Choice, CopyBox, Empty, Field, Form, MoneyField, Pic, Sheet } from "./ui.tsx";
import { AuthSheet } from "./welcome.tsx";

const LIVE = ["open", "reserved"];

export function Items({ me }: { me: Me }) {
  const live = me.listings.filter((l) => LIVE.includes(l.status)), gone = me.listings.filter((l) => !LIVE.includes(l.status));
  return (
    <>
      <section>
        <h2>{t("forSale")}</h2>
        {live.length ? <div class="items">{live.map((l) => <Item key={l.id} l={l} me={me} />)}</div> : <Nothing me={me} text={t("itemsEmpty")} say={t("say2")} />}
      </section>
      {me.searches.length > 0 && (
        <section>
          <h2>{t("searches")}</h2>
          <div class="rows">
            {me.searches.map((s) => (
              <div class="row flat" key={s.id}>
                <span class="pic s"><Icon name="search" size={20} /></span>
                <span class="row-main"><b>{s.q}</b><small>{[s.maxPrice !== null && t("upTo", { x: money(s.maxPrice, s.currency ?? "EUR") }), s.listings.length ? (s.listings.length === 1 ? t("match") : t("matches", { n: s.listings.length })) : t("noMatch")].filter(Boolean).join(" · ")}</small></span>
                <button class="round" aria-label={t("stopSearch")} title={t("stopSearch")} onClick={() => act(`/searches/${s.id}/delete`)}><Icon name="x" size={18} /></button>
              </div>
            ))}
          </div>
        </section>
      )}
      {gone.length > 0 && <section><h2>{t("gone")}</h2><div class="items">{gone.map((l) => <Item key={l.id} l={l} me={me} />)}</div></section>}
    </>
  );
}

function Item({ l, me }: { l: Listing; me: Me }) {
  const [sheet, setSheet] = useState<null | "edit" | "down" | "look" | { photo: string }>(null);
  const [uploading, setUploading] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const live = me.threads.filter((x) => x.listingId === l.id && x.status === "open").length;
  const editable = ["open", "expired", "withdrawn"].includes(l.status);
  const minPrice = (l as { minPrice?: number }).minPrice ?? l.price;
  const close = () => setSheet(null);
  const upload = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, 8 - l.photos.length);
    setUploading(list.length);
    for (const file of list) {
      try { accept(await api(`/listings/${l.id}/photos`, await shrinkPhoto(file))); } catch (e) { toast((e as Error).message || t("errGeneric"), undefined, true); }
      setUploading((n) => Math.max(0, n - 1));
    }
    if (input.current) input.current.value = "";
  };
  const share = async () => {
    const url = `${location.origin}/l/${l.id}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: l.title, url });
      else { await navigator.clipboard.writeText(url); toast(t("linkCopied")); }
    } catch { /* closed by the person */ }
  };
  const status = l.status !== "open" ? t(`l_${l.status}` as "l_open") : live === 1 ? t("interested1") : live ? t("interested", { n: live }) : t("listed", { x: ago(l.listedAt!) });
  const facts = { condition: l.condition, handover: l.handover, location: l.location, country: l.country, description: l.description, photos: l.photos };
  return (
    <article class={`item ${LIVE.includes(l.status) ? "" : "done"}`}>
      <button class="item-top" onClick={() => setSheet("look")} aria-haspopup="dialog">
        <Pic src={l.photos[0]} category={l.category} />
        <span class="thing-text">
          <h3>{l.title}</h3>
          <small>{status}</small>
          <span class="item-price"><b>{money(l.price, l.currency)}</b><small><Icon name="lock" size={13} weight={2} />{t("yourMin", { x: money(minPrice, l.currency) })}</small></span>
        </span>
      </button>
      {(l.photos.length > 1 || uploading > 0) && (
        <ul class="photos">
          {l.photos.map((p, i) => <li key={p}><button aria-label={t("photoN", { n: i + 1 })} onClick={() => setSheet({ photo: p })}><img src={p} alt="" loading="lazy" /></button></li>)}
          {Array.from({ length: uploading }, (_, i) => <li key={i} class="skeleton" aria-label={t("uploading")} />)}
        </ul>
      )}
      <div class="actions tight">
        {editable && <>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload((e.currentTarget as HTMLInputElement).files)} />
          {l.photos.length < 8 && !me.user.practice && <button class={`btn ${l.photos.length ? "soft" : "main"}`} onClick={() => input.current?.click()}><span><Icon name="imagePlus" size={18} />{l.photos.length ? t("addPhoto") : t("addPhotos")}</span></button>}
          <Button kind="soft" onClick={() => setSheet("edit")}>{l.status === "open" ? t("edit") : t("relist")}</Button>
        </>}
        {l.status === "open" && !me.user.practice && <Button kind="soft" onClick={share}>{t("share")}</Button>}
        {l.status === "open" && <Button kind="plain" onClick={() => setSheet("down")}>{t("takeDown")}</Button>}
      </div>
      {sheet === "look" && <ThingSheet title={l.title} category={l.category} item={facts} name="" reputation={l.seller} onClose={close} />}
      {sheet && typeof sheet === "object" && (
        <Sheet title={l.title} onClose={close}>
          <div class="hero-pic"><img src={sheet.photo} alt="" /></div>
          <div class="actions">
            {sheet.photo !== l.photos[0] && <Button onClick={() => act(`/photos/${sheet.photo.split("/").pop()}/cover`, {}, t("saved")).then(close)}>{t("cover")}</Button>}
            <Button kind="danger" onClick={() => act(`/photos/${sheet.photo.split("/").pop()}/delete`).then((ok) => { if (ok) close(); })}>{t("removePhoto")}</Button>
          </div>
        </Sheet>
      )}
      {sheet === "edit" && (
        <Sheet title={l.status === "open" ? t("edit") : t("relist")} onClose={close}>
          <Form submit={l.status === "open" ? t("save") : t("relist")} onSubmit={async (v) => { accept(await api(`/listings/${l.id}/edit`, { ...v, relist: l.status !== "open" })); close(); }}>
            <div class="two pair"><MoneyField label={t("price")} name="price" currency={l.currency} value={l.price} /><MoneyField label={t("minPriceShort")} name="minPrice" currency={l.currency} value={minPrice} /></div>
            <p class="fine">{t("minHint")}</p>
            <Field label={t("title")} name="title" defaultValue={l.title} maxLength={120} required />
            <Field label={t("description")} name="description" area rows={4} maxLength={4000} defaultValue={l.description} />
            <div class="two pair">
              <Choice label={t("condition")} name="condition" value={l.condition} options={["new", "like_new", "good", "fair", "for_parts"].map((c) => [c, conditionName(c)])} />
              <Choice label={t("handoverLabel")} name="handover" value={l.handover} options={(["pickup", "shipping", "both"] as const).map((h) => [h, t(h)])} />
            </div>
            <Field label={t("place")} name="location" defaultValue={l.location} maxLength={80} required />
          </Form>
        </Sheet>
      )}
      {sheet === "down" && <Sheet title={t("takeDown")} onClose={close}><p>{t("takeDownSure")}</p><div class="actions"><Button kind="danger" onClick={() => act(`/listings/${l.id}/withdraw`).then(close)}>{t("takeDown")}</Button><Button kind="soft" onClick={close}>{t("cancel")}</Button></div></Sheet>}
    </article>
  );
}

export function PublicItem({ id, me }: { id: string; me: Me | null }) {
  const [l, setL] = useState<Listing | null | undefined>();
  const [shown, setShown] = useState(0);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { api<Listing>(`/public/${id}`).then((x) => { setL(x); document.title = `${x.title} · Feilsch`; }, () => setL(null)); }, [id]);
  if (l === undefined) return <div class="public"><span class="hero-pic skeleton" /><div><span class="line skeleton" /><span class="line short skeleton" /></div></div>;
  if (l === null) return <div class="public one"><Empty>{t("itemGone")}</Empty><a class="btn soft" href="/"><span>{t("home")}</span></a></div>;
  const text = t("linkText", { url: `${location.origin}/l/${l.id}` });
  const mine = me?.listings.some((x) => x.id === l.id);
  return (
    <div class={`public ${l.photos.length ? "" : "bare"}`}>
      {l.photos.length > 0 && <div class="gallery"><div class="hero-pic"><img src={l.photos[shown]} alt={l.title} /></div>{l.photos.length > 1 && <Thumbs photos={l.photos} shown={shown} pick={setShown} />}</div>}
      <div class="public-text">
        {!l.photos.length && <Pic category={l.category} />}
        <h1 tabIndex={-1}>{l.title}</h1>
        <p class="price">{money(l.price, l.currency)}</p>
        {l.status !== "open" && <p class="closed">{t(`l_${l.status}` as "l_sold")}</p>}
        {l.description && <p class="desc">{l.description}</p>}
        <dl class="receipt">
          <dt>{t("condition")}</dt><dd>{conditionName(l.condition)}</dd>
          <dt>{t("handoverLabel")}</dt><dd>{t(l.handover)}{l.handover !== "pickup" && l.shipsTo.length > 0 && <small> {t("shipsTo", { x: l.shipsTo.map(country).join(", ") })}</small>}</dd>
          <dt>{t("place")}</dt><dd>{l.location}, {country(l.country)}</dd>
          <dt>{t("person")}</dt><dd>{trust(l.seller.name, l.seller)}</dd>
        </dl>
        {l.status === "open" && !mine && (
          <div class="want">
            {me?.agents.length ? <><p>{t("wantIt")}</p><CopyBox text={text} long /></> : <><Button onClick={() => setSheet(true)}>{t("offerWith")}</Button><p class="fine">{t("whatIs")}</p></>}
          </div>
        )}
      </div>
      {sheet && (me ? <Sheet title={t("connectAgent")} onClose={() => setSheet(false)}><Connect /></Sheet> : <AuthSheet start="up" onClose={() => setSheet(false)} />)}
    </div>
  );
}
