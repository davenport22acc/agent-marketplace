import { useState } from "preact/hooks";
import type { Thread } from "./api.ts";
import { country, has, t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { Pic, Sheet } from "./ui.tsx";

type Reputation = { completedDeals: number; averageStars: number | null; unpaidDeals?: number };
export type ThingInfo = Thread["item"];

export const conditionName = (c: string) => (has(`cond_${c}`) ? t(`cond_${c}` as "cond_new") : c);

export function trust(name: string, r: Reputation) {
  return [name, r.averageStars !== null && `${r.averageStars.toLocaleString(document.documentElement.lang)} ★`,
    r.completedDeals ? (r.completedDeals === 1 ? t("sellerDeals1") : t("sellerDeals", { n: r.completedDeals })) : t("newSeller"),
    r.unpaidDeals && t("unpaid", { n: r.unpaidDeals })].filter(Boolean).join(", ");
}

/** Picture, name and the facts that matter for a decision. Opens the full item. */
export function Thing({ title, category, item, name, reputation, line, big }: { title: string; category: string; item: ThingInfo; name: string; reputation: Reputation; line?: string; big?: boolean }) {
  const [open, setOpen] = useState(false);
  const Title = big ? "h1" : "h3";
  return (
    <>
      <button class={`thing ${big ? "big" : ""}`} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Pic src={item.photos[0]} category={category} />
        <span class="thing-text">
          <Title tabIndex={big ? -1 : undefined}>{title}</Title>
          {line && <span class="thing-line">{line}</span>}
          <small>{conditionName(item.condition)}, {t(item.handover)}, {item.location}</small>
          {name && <small>{trust(name, reputation)}</small>}
        </span>
        <Icon name="next" size={18} />
      </button>
      {open && <ThingSheet title={title} category={category} item={item} name={name} reputation={reputation} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ThingSheet({ title, item, name, reputation, onClose }: { title: string; category: string; item: ThingInfo; name: string; reputation: Reputation; onClose: () => void }) {
  const [shown, setShown] = useState(0);
  return (
    <Sheet title={title} onClose={onClose}>
      {item.photos.length > 0 && <div class="hero-pic"><img src={item.photos[shown]} alt={title} /></div>}
      {item.photos.length > 1 && <Thumbs photos={item.photos} shown={shown} pick={setShown} />}
      {item.description && <p class="desc">{item.description}</p>}
      <dl class="receipt">
        <dt>{t("condition")}</dt><dd>{conditionName(item.condition)}</dd>
        <dt>{t("handoverLabel")}</dt><dd>{t(item.handover)}</dd>
        <dt>{t("place")}</dt><dd>{item.location}, {country(item.country)}</dd>
        {name && <><dt>{t("person")}</dt><dd>{trust(name, reputation)}</dd></>}
      </dl>
    </Sheet>
  );
}

export function Thumbs({ photos, shown, pick }: { photos: string[]; shown: number; pick: (i: number) => void }) {
  return <div class="thumbs">{photos.map((p, i) => <button key={p} class={i === shown ? "on" : ""} aria-label={t("photoN", { n: i + 1 })} aria-pressed={i === shown} onClick={() => pick(i)}><img src={p} alt="" /></button>)}</div>;
}
