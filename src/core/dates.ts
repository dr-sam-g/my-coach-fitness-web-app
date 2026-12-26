import type { ISODate } from './types';
export const TZ = 'Europe/Zurich';
const p2 = (n: number) => String(n).padStart(2, '0');
let fakeNow: number | null = null;
export const setNow = (ms: number | null) => { fakeNow = ms; };
export const nowMs = () => fakeNow ?? Date.now();
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** Wall-clock parts in Zurich for a moment in time. */
export function zurich(ms: number) {
  const o: Record<string, string> = {};
  for (const p of fmt.formatToParts(ms)) o[p.type] = p.value;
  return { date: `${o.year}-${o.month}-${o.day}`, time: `${o.hour}:${o.minute}`, sec: +o.second };
}
export const today = (): ISODate => zurich(nowMs()).date;
export const nowMin = () => toMin(zurich(nowMs()).time);
/** Zurich wall-clock time to epoch ms, correct across summer time changes. */
export function zurichToMs(date: ISODate, time: string): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const off = (ms: number) => { const z = zurich(ms); return Date.parse(`${z.date}T${z.time}:00Z`) - Math.floor(ms / 60000) * 60000; };
  let t = guess - off(guess);
  t = guess - off(t);
  return t;
}
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
export const toTime = (m: number) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${p2(Math.floor(x / 60))}:${p2(x % 60)}`; };
const day = (d: ISODate) => Date.parse(d + 'T00:00:00Z');
export const addDays = (d: ISODate, n: number): ISODate => new Date(day(d) + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a: ISODate, b: ISODate) => Math.round((day(a) - day(b)) / 864e5);
/** 0 = Monday … 6 = Sunday */
export const dow = (d: ISODate) => (new Date(day(d)).getUTCDay() + 6) % 7;
export const monday = (d: ISODate) => addDays(d, -dow(d));
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const nice = (d: ISODate) => `${DAYS[dow(d)]} ${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
export function relDay(d: ISODate) { const n = diffDays(d, today()); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : nice(d); }
export const validDate = (s: unknown): s is ISODate => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(day(s)) && new Date(day(s)).toISOString().slice(0, 10) === s;
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
