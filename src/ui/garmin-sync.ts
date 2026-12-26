import { useEffect, useReducer } from 'preact/hooks';
import { AHEAD, planOps, takeActivities, takeWellness, type IcuEvent, type Scope, type Wellness } from '../core/garmin';
import { addDays, nowMs, today } from '../core/dates';
import { get, kvGet, kvSet, set, toast } from './store';

/* The key and the sleep and heart data live beside the app state, never inside it,
   so backups and "Copy for Claude" cannot contain them. */
export interface Link { key: string; scope: Scope; body: boolean; seen: string[]; since: string; at: number; err: string; well: Wellness[]; locked: number }
const K = 'garmin', BASE = 'https://intervals.icu/api/v1/athlete/0';
let link: Link | null = null, busy: Promise<string> | null = null, timer: ReturnType<typeof setTimeout> | undefined; const subs = new Set<() => void>();
const put = (l: Link | null) => { link = l; subs.forEach((f) => f()); void kvSet(K, l).catch(() => {}); };
export const getLink = () => link; export const isBusy = () => !!busy;
export function useLink() { const [, r] = useReducer((x: number) => x + 1, 0); useEffect(() => { const f = r as () => void; subs.add(f); return () => void subs.delete(f); }, []); return link; }
export const setLink = (x: Partial<Link>) => { if (link) put({ ...link, ...x }); };

class Refused extends Error { }
async function call(key: string, path: string, method = 'GET', body?: unknown): Promise<any> {
  let r: Response; const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 25000);
  try { r = await fetch(BASE + path, { method, headers: { authorization: 'Basic ' + btoa('API_KEY:' + key), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal }); } catch { throw new Error('Intervals.icu cannot be reached. Check your connection and try again.'); } finally { clearTimeout(t); }
  if (r.status === 401 || r.status === 403) throw new Refused('Intervals.icu does not accept this key. Copy it again from its settings page.');
  if (r.status === 429) throw new Error('Intervals.icu is busy. Try again in a few minutes.'); if (method === 'DELETE' && r.status === 404) return null; if (!r.ok) throw new Error(`Intervals.icu answered with error ${r.status}. Try again later.`);
  return r.json().catch(() => null);
}
const events = (key: string) => call(key, `/events?oldest=${today()}&newest=${addDays(today(), 60)}`).then((x) => (Array.isArray(x) ? (x as IcuEvent[]) : []));
async function send(key: string, scope: Scope): Promise<number> {
  const o = planOps(get(), await events(key), scope);
  for (const id of o.remove) await call(key, `/events/${id}`, 'DELETE'); for (const c of o.change) await call(key, `/events/${c.id}`, 'PUT', c.body); for (const b of o.add) await call(key, '/events?upsertOnUid=false', 'POST', b);
  return o.add.length + o.change.length + o.remove.length;
}
async function run(): Promise<string> {
  const l = link; if (!l) return ''; const now = today(); const msg: string[] = [];
  const acts = await call(l.key, `/activities?oldest=${l.at ? addDays(now, -10) : l.since}&newest=${addDays(now, 1)}`); if (link?.key !== l.key) return '';
  let got = { added: 0, ticked: 0, locked: 0, seen: l.seen }; set((s) => { const r = takeActivities(s, Array.isArray(acts) ? acts.slice().reverse() : [], l.seen); got = r; return r.state; }); setLink({ seen: got.seen, locked: got.locked });
  if (got.added) msg.push(`${got.added} new ${got.added === 1 ? 'activity' : 'activities'}${got.ticked ? `, ${got.ticked} planned ${got.ticked === 1 ? 'session' : 'sessions'} ticked off` : ''}.`);
  if (l.body) { const w = takeWellness(await call(l.key, `/wellness?oldest=${addDays(now, -27)}&newest=${now}`)); if (link?.key === l.key) setLink({ well: w }); }
  if (link?.key === l.key && (await send(l.key, link.scope))) msg.push('Your plan is up to date in the calendar.');
  if (link?.key === l.key) setLink({ at: nowMs(), err: '' }); return msg.join(' ') || 'Everything is up to date.';
}
/** Runs once at a time. Errors are kept so the Garmin page can show them. */
export function syncNow(): Promise<string> {
  if (busy) return busy; const p = run().catch((e: Error) => { setLink({ err: e.message }); throw e; }).finally(() => { busy = null; subs.forEach((f) => f()); }); busy = p; subs.forEach((f) => f()); return p;
}
export async function connect(raw: string): Promise<string> {
  const key = raw.trim(); if (!/^[\x21-\x7e]{10,200}$/.test(key)) throw new Error('This does not look like a key. Copy only the key itself.');
  await call(key, `/events?oldest=${today()}&newest=${today()}`); put({ key, scope: 'all', body: true, seen: [], since: addDays(today(), -28), at: 0, err: '', well: [], locked: 0 }); return syncNow();
}
/** Takes this app's own planned workouts out of the calendar, then forgets the key. */
export async function disconnect(): Promise<string> {
  const l = link; if (!l) return ''; clearTimeout(timer); await busy?.catch(() => {}); let left = false; try { await send(l.key, 'off'); } catch { left = true; } put(null); return left ? 'Disconnected. Planned workouts may still be in Intervals.icu.' : 'Disconnected.';
}
export const forget = () => { clearTimeout(timer); put(null); };
const quiet = () => { if (!link || busy || !navigator.onLine) return; void syncNow().then((m) => { if (/activit/.test(m)) toast(m); }).catch(() => {}); };
/** A few seconds after the plan changes. */
export function planSoon() { clearTimeout(timer); if (link && !link.err) timer = setTimeout(quiet, 4000); }
export async function startGarmin() {
  try { const l = await kvGet<Link | null>(K); if (l?.key) { link = l; subs.forEach((f) => f()); } } catch { /* storage problem is shown elsewhere */ }
  const look = () => { if (document.visibilityState === 'visible' && link && Math.abs(nowMs() - link.at) > 10 * 60000) quiet(); }; document.addEventListener('visibilitychange', look); look();
}
export { AHEAD };
