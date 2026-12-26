import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { t } from "./i18n.ts";
import { categoryIcon, Icon } from "./icons.tsx";
import { useApp } from "./state.ts";

export function Button(p: { children: ComponentChildren; onClick?: () => unknown; kind?: "main" | "soft" | "plain" | "danger"; type?: "button" | "submit"; disabled?: boolean; wide?: boolean; label?: string }) {
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  return (
    <button type={p.type ?? "button"} class={`btn ${p.kind ?? "main"} ${p.wide ? "wide" : ""} ${busy ? "busy" : ""}`} disabled={p.disabled || busy} aria-busy={busy} aria-label={p.label}
      onClick={p.onClick && (async () => { setBusy(true); try { await p.onClick!(); } finally { if (alive.current) setBusy(false); } })}>
      <span>{p.children}</span>
    </button>
  );
}

/** A form that shows its own error and blocks double submits. */
export function Form(p: { children: ComponentChildren; submit: string; onSubmit: (data: Record<string, string>) => Promise<unknown>; kind?: "main" | "soft" | "danger"; onCancel?: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form class="form" onSubmit={async (e) => {
      e.preventDefault();
      if (busy) return;
      setBusy(true); setError("");
      try { await p.onSubmit(Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)) as Record<string, string>); } catch (err) { setError((err as Error).message); }
      setBusy(false);
    }}>
      {p.children}
      <p class="error" role="alert">{error}</p>
      <div class="actions">
        <button class={`btn ${p.kind ?? "main"} ${busy ? "busy" : ""}`} disabled={busy}><span>{p.submit}</span></button>
        {p.onCancel && <button type="button" class="btn soft" onClick={p.onCancel}><span>{t("cancel")}</span></button>}
      </div>
    </form>
  );
}

export function Field({ label, hint, area, prefix, ...rest }: { label: string; hint?: string; area?: boolean; prefix?: string } & Record<string, any>) {
  const Tag = area ? "textarea" : "input";
  return (
    <label class="field">
      <span>{label}</span>
      <span class={prefix ? "with-prefix" : undefined}>{prefix && <i>{prefix}</i>}<Tag {...(rest as any)} /></span>
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Choice({ label, name, value, options }: { label: string; name: string; value: string; options: [string, string][] }) {
  return <label class="field"><span>{label}</span><select name={name}>{options.map(([v, text]) => <option key={v} value={v} selected={v === value}>{text}</option>)}</select></label>;
}
export const MoneyField = ({ currency, value, ...p }: { label: string; name: string; currency: string; value?: number; hint?: string; required?: boolean }) =>
  <Field {...p} prefix={currency === "EUR" ? "€" : currency} inputMode="decimal" autocomplete="off" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={value === undefined ? "" : String(value)} required />;

export function Check({ children, ...rest }: { children: ComponentChildren } & Record<string, any>) {
  return <label class="check"><input type="checkbox" {...rest} /><span>{children}</span></label>;
}

/** Bottom sheet on phones, dialog on larger screens. One at a time, closes with Escape or a tap outside. */
export function Sheet({ title, children, onClose }: { title: string; children: ComponentChildren; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const leave = () => {
    if (closing.current) return;
    closing.current = true;
    const d = ref.current!;
    d.classList.add("leaving");
    const done = () => { d.close(); onClose(); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) done(); else setTimeout(done, 180);
  };
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector("h2")?.focus();
    // The phone's back button closes the sheet instead of leaving the page.
    history.pushState({ sheet: true }, "");
    const back = () => leave();
    addEventListener("popstate", back);
    return () => {
      removeEventListener("popstate", back);
      if (d.open) d.close();
      if (history.state?.sheet) history.back();
    };
  }, []);
  return (
    <dialog ref={ref} class="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); leave(); }} onPointerDown={(e) => { if (e.target === ref.current) leave(); }}>
      <div class="sheet-in">
        <header><h2 tabIndex={-1}>{title}</h2><button class="round" onClick={leave} aria-label={t("close")}><Icon name="x" /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export function Pic({ src, category, size = "m", alt = "" }: { src?: string | null; category?: string; size?: "s" | "m" | "l"; alt?: string }) {
  return (
    <span class={`pic ${size}`}>
      {src ? <img src={src} alt={alt} loading="lazy" decoding="async" /> : <Icon name={categoryIcon[category ?? "other"] ?? "pack"} size={size === "l" ? 72 : size === "s" ? 22 : 28} weight={size === "l" ? 1 : 1.5} />}
    </span>
  );
}

export function Stars({ n }: { n: number }) {
  return <span class="stars" role="img" aria-label={t("stars", { n })}>{[1, 2, 3, 4, 5].map((i) => <span key={i} class={i <= n ? "on" : ""}><Icon name="star" size={16} /></span>)}</span>;
}

export function Empty({ children }: { children: ComponentChildren }) {
  return <p class="empty">{children}</p>;
}

export function CopyBox({ text, long }: { text: string; long?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <div class={`copybox ${long ? "long" : ""}`}>
      <code>{text}</code>
      <button class="btn soft" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* selectable by hand */ } }}>
        <span><Icon name={done ? "check" : "copy"} size={18} />{done ? t("copied") : t("copy")}</span>
      </button>
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  return <div class="toasts" role="status" aria-live="polite">{toast && <div key={toast.id} class={`toast ${toast.bad ? "bad" : ""}`}>{toast.text}</div>}</div>;
}

export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg class="mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><path class="them" d="M4 8l10 2.500 8 6 8 3.500" /><path class="you" d="M4 32l10-2.500 8-6 8-3.500" /><circle cx="33" cy="20" r="4.500" /></svg>
);
