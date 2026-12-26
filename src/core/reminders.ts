import type { State } from './types';
import { profile } from './profile';
import { shiftOn } from './planner';
import { addDays, dow, nowMs, today, toMin, toTime, zurichToMs } from './dates';
export type Kind = 'daily' | 'upcoming' | 'missed' | 'weekly';
export interface Reminder { at: string; kind: Kind }
/** Works out reminder moments on the phone. Only the time and the kind ever leave the device. */
export function reminders(st: State, days = 21): Reminder[] {
  const p = profile(st.answers), r = st.settings.reminders, t0 = today(), out: { d: string; m: number; kind: Kind }[] = []; if (!st.approved) return [];
  const over = st.settings.overtime * 60, qf = toMin(st.settings.quietFrom), qt = toMin(st.settings.quietTo);
  const work = (d: string): [number, number][] => { // busy or asleep, minutes on that day
    const l: [number, number][] = []; const one = (day: string, off: number) => { const s = shiftOn(st, p, day); if (!s || s.kind === 'oncall') return; const a = toMin(s.start) + off; let b = toMin(s.end) + off; if (b <= a) b += 1440; b += over; l.push([a - 5, b]); if (s.kind === 'night') l.push([b, b + p.commute + 420]); };
    one(d, 0); one(addDays(d, -1), -1440); return l;
  };
  const free = (d: string, m: number) => (qf > qt ? m >= qt && m < qf : m >= qt || m < qf) && m >= 0 && m < 1440 && !work(d).some(([a, b]) => m >= a && m < b);
  const push = (d: string, tries: number[], kind: Kind) => { const m = tries.find((x) => free(d, x)); if (m !== undefined) out.push({ d, m, kind }); };
  for (let i = 0; i < days; i++) {
    const d = addDays(t0, i); if (st.pause.some((x) => d >= x.from && (!x.to || d <= x.to))) continue;
    const s = st.sessions.filter((x) => x.date === d && x.status === 'planned'); const home = s.find((x) => ['home', 'mobility', 'hiit'].includes(x.sport)); const didAny = st.activities.some((a) => a.date === d);
    if (home && r.daily) { const at = home.start ? toMin(home.start) : 9 * 60; const lead = Math.min(r.lead, 60); push(d, [at - lead, at - 15, at - 5, at], 'daily'); }
    if (r.upcoming) for (const x of s.filter((y) => !['home', 'mobility', 'hiit'].includes(y.sport) && y.start)) push(d, [toMin(x.start!) - 60, toMin(x.start!) - 30, toMin(x.start!) - 15], 'upcoming');
    if (home && r.missed && !didAny) { const at = home.start ? toMin(home.start) : 9 * 60; push(d, [18 * 60 + 30, 19 * 60 + 30, 20 * 60 + 30, 17 * 60, 13 * 60].filter((m) => m > at + 90), 'missed'); }
    if (r.weekly && dow(d) === 6) push(d, [18 * 60, 19 * 60, 20 * 60, 11 * 60, 13 * 60], 'weekly');
  }
  return out.map((x) => ({ at: new Date(zurichToMs(x.d, toTime(x.m))).toISOString(), kind: x.kind })).filter((x) => Date.parse(x.at) > nowMs() + 30000).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 120);
}
