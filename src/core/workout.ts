import type { Area, ExerciseSpec, Focus, Mods, Session, State } from './types';
import { caps, dose, fits, goalAt, goalReach, homeLoad, myGoals, startLoad } from './level';
import type { Kit } from '../data/gear';
import type { Goal } from '../data/goals';
import { MOVE, MOVES, LADDERS, type Move, type Fam } from '../data/moves';
import { SPLITS, G, type GymSlot } from '../data/gym';
import { TEMPLATE } from '../data/templates';
import { profile, painAreas } from './profile';
import { weekBudget } from './planner';
import { monday, rng, today } from './dates';
import { exName } from './exdb';

export interface Item { /** weight steps for the plus and minus buttons */ step?: number; id: string; name: string; part: 'warm' | 'main' | 'cool'; sets: number; reps?: number; secs?: number; rest: number; side?: boolean; tempo: number; kg?: number; /** percent of maximum heart rate */ hr?: [number, number]; note?: string; fam?: Fam; why?: string }
export interface Workout { title: string; items: Item[]; seconds: number; barCheck: boolean; mode: 'strength' | 'circuit' | 'steps' | 'list'; rounds?: number; notes: string[]; sessionId?: string; sport: Session['sport']; focus: Focus; minutes: number }
export interface Step { k: 'ready' | 'work' | 'rest'; item: number; set: number; sets: number; side?: 'Left' | 'Right'; secs?: number; reps?: number }
const SWITCH = 5, READY = 8;
export const itemSeconds = (i: Item) => { const one = (i.secs ?? (i.reps ?? 0) * i.tempo) * (i.side ? 2 : 1) + (i.side ? SWITCH : 0); return READY + i.sets * one + (i.sets - 1) * i.rest; };
const total = (l: Item[]) => l.reduce((x, i) => x + itemSeconds(i), 0) + Math.max(0, l.filter((i) => i.part === 'main').length - 1) * 25;

// ---- what is allowed right now
export interface Env { bar: boolean; wall: boolean; quiet: boolean; small: boolean; pain: Area[]; mild: Area[]; hate: string[]; best: Record<string, number>; /** only what was really done, for the hardest skills */ real: Record<string, number>; cap: Record<string, number>; from: Record<string, string>; hs: boolean; kit: Kit[]; /** bar is bolted down, with space above */ fixed: boolean; goals: Goal[]; avoid: string[] }
export function envOf(st: State, mods: Mods = {}): Env {
  const p = profile(st.answers); const best: Record<string, number> = {};
  const assume: Record<string, number>[] = [{}, { knee_push: 10, dead_hang: 15, tuck_hollow: 15 }, { knee_push: 12, dead_hang: 20, push_up: 8, tuck_hollow: 30, squat: 15, bridge: 15, lunge: 10 }, { knee_push: 15, dead_hang: 30, push_up: 12, negative: 4, chin_neg: 4, tuck_hollow: 30, hollow: 20, squat: 20, bridge: 20, lunge: 12, hang_knee: 6 }];
  Object.assign(best, assume[p.exp]);
  // a real test always beats an assumption
  const t = p.test; if (t.pushups !== undefined && t.pushups !== null) { delete best.push_up; if (Number(t.pushups) < 5) delete best.knee_push; } if (t.pullups !== undefined && t.pullups !== null && !Number(t.pullups)) { delete best.negative; delete best.chin_neg; } if (t.hang !== undefined && t.hang !== null) delete best.dead_hang;
  const c = caps(st); for (const k of Object.keys(c.cap)) delete best[k];
  for (const [k, v] of Object.entries(st.best)) best[k] = Math.max(best[k] ?? 0, v);
  const real = { ...best }; for (const [k, v] of Object.entries(c.cap)) best[k] = c.measured.has(k) ? v : Math.max(st.best[k] ?? 0, v); for (const k of c.measured) real[k] = c.cap[k];
  return { bar: p.home.bar && !mods.noBar, wall: p.home.wall, quiet: mods.quiet ?? st.settings.quiet, small: mods.small ?? !p.home.room, pain: painAreas(st), mild: p.mild, hate: p.home.hate, best, real, cap: c.cap, from: c.from, hs: p.home.skills.some((x) => ['hs_hold', 'hspu', 'handstand'].includes(x)), kit: mods.noKit ? [] : p.home.kit, fixed: p.home.fixed, goals: myGoals(st), avoid: st.pains.flatMap((x) => x.moves) };
}
/** Never on a door-frame bar. */
export const FIXED = ['mu_neg', 'muscle_up'];
export const unlocked = (m: Move, best: Record<string, number>) => !m.needs || Object.entries(m.needs).every(([k, v]) => (best[k] ?? 0) >= v);
/** The hardest moves need the reps done for real, or an estimate half as high again. */
export const ready = (m: Move, e: Env, k: string, v: number) => (m.lvl >= 5 ? (e.real[k] ?? 0) >= v || (e.cap[k] ?? 0) >= v * 1.5 : (e.best[k] ?? 0) >= v);
export const open = (m: Move, e: Env) => !m.needs || Object.entries(m.needs).every(([k, v]) => ready(m, e, k, v));
export function allowed(m: Move, e: Env): boolean {
  if (m.kit && !m.kit.some((k) => e.kit.includes(k))) return false; if (m.bar && !e.bar) return false; if (m.wall && !e.wall) return false; if (m.loud && e.quiet) return false; if (m.wide && e.small && !m.wall) return false;
  if (!e.fixed && FIXED.includes(m.id)) return false;
  if (e.avoid.includes(m.id) || e.hate.includes(m.id)) return false;
  if (e.hate.includes('jump') && m.loud) return false; if (e.hate.includes('lunge') && ['lunge', 'split_squat'].includes(m.id)) return false; if (e.hate.includes('plank') && ['plank', 'side_plank', 'shoulder_tap'].includes(m.id)) return false;
  if (e.hate.includes('climber') && m.id === 'slow_climber') return false; if (e.hate.includes('burpee') && m.id === 'step_burpee') return false; if (e.hate.includes('hs_hold') && ['hs_hold', 'hs_neg', 'wall_walk'].includes(m.id)) return false;
  if (m.stress.some((a) => e.pain.includes(a))) return false;
  if (m.lvl >= 4 && m.stress.some((a) => e.mild.includes(a))) return false;
  return open(m, e);
}
/** Highest rung that is both unlocked and suitable today. */
export function rung(st: State, fam: string, e: Env, down = 0): Move | null {
  const steps = LADDERS[fam].steps; let i = st.skill[fam] ?? (() => { let b = 0; steps.forEach((id, n) => { const m = MOVE[id]; if (open(m, e) && (m.needs || m.lvl <= 1 || e.cap[id] !== undefined) && fits(m, e.cap) && (e.hs || !['wall_walk', 'hs_hold', 'hs_neg'].includes(id))) b = n; }); return b; })();
  i = Math.max(0, i - down);
  for (let n = i; n >= 0; n--) if (allowed(MOVE[steps[n]], e)) return MOVE[steps[n]];
  return null;
}
export function target(st: State, m: Move, e: Env): { reps?: number; secs?: number } {
  const rx = st.rx[m.id]; const b = e.best[m.id]; const lo = m.lvl <= 2 && profile(st.answers).exp >= 2 ? Math.round((m.lo + m.hi) / 2) : m.lo; // trained people start mid-range
  const top = Math.max(m.hi, goalReach(st, m.id)); const c = e.cap[m.id]; if (c !== undefined) return m.unit === 'reps' ? { reps: rx?.reps ?? dose(m, c) } : { secs: rx?.secs ?? dose(m, c) };
  if (m.unit === 'reps') return { reps: Math.min(top, Math.max(m.lo, rx?.reps ?? (b ? Math.round(b * 0.6) : lo))) };
  return { secs: Math.min(top, Math.max(m.lo, rx?.secs ?? (b ? Math.round((b * 0.6) / 5) * 5 : Math.round(lo / 5) * 5 || lo))) };
}
const mainRest = (m: Move, mins: number) => (m.unit === 'secs' && m.lvl < 3 ? 40 : m.lvl >= 4 ? 105 : m.lvl === 3 ? 90 : m.bar ? 70 : 60) - (mins <= 10 ? 15 : 0);
/** Reps, seconds and weight for one move today. */
export function prescribe(st: State, m: Move, e: Env): Partial<Item> {
  const l = m.load ? homeLoad(st, m, e.kit) : null; if (!l) return { ...target(st, m, e), ...(e.from[m.id] ? { why: e.from[m.id] } : {}) };
  const rx = st.rx[m.id]; return { kg: rx?.kg ? Math.min(l.max, rx.kg) : l.kg, reps: rx?.reps ?? l.reps, step: l.step, why: rx?.kg ? undefined : l.from };
}
const mk = (st: State, m: Move, part: Item['part'], e: Env, mins: number, sets: number): Item => ({ id: m.id, name: m.name, part, sets, rest: part === 'main' ? mainRest(m, mins) : 0, side: m.side, tempo: m.unit === 'secs' ? 1 : m.tempo, fam: m.fam, ...(part === 'main' ? prescribe(st, m, e) : { secs: m.lo }) });

const WARM: Record<string, string[]> = { pull: ['arm_circle', 'cat_cow', 'scap_push', 'march', 'wrist_rock'], push: ['arm_circle', 'wrist_rock', 'scap_push', 'cat_cow', 'inchworm', 'march'], core: ['cat_cow', 'march', 'arm_circle', 'inchworm', 'scap_push'], legs: ['march', 'cat_cow', 'arm_circle', 'inchworm'], full: ['march', 'arm_circle', 'cat_cow', 'scap_push', 'inchworm'] };
const COOL: Record<string, string[]> = { pull: ['child_pose', 'chest_open', 'thread', 'breath'], push: ['chest_open', 'child_pose', 'thread', 'breath'], core: ['child_pose', 'hip_flexor', 'breath', 'hamstring'], legs: ['hip_flexor', 'hamstring', 'figure_four', 'breath'], full: ['child_pose', 'chest_open', 'hip_flexor', 'breath'] };
const MOB: Record<string, string[]> = { shoulders: ['arm_circle', 'thread', 'chest_open', 'child_pose', 'scap_push', 'easy_hang'], spine: ['cat_cow', 'thread', 'child_pose', 'down_dog', 'neck_side', 'easy_hang'], hips: ['hip_flexor', 'lunge_reach', 'figure_four', 'hamstring', 'down_dog'], all: ['cat_cow', 'arm_circle', 'lunge_reach', 'thread', 'hip_flexor', 'down_dog', 'chest_open', 'figure_four', 'easy_hang', 'hamstring', 'child_pose', 'neck_side'] };

/** Bodyweight and pull-up bar only. Fits 10, 15 or 20 minutes including warm-up and cooldown. */
export function buildHome(st: State, s: Pick<Session, 'focus' | 'minutes' | 'date' | 'mods' | 'variant'>, day = s.date): Workout {
  const mods = s.mods ?? {}; const e = envOf(st, mods); const p = profile(st.answers); const notes: string[] = []; const mins = s.minutes; const r = rng(day + s.focus);
  let focus = mods.focus ?? s.focus;
  if (mods.sore?.includes(focus)) { const to = (['push', 'core', 'legs', 'pull'] as Focus[]).find((f) => !mods.sore!.includes(f) && f !== focus && f !== 'pull') ?? 'mobility'; notes.push(`Switched from ${focus} to ${to} because those muscles are sore.`); focus = to; }
  if (focus === 'mobility') return mobility(st, mins, e, day, notes, p.mobility.area);
  const wants = (list: (Move | null)[]) => { const seen = new Set<string>(); return list.filter((m): m is Move => !!m && !seen.has(m.id) && !!seen.add(m.id)); };
  const down = mods.tired ? 1 : 0; const R = (f: string, d = 0) => rung(st, f, e, d + down); const one = (...ids: string[]) => ids.map((i) => MOVE[i]).find((m) => allowed(m, e)) ?? null;
  const legsCovered = st.plans.some((x) => !x.paused && (['run', 'tri', 'gym', 'mixed'].includes(x.kind)));
  const alt = r() > 0.5; let list: Move[]; const n1 = Math.floor(Date.parse(day) / 864e5);
  const G1 = e.goals.filter((g) => g.focus === focus || focus === 'full' || (g.focus === 'legs' && focus === 'core')); const paths = G1.map((g) => { const a = goalAt(g, e); const m = MOVE[a.steps[a.at].id]; return { g, m }; }).filter((x) => allowed(x.m, e) && fits(x.m, e.cap)); const skill = mods.tired || !paths.length ? null : paths[n1 % paths.length];
  /** Extra equipment: a different suitable move each time. */
  const gear = (...ids: string[]) => { const l = ids.map((i) => MOVE[i]).filter((m) => allowed(m, e) && (!m.load || homeLoad(st, m, e.kit))); return l.length ? l[n1 % l.length] : null; };
  const floorBack = () => [R('back'), one(alt ? 'snow_angel' : 'prone_y'), one('superman'), one('bird_dog')];
  const pulls = e.cap.pull_up; const strong = (pulls ?? 0) >= 8, pushy = (e.cap.push_up ?? 0) >= 20;
  if (focus === 'pull') {
    if (!e.bar) notes.push('No bar today, so this is floor pulling for your upper back.');
    list = wants(e.bar ? [R('pull', strong && !alt ? 1 : 0), pulls === 1 || pulls === 2 ? one('pull_up') : pulls !== undefined && pulls >= 3 ? R('chin') : alt ? R('chin') : R('hang'), strong ? R('legraise') : R('back'), strong ? R('back') : R('hollow'), one('active_hang', 'dead_hang')] : [...floorBack(), R('hollow')]);
    if (!list.some((m) => ['pull', 'chin', 'hang', 'back'].includes(m.fam))) list = wants([...floorBack(), R('hollow'), R('hinge')]);
  } else if (focus === 'push') list = wants([R('push', pushy && !alt ? 1 : 0), R('pike'), R('push', pushy && !alt ? 0 : 1), R('back'), one('shoulder_tap')]);
  else if (focus === 'legs') list = wants([R('legs'), R('hinge'), one('wall_sit'), one('calf_raise'), R('hollow')]);
  else if (focus === 'full') list = wants([R(e.bar ? 'pull' : 'back'), R('push'), R('legs'), R('hollow'), R('hinge')]);
  else list = legsCovered ? wants([R('legraise'), R('hollow'), one('side_plank', 'plank'), one('bird_dog'), one('dead_bug')]) : wants([R('legraise'), R('hollow'), R('legs'), alt ? R('hinge') : one('side_plank'), one('bird_dog')]);
  if (e.kit.length) {
    const g = focus === 'pull' ? [gear('vest_pull', 'db_row', 'db_row2', 'ring_row'), gear('db_curl', 'band_apart')] : focus === 'push' ? [gear('db_floor', 'dip', 'db_press', 'kb_press', 'vest_push', 'ring_dip'), gear('db_lateral', 'db_tri')] : focus === 'legs' ? [gear('goblet', 'db_split'), gear('db_rdl', 'kb_swing')] : focus === 'core' ? [gear('wheel_out', 'renegade'), legsCovered ? null : gear('goblet', 'db_rdl', 'kb_swing')] : [gear('db_row', 'db_floor', 'ring_row', 'dip'), gear('goblet', 'db_rdl', 'kb_swing')];
    list = focus === 'full' ? wants([list[0], list[1], g[1] ?? list[2], g[0], ...list.slice(3)]) : wants([list[0], g[0], list[1], g[1], ...list.slice(2)]); if (focus === 'legs') list = wants([g[0], g[1], ...list]);
    if (focus === 'pull' && (pulls ?? 9) < 3) list = wants([gear('band_pull'), ...list]);
  }
  if (skill) { const side = (m: Move) => (['push', 'pike'].includes(m.fam) ? 'push' : ['pull', 'chin', 'hang', 'back', 'arms'].includes(m.fam) ? 'pull' : ['legs', 'hinge'].includes(m.fam) ? 'legs' : 'core'); list = wants([skill.m, ...list.filter((m) => focus !== 'full' || side(m) !== side(skill.m))]); }
  if (!list.length) { notes.push('Nothing strong is suitable today, so this is easy mobility.'); return mobility(st, mins, e, day, notes, []); }
  const wn = mins <= 10 ? 2 : mins <= 15 ? 3 : 4, cn = mins <= 10 ? 1 : 2;
  const warm = WARM[focus].map((i) => MOVE[i]).filter((m) => allowed(m, e)).slice(0, wn).map((m) => mk(st, m, 'warm', e, mins, 1));
  const cool = COOL[focus].map((i) => MOVE[i]).filter((m) => allowed(m, e)).slice(0, cn).map((m) => mk(st, m, 'cool', e, mins, 1));
  const deload = weekBudget(st, p, monday(day), today()).deload; if (deload) notes.push('Easier week: fewer sets, same good form.');
  if (mods.tired) notes.push('Tired day: easier versions and longer rest.');
  const n = mins <= 10 ? 2 : mins <= 15 ? 3 : 4; const main = list.slice(0, n).map((m, i) => { const x = mk(st, m, 'main', e, mins, i === 0 ? 2 : 1); if (skill && i === 0) { x.why = `Step towards your ${skill.g.name.toLowerCase()}`; x.rest = Math.max(x.rest, 90 - (mins <= 10 ? 15 : 0)); } if (deload || mods.tired) { if (x.reps) x.reps = Math.max(1, Math.floor(x.reps * 0.85)); if (x.secs) x.secs = Math.round((x.secs * 0.85) / 5) * 5; } if (mods.tired) x.rest += 15; return x; });
  const limit = mins * 60 + 25; const T = () => total([...warm, ...main, ...cool]);
  while (T() > limit && main.length > 1) main.pop();
  while (T() > limit && main[0].sets > 1) main[0].sets--;
  const cap = (i: number) => (i === 0 ? (deload || mods.tired ? 3 : 5) : deload || mods.tired ? 2 : 4);
  for (let go = true; go;) { go = false; for (let i = 0; i < main.length; i++) { const lead = main[0].sets; if (main[i].sets >= cap(i) || (i > 0 && main[i].sets >= lead)) continue; main[i].sets++; if (T() > limit) main[i].sets--; else go = true; } }
  // use what is left for another gentle accessory, then for breathing
  for (const m of list.slice(main.length)) if (main.length < n + 1 && limit - T() > 60) { const x = mk(st, m, 'main', e, mins, 1); main.push(x); if (T() > limit) main.pop(); else while (x.sets < 3) { x.sets++; if (T() > limit) { x.sets--; break; } } }
  for (const id of [...COOL[focus], 'cat_cow', 'neck_side']) if (limit - T() > 45 && ![...cool].some((c) => c.id === id) && allowed(MOVE[id], e)) { const x = mk(st, MOVE[id], 'cool', e, mins, 1); cool.push(x); if (T() > limit) cool.pop(); }
  if (limit - T() > 45 && cool.length) cool[cool.length - 1].secs! += 30;
  const items = [...warm, ...main, ...cool];
  return { title: { pull: 'Pull strength', push: 'Push strength', core: 'Core and control', legs: 'Leg strength', full: 'Full body strength' }[focus as string] ?? 'Home strength', items, seconds: total(items), barCheck: items.some((i) => MOVE[i.id]?.bar), mode: 'strength', notes, sport: 'home', focus, minutes: mins };
}
function mobility(_: State, mins: number, e: Env, day: string, notes: string[], area: string[]): Workout {
  const r = rng(day + 'mob'); const pool = [...new Set([...area.flatMap((a) => MOB[a] ?? []), ...MOB.all.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])])].map((i) => MOVE[i]).filter((m) => allowed({ ...m, wide: false }, e));
  const items: Item[] = []; const end = MOVE.breath; const limit = mins * 60 + 20; const tail: Item = { id: end.id, name: end.name, part: 'cool', sets: 1, secs: 60, rest: 0, tempo: 1, fam: 'mob' };
  for (let k = 0; k < 3; k++) for (const m of pool) { const it: Item = { id: m.id, name: m.name, part: items.length < 2 ? 'warm' : 'main', sets: 1, secs: Math.min(45, m.hi + (m.side ? 5 : 0)), rest: 0, side: m.side, tempo: 1, fam: m.fam }; if (items.slice(-3).some((x) => x.id === m.id)) continue; if (total([...items, it, tail]) - 25 * Math.max(0, items.filter((x) => x.part === 'main').length) <= limit) items.push(it); }
  items.push(tail);
  return { title: 'Easy mobility', items, seconds: items.reduce((x, i) => x + itemSeconds(i), 0), barCheck: items.some((i) => MOVE[i.id]?.bar), mode: 'strength', notes, sport: 'home', focus: 'mobility', minutes: mins };
}

export const HIIT_SETS: { name: string; low: boolean; moves: string[]; work: number; rest: number }[] = [
  { name: 'Kettle Whistle', low: false, moves: ['jack', 'squat_pulse', 'climber', 'burpee'], work: 30, rest: 20 },
  { name: 'Stairwell', low: false, moves: ['high_knee', 'push_up', 'jump_squat', 'plank'], work: 35, rest: 25 },
  { name: 'Late Tram', low: false, moves: ['high_knee', 'burpee', 'squat_pulse', 'climber', 'jack'], work: 30, rest: 15 },
  { name: 'Soft Shoes', low: true, moves: ['step_jack', 'squat_pulse', 'slow_climber', 'step_burpee'], work: 35, rest: 20 },
  { name: 'Night Porter', low: true, moves: ['march', 'knee_push', 'squat_pulse', 'plank', 'step_jack'], work: 40, rest: 20 },
  { name: 'Felt Pads', low: true, moves: ['step_jack', 'slow_climber', 'bridge', 'step_burpee', 'squat_pulse'], work: 30, rest: 15 },
];
export function buildHiit(st: State, s: Pick<Session, 'minutes' | 'date' | 'variant' | 'mods'>): Workout {
  const e = envOf(st, s.mods); const low = s.variant === 'low' || e.quiet; const sets = HIIT_SETS.filter((x) => x.low === low); const pick = sets[Math.floor(rng(s.date + 'hiit')() * sets.length)];
  const p = profile(st.answers); const work = Math.max(20, pick.work - (p.exp === 0 || s.mods?.tired ? 5 : 0)), rest = pick.rest + (p.exp === 0 || s.mods?.tired ? 10 : 0);
  const sub: Record<string, string[]> = { burpee: ['step_burpee', 'squat_pulse'], climber: ['slow_climber', 'step_jack'], slow_climber: ['step_jack', 'bridge'], step_burpee: ['squat_pulse', 'step_jack'], push_up: ['knee_push', 'plank'], knee_push: ['plank', 'step_jack'], squat_pulse: ['bridge', 'march'], jump_squat: ['squat_pulse', 'bridge'], jack: ['step_jack'], high_knee: ['march'], plank: ['tuck_hollow', 'march'] };
  const weak = (id: string) => (id === 'push_up' && (e.cap.push_up ?? (p.exp === 0 ? 0 : 99)) < 10) || (id === 'knee_push' && (e.cap.knee_push ?? 99) < 8) || (id === 'burpee' && p.exp === 0);
  const ok = (id: string): string => (!weak(id) && allowed({ ...MOVE[id], wide: false, needs: undefined }, e) ? id : (sub[id] ?? []).find((x) => !weak(x) && allowed({ ...MOVE[x], needs: undefined }, e)) ?? 'march');
  const moves = [...new Set(pick.moves.map(ok))]; const round = moves.length * (work + rest); const main = s.minutes * 60 - 150; const rounds = Math.max(2, Math.floor((main + 20) / (round + 30)));
  const w = (id: string, part: Item['part'], secs: number, rs = 0): Item => ({ id, name: MOVE[id].name, part, sets: 1, secs, rest: rs, tempo: 1, side: false, fam: MOVE[id].fam });
  const items = [w('march', 'warm', 45), w('arm_circle', 'warm', 30), ...moves.map((m) => w(m, 'main', work, rest)), w('child_pose', 'cool', 30), w('breath', 'cool', 30)];
  return { title: pick.name, items, seconds: 145 + rounds * round + (rounds - 1) * 30, barCheck: false, mode: 'circuit', rounds, notes: [low ? 'No jumping in this one.' : 'Land softly. Slow down before form slips.'], sport: 'hiit', focus: 'cardio', minutes: s.minutes };
}

export function gymAlt(slot: GymSlot, access: string) { const id = access === 'machines' ? slot.alt[0] : access === 'db' ? slot.alt[1] : slot.id; return { id: id ?? slot.id, swapped: !!id && id !== slot.id }; }
const BARBELL: string[] = [G.squat, G.deadlift, G.rdl, G.bench, G.press, G.bbrow, G.thrust].map((x) => x.id);
export function buildGym(st: State, s: Pick<Session, 'variant' | 'minutes' | 'date' | 'mods' | 'title' | 'planId'>): Workout {
  const p = profile(st.answers); const day = Object.values(SPLITS).flat().find((d) => d.key === s.variant) ?? SPLITS.full[0]; const pain = painAreas(st); const deload = weekBudget(st, p, monday(s.date), today()).deload;
  const goal = p.gym.goal; const notes: string[] = []; if (deload) notes.push('Easier week: keep the load, do fewer sets.');
  const n = s.minutes <= 35 ? 3 : s.minutes <= 50 ? 5 : 6; const used = new Set<string>(); const items: Item[] = [{ id: 'gymwarm', name: 'Easy cardio, then two lighter sets', part: 'warm', sets: 1, secs: 300, rest: 0, tempo: 1, note: 'Get warm, then rehearse your first lift with an empty bar or light weight.' }];
  for (const k of day.slots) {
    if (items.length > n) break; const slot = G[k] as GymSlot; if (slot.stress?.some((a) => pain.includes(a as Area))) { notes.push(`${slot.name} left out to protect a sore area.`); continue; }
    let { id, swapped } = gymAlt(slot, p.gym.access); const shift = goal === 'strength' && slot.big ? 0 : goal === 'muscle' ? 2 : 0; const lo = slot.lo + shift; let rx = st.rx[id];
    let first = startLoad(st, k, rx?.reps ?? lo, slot.step);
    // an empty barbell weighs 20 kg: below that, dumbbells do the same job
    if (BARBELL.includes(id) && (rx?.kg ?? first?.kg ?? 20) < 20) { id = slot.alt[1]; swapped = true; rx = st.rx[id]; first = startLoad(st, k, rx?.reps ?? lo, 2, true); }
    if (used.has(id)) continue; used.add(id); const kg = rx?.kg ?? first?.kg;
    let sets = slot.sets + (goal === 'muscle' && !slot.big ? 1 : 0) + (s.minutes >= 70 ? 1 : 0) - (deload || s.mods?.tired ? 1 : 0); if (p.gym.exp === 'new') sets = Math.min(3, sets);
    items.push({ id, name: swapped ? exName(id) : slot.name, part: 'main', sets: Math.max(2, sets), reps: rx?.reps ?? lo, rest: slot.rest, tempo: 4, kg, note: rx?.kg ? undefined : first?.known ? 'From your own lift. Stop with 2 good reps left.' : 'Starting guess, on the light side. Change it until 2 or 3 good reps are left.', why: slot.big ? 'Main lift' : 'Support lift' });
  }
  const T = () => total(items); while (T() > s.minutes * 60 + 120 && items.length > 3) { const over = [...items].reverse().find((i) => i.sets > 2 && i.part === 'main'); if (over && !items.slice(1).every((i) => i.sets <= 2)) over.sets--; else items.pop(); }
  items.push({ id: 'child_pose', name: "Child's pose", part: 'cool', sets: 1, secs: 45, rest: 0, tempo: 1 }, { id: 'chest_open', name: 'Doorway chest stretch', part: 'cool', sets: 1, secs: 30, rest: 0, tempo: 1, side: true });
  return { title: s.title, items, seconds: T(), barCheck: false, mode: 'strength', notes, sport: 'gym', focus: day.focus, minutes: s.minutes };
}

/** Timed steps for swim, bike and run sessions. */
export function buildCardio(st: State, s: Pick<Session, 'sport' | 'variant' | 'minutes' | 'title' | 'intensity' | 'date'>): Workout {
  const m = s.minutes; const p = profile(st.answers); const items: Item[] = []; const notes: string[] = [];
  const add = (name: string, mins: number, note: string, part: Item['part'] = 'main', zone?: [number, number]) => { if (mins > 0.2) items.push({ id: 'step', name, part, sets: 1, secs: Math.round(mins * 60), rest: 0, tempo: 1, note, hr: zone }); };
  const swim = (l: [string, string][]) => l.forEach(([name, note]) => items.push({ id: 'step', name, part: 'main', sets: 1, secs: 0, rest: 0, tempo: 1, note }));
  const maxHr = p.age ? Math.round(208 - 0.7 * p.age) : null; const hr = (a: number, b: number) => (maxHr ? ` About ${Math.round(maxHr * a)} to ${Math.round(maxHr * b)} beats a minute.` : ''); const easy = 'You can speak in full sentences.' + hr(0.6, 0.74);
  const reps = (n: number, on: number, off: number, a: string, b: string, na: string, nb: string, zone?: [number, number]) => { for (let i = 0; i < n; i++) { add(`${a} ${i + 1} of ${n}`, on, na, 'main', zone); add(b, off, nb); } };
  if (s.sport === 'swim') {
    const metres = Math.round((m * ({ new: 12, some: 22, ok: 30, strong: 36 }[p.tri.swim] ?? 22)) / 50) * 50; notes.push(`About ${metres} m in total. Rest whenever your technique slips.`);
    if (s.variant === 'learn') swim([['Settle in: 5 minutes', 'Float, blow bubbles and glide off the wall.'], ['Kick on your side: 6 × 12 m', 'One arm forward, face down, turn to breathe. Rest 30 seconds.'], ['Three strokes and glide: 6 × 12 m', 'Long reach, quiet kick.'], ['Front crawl: 6 × 25 m', 'Rest 30 to 45 seconds after each length.'], ['Easy backstroke: 50 m', 'Relax the shoulders.']]);
    else if (s.variant === 'technique') swim([['Easy swim: 200 m', 'Mix strokes and loosen up.'], ['Catch-up drill: 4 × 50 m', 'One hand waits in front for the other. Rest 15 seconds.'], ['Fingertip drag: 4 × 50 m', 'High elbow, relaxed hand.'], [`Smooth front crawl: ${Math.max(4, Math.round((metres - 800) / 100))} × 100 m`, 'Count your strokes and keep the number steady. Rest 20 seconds.'], ['Easy swim: 100 m', 'Any stroke.']]);
    else swim([['Easy swim: 200 m', 'Long, slow strokes.'], ['Build: 4 × 50 m', 'Start easy, finish brisk. Rest 15 seconds.'], [`Main set: ${Math.max(3, Math.round((metres - 600) / 200))} × 200 m`, 'Steady effort you could hold for longer. Rest 20 seconds.'], ['Easy swim: 200 m', 'Any stroke, breathe calmly.']]);
    return { title: s.title, items, seconds: m * 60, barCheck: false, mode: 'list', notes, sport: 'swim', focus: 'cardio', minutes: m };
  }
  const bike = s.sport === 'bike' || s.sport === 'brick';
  switch (s.variant) {
    case 'skills': {
      const each = (m - 8) / 6; notes.push('Wear a helmet, check brakes and tyres, and stay away from traffic until every step feels boring.');
      add('Bike check and helmet', 3, 'Squeeze both brakes, pinch both tyres, tighten your helmet strap.', 'warm'); add('Start and stop', each, 'One foot down, push off, ride ten metres, brake with both hands.'); add('Straight lines', each, 'Look far ahead, elbows soft.'); add('Look over your shoulder', each, 'Glance back left and right while holding your line.'); add('One hand off the bar', each, 'Two seconds each side, then signal a turn.'); add('Wide and tight turns', each, 'Slow before the turn, look where you want to go.'); add('Gears', each, 'Shift before you need to. Keep the pedals light and quick.'); add('Easy riding', 5, 'Relax your shoulders and enjoy it.', 'cool'); break;
    }
    case 'walkrun': { const run = Math.min(8, 1 + Math.floor(m / 20)); const walk = 1.5; const n = Math.max(3, Math.floor((m - 10) / (run + walk))); add('Brisk walk', 5, 'Warm up your legs.', 'warm'); reps(n, run, walk, 'Easy run', 'Walk', 'Slow enough to talk.', 'Let your breathing settle.'); add('Easy walk', Math.max(3, m - 5 - n * (run + walk)), 'Cool down.', 'cool'); break; }
    case 'intervals': { const w = 10, c = 5; const on = m >= 45 ? 4 : m >= 35 ? 3 : 2, off = on * 0.66; const n = Math.max(3, Math.floor((m - w - c) / (on + off))); add(bike ? 'Easy spin' : 'Easy jog', w - 2 > m * 0.35 ? m * 0.3 : w, easy, 'warm'); reps(n, on, off, bike ? 'Strong ride' : 'Fast run', bike ? 'Easy spin' : 'Easy jog', 'Hard but controlled, about 8 out of 10.' + hr(0.85, 0.92), 'Recover fully.', [85, 92]); add(bike ? 'Easy spin' : 'Easy jog', c, 'Bring your breathing down.', 'cool'); break; }
    case 'tempo': add('Easy jog', m * 0.28, easy, 'warm'); add('Steady tempo', m * 0.5, 'Comfortably hard. A few words at a time.' + hr(0.8, 0.87), 'main', [80, 87]); add('Easy jog', m * 0.22, 'Relax and slow down.', 'cool'); break;
    case 'brick': { const run = Math.min(25, Math.max(10, m * 0.18)); add('Easy spin', 10, easy, 'warm'); add('Steady ride', m - run - 13, 'Smooth effort, about 6 out of 10. Drink every 15 minutes.' + hr(0.72, 0.8), 'main', [72, 80]); add('Quick change', 3, 'Rack the bike, change shoes, go.'); add('Run off the bike', run, 'Short, quick steps. Heavy legs are normal and fade.' + hr(0.72, 0.82), 'cool'); break; }
    default: {
      const long = s.variant === 'long' || s.variant === 'indoor' || m >= 60; add(bike ? 'Easy spin' : 'Easy start', Math.min(10, m * 0.2), 'Start slower than you want to.', 'warm'); add(bike ? 'Steady ride' : 'Easy run', m - Math.min(10, m * 0.2) - 5, (long ? 'Hold back early so the last part feels good. ' : '') + easy, 'main', [60, 74]); add('Slow down', 5, 'Let your heart rate fall.', 'cool'); if (long && m >= 75) notes.push('Take water and something to eat for sessions over 75 minutes.');
    }
  }
  if (bike && s.variant !== 'skills') notes.push('Helmet on, lights charged, phone away while riding.');
  const secs = items.reduce((x, i) => x + (i.secs ?? 0), 0);
  return { title: s.title, items, seconds: secs, barCheck: false, mode: 'steps', notes, sport: s.sport, focus: 'cardio', minutes: m };
}
export function buildCustom(st: State, title: string, specs: ExerciseSpec[], rounds = 1): Workout {
  const e = envOf(st); const notes: string[] = [];
  const items: Item[] = specs.map((x) => { const m = MOVE[x.id]; return { id: x.id, name: m?.name ?? exName(x.id), part: 'main' as const, sets: x.sets * rounds, reps: x.reps, secs: x.secs, rest: x.rest, side: m?.side, tempo: m && m.unit === 'reps' ? m.tempo : 3, kg: x.kg, fam: m?.fam }; });
  if (items.some((i) => MOVE[i.id]?.stress.some((a) => e.pain.includes(a)))) notes.push('One of these moves loads an area you marked as painful. Swap it.');
  return { title, items, seconds: total(items), barCheck: items.some((i) => MOVE[i.id]?.bar || /pull-?up|chin-?up|hanging/i.test(i.name)), mode: 'strength', notes, sport: 'home', focus: 'full', minutes: Math.round(total(items) / 60) };
}
export function buildWorkout(st: State, s: Session): Workout {
  let w: Workout;
  const cw = s.customId ? st.custom.find((c) => c.id === s.customId) : null;
  if (cw) w = buildCustom(st, cw.name, cw.items, cw.rounds); else if (s.exercises?.length) w = { ...buildCustom(st, s.title, s.exercises), sport: s.sport, focus: s.focus };
  else if (s.sport === 'home') w = buildHome(st, s); else if (s.sport === 'mobility') { w = { ...mobility(st, s.minutes, envOf(st, s.mods), s.date, [], profile(st.answers).mobility.area), sport: 'mobility' }; } else if (s.sport === 'hiit') w = buildHiit(st, s); else if (s.sport === 'gym') w = buildGym(st, s);
  else if (s.sport === 'race') w = { title: s.title, items: [{ id: 'step', name: 'Race', part: 'main', sets: 1, secs: 0, rest: 0, tempo: 1, note: 'Start easy, eat and drink early, and thank a volunteer.' }], seconds: s.minutes * 60, barCheck: false, mode: 'list', notes: ['Nothing new on race day: same shoes, same breakfast.'], sport: 'race', focus: 'cardio', minutes: s.minutes };
  else w = buildCardio(st, s);
  return { ...w, sessionId: s.id };
}
/** Turns a workout into the exact order of screens in the player. */
export function toSteps(w: Workout): Step[] {
  const out: Step[] = []; if (w.mode === 'list') return out;
  const work = (it: Item, i: number, set: number, sets: number) => { const base = it.secs !== undefined ? { secs: it.secs } : { reps: it.reps }; if (it.side) { out.push({ k: 'work', item: i, set, sets, side: 'Left', ...base }, { k: 'ready', item: i, set, sets, side: 'Right', secs: SWITCH }, { k: 'work', item: i, set, sets, side: 'Right', ...base }); } else out.push({ k: 'work', item: i, set, sets, ...base }); };
  if (w.mode === 'steps') { w.items.forEach((it, i) => out.push({ k: 'work', item: i, set: 1, sets: 1, secs: it.secs })); return out; }
  if (w.mode === 'circuit') {
    const idx = w.items.map((it, i) => ({ it, i })); const R = w.rounds ?? 1;
    idx.filter((x) => x.it.part === 'warm').forEach(({ it, i }) => { out.push({ k: 'ready', item: i, set: 1, sets: 1, secs: READY }); work(it, i, 1, 1); });
    for (let r = 1; r <= R; r++) { const m = idx.filter((x) => x.it.part === 'main'); m.forEach(({ it, i }, n) => { const prev = m[(n + m.length - 1) % m.length].it.rest; out.push({ k: n === 0 && r === 1 ? 'ready' : 'rest', item: i, set: r, sets: R, secs: n === 0 ? (r === 1 ? 10 : prev + 30) : prev }); work(it, i, r, R); }); }
    idx.filter((x) => x.it.part === 'cool').forEach(({ it, i }) => { out.push({ k: 'ready', item: i, set: 1, sets: 1, secs: READY }); work(it, i, 1, 1); }); return out;
  }
  let prevMain = false;
  w.items.forEach((it, i) => { const main = it.part === 'main' && it.rest > 0; for (let s = 1; s <= it.sets; s++) { if (s === 1) out.push({ k: prevMain && main ? 'rest' : 'ready', item: i, set: s, sets: it.sets, secs: prevMain && main ? READY + 25 : READY }); else out.push({ k: 'rest', item: i, set: s, sets: it.sets, secs: it.rest }); work(it, i, s, it.sets); } prevMain = main; });
  return out;
}
/** Same-purpose alternatives that are safe today. */
export function swaps(st: State, id: string, mods?: Mods, painNow: Area[] = []): Move[] {
  const m = MOVE[id]; if (!m) return []; const e = envOf(st, mods); e.pain = [...e.pain, ...painNow];
  const kin: Record<string, Fam[]> = { pull: ['pull', 'chin', 'hang', 'back'], chin: ['chin', 'pull', 'hang', 'back'], hang: ['hang', 'back', 'mob'], back: ['back', 'hinge', 'core'], push: ['push', 'pike', 'core'], pike: ['pike', 'push', 'core'], legraise: ['legraise', 'hollow', 'core'], hollow: ['hollow', 'core'], core: ['core', 'hollow'], legs: ['legs', 'hinge'], hinge: ['hinge', 'legs'], arms: ['arms', 'back', 'push'], mob: ['mob', 'warm'], warm: ['warm', 'mob'], cardio: ['cardio', 'legs'] };
  return MOVES.filter((x) => x.id !== id && kin[m.fam].includes(x.fam) && allowed(x, e) && (!painNow.length || !x.stress.some((a) => m.stress.includes(a)))).sort((a, b) => Math.abs(a.lvl - m.lvl) + kin[m.fam].indexOf(a.fam) - (Math.abs(b.lvl - m.lvl) + kin[m.fam].indexOf(b.fam))).slice(0, 5);
}
export { TEMPLATE };
