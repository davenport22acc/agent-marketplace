import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { money, t } from "./i18n.ts";

export type RopeMove = { by: "you" | "them"; amount: number | null; kind: string };
type Point = { i: number; amount: number };

/**
 * Two prices moving towards each other until they meet. The one picture this product is about.
 * The seller's line starts at the asking price, the buyer's at the first offer.
 */
export function Rope(props: { moves: RopeMove[]; asking: number; role: "buyer" | "seller"; currency: string; them: string; floor?: number; agreed?: boolean; ended?: boolean; small?: boolean; celebrate?: string; cancelled?: boolean }) {
  const { moves, asking, role, currency, them, floor, agreed, small } = props;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(small ? 92 : 0);
  useLayoutEffect(() => {
    if (small || !box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    watch.observe(box.current);
    setWidth(Math.round(box.current.getBoundingClientRect().width));
    return () => watch.disconnect();
  }, [small]);

  const offers = useMemo(() => moves.filter((m) => m.amount !== null && m.kind !== "accept"), [moves]);
  const seller = role === "seller" ? "you" : "them";
  const lines: Record<"you" | "them", Point[]> = { you: [], them: [] };
  lines[seller].push({ i: 0, amount: asking });
  offers.forEach((m, n) => lines[m.by].push({ i: n + 1, amount: m.amount! }));
  const last = offers.length + (agreed ? 1 : 0);
  // A young negotiation leaves room to grow, so the picture does not jump with every offer.
  const room = agreed || props.ended ? last : small ? last : Math.max(last, 6);
  const final = offers.at(-1)?.amount ?? asking;

  // Only what is new since the last render moves. Decided while drawing, so nothing flashes in its final state first.
  const before = useRef({ n: offers.length, agreed: Boolean(agreed) });
  const fresh = useRef<number | null>(null);
  const live = useRef(false);
  if (offers.length > before.current.n || (agreed && !before.current.agreed)) {
    fresh.current = before.current.n;
    live.current = true;
    before.current = { n: offers.length, agreed: Boolean(agreed) };
  }
  // A deal that was already agreed when the page opened is played once from the start.
  const [full] = useState(() => {
    if (!props.celebrate || !agreed || small) return false;
    try { return !localStorage.getItem(`met:${props.celebrate}`); } catch { return false; }
  });
  useLayoutEffect(() => {
    if (props.celebrate && agreed && !small) try { localStorage.setItem(`met:${props.celebrate}`, "1"); } catch { /* private mode */ }
  }, [props.celebrate, agreed, small]);
  const isNew = (i: number) => fresh.current !== null && i > fresh.current;

  const height = small ? 40 : width > 560 ? 236 : 196;
  const pad = small ? { t: 6, b: 6, l: 4, r: 7 } : { t: 30, b: 30, l: 26, r: agreed ? 40 : 66 };
  const amounts = [asking, ...offers.map((m) => m.amount!), ...(floor !== undefined ? [floor] : [])];
  const lo = Math.min(...amounts), hi = Math.max(...amounts);
  const span = hi - lo || 1;
  const x = (i: number) => pad.l + (room ? (i / room) * (width - pad.l - pad.r) : 0);
  const y = (a: number) => pad.t + (1 - (a - lo) / span) * (height - pad.t - pad.b);
  const buyerSide = role === "buyer" ? "you" : "them";

  const gap = !agreed && lines.you.length && lines.them.length ? Math.abs(lines.you.at(-1)!.amount - lines.them.at(-1)!.amount) : 0;
  const label = t("chartSum", { n: offers.length, name: them, x: money(final, currency) });
  const segments = (side: "you" | "them") => {
    const p = [...lines[side]];
    if (agreed && p.length) p.push({ i: last, amount: final });
    return p.slice(1).map((b, n) => ({ a: p[n], b }));
  };
  const step = 0.16;

  return (
    <div class={`rope ${small ? "small" : ""} ${agreed ? "agreed" : ""} ${props.ended ? "ended" : ""} ${full && !live.current ? "play" : ""} ${live.current && agreed ? "meet" : ""} ${props.cancelled ? "void" : ""}`} ref={box} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
          {!small && floor !== undefined && <line class="floor" x1={pad.l - 14} x2={width - pad.r + 14} y1={y(floor)} y2={y(floor)} />}
          {(["them", "you"] as const).map((side) => (
            <g class={side} key={side}>
              {segments(side).map(({ a, b }) => (
                <line key={b.i} class={`seg ${isNew(b.i) ? "new" : ""}`} pathLength={1} style={{ "--d": `${a.i * step}s`, "--t": `${Math.max(b.i - a.i, 1) * step}s` } as any}
                  x1={x(a.i)} y1={y(a.amount)} x2={x(b.i)} y2={y(b.amount)} />
              ))}
              {!agreed && lines[side].length > 0 && lines[side].at(-1)!.i < last && <line class="rest" x1={x(lines[side].at(-1)!.i)} x2={x(last)} y1={y(lines[side].at(-1)!.amount)} y2={y(lines[side].at(-1)!.amount)} />}
              {!small && lines[side].map((p) => (
                <g key={p.i} class={`pt ${isNew(p.i) ? "new" : ""}`} style={{ "--d": `${p.i * step}s` } as any}>
                  <circle cx={x(p.i)} cy={y(p.amount)} r={3.5} />
                  <text x={x(p.i)} y={y(p.amount) + (side === buyerSide ? 20 : -11)} text-anchor={p.i === 0 ? "start" : "middle"} dx={p.i === 0 ? -8 : 0}>{plain(p.amount)}</text>
                </g>
              ))}
              {small && !agreed && lines[side].length > 0 && <circle class="end" cx={x(Math.max(lines[side].at(-1)!.i, last))} cy={y(lines[side].at(-1)!.amount)} r={2.5} />}
            </g>
          ))}
          {!small && gap > 0 && offers.length > 0 && (
            <g class={`gap ${fresh.current !== null ? "new" : ""}`} key={last}>
              <path d={`M${x(last) + 12} ${y(lines[seller].at(-1)!.amount)}h5V${y(lines[buyerSide].at(-1)!.amount)}h-5`} />
              <text x={x(last) + 23} y={(y(lines.you.at(-1)!.amount) + y(lines.them.at(-1)!.amount)) / 2 + 4}>{plain(gap)}</text>
            </g>
          )}
          {agreed && <g class="knot" style={{ "--d": `${last * step}s` } as any}><circle class="ring" cx={x(last)} cy={y(final)} r={small ? 0 : 11} /><circle cx={x(last)} cy={y(final)} r={small ? 4 : 6.5} /></g>}
        </svg>
      )}
    </div>
  );
}

const plain = (n: number) => new Intl.NumberFormat(document.documentElement.lang === "de" ? "de-AT" : "en-IE", { maximumFractionDigits: 2 }).format(n);

export function RopeLegend({ them, seller }: { them: string; seller: boolean }) {
  return (
    <ul class="legend">
      <li class="you"><i />{t("you")}</li>
      <li class="them"><i />{them}</li>
      {seller && <li class="floor"><i />{t("minLine")}</li>}
    </ul>
  );
}
