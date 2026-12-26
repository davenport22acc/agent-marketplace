import { useEffect, useState } from "preact/hooks";
import { api, ApiError, type Me } from "./api.ts";
import { lang, setLang, t } from "./i18n.ts";

type State = { me: Me | null; ready: boolean; online: boolean; path: string; toast: { text: string; href?: string; bad?: boolean; id: number } | null; failed: boolean };
let state: State = { me: null, ready: false, online: true, path: location.pathname, toast: null, failed: false };
const listeners = new Set<() => void>();
export const get = () => state;
export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export function useApp() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return state;
}

// ------------------------------------------------------------ navigation
export function go(path: string, replace = false) {
  if (path === location.pathname + location.search) { scrollTo({ top: 0, behavior: "smooth" }); return; }
  history[replace ? "replaceState" : "pushState"](null, "", path);
  set({ path: location.pathname, toast: null });
  scrollTo(0, 0);
}
addEventListener("popstate", () => { if (location.pathname !== state.path) set({ path: location.pathname, toast: null }); });
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a");
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.origin !== location.origin || a.hasAttribute("data-out") || a.hasAttribute("download")) return;
  e.preventDefault();
  go(a.pathname + a.search + a.hash);
});

// ------------------------------------------------------------ data
export function accept(me: Me) {
  if (me.user.locale !== lang) setLang(me.user.locale);
  set({ me, ready: true, failed: false });
}

let loading: Promise<void> | null = null;
let again = false;
export function refresh(): Promise<void> {
  if (loading) { again = true; return loading; }
  loading = api<Me & { signedOut?: boolean }>("/me").then((r) => (r.signedOut ? set({ me: null, ready: true, failed: false }) : accept(r)), (error: ApiError) => {
    if (error.status === 401) { set({ me: null, ready: true, failed: false }); disconnect(); } else set({ failed: !state.me, ready: true });
  }).finally(() => {
    loading = null;
    if (again) { again = false; void refresh(); }
  });
  return loading;
}

/** Runs an action whose answer is the new overall state. Shows the reason if it fails. */
export async function act(path: string, body: unknown = {}, done?: string): Promise<boolean> {
  try {
    const result = await api(path, body);
    if (result.user) accept(result);
    if (result.result?.dealId) go(`/deals/${result.result.dealId}`);
    if (done) toast(done);
    return true;
  } catch (error) {
    toast((error as Error).message, undefined, true);
    if ((error as ApiError).status === 409) void refresh();
    return false;
  }
}

let toastId = 0;
export function toast(text: string, href?: string, bad = false) {
  const id = ++toastId;
  set({ toast: { text, href, bad, id } });
  setTimeout(() => { if (state.toast?.id === id) set({ toast: null }); }, bad ? 6000 : 3600);
}

// ------------------------------------------------------------ live updates
let socket: WebSocket | null = null;
let wait = 1000;
let timer = 0;
export function connect() {
  if (socket || !state.me) return;
  const s = (socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/live`));
  const beat = setInterval(() => s.readyState === 1 && s.send("ping"), 30_000);
  s.onopen = () => { wait = 1000; if (!state.online) { set({ online: true }); void refresh(); } };
  s.onmessage = (e) => { if (e.data !== "pong") void refresh(); };
  s.onclose = () => {
    clearInterval(beat);
    if (socket !== s) return;
    socket = null;
    if (!state.me) return;
    if (wait > 2000) set({ online: false });
    clearTimeout(timer);
    timer = window.setTimeout(connect, wait);
    wait = Math.min(wait * 2, 20_000);
  };
}
export function disconnect() {
  const s = socket;
  socket = null;
  clearTimeout(timer);
  s?.close();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && state.me) { void refresh(); connect(); } });
addEventListener("online", () => { wait = 1000; connect(); });

export async function signOut() {
  await api("/logout", {}).catch(() => {});
  disconnect();
  set({ me: null });
  go("/");
}

export async function startPractice() {
  try { await api("/practice", { locale: lang }); } catch (e) { toast((e as Error).message, undefined, true); return; }
  await refresh();
  go("/");
}
export { t };
