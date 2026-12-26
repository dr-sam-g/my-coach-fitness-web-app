import { G } from '../data/gym';
import { MOVE } from '../data/moves';
import { BENCH, LIFTS } from './level';
import type { ActivePlan, Activity, Answers, ISODate, Mods, Session, State } from './types';
import { withLoad } from './load';
import { buildSchedule, diffSchedules, noteFor, checkRules, WEEKS } from './planner';
import { makePlans, makePlan, profile } from './profile';
import { addDays, monday, today, nice, relDay, uid, nowMs, diffDays } from './dates';
import { withPrefill } from '../data/questions';

export const DEFAULT_SHIFTS = [
  { id: 'day', name: 'Day', kind: 'day' as const, start: '07:00', end: '16:00', codes: ['d', 'day', 'early', 'tag', 'früh', 'f', 't'] },
  { id: 'late', name: 'Late', kind: 'late' as const, start: '14:00', end: '22:30', codes: ['l', 'late', 'spät', 's', 'evening'] },
  { id: 'night', name: 'Night', kind: 'night' as const, start: '21:30', end: '07:30', codes: ['n', 'night', 'nacht'] },
  { id: 'oncall', name: 'On call', kind: 'oncall' as const, start: '08:00', end: '08:00', codes: ['c', 'oc', 'on call', 'oncall', 'pikett', 'p'] },
  { id: 'off', name: 'Off', kind: 'off' as const, start: '00:00', end: '00:00', codes: ['o', 'off', 'frei', 'x', '-', 'free', 'holiday', 'ferien'] },
];
/** Raise this when the planning rules change, so saved calendars are rebuilt once. */
export const RULES = 3;
export const freshState = (): State => ({
  rules: RULES,
  v: 1, answers: withPrefill({}), interviewPos: null, interviewDone: false, approved: false, approvedAt: null, plans: [], sessions: [], changes: [], undo: [],
  shiftTemplates: DEFAULT_SHIFTS.map((x) => ({ ...x })), shifts: {}, checkins: {}, activities: [], rx: {}, best: {}, skill: {}, tests: [], pains: [], pause: [], custom: [], lastReview: null, volume: 1, reviews: [], food: {}, meals: {},
  settings: { theme: 'auto', sound: true, voice: true, quiet: true, units: 'metric', overtime: 2, quietFrom: '21:30', quietTo: '05:00', reminders: { daily: true, upcoming: true, missed: true, weekly: true, lead: 30 }, pushUrl: '', pushId: '', pushSecret: '', pushOn: false },
  conflicts: [], lastExport: null, medicalHold: null,
});
/** What approving would create. Nothing is saved. */
export function propose(st: State, plans?: ActivePlan[]) {
  const now = today(); const ps = plans ?? makePlans(st.answers, now);
  const t: State = { ...st, plans: ps, sessions: st.approved ? st.sessions : [], approvedAt: st.approvedAt ?? now, settings: { ...st.settings, overtime: st.approved ? st.settings.overtime : Number(st.answers.overtime ?? 2) } };
  const from = now; const r = buildSchedule(t, from, now); return { plans: ps, ...r };
}
export function sampleWeek(st: State, plans: ActivePlan[]) {
  // a full Monday to Sunday week, so the preview is typical even when today is Friday
  const now = today(); const w = addDays(monday(now), 7); const ps = plans.map((p) => ({ ...p, startDate: p.startDate > w ? p.startDate : w }));
  const t: State = { ...st, plans: ps, sessions: [], approvedAt: w, settings: { ...st.settings, overtime: st.approved ? st.settings.overtime : Number(st.answers.overtime ?? 2) } };
  return buildSchedule(t, w, now, 1).sessions;
}
export function approve(st: State, plans: ActivePlan[]): State {
  const now = today(); const overtime = st.approved ? st.settings.overtime : Number(st.answers.overtime ?? 2); const quiet = st.approved ? st.settings.quiet : profile(st.answers).home.quiet;
  const t: State = { ...st, plans, approved: true, approvedAt: st.approvedAt ?? now, interviewDone: true, interviewPos: null, lastReview: st.lastReview ?? now, settings: { ...st.settings, overtime, quiet } };
  const r = buildSchedule(t, now, now); return seedFromTest({ ...t, sessions: r.sessions, conflicts: r.conflicts });
}
const homeReset = (st: State) => ({ rx: Object.fromEntries(Object.entries(st.rx).filter(([k]) => !MOVE[k])), skill: {} });
/** Saves new numbers for home moves and gym lifts, then refits the workouts. */
export function setLevel(st: State, a: Answers): State {
  const answers = { ...st.answers, ...a }; const moved = LIFTS.map(([k]) => k).filter((k) => Number(a['gym.' + k] ?? 0) !== Number(st.answers['gym.' + k] ?? 0)); const rx = { ...st.rx };
  if (moved.length) for (const g of Object.values(G)) for (const id of [g.id, ...g.alt]) if (rx[id]) delete rx[id];
  const n = seedFromTest({ ...st, answers, rx }); return st.approved ? replan(n, 'your own numbers changed your level', 'New level') : n;
}
/** Test results become starting levels and personal bests. */
export function seedFromTest(st: State): State {
  const t = profile(st.answers).test; const best = { ...st.best }; const up = (k: string, v: any) => { const n = Number(v); if (n > 0 && !(best[k] > n)) best[k] = n; };
  up('push_up', t.pushups); up('pull_up', t.pullups); up('dead_hang', t.hang); up('plank', t.plank);
  up('chin_up', t.chinups); up('knee_push', t.kneepush); up('pike_push', t.pike); up('hang_knee', t.kneeraise); up('hollow', t.hollow); up('split_squat', t.split); up('squat', t.squat);
  const rec = { date: today(), ...Object.fromEntries(BENCH.map((b) => [b.key, n(t[b.key])]).filter(([, v]) => v !== undefined)) } as State['tests'][number]; const any = Object.keys(rec).length > 1;
  const last = st.tests[st.tests.length - 1]; const same = last && JSON.stringify({ ...last, date: 0 }) === JSON.stringify({ ...rec, date: 0 });
  if (!any || same) return { ...st, best };
  // new numbers: earlier home targets no longer apply
  return { ...st, best, tests: [...st.tests.filter((x) => x.date !== rec.date), rec], ...homeReset(st) };
  function n(v: any) { return v === undefined || v === null || v === '' ? undefined : Number(v); }
}
const snapshot = (st: State, label: string) => [...st.undo, { label, sessions: st.sessions, plans: st.plans }].slice(-10);
/** Rebuilds everything that is still open and records a plain sentence per change. */
export function replan(st: State, reason: string, label = 'Schedule update', base = st.sessions): State {
  if (!st.approved) return st;
  const now = today(); const r = buildSchedule(st, now, now);
  const texts = diffSchedules(base, r.sessions, now, addDays(monday(now), 13), reason);
  const same = !texts.length;
  return { ...st, sessions: r.sessions, conflicts: r.conflicts, changes: [...noteFor(texts, reason), ...st.changes].slice(0, 60), undo: same ? st.undo : snapshot({ ...st, sessions: base }, label) };
}
export function undoLast(st: State): State {
  const u = st.undo[st.undo.length - 1]; if (!u) return st; const done = new Map(st.sessions.filter((s) => s.status === 'done').map((s) => [s.id, s]));
  const sessions = [...u.sessions.filter((s) => !done.has(s.id)), ...done.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '99').localeCompare(b.start ?? '99'));
  return { ...st, sessions, plans: u.plans, answers: u.answers ?? st.answers, undo: st.undo.slice(0, -1), changes: noteFor([`Undone: ${u.label.toLowerCase()}.`], 'you tapped undo').concat(st.changes) };
}
/** Call on every app open: marks missed sessions and extends the calendar. */
export function rollover(st: State): State {
  if (st.rules !== RULES) { const t = { ...st, rules: RULES, ...(st.tests.length ? homeReset(st) : {}) }; return rollover(st.approved ? replan(t, 'exercises now follow your own numbers', 'Fitted to your level') : t); }
  if (!st.approved) return st; const now = today(); const texts: string[] = []; let missed = 0; const base = st.sessions;
  const paused = (d: ISODate) => st.pause.some((x) => d >= x.from && (!x.to || d <= x.to));
  const sessions = st.sessions.map((s) => { if (s.date < now && s.status === 'planned') { if (paused(s.date)) return { ...s, status: 'skipped' as const }; missed++; if (s.sport !== 'home' || diffDays(now, s.date) <= 2) texts.push(s.key ? `You missed ${s.title.toLowerCase()} on ${nice(s.date)}. It only comes back if there is a safe gap.` : `You missed ${s.title.toLowerCase()} on ${nice(s.date)}. It is let go, not squeezed in.`); return { ...s, status: 'missed' as const }; } return s; });
  const last = st.sessions.reduce((x, s) => (s.date > x ? s.date : x), '0'); const need = missed > 0 || last < addDays(monday(now), WEEKS * 7 - 8);
  if (!need) return st;
  const t = replan({ ...st, sessions }, missed ? 'you missed a session' : 'a new week was added', 'Replan after a missed session', base.map((s) => sessions.find((x) => x.id === s.id)!));
  return { ...t, changes: [...noteFor(texts.slice(0, 4), 'a session was missed'), ...t.changes].slice(0, 60) };
}
export function moveSession(st: State, id: string, date: ISODate, start?: string | null): { state: State; warnings: string[] } {
  const s = st.sessions.find((x) => x.id === id); if (!s) return { state: st, warnings: [] }; const now = today();
  const before = new Set(checkRules(st, st.sessions, addDays(date, -1), addDays(date, 1), now));
  const moved: Session = { ...s, date, start: start === undefined ? s.start : start, moved: true, why: `You moved this to ${nice(date)}.` };
  const t: State = { ...st, sessions: st.sessions.map((x) => (x.id === id ? moved : x)) };
  const next = replan(t, `you moved ${s.title.toLowerCase()}`, `Move ${s.title}`, st.sessions);
  const warnings = checkRules(next, next.sessions, addDays(date, -1), addDays(date, 1), now).filter((w) => !before.has(w));
  return { state: next, warnings };
}
export const setLock = (st: State, id: string, locked: boolean): State => ({ ...st, sessions: st.sessions.map((s) => (s.id === id ? { ...s, locked } : s)) });
export function skipSession(st: State, id: string): State { const s = st.sessions.find((x) => x.id === id); if (!s) return st; return replan({ ...st, sessions: st.sessions.map((x) => (x.id === id ? { ...x, status: 'skipped' as const } : x)) }, `you skipped ${s.title.toLowerCase()}`, `Skip ${s.title}`, st.sessions); }
export function addPlan(st: State, templateId: string, kind: ActivePlan['kind']): ActivePlan[] {
  const p = profile(st.answers); const rest = st.plans.filter((x) => x.kind !== kind); return [...rest, makePlan(kind, p, today(), rest.length + 1, templateId)].map((x, i) => ({ ...x, priority: i + 1 }));
}
/** Changing answers keeps start dates, so progress is not lost. */
export function plansAfterEdit(st: State, answers: Answers): ActivePlan[] {
  const now = today(); const fresh = makePlans(answers, now); const old = profile(st.answers), neu = profile(answers);
  return fresh.map((f, i) => {
    const o = st.plans.find((x) => x.kind === f.kind); if (!o) return { ...f, priority: i + 1 };
    const pk = f.kind; const changed = JSON.stringify((old as any)[pk]) !== JSON.stringify((neu as any)[pk]) || JSON.stringify(old.test) !== JSON.stringify(neu.test);
    return changed ? { ...f, startDate: o.startDate, priority: i + 1, paused: o.paused, weeks: f.eventDate ? Math.max(1, Math.ceil((diffDays(f.eventDate, o.startDate) + 1) / 7)) : f.weeks } : { ...o, priority: i + 1 };
  });
}
export const newActivity = (x: Omit<Activity, 'id'>): Activity => ({ id: uid(), ...x });
export { relDay, nowMs };
/** Changes one session for today only: length, tired, sore, no bar, quiet, small space. */
export function adapt(st: State, id: string, patch: { minutes?: number; mods?: Mods }): State {
  return { ...st, sessions: st.sessions.map((s) => {
    if (s.id !== id) return s; const mods: Mods = { ...s.mods, ...patch.mods }; let intensity = s.intensity, variant = s.variant;
    const was = !!s.mods?.tired, is = !!mods.tired; const cardio = ['run', 'bike', 'swim', 'brick'].includes(s.sport);
    if (is && !was) { mods.was = { intensity: s.intensity, variant: s.variant }; intensity = cardio || s.intensity === 'moderate' ? 'easy' : s.intensity === 'hard' ? 'moderate' : 'easy'; if (cardio && s.sport !== 'brick' && variant !== 'skills' && variant !== 'learn' && variant !== 'walkrun') variant = s.sport === 'swim' ? 'technique' : 'easy'; }
    if (!is && was && mods.was) { intensity = mods.was.intensity; variant = mods.was.variant; delete mods.was; }
    const hardPull = s.sport === 'home' ? s.focus === 'pull' && !is && !mods.noBar && !mods.sore?.includes('pull') : s.hardPull;
    return withLoad({ ...s, mods, minutes: patch.minutes ?? s.minutes, intensity, variant, hardPull, key: is ? false : s.key });
  }) };
}
/** A session that is not on the calendar, for training right now. */
export function extra(sport: Session['sport'], focus: Session['focus'], minutes: number, title: string, x: Partial<Session> = {}): Session {
  const hard = focus === 'pull' && sport === 'home'; return withLoad({ id: 'extra:' + uid(), date: today(), start: null, minutes, sport, focus, variant: '', title, planId: '', countsFor: [], intensity: focus === 'mobility' ? 'easy' : sport === 'hiit' || hard ? 'hard' : 'moderate', key: false, long: false, load: 0, upper: 0, lower: 0, hardPull: hard, heavyLegs: false, status: 'planned', locked: false, moved: false, why: 'You started this yourself.', tag: 'extra', ...x });
}
