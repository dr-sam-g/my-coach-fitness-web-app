import { useEffect, useReducer } from 'preact/hooks';
import type { State } from '../core/types';
import { freshState, rollover } from '../core/engine';
import { setClock } from '../core/planner';
import { nowMin, today } from '../core/dates';
import { withPrefill } from '../data/questions';

// ---- device storage
const DB = 'my-coach', KEY = 'state';
let dbp: Promise<IDBDatabase> | null = null;
const open = () => (dbp ??= new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; }));
async function idb<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', mode); const r = f(t.objectStore('kv')); t.oncomplete = () => ok(r.result as T); t.onerror = t.onabort = () => no(t.error); }); }
export const kvGet = <T,>(k: string) => idb<T | undefined>('readonly', (s) => s.get(k));
export const kvSet = (k: string, v: unknown) => idb<void>('readwrite', (s) => s.put(v, k));

let st: State = freshState(); let loaded = false; export let saveError = false;
const subs = new Set<() => void>(); const ping = () => subs.forEach((f) => f());
const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('my-coach') : null;
let chain: Promise<unknown> = Promise.resolve();
function save() { const snap = st; chain = chain.then(() => (snap === st ? kvSet(KEY, st).then(() => { if (saveError) { saveError = false; ping(); } chan?.postMessage('saved'); }) : undefined)).catch(() => { if (!saveError) { saveError = true; ping(); } }); return chain; }
export const flushed = () => chain;
export const get = () => st;
export function set(f: (s: State) => State) { const n = f(st); if (n === st) return; st = n; ping(); void save(); }
export function useStore(): State { const [, r] = useReducer((x: number) => x + 1, 0); useEffect(() => { subs.add(r as () => void); return () => void subs.delete(r as () => void); }, []); return st; }
export function useTick(ms: number) { const [, r] = useReducer((x: number) => x + 1, 0); useEffect(() => { const t = setInterval(() => (r as () => void)(), ms); return () => clearInterval(t); }, [ms]); }
/** Fill in anything a newer version added, so old saves keep working. */
export function migrate(s: any): State { const f = freshState(); return { ...f, ...s, rules: s.rules ?? 1, answers: withPrefill(s.answers ?? {}), settings: { ...f.settings, ...s.settings, reminders: { ...f.settings.reminders, ...s.settings?.reminders } } }; }
export async function load() {
  setClock(nowMin);
  try { const s = await kvGet<State>(KEY); if (s) st = migrate(s); } catch { saveError = true; }
  loaded = true; wake();
  chan?.addEventListener('message', async () => { try { const s = await kvGet<State>(KEY); if (s && JSON.stringify(s) !== JSON.stringify(st)) { st = migrate(s); ping(); } } catch { /* the other window keeps its copy */ } });
}
let day = '';
/** On open and whenever the app returns to the front: roll the calendar forward. */
export function wake() { if (!loaded) return; const t = today(); if (t !== day) { day = t; set(rollover); ping(); } }

// ---- navigation: the address after # is the screen
export interface Route { tab: string; path: string[] }
export const route = (): Route => { const p = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean); return { tab: p[0] || 'today', path: p.slice(1) }; };
export const go = (to: string, replace = false) => { const h = '#/' + to.split('/').map(encodeURIComponent).join('/'); if (h === location.hash) return; if (replace) { history.replaceState(null, '', h); dispatchEvent(new HashChangeEvent('hashchange')); } else { depth++; location.hash = h; } };
let depth = 0;
export const back = (fallback = 'today') => { if (depth > 0) { depth--; history.back(); } else go(fallback, true); };
export function useRoute() { const [, r] = useReducer((x: number) => x + 1, 0); useEffect(() => { const f = () => { (r as () => void)(); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []); return route(); }

// ---- short messages
export interface Toast { id: number; text: string; act?: { label: string; run: () => void } }
let toasts: Toast[] = []; let tid = 0;
export const getToasts = () => toasts;
export function toast(text: string, act?: Toast['act']) { const id = ++tid; toasts = [...toasts.slice(-1), { id, text, act }]; ping(); setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); ping(); }, act ? 7000 : 4000); }
export const dropToast = (id: number) => { toasts = toasts.filter((t) => t.id !== id); ping(); };

export function download(name: string, text: string, type: string) {
  const file = new File([text], name, { type });
  // the share sheet is the only dependable way to save a file from an iPhone home screen app
  if (standalone() && navigator.canShare?.({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
