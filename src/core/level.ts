import type { ISODate, State } from './types';
import type { Move } from '../data/moves';
import { MOVE } from '../data/moves';
import { GOAL, type Goal } from '../data/goals';
import type { Kit } from '../data/gear';
import { profile } from './profile';
import { addDays, diffDays, today } from './dates';

/** What the user can do right now. Every home target is worked out from these numbers. */
export type BenchKey = 'pullups' | 'chinups' | 'negative' | 'hang' | 'pushups' | 'kneepush' | 'pike' | 'kneeraise' | 'hollow' | 'plank' | 'split' | 'squat';
export interface Bench { key: BenchKey; move: string; name: string; unit: 'reps' | 's'; max: number; group: 'Pull' | 'Push' | 'Core' | 'Legs'; bar?: boolean; said: string }
export const BENCH: Bench[] = [
  { key: 'pullups', move: 'pull_up', name: 'Pull-ups', unit: 'reps', max: 50, group: 'Pull', bar: true, said: 'pull-ups' },
  { key: 'chinups', move: 'chin_up', name: 'Chin-ups', unit: 'reps', max: 50, group: 'Pull', bar: true, said: 'chin-ups' },
  { key: 'negative', move: 'negative', name: 'One slow lowering', unit: 's', max: 60, group: 'Pull', bar: true, said: 'second lowering' },
  { key: 'hang', move: 'dead_hang', name: 'Dead hang', unit: 's', max: 240, group: 'Pull', bar: true, said: 'second hang' },
  { key: 'pushups', move: 'push_up', name: 'Push-ups', unit: 'reps', max: 120, group: 'Push', said: 'push-ups' },
  { key: 'kneepush', move: 'knee_push', name: 'Knee push-ups', unit: 'reps', max: 60, group: 'Push', said: 'knee push-ups' },
  { key: 'pike', move: 'pike_push', name: 'Pike push-ups', unit: 'reps', max: 50, group: 'Push', said: 'pike push-ups' },
  { key: 'kneeraise', move: 'hang_knee', name: 'Hanging knee raises', unit: 'reps', max: 50, group: 'Core', bar: true, said: 'knee raises' },
  { key: 'hollow', move: 'hollow', name: 'Hollow hold', unit: 's', max: 180, group: 'Core', said: 'second hollow hold' },
  { key: 'plank', move: 'plank', name: 'Plank', unit: 's', max: 400, group: 'Core', said: 'second plank' },
  { key: 'split', move: 'split_squat', name: 'Split squats, each leg', unit: 'reps', max: 50, group: 'Legs', said: 'split squats' },
  { key: 'squat', move: 'squat', name: 'Squats', unit: 'reps', max: 150, group: 'Legs', said: 'squats' },
];
/** Which numbers make sense to ask, given the others. */
export function asks(key: BenchKey, v: Partial<Record<BenchKey, number>>, bar: boolean): boolean {
  const b = BENCH.find((x) => x.key === key)!; if (b.bar && !bar) return false;
  if (key === 'chinups') return (v.pullups ?? 0) > 0; if (key === 'negative') return v.pullups === 0;
  if (key === 'kneepush') return v.pushups !== undefined && v.pushups < 5; if (key === 'pike') return (v.pushups ?? 0) >= 8;
  if (key === 'squat') return v.split !== undefined && v.split < 5; return true;
}
export type Caps = { cap: Record<string, number>; from: Record<string, string>; measured: Set<string> };
/** Best effort per move: measured where we have it, a careful estimate where a related number tells us enough. */
export function caps(st: State): Caps {
  const t = st.tests.at(-1); const cap: Record<string, number> = {}, from: Record<string, string> = {}; const measured = new Set<string>(); if (!t) return { cap, from, measured };
  const v: Partial<Record<BenchKey, number>> = {}; const seen: Record<string, number> = {};
  for (const a of st.activities) if (a.date >= t.date) for (const l of a.exercises ?? []) if (MOVE[l.id] && l.form === 'clean' && !l.pain) seen[l.id] = Math.max(seen[l.id] ?? 0, ...l.sets.map((s) => Number(MOVE[l.id].unit === 'reps' ? s.reps : s.secs) || 0));
  for (const b of BENCH) { const x = t[b.key]; if (x === undefined || x === null) continue; const n = b.key === 'negative' ? x : Math.max(x, seen[b.move] ?? 0); v[b.key] = n; if (b.key !== 'negative') { cap[b.move] = n; measured.add(b.move); from[b.move] = `Your best is ${n}${b.unit === 's' ? ' s' : ''}`; } }
  const say = (k: BenchKey) => { const b = BENCH.find((x) => x.key === k)!; const n = v[k]!; return `Set from your ${n}${b.unit === 's' ? '-' : ' '}${n === 1 ? b.said.replace(/s$/, '') : b.said}`; };
  const est = (id: string, n: number, k: BenchKey) => { if (measured.has(id)) return; cap[id] = Math.max(0, Math.floor(n + 0.001), seen[id] ?? 0); from[id] = say(k); };
  const P = v.pullups; if (P !== undefined) {
    if (P > 0) { est('negative', Math.min(8, 3 + P), 'pullups'); est('chin_neg', Math.min(8, 3 + P), 'pullups'); est('chin_up', P * 1.1, 'pullups'); est('jump_pull', Math.min(10, 5 + P), 'pullups'); est('dead_hang', Math.max(20, 20 + P * 3), 'pullups'); }
    else { const s = v.negative ?? 0; const n = s >= 15 ? 5 : s >= 10 ? 4 : s >= 6 ? 3 : s >= 3 ? 2 : s > 0 ? 1 : 0; if (v.negative !== undefined) { est('negative', n, 'negative'); est('chin_neg', n, 'negative'); } est('chin_up', 0, 'pullups'); }
    est('pause_pull', P * 0.6, 'pullups'); est('chest_bar', P * 0.5, 'pullups'); est('archer_pull', (P - 6) * 0.35, 'pullups'); est('scap_pull', Math.min(18, 7 + P), 'pullups');
  }
  if (cap.chin_up !== undefined) est('slow_chin', cap.chin_up * 0.5, v.chinups !== undefined ? 'chinups' : 'pullups');
  if (v.hang !== undefined) est('active_hang', v.hang * 0.6, 'hang');
  const U = v.pushups; if (U !== undefined) { est('knee_push', U * 1.8 + 4, 'pushups'); est('wall_push', U * 2 + 12, 'pushups'); est('slow_push', U * 0.5, 'pushups'); est('close_push', U * 0.7, 'pushups'); est('lean_push', U * 0.45, 'pushups'); est('archer_push', U * 0.22, 'pushups'); est('pike_push', U * 0.4, 'pushups'); est('shoulder_tap', Math.max(6, U), 'pushups'); }
  if (cap.pike_push !== undefined) est('pike_slow', cap.pike_push * 0.5, v.pike !== undefined ? 'pike' : 'pushups');
  if (v.kneeraise !== undefined) { est('hang_leg', v.kneeraise * 0.45, 'kneeraise'); est('toes_bar', v.kneeraise * 0.25, 'kneeraise'); est('reverse_crunch', Math.max(12, v.kneeraise * 1.6), 'kneeraise'); }
  if (v.hollow !== undefined) { est('tuck_hollow', Math.max(20, v.hollow * 1.8), 'hollow'); est('hollow_rock', v.hollow * 0.5, 'hollow'); }
  if (v.plank !== undefined) { est('side_plank', v.plank * 0.5, 'plank'); est('pike_hold', v.plank * 0.6, 'plank'); }
  const Q: BenchKey | null = v.split !== undefined && !(v.split < 5 && v.squat !== undefined) ? 'split' : v.squat !== undefined ? 'squat' : null; if (Q) { const s = Q === 'split' ? Math.max(8, v.split! * 2.2) : v.squat!; est('squat', s, Q); est('lunge', Q === 'split' ? Math.max(5, v.split! * 1.4) : s * 0.6, Q); est('jump_squat', s * 0.5, Q); est('bridge', s * 1.1, Q); est('sl_bridge', s * 0.5, Q); est('wall_sit', Math.min(120, s * 2.5), Q); if (v.split === undefined) est('split_squat', s * 0.4, Q); }
  return { cap, from, measured };
}
const NEED: Record<string, number> = { pull_up: 3, chin_up: 3, negative: 2, chin_neg: 2, jump_pull: 3, push_up: 4, knee_push: 4, pause_pull: 4, chest_bar: 4, archer_pull: 3 };
/** Is this move worth training at this strength? Needs enough good reps for real sets, with two or three left over. */
export const fits = (m: Move, c: Record<string, number>) => c[m.id] === undefined || c[m.id] >= (NEED[m.id] ?? (m.unit === 'reps' ? Math.max(4, Math.ceil(m.lo * 1.3)) : m.lo * 1.2));
/** Working set from a best effort: about 70 percent of the reps, or 60 percent of a hold. */
export const dose = (m: Move, best: number) => (m.unit === 'reps' ? Math.max(1, Math.min(Math.round(m.hi * 1.5), Math.floor(best * 0.7 + 0.3))) : Math.max(best >= m.lo * 1.2 ? m.lo : 5, Math.min(m.hi, Math.round((best * 0.6) / 5) * 5)));

/** A realistic aim for four weeks from now, or null when more of the same no longer helps. */
export function aim(k: BenchKey, v: number, neg = 0): number | null {
  if (k === 'pullups' || k === 'chinups') return v === 0 ? (neg >= 10 ? 1 : null) : v < 5 ? v + 1 : v < 12 ? v + 2 : v < 25 ? v + 3 : null;
  const b = BENCH.find((x) => x.key === k)!; if (b.unit === 's') { const top = { hang: 90, plank: 120, hollow: 60, negative: 20 }[k as string] ?? 60; return v >= top ? null : Math.min(top, Math.max(v + 5, Math.ceil((v * 1.25) / 5) * 5)); }
  const top = { pushups: 50, kneepush: 20, pike: 20, kneeraise: 20, split: 20, squat: 40 }[k as string] ?? 40; return v >= top ? null : Math.min(top, Math.max(v + 2, Math.round(v * 1.2)));
}
export const aimDate = (st: State): ISODate => addDays(st.tests.at(-1)?.date ?? today(), 28);
export const levelAge = (st: State) => { const t = st.tests.at(-1); return t ? diffDays(today(), t.date) : null; };
/** Ask on Today when the coach is still guessing, or when the numbers are four weeks old. */
export function levelAsk(st: State): 'new' | 'more' | 'old' | null {
  if (!st.plans.some((p) => !p.paused && ['home', 'gym', 'hiit', 'mixed'].includes(p.kind))) return null; const t = st.tests.at(-1); if (!t) return 'new';
  if (BENCH.filter((b) => t[b.key] !== undefined).length < 5) return 'more'; return diffDays(today(), t.date) >= 28 ? 'old' : null;
}

// ---- gym loads
export type Lift = 'bench' | 'squat' | 'deadlift' | 'press' | 'row';
export const LIFTS: [Lift, string][] = [['bench', 'Bench or chest press'], ['squat', 'Squat or leg press'], ['deadlift', 'Deadlift'], ['press', 'Shoulder press'], ['row', 'Row']];
const GUESS: Record<string, Record<Lift, number>> = { new: { bench: 0.27, squat: 0.33, deadlift: 0.42, press: 0.17, row: 0.27 }, some: { bench: 0.45, squat: 0.62, deadlift: 0.78, press: 0.27, row: 0.42 }, adv: { bench: 0.65, squat: 0.9, deadlift: 1.1, press: 0.4, row: 0.6 } };
/** How heavy each exercise usually is next to the lift it borrows from. Dumbbells are the weight in one hand. */
const SHARE: Record<string, [Lift, number]> = { squat: ['squat', 1], legpress: ['squat', 1.2], deadlift: ['deadlift', 1], rdl: ['deadlift', 0.65], bench: ['bench', 1], incline: ['bench', 0.3], press: ['press', 1], row: ['row', 0.95], bbrow: ['row', 1], pulldown: ['row', 0.9], lateral: ['press', 0.13], face: ['row', 0.25], curl: ['row', 0.17], tri: ['bench', 0.3], legcurl: ['squat', 0.5], lunge: ['squat', 0.16], calf: ['squat', 0.6], thrust: ['deadlift', 0.8] };
const HANDS = new Set(['incline', 'lateral', 'curl', 'lunge']);
/** Starting load: two reps left over in every set, rounded down. A guess stays on the light side. */
const HOME_EXP = ['new', 'new', 'some', 'adv'];
/** Estimated best single for a main lift: own number first, then push-ups or pull-ups, then a light guess. */
export function liftMax(st: State, l: Lift): { max: number; from: 'own' | 'body' | 'guess' } {
  const p = profile(st.answers); const own = p.gym.lifts[l]; const db = p.gym.access === 'db' && p.plans.includes('gym'); if (own > 0) return { max: (db ? own * 2.5 : own) * (1 + 5 / 30), from: 'own' };
  // a lift we know says something about its neighbour
  const g = p.gym.lifts; const near: Record<Lift, [Lift, number][]> = { bench: [['press', 1.6], ['row', 1.05]], press: [['bench', 0.6]], row: [['bench', 0.85]], squat: [['deadlift', 0.8]], deadlift: [['squat', 1.15]] };
  for (const [k, r] of near[l]) if (g[k] > 0) return { max: (db ? g[k] * 2.5 : g[k]) * (1 + 5 / 30) * r * 0.9, from: 'own' };
  const W = p.weight ?? 65; const t = st.tests.at(-1); const U = t?.pushups ?? 0, P = t?.pullups ?? 0;
  if (U >= 3 && (l === 'bench' || l === 'press')) return { max: 0.64 * W * (1 + Math.min(U, 40) / 30) * 0.8 * (l === 'press' ? 0.55 : 1), from: 'body' };
  if (P >= 1 && l === 'row') return { max: W * (1 + Math.min(P, 20) / 30) * 0.55, from: 'body' };
  const S = t?.split; const lvl = p.plans.includes('gym') && !(l === 'squat' && S !== undefined) ? p.gym.exp : (l === 'squat' || l === 'deadlift') && S !== undefined ? (S >= 18 ? 'adv' : S >= 9 ? 'some' : 'new') : U || t?.pushups === 0 ? 'new' : HOME_EXP[p.exp];
  return { max: W * (GUESS[lvl] ?? GUESS.new)[l] * (1 + 5 / 30), from: 'guess' };
}
/** Weight in one hand for a home move, limited to what the user owns. Reps make up the difference. Null when even the lightest is too heavy. */
export function homeLoad(st: State, m: Move, kits: Kit[]): { kg: number; reps: number; step: number; max: number; from: string } | null {
  const r = profile(st.answers).home.range; const k = m.kit!.filter((x) => kits.includes(x) && r[x])[0]; if (!k || !m.load) return null; const { min, max, step } = r[k];
  const lm = liftMax(st, m.load[0]); const one = lm.max * m.load[1] * (lm.from === 'guess' ? 0.85 : 0.95); const start = m.lo + Math.floor((m.hi - m.lo) / 3); const vest = k === 'vest'; const want = one / (1 + (start + 2) / 30);
  const kg = vest ? min : Math.max(min, Math.min(max, min + Math.floor((want - min) / step + 0.001) * step)); const reps = vest ? m.lo + 1 : Math.floor(30 * (one / kg - 1)) - 2;
  if (reps < Math.max(3, m.lo * 0.6)) return null; return { kg, reps: Math.min(Math.round(m.hi * 1.3), reps), step, max, from: vest ? 'Start with your lightest weight' : lm.from === 'own' ? 'Set from your own lift' : lm.from === 'body' ? `Set from your ${m.load[0] === 'row' ? 'pull-ups' : 'push-ups'}` : 'Starting guess, on the light side' };
}
export function startLoad(st: State, slot: string, reps: number, step: number, hand = false): { kg: number; known: boolean } | null {
  const s = SHARE[slot]; if (!s) return null; const p = profile(st.answers); const db = p.gym.access === 'db' || hand; const own = p.gym.lifts[s[0]]; const known = own > 0;
  const max = liftMax(st, s[0]).max;
  let kg = (max * s[1]) / (1 + (reps + 2) / 30) * (known ? (s[1] === 1 ? 0.97 : 0.85) : 0.8); if (db && !HANDS.has(slot)) kg *= 0.38;
  const r = Math.floor(kg / step) * step; return { kg: Math.max(step, Math.round(r * 100) / 100), known: known && s[1] === 1 && !db };
}

// ---- big skills
export interface GoalAt { goal: Goal; at: number; done: boolean; steps: { id: string; reach: number; best: number; ok: boolean }[]; progress: number }
/** Where someone stands on a path. A later step that is proven also proves the ones before it. */
export function goalAt(g: Goal, e: { real: Record<string, number>; best: Record<string, number> }): GoalAt {
  // a clear estimate is enough for the early steps; hard ones and the goal itself must be done for real
  const steps = g.steps.map(([id, reach], i) => { const real = e.real[id] ?? 0; const est = MOVE[id].lvl < 5 && i < g.steps.length - 1 ? e.best[id] ?? 0 : 0; return { id, reach, best: real || (est >= reach * 1.2 ? est : 0), ok: real >= reach || est >= reach * 1.2 }; }); const last = steps.map((s) => s.ok).lastIndexOf(true); steps.forEach((s, i) => { if (i < last) s.ok = true; });
  const at = steps.findIndex((s) => !s.ok); const done = at < 0; return { goal: g, at: done ? steps.length - 1 : at, done, steps, progress: done ? 1 : (at + Math.min(0.95, steps[at].best / steps[at].reach)) / steps.length };
}
export const myGoals = (st: State): Goal[] => profile(st.answers).home.goals.map((x) => GOAL[x]);
/** The highest number any chosen goal wants from this move. */
export const goalReach = (st: State, id: string) => Math.max(0, ...myGoals(st).flatMap((g) => g.steps).filter(([x]) => x === id).map(([, n]) => n));
