import type { ActivePlan, Answers, Area, ISODate, PlanKind, State } from './types';
import { TEMPLATE } from '../data/templates';
import { GEAR, GEARS, type Kit } from '../data/gear';
import { GOAL, MAX_GOALS } from '../data/goals';
import { toMin, validDate, addDays, diffDays } from './dates';

const arr = (v: any): string[] => (Array.isArray(v) ? v.map(String) : []);
const num = (v: any, d: number) => { const n = Number(v); return v === undefined || v === null || v === '' || !isFinite(n) ? d : n; };
const no = (l: string[]) => l.filter((x) => x !== 'none');
/** Turns raw answers into settled numbers, with safe defaults for anything skipped. */
export function profile(a: Answers) {
  const exp = { none: 0, some: 1, one: 2, many: 3 }[String(a.history)] ?? 1;
  const gapCut = { months: 1, year: 2 }[String(a.gap)] ?? 0;
  const injuries = no(arr(a.injuries)) as Area[];
  const medical = no(arr(a.medical));
  const days = arr(a.days).map(Number);
  const plans = arr(a.plans).length ? (arr(a.plans) as PlanKind[]) : (['home'] as PlanKind[]);
  const rank = [...arr(a.rank).filter((k) => plans.includes(k as PlanKind)), ...plans.filter((k) => !arr(a.rank).includes(k))] as PlanKind[];
  const focus = arr(a['home.focus']);
  return {
    goal: String(a.goal ?? 'strength'), exp: Math.max(0, exp - gapCut), hours: num(a.activity, 1.5),
    age: a.age ? num(a.age, 35) : null, weight: a.weight ? num(a.weight, 75) : null, height: a.height ? num(a.height, 175) : null,
    injuries, painNow: a.injuryNow === 'pain' ? injuries : ([] as Area[]), mild: a.injuryNow === 'mild' ? injuries : ([] as Area[]),
    easyOnly: medical.length > 0 && a.cleared !== 'yes', medical,
    sleep: num(a.sleep, 7), work: String(a.work ?? 'regular'), nights: String(a.nights ?? 'no'),
    workStart: String(a.workStart ?? '08:00'), workEnd: String(a.workEnd ?? '17:00'), overtime: num(a.overtime, 2) * 60, commute: num(a.commute, 30),
    prefer: String(a.when ?? 'before'), earliest: toMin(String(a.earliest ?? '05:30')), days, workdayMax: num(a.workdayMax, 45), offMax: num(a.offMax, 120),
    otherDays: no(arr(a.other)).length ? arr(a.otherDays).map(Number) : [], other: no(arr(a.other)), style: String(a.style ?? 'calm'),
    plans, rank,
    home: { bar: a['home.kit'] !== 'none', focus: focus.length ? focus : ['upper'], len: num(a['home.len'], 15), days: num(a['home.days'], 7), room: a['home.space'] === 'room', wall: a['home.wall'] !== 'no', quiet: a['home.quiet'] !== 'no', skills: arr(a['home.skills']), fixed: a['home.bartype'] === 'fixed', kit: no(arr(a['home.extra'])).filter((k) => k in GEARS && !arr(a['home.soon']).includes(k)) as Kit[], range: Object.fromEntries(GEAR.filter((g) => g.max).map((g) => { const min = num(a[`home.${g.id}min`], g.min), step = Math.max(0.5, num(a[`home.${g.id}step`], g.step)); return [g.id, { min, max: Math.max(min, num(a[`home.${g.id}max`], g.max)), step }]; })) as Record<string, { min: number; max: number; step: number }>, goals: arr(a['home.skills']).filter((x) => GOAL[x]).slice(0, MAX_GOALS), like: arr(a['home.like']), hate: no(arr(a['home.hate'])) },
    tri: { dist: String(a['tri.dist'] ?? 'sprint') as 'sprint' | 'olympic' | 'half' | 'full', date: validDate(a['tri.date']) ? a['tri.date'] as ISODate : null, swim: String(a['tri.swim'] ?? 'some'), pool: num(a['tri.pool'], 2), bike: String(a['tri.bike'] ?? 'some'), kit: String(a['tri.kit'] ?? 'any'), traffic: a['tri.traffic'] !== 'no', run: String(a['tri.run'] ?? 'some'), hours: num(a['tri.hours'], 5) },
    gym: { access: String(a['gym.access'] ?? 'full'), exp: String(a['gym.exp'] ?? 'new'), days: num(a['gym.days'], 2), goal: String(a['gym.goal'] ?? 'strength'), split: String(a['gym.split'] ?? 'coach'), len: num(a['gym.len'], 50), lifts: Object.fromEntries(['bench', 'squat', 'deadlift', 'press', 'row'].map((k) => [k, a['gym.' + k] ? num(a['gym.' + k], 0) : 0])) as Record<string, number> },
    run: { dist: String(a['run.dist'] ?? '5k') as '5k' | '10k' | '21k', date: validDate(a['run.date']) ? a['run.date'] as ISODate : null, lvl: String(a['run.lvl'] ?? 'some'), days: num(a['run.days'], 3) },
    hiit: { days: num(a['hiit.days'], 1), low: a['hiit.impact'] === 'no' },
    mobility: { area: arr(a['mobility.area']), days: num(a['mobility.days'], 3) },
    mixed: { run: String(a['mixed.run'] ?? 'some'), days: num(a['mixed.days'], 4) },
    test: Object.fromEntries(['pushups', 'pullups', 'chinups', 'negative', 'row', 'hang', 'plank', 'kneepush', 'pike', 'kneeraise', 'hollow', 'split', 'squat'].map((k) => [k, a['test.' + k]])) as Record<string, number | undefined>,
  };
}
export type Profile = ReturnType<typeof profile>;

export function pickTemplate(kind: PlanKind, p: Profile): string {
  const pu = p.test.pullups;
  switch (kind) {
    case 'home': {
      const f = p.home.focus, sk = p.home.skills.flatMap((x) => (GOAL[x] ? [x, { push: 'archer_push', pull: 'chest_bar', core: 'hang_leg' }[GOAL[x].focus as string] ?? x] : [x]));
      if (p.home.bar && (sk.includes('pull_up') || f.includes('pull')) && !((pu ?? 0) > 2)) return 'zero-to-chin';
      if (p.home.bar && (f.includes('pull') || sk.includes('chest_bar')) && (pu ?? 0) > 2) return 'bar-regular';
      if (f.includes('push') || sk.includes('hs_hold') || sk.includes('archer_push')) return 'press-theory';
      if ((f.includes('core') && !f.includes('upper')) || (sk.includes('hang_leg') && !f.includes('upper'))) return 'centre-line';
      return 'first-light';
    }
    case 'gym': {
      const s = p.gym.split;
      if (p.gym.exp === 'new' || s === 'full') return 'iron-primer';
      if (s === 'upperlower') return 'two-storey';
      if (s === 'ppl') return 'three-rooms';
      return p.gym.days >= 5 ? 'three-rooms' : p.gym.days >= 4 ? 'two-storey' : 'iron-primer';
    }
    case 'tri': return { sprint: 'first-splash', olympic: 'fifty-one', half: 'long-table', full: 'whole-day' }[p.tri.dist] ?? 'first-splash';
    case 'run': return { '5k': 'first-5', '10k': 'ten-steady', '21k': 'thirteen-one' }[p.run.dist] ?? 'first-5';
    case 'hiit': return p.hiit.low || p.home.quiet && p.plans.includes('home') ? 'slow-burn' : 'spark-plug';
    case 'mobility': return p.mobility.area.includes('hips') || p.mobility.area.includes('spine') ? 'desk-undone' : 'unlock';
    default: return 'bit-of-everything';
  }
}
export const triCount = (p: Profile) => { const h = p.tri.hours; const c = h <= 3 ? 4 : h <= 5 ? 6 : h <= 7 ? 7 : 9; return c; };
export function makePlan(kind: PlanKind, p: Profile, start: ISODate, priority: number, templateId = pickTemplate(kind, p)): ActivePlan {
  const t = TEMPLATE[templateId];
  const ev = kind === 'tri' ? p.tri.date : kind === 'run' ? p.run.date : null;
  const eventDate = ev && ev > start ? ev : null;
  const per = { home: p.home.days, gym: p.gym.access === 'none' ? 0 : p.gym.days, tri: triCount(p), run: p.run.days, hiit: p.hiit.days, mobility: p.mobility.days, mixed: p.mixed.days }[kind];
  const weeks = eventDate ? Math.max(1, Math.ceil((diffDays(eventDate, start) + 1) / 7)) : t.weeks;
  const goal = { home: { strength: 'Upper body strength', muscle: 'Upper body strength', mobility: 'Move well, stay strong' }[p.goal] ?? 'Daily strength habit', gym: { strength: 'Get stronger', muscle: 'Build muscle', support: 'Support other sports' }[p.gym.goal] ?? 'Get stronger', tri: t.tagline, run: t.tagline, hiit: 'Fitness in little time', mobility: 'Less stiffness', mixed: 'All-round fitness' }[kind];
  return { id: kind + '-' + templateId, templateId, kind, name: t.name, goal, priority, perWeek: per, startDate: start, weeks, eventDate };
}
export function makePlans(a: Answers, start: ISODate): ActivePlan[] {
  const p = profile(a);
  return p.rank.map((k, i) => makePlan(k, p, start, i + 1));
}
export function phaseOf(pl: ActivePlan, date: ISODate) {
  const t = TEMPLATE[pl.templateId]; const wk = Math.max(0, Math.floor(diffDays(date, pl.startDate) / 7));
  const i = Math.min(t.phases.length - 1, Math.floor((wk / Math.max(1, pl.weeks)) * t.phases.length));
  return { week: Math.min(wk + 1, pl.weeks), over: wk >= pl.weeks, name: t.phases[i], i, frac: Math.min(1, wk / Math.max(1, pl.weeks)) };
}
/** Areas that must not be loaded right now. */
export const painAreas = (s: Pick<State, 'pains' | 'answers'>): Area[] => [...new Set([...profile(s.answers).painNow, ...s.pains.map((x) => x.area)])];
export { addDays };
