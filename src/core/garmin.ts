import type { Activity, ISODate, Session, State } from './types';
import { buildWorkout, type Workout } from './workout';
import { addActivity, sportOf, toActivity, type Raw } from './files';
import { split } from './load';
import { replan } from './engine';
import { profile } from './profile';
import { addDays, today, zurichToMs } from './dates';

/* Garmin offers its own connection to companies only. Intervals.icu is free, is linked to Garmin, and lets
   each person use their own key. This file holds the rules. Nothing here talks to the network. */

/** How many days of the plan are sent ahead. */
export const AHEAD = 7;
const TAG = 'mycoach:';
export interface Wellness { date: ISODate; sleep?: number; score?: number; rhr?: number; hrv?: number; steps?: number }
export interface IcuEvent { id: number | string; external_id?: string | null; start_date_local?: string }
export interface EventBody { category: 'WORKOUT'; type: string; name: string; description: string; start_date_local: string; moving_time: number; external_id: string }

// ---- plan to calendar
const TYPE: Partial<Record<Session['sport'], string>> = { home: 'WeightTraining', gym: 'WeightTraining', hiit: 'HighIntensityIntervalTraining', mobility: 'Yoga', run: 'Run', bike: 'Ride', brick: 'Ride', swim: 'Swim' };
const long = (s: number) => { const x = Math.max(10, Math.round(s / 10) * 10), m = Math.floor(x / 60), r = x % 60; return `${m ? m + 'm' : ''}${r ? r + 's' : ''}`; };
/** Timed steps a watch can follow. Repeated pairs become one block. */
export function stepText(w: Workout): string {
  const l = w.items.map((i) => ({ n: i.name.replace(/ \d+ of \d+$/, ''), t: long(i.secs ?? 0), hr: i.hr }));
  const line = (x: (typeof l)[number]) => `- ${x.n} ${x.t}${x.hr ? ` ${x.hr[0]}-${x.hr[1]}% HR` : ''}`; const same = (a: number, b: number) => l[a] && l[b] && line(l[a]) === line(l[b]);
  const out: string[] = []; let i = 0;
  while (i < l.length) { let n = 1; while (same(i, i + n * 2) && same(i + 1, i + n * 2 + 1)) n++; if (n > 1) { out.push('', `${n}x`, line(l[i]), line(l[i + 1]), ''); i += n * 2; } else out.push(line(l[i++])); }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Exercises as plain sentences, so they are never mistaken for timed steps. */
export function listText(w: Workout): string {
  const part = { warm: 'Warm-up', main: 'Main part', cool: 'Cooldown' } as const; const out: string[] = []; let was = '';
  for (const i of w.items) {
    if (w.mode !== 'list' && i.part !== was) { out.push(`${out.length ? '\n' : ''}${part[i.part]}${w.mode === 'circuit' && i.part === 'main' && w.rounds ? `, ${w.rounds} rounds` : ''}`); was = i.part; }
    if (w.mode === 'list') { out.push(`${i.name}${i.note ? `. ${i.note}` : ''}`); continue; }
    const amt = i.reps !== undefined ? `${i.reps} reps` : i.secs ? (i.secs >= 90 ? `${Math.round(i.secs / 60)} minutes` : `${i.secs} seconds`) : ''; out.push(`${i.name}: ${[i.sets > 1 ? `${i.sets} sets of ${amt}` : amt, i.kg ? `${i.kg} kg` : '', i.side ? 'each side' : ''].filter(Boolean).join(', ')}`);
  }
  return out.join('\n');
}
const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
/** Leaves out the reasons, notes, shifts and health details on purpose. */
export function eventFor(st: State, s: Session): EventBody | null {
  const type = TYPE[s.sport]; if (!type) return null; const w = buildWorkout(st, s);
  const b = { category: 'WORKOUT' as const, type, name: s.title, description: w.mode === 'steps' && s.variant !== 'skills' ? stepText(w) : listText(w), start_date_local: `${s.date}T${s.start ?? '00:00'}:00`, moving_time: s.minutes * 60 };
  return { ...b, external_id: `${TAG}${s.id}:${hash(JSON.stringify(b))}` };
}
const own = (e: IcuEvent) => typeof e.external_id === 'string' && e.external_id.startsWith(TAG); const sid = (x: string) => x.slice(TAG.length, x.lastIndexOf(':'));
export type Scope = 'all' | 'cardio' | 'off';
/** Compares the plan with the calendar. Only entries this app made are ever changed or removed. */
export function planOps(st: State, events: IcuEvent[], scope: Scope): { add: EventBody[]; change: { id: IcuEvent['id']; body: EventBody }[]; remove: IcuEvent['id'][] } {
  const from = today(), to = addDays(from, AHEAD - 1); const rest = (d: ISODate) => !!st.medicalHold || st.pause.some((p) => d >= p.from && (!p.to || d <= p.to));
  const want = new Map<string, EventBody>(); if (st.approved && scope !== 'off') for (const s of st.sessions) if (s.status === 'planned' && s.date >= from && s.date <= to && !rest(s.date) && (scope === 'all' || ['run', 'bike', 'swim', 'brick'].includes(s.sport))) { const b = eventFor(st, s); if (b) want.set(s.id, b); }
  const done = new Set(st.sessions.filter((s) => s.status === 'done').map((s) => s.id)); const ops: ReturnType<typeof planOps> = { add: [], change: [], remove: [] }; const seen = new Set<string>();
  for (const e of events) { if (!own(e) || (e.start_date_local ?? '').slice(0, 10) < from) continue; const k = sid(e.external_id!); const b = want.get(k); if (b && !seen.has(k)) { seen.add(k); if (b.external_id !== e.external_id) ops.change.push({ id: e.id, body: b }); } else if (!done.has(k)) ops.remove.push(e.id); }
  for (const [k, b] of want) if (!seen.has(k)) ops.add.push(b);
  return ops;
}

// ---- watch to history
const num = (x: unknown) => (typeof x === 'number' && isFinite(x) && x > 0 ? x : undefined);
/** One activity from Intervals.icu, or null when it holds no usable data. */
export function fromIcu(x: any, age: number | null): Activity | null {
  if (!x || typeof x !== 'object' || (typeof x.id !== 'string' && typeof x.id !== 'number')) return null; const secs = num(x.moving_time) ?? num(x.elapsed_time); const type = String(x.type ?? ''); if (!secs || secs < 120 || type === 'Transition') return null;
  const loc = typeof x.start_date_local === 'string' ? x.start_date_local : ''; const epoch = typeof x.start_date === 'string' ? Date.parse(x.start_date) : /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(loc) ? zurichToMs(loc.slice(0, 10), loc.slice(11, 16)) : NaN; if (!isFinite(epoch)) return null;
  const sport = /HighIntensity|Crossfit/i.test(type) ? 'hiit' : type === 'Workout' ? 'gym' : sportOf(type); const raw: Raw = { sport, epoch, minutes: secs / 60, km: num(x.distance) ? x.distance / 1000 : undefined, hr: num(x.average_heartrate) ? Math.round(x.average_heartrate) : undefined, ascent: num(x.total_elevation_gain) ? Math.round(x.total_elevation_gain) : undefined, name: String(x.name || type || 'Garmin activity').slice(0, 60), source: 'garmin' };
  const a = { ...toActivity(raw, age), extId: `icu:${x.id}` }; const rpe = num(x.icu_rpe) ?? num(x.perceived_exertion); if (!rpe || rpe > 10) return a;
  const load = Math.round(a.minutes * rpe), [u, l] = split(a.sport, a.sport === 'gym' ? 'full' : 'cardio'); return { ...a, rpe, load, upper: Math.round(load * u), lower: Math.round(load * l) };
}
/** Adds everything new in one go, ticks off planned sessions and replans once. `seen` keeps deleted ones deleted. */
export function takeActivities(st: State, list: unknown[], seen: string[]): { state: State; seen: string[]; added: number; ticked: number; locked: number } {
  const age = profile(st.answers).age; let s = st, added = 0, ticked = 0, locked = 0; const ids = new Set(seen);
  for (const x of list as any[]) {
    const a = fromIcu(x, age); if (!a) { if (x?.source === 'STRAVA') locked++; continue; } if (ids.has(a.extId!) || s.activities.some((y) => y.extId === a.extId)) continue; ids.add(a.extId!);
    const r = addActivity(s, a); s = r.state; if (r.result === 'duplicate') continue; added++; if (r.session) ticked++;
  }
  if (added && s.approved) s = replan(s, 'new activities arrived from your watch', 'Garmin activities');
  return { state: s, seen: [...ids].slice(-400), added, ticked, locked };
}
export function takeWellness(list: unknown): Wellness[] {
  return (Array.isArray(list) ? list : []).flatMap((x: any) => { if (!x || typeof x.id !== 'string') return []; const w: Wellness = { date: x.id.slice(0, 10), sleep: num(x.sleepSecs) ? Math.round(x.sleepSecs / 60) : undefined, score: num(x.sleepScore), rhr: num(x.restingHR), hrv: num(x.hrv), steps: num(x.steps) }; return w.sleep || w.rhr || w.hrv || w.steps ? [w] : []; }).sort((a, b) => a.date.localeCompare(b.date)).slice(-28);
}
/** A suggestion for the sleep question, from 1 to 5. The person still decides. */
export function sleepGrade(w?: Wellness): number | null {
  if (w?.score) return w.score >= 85 ? 5 : w.score >= 75 ? 4 : w.score >= 60 ? 3 : w.score >= 45 ? 2 : 1;
  if (!w?.sleep) return null; const h = w.sleep / 60; return h >= 8 ? 5 : h >= 7 ? 4 : h >= 6 ? 3 : h >= 5 ? 2 : 1;
}
