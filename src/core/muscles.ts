import type { ExerciseLog, ISODate, State } from './types';
import type { Workout } from './workout';
import { MOVE } from '../data/moves';
import { getEx } from './exdb';
import { addDays } from './dates';

export const MUSCLES = ['shoulders', 'chest', 'biceps', 'triceps', 'forearms', 'abdominals', 'middle back', 'lats', 'lower back', 'glutes', 'quadriceps', 'hamstrings', 'calves'] as const;
export type Muscle = (typeof MUSCLES)[number];
export type Load = Partial<Record<Muscle, number>>;
const SAME: Record<string, Muscle> = { traps: 'middle back', abductors: 'glutes', adductors: 'quadriceps' };
const known = (m: string): Muscle | null => SAME[m] ?? ((MUSCLES as readonly string[]).includes(m) ? (m as Muscle) : null);
/** Main muscle counts fully, helping muscles count half. Warm-ups and stretches count nothing. */
export function worked(id: string): Load {
  const m = MOVE[id]; const e = m ? null : getEx(id); if (m && ['mob', 'warm', 'cardio'].includes(m.fam)) return {};
  const main = m ? m.muscles.slice(0, 1) : e?.p ?? []; const help = m ? m.muscles.slice(1) : e?.s ?? []; const out: Load = {};
  for (const [l, v] of [[main, 1], [help, 0.5]] as const) for (const x of l) { const k = known(x); if (k) out[k] = Math.max(out[k] ?? 0, v); }
  return out;
}
const sum = (list: { id: string; n: number }[]): Load => { const out: Load = {}; for (const { id, n } of list) for (const [k, v] of Object.entries(worked(id))) out[k as Muscle] = (out[k as Muscle] ?? 0) + v! * n; return out; };
export const fromLogs = (l: ExerciseLog[]): Load => sum(l.map((x) => ({ id: x.id, n: x.sets.length })));
export const fromWorkout = (w: Workout): Load => sum(w.items.filter((i) => i.part === 'main').map((i) => ({ id: i.id, n: w.mode === 'circuit' ? w.rounds ?? 1 : i.sets })));
/** Strength sets per muscle in the last seven days, today included. */
export const lastWeek = (st: State, now: ISODate): Load => fromLogs(st.activities.filter((a) => a.date > addDays(now, -7) && a.date <= now).flatMap((a) => a.exercises ?? []));
export const ranked = (l: Load) => (Object.entries(l) as [Muscle, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
