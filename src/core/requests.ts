import type { ActivePlan, Focus, ISODate, Intensity, Sport } from './types';
import type { Profile } from './profile';
import { TEMPLATE } from '../data/templates';
import { SPLITS } from '../data/gym';
import { diffDays, addDays } from './dates';

/** A session a plan would like to have this week, before it gets a day. */
export interface Req {
  id: string; planId: string; countsFor: string[]; sport: Sport; focus: Focus; variant: string; title: string;
  minutes: number; min: number; intensity: Intensity; key: boolean; long: boolean; hardPull: boolean; heavyLegs: boolean; tag: string; on?: ISODate; why: string;
}
const r5 = (n: number) => Math.max(10, Math.round(n / 5) * 5);
export const TAPER = { sprint: 7, olympic: 10, half: 14, full: 21, '5k': 5, '10k': 7, '21k': 10 } as Record<string, number>;
export const distOf = (pl: ActivePlan): string => TEMPLATE[pl.templateId].dist ?? TEMPLATE[pl.templateId].run ?? '';
/** 1 = normal, lower = taper. 0 = after the event. */
export function taperFactor(pl: ActivePlan, weekStart: ISODate): number {
  if (!pl.eventDate) return 1;
  const left = diffDays(pl.eventDate, weekStart);
  if (left < 0) return 0;
  const t = TAPER[distOf(pl)] ?? 7;
  if (left < 7) return 0.5;
  if (left < t + 6) return 0.7;
  return 1;
}
export function requestsFor(pl: ActivePlan, p: Profile, weekStart: ISODate, wk: number, deload: boolean): Req[] {
  const out: Req[] = [];
  const add = (tag: string, sport: Sport, focus: Focus, variant: string, title: string, minutes: number, intensity: Intensity, x: Partial<Req> = {}) => {
    const n = out.filter((r) => r.tag === tag).length;
    const m = r5(minutes);
    out.push({ id: `${pl.id}:${weekStart}:${tag}${n ? n + 1 : ''}`, planId: pl.id, countsFor: [pl.id], sport, focus, variant, title, minutes: m, min: r5(Math.max(20, m * 0.65)), intensity, key: false, long: false, hardPull: false, heavyLegs: false, tag, why: '', ...x });
  };
  const frac = Math.min(1, wk / Math.max(1, pl.weeks - 1));
  const tf = taperFactor(pl, weekStart); const vol = (deload ? 0.7 : 1) * tf;
  const finish = () => {
    if (pl.eventDate && diffDays(pl.eventDate, weekStart) >= 0 && diffDays(pl.eventDate, weekStart) < 7) {
      const d = distOf(pl); const m = ({ sprint: 90, olympic: 170, half: 360, full: 720, '5k': 32, '10k': 62, '21k': 130 } as Record<string, number>)[d] ?? 90;
      add('race', 'race', 'cardio', d, pl.kind === 'tri' ? 'Race day: triathlon' : 'Race day: run', m, 'hard', { on: pl.eventDate, key: true, long: true, min: m, why: 'This is what the plan has been building towards.' });
    }
    const race = out.filter((x) => x.on), rest = out.filter((x) => !x.on);
    return [...race, ...rest.sort((a, b) => +b.key - +a.key).slice(0, Math.max(0, pl.perWeek))];
  };
  if (tf === 0) { // recovery after the event
    if (pl.kind === 'tri' || pl.kind === 'run') { if (diffDays(weekStart, pl.eventDate!) < 14) add('run-easy', 'run', 'cardio', 'easy', 'Recovery jog or walk', 25, 'easy', { why: 'Easy movement helps you recover after your event.' }); return out.slice(0, pl.perWeek); }
  }
  switch (pl.kind) {
    case 'gym': {
      const split = TEMPLATE[pl.templateId].split ?? 'full'; const list = SPLITS[split]; const n = Math.min(pl.perWeek, 6);
      const len = p.gym.goal === 'support' ? Math.min(40, p.gym.len) : p.gym.len;
      for (let i = 0; i < n; i++) {
        const d = list[(split === 'full' ? wk * n + i : i) % list.length];
        const soft = p.gym.exp === 'new' && wk < 3 || deload || p.gym.goal === 'support';
        add('gym-' + d.key, 'gym', d.focus, d.key, d.title, len * (deload ? 0.8 : 1), soft ? 'moderate' : 'hard', { hardPull: d.pull, heavyLegs: d.legs, key: i === 0, min: 30, why: d.legs && d.pull ? 'Covers the whole body in one visit.' : d.legs ? 'Your main leg strength work.' : 'Heavy upper body work that also counts for your home plan.' });
      }
      return finish();
    }
    case 'run': case 'tri': case 'mixed': break;
    case 'hiit': {
      const low = TEMPLATE[pl.templateId].lowImpact || p.hiit.low;
      for (let i = 0; i < pl.perWeek; i++) add('hiit', 'hiit', 'cardio', low ? 'low' : 'full', low ? 'Quiet intervals' : 'Bodyweight intervals', deload ? 15 : 15 + Math.round(frac * 5), i === 0 && p.exp > 0 && !deload ? 'hard' : 'moderate', { key: i === 0, min: 12, why: 'Short intervals raise your fitness without much time.' });
      return finish();
    }
    case 'mobility': {
      for (let i = 0; i < pl.perWeek; i++) add('mobility', 'mobility', 'mobility', p.mobility.area[i % Math.max(1, p.mobility.area.length)] ?? 'all', 'Easy mobility', 10 + (i % 2) * 5, 'easy', { min: 10, why: 'Keeps joints moving without adding fatigue.' });
      return finish();
    }
    default: return []; // home sessions are filled day by day in the planner
  }
  const runLvl = { new: 0, some: 1, ok: 2, strong: 3 };
  const runs = (n: number, lvlName: string, peakLong: number, weekMin: number) => {
    const lvl = runLvl[lvlName as keyof typeof runLvl] ?? 1;
    const walk = lvl === 0 && frac < 0.7;
    const long = Math.min(peakLong, Math.max(walk ? 25 : 30, weekMin * (n > 2 ? 0.45 : 0.55)));
    if (n > 0) add('run-long', 'run', 'cardio', walk ? 'walkrun' : 'long', walk ? 'Longer walk-run' : 'Long easy run', long, 'easy', { key: true, long: long >= 60, why: 'The longest run of the week builds endurance.' });
    if (n > 1) add('run-quality', 'run', 'cardio', walk ? 'walkrun' : deload ? 'easy' : wk % 2 ? 'intervals' : 'tempo', walk ? 'Walk-run intervals' : deload ? 'Easy run with strides' : wk % 2 ? 'Run intervals' : 'Steady tempo run', Math.max(25, Math.min(60, weekMin * 0.3)), walk || deload ? 'moderate' : 'hard', { key: true, why: 'One faster run a week is enough to improve.' });
    for (let i = 2; i < n; i++) add('run-easy', 'run', 'cardio', walk ? 'walkrun' : 'easy', walk ? 'Easy walk-run' : 'Easy run', Math.max(20, Math.min(50, weekMin * 0.25)), 'easy', { why: 'Easy running adds fitness with little stress.' });
  };
  if (pl.kind === 'run') {
    const d = TEMPLATE[pl.templateId].run!; const top = { '5k': 105, '10k': 170, '21k': 260 }[d]; const start = { new: 60, some: 85, ok: 130, strong: 175 }[p.run.lvl] ?? 80;
    runs(pl.perWeek, p.run.lvl, { '5k': 45, '10k': 80, '21k': 125 }[d], (start + (Math.max(top, start) - start) * frac) * vol);
    return finish();
  }
  if (pl.kind === 'mixed') {
    runs(Math.min(2, Math.max(1, pl.perWeek - 2)), p.mixed.run, 60, (60 + 40 * frac) * vol);
    add('hiit', 'hiit', 'cardio', p.home.quiet ? 'low' : 'full', 'Bodyweight intervals', 15, 'moderate', { min: 12, why: 'A short session for heart and lungs.' });
    add('strength-upper', 'home', 'full', 'full', 'Full body strength', 20, 'moderate', { min: 15, hardPull: p.home.bar, why: 'Bodyweight strength for the whole body.' });
    if (pl.perWeek > 4) add('mobility', 'mobility', 'mobility', 'all', 'Easy mobility', 15, 'easy', { min: 10, why: 'Balances the harder days.' });
    return finish();
  }
  // triathlon
  const t = p.tri; const dist = TEMPLATE[pl.templateId].dist!;
  const peak = Math.min(t.hours * 60, { sprint: 330, olympic: 480, half: 660, full: 840 }[dist]);
  const mins = Math.max(120, peak * (0.62 + 0.38 * frac)) * vol;
  const nSwim = Math.min(t.pool, t.hours <= 3 ? 1 : t.hours <= 7 ? 2 : 3);
  const bikeOk = t.kit !== 'none'; const nBike = !bikeOk ? 0 : t.hours <= 3 ? 1 : t.hours <= 7 ? 2 : 3;
  const nRun = (t.hours <= 5 ? 2 : 3);
  const swimM = nSwim ? mins * (bikeOk ? 0.22 : 0.35) : 0, bikeM = bikeOk ? mins * 0.48 : 0, runM = mins - swimM - bikeM;
  const newBike = t.bike === 'new' && wk < 4;
  if (nBike) {
    const longM = Math.min({ sprint: 100, olympic: 170, half: 270, full: 360 }[dist], nBike > 1 ? bikeM * 0.62 : bikeM);
    const brick = !newBike && frac >= 0.3 && (frac >= 0.6 || wk % 2 === 0) && tf > 0.5;
    if (newBike) add('bike-skills', 'bike', 'cardio', 'skills', t.traffic || t.kit === 'indoor' ? 'Bike skills for beginners' : 'Bike skills in an empty space', Math.min(45, Math.max(30, longM)), 'easy', { key: true, why: 'Starting, braking, turning and gears come before distance.' });
    else if (brick) add('brick', 'brick', 'cardio', 'brick', 'Bike-to-run session', longM + (dist === 'sprint' ? 10 : 20), 'moderate', { key: true, long: true, why: 'Teaches your legs to run straight after cycling.' });
    else add('bike-long', 'bike', 'cardio', t.kit === 'indoor' ? 'indoor' : 'long', 'Long steady ride', longM, longM > 75 ? 'moderate' : 'easy', { key: true, long: longM >= 60, why: 'The biggest endurance gain for a triathlon comes from here.' });
    if (nBike > 1) add('bike-quality', 'bike', 'cardio', newBike ? 'skills' : 'intervals', newBike ? 'Easy spin and gear practice' : 'Bike intervals', Math.max(30, Math.min(75, bikeM * 0.38)), newBike || deload || p.exp < 1 ? 'easy' : 'hard', { key: false, why: newBike ? 'Repeating the basics makes riding relaxed.' : 'Short efforts make race pace feel easier.' });
    if (nBike > 2) add('bike-easy', 'bike', 'cardio', 'easy', 'Easy ride', 45, 'easy', { why: 'Easy volume with little impact.' });
  }
  if (nSwim) {
    const one = Math.max(25, Math.min(70, swimM / nSwim));
    add('swim-main', 'swim', 'cardio', t.swim === 'new' ? 'learn' : 'endurance', t.swim === 'new' ? 'Learn front crawl' : 'Swim endurance', one, t.swim === 'new' ? 'easy' : 'moderate', { key: true, why: 'Relaxed swimming saves energy for the bike and run.' });
    for (let i = 1; i < nSwim; i++) add('swim-tech', 'swim', 'cardio', 'technique', 'Swim technique', one, 'easy', { why: 'Better technique is free speed in the water.' });
  }
  runs(nRun, t.run, { sprint: 50, olympic: 80, half: 120, full: 150 }[dist], runM);
  return finish();
}
export { addDays };
