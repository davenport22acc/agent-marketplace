import { useEffect, useRef, useState } from "preact/hooks";
import { api, shrinkPhoto, type Listing, type Me } from "./api.ts";
import { ago, country, has, money, t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { accept, act, toast } from "./state.ts";
import { Button, CopyBox, Empty, Field, Form, MoneyField, Pic, Sheet } from "./ui.tsx";

const LIVE = ["open", "reserved"];

export function Items({ me }: { me: Me }) {
  const live = me.listings.filter((l) => LIVE.includes(l.status)), gone = me.listings.filter((l) => !LIVE.includes(l.status));
  return (
    <>
      <section>
        <h2>{t("forSale")}</h2>
        {live.length ? <div class="items">{live.map((l) => <Item key={l.id} l={l} me={me} />)}</div> : <Empty>{t("itemsEmpty")}</Empty>}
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
  const [sheet, setSheet] = useState<null | "edit" | "down">(null);
  const [uploading, setUploading] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const live = me.threads.filter((x) => x.listingId === l.id && x.status === "open").length;
  const editable = ["open", "expired", "withdrawn"].includes(l.status);
  const upload = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, 8 - l.photos.length);
    setUploading(list.length);
    for (const file of list) {
      try { accept(await api(`/listings/${l.id}/photos`, await shrinkPhoto(file))); } catch (e) { toast((e as Error).message || t("errGeneric"), undefined, true); }
      setUploading((n) => Math.max(0, n - 1));
    }
    if (input.current) input.current.value = "";
  };
  return (
    <article class={`item ${LIVE.includes(l.status) ? "" : "done"}`}>
      <div class="item-top">
        <Pic src={l.photos[0]} category={l.category} />
        <div class="row-main">
          <h3>{l.title}</h3>
          <small>{[l.status === "open" ? (live ? (live === 1 ? t("interested1") : t("interested", { n: live })) : t("listed", { x: ago(l.listedAt!) })) : t(`l_${l.status}` as "l_open")].join("")}</small>
          <p class="item-price"><b>{money(l.price, l.currency)}</b> <span><Icon name="lock" size={13} weight={2} />{t("yourMin", { x: money((l as any).minPrice, l.currency) })}</span></p>
        </div>
      </div>
      {(l.photos.length > 0 || uploading > 0) && (
        <ul class="photos">
          {l.photos.map((p) => <li key={p}><img src={p} alt="" loading="lazy" /><button aria-label={t("removePhoto")} onClick={() => act(`/photos/${p.split("/").pop()}/delete`)}><Icon name="x" size={14} weight={2.5} /></button></li>)}
          {Array.from({ length: uploading }, (_, i) => <li key={i} class="skeleton" aria-label={t("uploading")} />)}
        </ul>
      )}
      {editable && (
        <div class="actions tight">
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload((e.currentTarget as HTMLInputElement).files)} />
          {l.photos.length < 8 && <button class="btn soft" onClick={() => input.current?.click()}><span><Icon name="imagePlus" size={18} />{l.photos.length ? t("addPhoto") : t("addPhotos")}</span></button>}
          <Button kind="soft" onClick={() => setSheet("edit")}>{l.status === "open" ? t("edit") : t("relist")}</Button>
          {l.status === "open" && <Button kind="plain" onClick={() => setSheet("down")}>{t("takeDown")}</Button>}
        </div>
      )}
      {sheet === "edit" && (
        <Sheet title={l.status === "open" ? t("edit") : t("relist")} onClose={() => setSheet(null)}>
          <Form submit={l.status === "open" ? t("save") : t("relist")} onSubmit={async (v) => { accept(await api(`/listings/${l.id}/edit`, { ...v, relist: l.status !== "open" })); setSheet(null); }}>
            <Field label={t("title")} name="title" defaultValue={l.title} maxLength={120} required />
            <Field label={t("description")} name="description" area rows={4} maxLength={4000} defaultValue={l.description} />
            <MoneyField label={t("price")} name="price" currency={l.currency} value={l.price} />
            <MoneyField label={t("minPrice")} name="minPrice" currency={l.currency} value={(l as any).minPrice} />
          </Form>
        </Sheet>
      )}
      {sheet === "down" && <Sheet title={t("takeDown")} onClose={() => setSheet(null)}><p>{t("takeDownSure")}</p><div class="actions"><Button kind="danger" onClick={() => act(`/listings/${l.id}/withdraw`).then(() => setSheet(null))}>{t("takeDown")}</Button><Button kind="soft" onClick={() => setSheet(null)}>{t("cancel")}</Button></div></Sheet>}
    </article>
  );
}

export function sellerLine(l: Listing) {
  const s = l.seller;
  return [s.name, s.averageStars !== null && `${s.averageStars.toFixed(1)} ★`, s.completedDeals ? (s.completedDeals === 1 ? t("sellerDeals1") : t("sellerDeals", { n: s.completedDeals })) : t("newSeller")].filter(Boolean).join(" · ");
}

export function PublicItem({ id }: { id: string }) {
  const [l, setL] = useState<Listing | null | undefined>();
  const [shown, setShown] = useState(0);
  useEffect(() => { api<Listing>(`/public/${id}`).then(setL, () => setL(null)); }, [id]);
  if (l === undefined) return <div class="public"><span class="hero-pic skeleton" /><div><span class="line skeleton" /><span class="line short skeleton" /></div></div>;
  if (l === null) return <div class="public one"><Empty>{t("itemGone")}</Empty><a class="btn soft" href="/"><span>{t("home")}</span></a></div>;
  return (
    <div class="public">
      <div class="gallery">
        <div class="hero-pic">{l.photos.length ? <img src={l.photos[shown]} alt={l.title} /> : <Pic category={l.category} size="l" />}</div>
        {l.photos.length > 1 && <div class="thumbs">{l.photos.map((p, i) => <button key={p} class={i === shown ? "on" : ""} aria-label={`${i + 1}`} onClick={() => setShown(i)}><img src={p} alt="" /></button>)}</div>}
      </div>
      <div class="public-text">
        <h1>{l.title}</h1>
        <p class="price">{money(l.price, l.currency)}</p>
        <p class="muted">{[has(`cond_${l.condition}`) && t(`cond_${l.condition}` as "cond_new"), t(l.handover), `${l.location}, ${country(l.country)}`].filter(Boolean).join(" · ")}</p>
        {l.status !== "open" && <p class="closed">{t(`l_${l.status}` as "l_sold")}</p>}
        {l.description && <p class="desc">{l.description}</p>}
        <p class="muted">{sellerLine(l)}</p>
        {l.handover !== "pickup" && l.shipsTo.length > 0 && <p class="muted">{t("shipsTo", { x: l.shipsTo.map(country).join(", ") })}</p>}
        {l.status === "open" && <div class="want"><p>{t("wantIt")}</p><CopyBox text={t("wantItSay", { id: l.id })} /></div>}
      </div>
    </div>
  );
}
