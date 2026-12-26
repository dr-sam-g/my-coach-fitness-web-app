import type { ISODate, State } from './types';
import { addDays, diffDays, monday, today } from './dates';
import { profile } from './profile';

/** Days in a row with any session. Paused days neither count nor break it; today is allowed to be open. */
export function streak(st: State): { now: number; best: number } {
  const done = new Set(st.activities.map((a) => a.date)); if (!done.size) return { now: 0, best: 0 };
  const paused = (d: ISODate) => st.pause.some((x) => d >= x.from && (!x.to || d <= x.to)); const t = today(); const per = st.plans.find((p) => p.kind === 'home')?.perWeek ?? Math.min(7, st.plans.reduce((x, p) => x + p.perWeek, 0));
  // plans with fewer days a week may rest on days with nothing planned
  const rest = (d: ISODate) => per < 7 && d < t && !st.sessions.some((s) => s.date === d && s.status !== 'skipped');
  const run = (from: ISODate) => { let n = 0; for (let d = from; diffDays(from, d) < 4000; d = addDays(d, -1)) { if (done.has(d)) n++; else if (paused(d) || rest(d)) { if (diffDays(from, d) > 3650) break; } else break; if (d < first) break; } return n; };
  const first = [...done].sort()[0]; const now = done.has(t) ? run(t) : run(addDays(t, -1)); let best = now; for (const d of done) if (!done.has(addDays(d, 1))) best = Math.max(best, run(d));
  return { now, best };
}
export function weekTotals(st: State, weeks = 8) {
  const w0 = addDays(monday(today()), -(weeks - 1) * 7); const kinds = ['home', 'run', 'swim', 'bike', 'hiit', 'mobility', 'gym', 'other'] as const;
  return Array.from({ length: weeks }, (_, i) => { const w = addDays(w0, i * 7), e = addDays(w, 6); const by: Record<string, number> = Object.fromEntries(kinds.map((k) => [k, 0])); let mins = 0, n = 0; for (const a of st.activities) if (a.date >= w && a.date <= e) { const k = a.sport === 'brick' || a.sport === 'race' ? 'bike' : a.sport; by[k] = (by[k] ?? 0) + a.load; mins += a.minutes; n++; } const plan = st.sessions.filter((s) => s.date >= w && s.date <= e).reduce((x, s) => x + s.load, 0); return { week: w, by, total: Object.values(by).reduce((x, y) => x + y, 0), mins, n, plan }; });
}
export function planLoads(st: State, from: ISODate, to: ISODate) {
  return st.plans.map((p) => { const s = st.sessions.filter((x) => x.date >= from && x.date <= to && x.countsFor.includes(p.id) && x.status !== 'skipped'); return { plan: p, planned: s.length, done: s.filter((x) => x.status === 'done').length, load: Math.round(s.reduce((x, y) => x + y.load / y.countsFor.length, 0)), doneLoad: Math.round(st.activities.filter((a) => a.date >= from && a.date <= to && a.countsFor.includes(p.id)).reduce((x, a) => x + a.load / a.countsFor.length, 0)) }; });
}
/** Best clean set per day for one exercise, plus test results. */
export function series(st: State, id: 'pull_up' | 'push_up' | 'dead_hang'): { date: ISODate; v: number }[] {
  const by = new Map<ISODate, number>(); const same: Record<string, string[]> = { pull_up: ['pull_up', 'pause_pull', 'chest_bar'], push_up: ['push_up', 'slow_push', 'close_push'], dead_hang: ['dead_hang'] }; const tk = { pull_up: 'pullups', push_up: 'pushups', dead_hang: 'hang' }[id] as 'pullups';
  const up = (d: ISODate, v: number) => { if (v >= 0) by.set(d, Math.max(by.get(d) ?? 0, v)); };
  for (const t of st.tests) if (t[tk] !== undefined) up(t.date, t[tk]!); for (const a of st.activities) for (const l of a.exercises ?? []) if (same[id].includes(l.id)) for (const s of l.sets) up(a.date, (id === 'dead_hang' ? s.secs : s.reps) ?? 0);
  return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, v }));
}
export interface Badge { id: string; name: string; how: string; got: boolean; prog: number }
export function badges(st: State): Badge[] {
  const n = st.activities.length, s = streak(st); const b = st.best; const mins = st.activities.reduce((x, a) => x + a.minutes, 0); const sports = new Set(st.activities.map((a) => a.sport)); const early = st.activities.filter((a) => a.start && a.start < '07:00').length; const km = (k: string) => st.activities.filter((a) => a.sport === k).reduce((x, a) => x + (a.km ?? 0), 0);
  const mk = (id: string, name: string, how: string, v: number, goal: number): Badge => ({ id, name, how, got: v >= goal, prog: Math.min(1, v / goal) });
  return [mk('first', 'Lights on', 'Finish your first session', n, 1), mk('s3', 'Three in a row', '3-day streak', s.best, 3), mk('s7', 'Full week', '7-day streak', s.best, 7), mk('s30', 'Month of mornings', '30-day streak', s.best, 30), mk('s100', 'Hundred days', '100-day streak', s.best, 100), mk('n25', 'Regular', '25 sessions', n, 25), mk('n100', 'Furniture', '100 sessions', n, 100), mk('early', 'Before the birds', '10 sessions before 7:00', early, 10), mk('h10', 'Ten hours', '10 hours trained', mins, 600), mk('pull1', 'Over the bar', 'First clean pull-up', b.pull_up ?? 0, 1), mk('pull5', 'High five', '5 clean pull-ups', b.pull_up ?? 0, 5), mk('pull10', 'Double figures', '10 clean pull-ups', b.pull_up ?? 0, 10), mk('push20', 'Solid ground', '20 clean push-ups', b.push_up ?? 0, 20), mk('push40', 'Floor manager', '40 clean push-ups', b.push_up ?? 0, 40), mk('hang60', 'Coat hook', '60-second dead hang', b.dead_hang ?? 0, 60), mk('hs', 'Other way up', '10-second wall handstand', b.hs_hold ?? 0, 10), mk('multi', 'Mixed bag', 'Log 4 different sports', sports.size, 4), mk('run50', 'Fifty on foot', '50 km of running', km('run'), 50), mk('bike200', 'Two hundred on wheels', '200 km of cycling', km('bike'), 200), mk('swim5', 'Pool regular', '5 km of swimming', km('swim'), 5)];
}
export function coachLine(st: State, ctx: 'start' | 'rest' | 'done' | 'missed' | 'paused'): string {
  const style = profile(st.answers).style; const L: Record<string, Record<string, string>> = {
    calm: { start: 'Take your time. A few good minutes are enough.', rest: 'Easy today. Resting well is part of training.', done: 'Nicely done. That is today taken care of.', missed: 'Yesterday is gone and that is fine. Today is a fresh start.', paused: 'Rest and get well. Your streak is waiting.' },
    direct: { start: 'Short session. Start now.', rest: 'Easy day. Keep it easy.', done: 'Done. See you tomorrow.', missed: 'Missed one. Move on.', paused: 'Paused. Recover.' },
    lively: { start: 'Let’s wake those shoulders up!', rest: 'Loosen up, shake it out, enjoy it!', done: 'Yes! Another one in the bank!', missed: 'New day, new go. You’ve got this!', paused: 'Feet up! The streak will keep.' } };
  return (L[style] ?? L.calm)[ctx];
}
export function weekSummary(st: State) { const w = monday(today()); const a = st.activities.filter((x) => x.date >= w); const s = st.sessions.filter((x) => x.date >= w && x.date <= addDays(w, 6)); return { done: a.length, planned: s.filter((x) => x.status !== 'skipped').length, minutes: a.reduce((x, y) => x + y.minutes, 0), load: a.reduce((x, y) => x + y.load, 0), planLoad: s.filter((x) => x.status !== 'skipped').reduce((x, y) => x + y.load, 0) }; }
/** Only what was really tested or logged. Levels the coach assumes are never shown as personal bests. */
export function proven(st: State): Record<string, number> {
  const keys = new Set<string>(); const map = { pushups: 'push_up', pullups: 'pull_up', hang: 'dead_hang', plank: 'plank' } as const;
  for (const t of st.tests) for (const [k, id] of Object.entries(map)) if (Number(t[k as keyof typeof map]) > 0) keys.add(id);
  for (const a of st.activities) for (const l of a.exercises ?? []) if (l.form === 'clean' && !l.pain) keys.add(l.id);
  return Object.fromEntries(Object.entries(st.best).filter(([k]) => keys.has(k)));
}
