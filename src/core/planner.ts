import type { ActivePlan, ChangeNote, Focus, ISODate, Intensity, Session, Shift, State } from './types';
import { profile, painAreas, type Profile } from './profile';
import { requestsFor, taperFactor, TAPER, distOf, type Req } from './requests';
import { TEMPLATE } from '../data/templates';
import { readiness, withLoad, RPE } from './load';
import { addDays, diffDays, dow, monday, nice, toMin, toTime, DAYS_LONG, nowMs } from './dates';

export interface DayCtx {
  date: ISODate; off: boolean; shift: Shift | null; realEnd: number; windows: [number, number, 'pre' | 'post' | 'free'][];
  easyOnly: boolean; noHard: boolean; paused: boolean; why: string; maxMin: number; postNight: boolean; other: boolean;
  /** A very long shift ahead, but time to train before it: short home strength is fine then. */
  preOk: boolean;
}
const LAST = 21 * 60 + 45, READY = 40;
export function shiftOn(st: State, p: Profile, d: ISODate): Shift | null {
  const s = st.shifts[d]; if (s) return s.kind === 'off' ? null : s;
  if (p.work === 'none') return null;
  if (st.shifts[addDays(d, -1)]?.kind === 'night') return null; // nobody works a normal day straight after a night
  return dow(d) < 5 ? { kind: 'day', start: p.workStart, end: p.workEnd, name: 'Work' } : null;
}
const span = (s: Shift) => { const a = toMin(s.start); let b = toMin(s.end); if (b <= a) b += 1440; return [a, b]; };
/** What one day can carry, given work, real shift end, illness, events and today's check-in. */
export function dayCtx(st: State, p: Profile, d: ISODate, now: ISODate): DayCtx {
  const over = p.work === 'none' ? 0 : st.settings.overtime * 60;
  const sh = shiftOn(st, p, d), prev = shiftOn(st, p, addDays(d, -1));
  let free = Math.max(p.earliest, 0); let why = ''; let easyOnly = false, noHard = false, postNight = false, long = false;
  if (prev) {
    const [, e] = span(prev); const home = e + (prev.kind === 'oncall' ? 0 : over) + p.commute - 1440;
    if (prev.kind === 'night' && e > 1440) { postNight = true; easyOnly = true; free = Math.max(home + 420, 14 * 60); why = 'you come off a night shift'; }
    else if (home > -120) { free = Math.max(free, home + 540); if (home > 120) easyOnly = true; else noHard = true; why = 'your last shift ended late'; }
  }
  const windows: DayCtx['windows'] = []; let realEnd = 0;
  if (!sh) windows.push([Math.max(free, p.earliest), LAST, 'free']);
  else {
    const [a, b] = span(sh); realEnd = b + (sh.kind === 'oncall' ? 0 : over);
    if (sh.kind === 'oncall') { windows.push([Math.max(free, p.earliest), LAST, 'free']); noHard = true; if (!why) why = 'you are on call'; }
    else {
      const w1 = a - p.commute - READY - (sh.kind === 'night' ? 90 : 0); if (w1 - free >= 10) windows.push([free, w1, sh.kind === 'night' ? 'free' : 'pre']); // before a night: daytime, with time to nap
      const w2 = realEnd + p.commute + 15; if (LAST - w2 >= 10) windows.push([w2, LAST, 'post']);
      if (realEnd - a >= 780 && sh.kind !== 'night') { long = !easyOnly && !noHard && windows.some((w) => w[2] === 'pre'); easyOnly = true; why = `your shift is likely to last ${Math.round((realEnd - a) / 60)} hours`; }
      if (sh.kind === 'night') { noHard = true; if (!why) why = 'you work tonight'; }
    }
  }
  const pause = st.pause.find((x) => d >= x.from && (!x.to || d <= x.to)); const paused = !!pause;
  const after = st.pause.find((x) => x.to && x.why !== 'break' && diffDays(d, x.to) > 0 && diffDays(d, x.to) <= 3);
  if (after) { easyOnly = true; why = 'you are just back from a break for illness or injury'; }
  for (const pl of st.plans) if (pl.eventDate && !pl.paused) {
    const n = diffDays(pl.eventDate, d); const rec = pl.kind === 'tri' && ['half', 'full'].includes(distOf(pl)) ? 14 : 5;
    if (n > 0 && n <= 2) { easyOnly = true; why = 'your event is very close'; }
    if (n < 0 && -n <= rec) { easyOnly = true; why = 'you are recovering from your event'; }
  }
  if (d === now) {
    const c = st.checkins[d];
    if (c) { const r = readiness(c); if (c.sleep <= 1 || r < 40) { easyOnly = true; why = c.sleep <= 2 ? 'you slept badly' : 'your check-in was low'; } else if (r < 55) { noHard = true; if (!why) why = 'your check-in was a bit low'; } }
  }
  if (p.easyOnly || st.medicalHold) { easyOnly = true; why = 'you still need medical clearance'; }
  const other = p.otherDays.includes(dow(d)); if (other) { noHard = true; if (!why) why = `you usually play ${p.other[0]} that day`; }
  const preOk = long && why.startsWith('your shift is likely');
  return { preOk, date: d, off: !sh, shift: sh, realEnd, windows, easyOnly, noHard: noHard || easyOnly, paused, why, maxMin: sh ? p.workdayMax : p.offMax, postNight, other };
}
type Slot = [number, number];
export function findSlot(c: DayCtx, minutes: number, out: boolean, prefer: string, busy: Slot[], notBefore = 0): number | null {
  const pad = out ? 15 : 0; const ws = [...c.windows];
  if (prefer === 'after') ws.sort((a, b) => (a[2] === 'post' ? -1 : 0) - (b[2] === 'post' ? -1 : 0));
  for (const [a0, b, k] of ws) {
    const a = Math.max(a0, notBefore, out ? 360 : 0);
    const cand: number[] = [];
    const up = Math.ceil((a + pad) / 5) * 5, dn = Math.floor((b - pad - minutes) / 5) * 5;
    if (k === 'pre' && !(out && minutes > 60)) for (let t = dn; t >= up; t -= 5) cand.push(t);
    else {
      const ideal = k === 'free' ? (prefer === 'after' ? 17 * 60 : out ? 10 * 60 : 8 * 60 + 30) : up;
      for (let t = Math.max(up, ideal); t <= dn; t += 5) cand.push(t);
      for (let t = Math.min(dn, ideal); t >= up; t -= 5) cand.push(t);
    }
    for (const t of cand) if (busy.every(([x, y]) => t + minutes + pad <= x || t - pad >= y)) return t;
  }
  return null;
}
const isOut = (s: { sport: string }) => !['home', 'mobility', 'hiit'].includes(s.sport);
const region = (s: { upper: number; lower: number }) => (s.upper > s.lower * 1.5 ? 'u' : s.lower > s.upper * 1.5 ? 'l' : 'b');
const legKey = (s: { key: boolean; sport: string }) => s.key && ['run', 'bike', 'brick', 'race'].includes(s.sport);
export const HARD_CAP = [2, 3, 4, 4];

/** Weekly load ceiling. Rises about 7% a week, with an easier fourth week. */
export function weekBudget(st: State, p: Profile, week: ISODate, now: ISODate) {
  const start = monday(st.approvedAt ?? now); const n = Math.max(0, Math.round(diffDays(week, start) / 7));
  const deload = n % 4 === 3; let grow = n - Math.floor(n / 4);
  // weeks that were mostly missed do not earn an increase
  for (let i = 0; i < n; i++) {
    const w = addDays(start, i * 7); if (addDays(w, 6) >= now) break;
    const done = st.activities.filter((a) => a.date >= w && a.date <= addDays(w, 6)).reduce((x, a) => x + a.load, 0);
    const plan = st.sessions.filter((s) => s.date >= w && s.date <= addDays(w, 6)).reduce((x, s) => x + s.load, 0);
    if (plan > 0 && done < plan * 0.6 && grow > 0) grow--;
  }
  const base = p.hours * 60 * 4.5 * 1.1 + 420; const age = p.age && p.age >= 60 ? 0.9 : 1; const slp = p.sleep < 6 ? 0.85 : 1;
  let f = Math.min(1.8, 1.07 ** grow) * st.volume * age * slp;
  if (deload) f *= 0.68;
  const recent = [0, 1, 2].map((i) => st.checkins[addDays(now, -i)]).filter(Boolean);
  let tired = false;
  if (week === monday(now) && recent.length >= 2 && recent.reduce((x, c) => x + readiness(c), 0) / recent.length < 45) { f *= 0.8; tired = true; }
  const total = Math.round(base * f);
  return { total, upper: Math.round(Math.max(520, total * 0.55) * (deload ? 0.8 : 1)), deload, n, tired };
}

interface Miss { plan: ActivePlan; req: Req; why: 'time' | 'load' | 'recovery' | 'pain' }
export interface WeekPlan { sessions: Session[]; misses: Miss[]; budget: number; deload: boolean; easyDay: ISODate | null }

const FOCUS_TITLE: Record<string, string> = { pull: 'Pull strength', push: 'Push strength', core: 'Core and control', mobility: 'Easy mobility', legs: 'Leg strength' };

export function planWeek(st: State, p: Profile, week: ISODate, from: ISODate, fixed: Session[], prevDates: Map<string, ISODate>, now: ISODate): WeekPlan {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const ctx = new Map<ISODate, DayCtx>(); for (let i = -1; i <= 7; i++) { const d = addDays(week, i); ctx.set(d, dayCtx(st, p, d, now)); }
  const all = [...fixed]; // includes neighbours outside the week
  const on = (d: ISODate) => all.filter((s) => s.date === d && s.status !== 'missed' && s.status !== 'skipped');
  const acts = st.activities.filter((a) => !a.sessionId || !all.some((s) => s.id === a.sessionId));
  const actOn = (d: ISODate) => acts.filter((a) => a.date === d);
  const inWeek = (s: { date: ISODate }) => s.date >= week && s.date <= days[6];
  const { total, upper: upMax, deload } = weekBudget(st, p, week, now);
  const taper = Math.min(1, ...st.plans.filter((x) => !x.paused).map((x) => taperFactor(x, week)).filter((x) => x > 0));
  const budget = Math.round(total * (taper < 1 ? taper + 0.1 : 1));
  const used = () => all.filter((s) => inWeek(s) && s.sport !== 'race' && s.status !== 'missed' && s.status !== 'skipped').reduce((x, s) => x + s.load, 0) + acts.filter(inWeek).reduce((x, a) => x + a.load, 0);
  const usedUp = () => all.filter((s) => inWeek(s) && s.status !== 'missed' && s.status !== 'skipped').reduce((x, s) => x + s.upper, 0) + acts.filter(inWeek).reduce((x, a) => x + a.upper, 0);
  const pain = painAreas(st);
  const noSport = (r: { sport: string; hardPull: boolean; heavyLegs: boolean }) =>
    (['run', 'brick'].includes(r.sport) && pain.some((a) => ['knee', 'ankle', 'hip'].includes(a))) || (r.sport === 'swim' && pain.some((a) => ['shoulder', 'neck'].includes(a))) || (r.sport === 'bike' && pain.includes('knee')) ||
    (r.heavyLegs && pain.some((a) => ['back', 'knee', 'hip'].includes(a)) && !['gym'].includes(r.sport));
  const plans = st.plans.filter((x) => !x.paused && x.startDate <= days[6]).sort((a, b) => a.priority - b.priority);
  const home = plans.find((x) => x.kind === 'home'); const homeReserve = home ? Math.round(home.perWeek * Math.max(33, (plans[0] === home ? Math.min(p.home.len * 4.6, 70) : 34) * (deload ? 0.75 : 1))) : 0;
  const hardCap = (deload ? Math.max(1, HARD_CAP[p.exp] - 1) : HARD_CAP[p.exp]);
  const hardOn = (d: ISODate) => on(d).some((s) => s.intensity === 'hard') || actOn(d).some((a) => a.rpe >= 7 && a.minutes >= 20);
  const pullOn = (d: ISODate) => on(d).some((s) => s.hardPull) || actOn(d).some((a) => a.hardPull);
  const legsOn = (d: ISODate) => on(d).some((s) => s.heavyLegs);

  // 1. collect requests and share sessions between plans
  let reqs: Req[] = [];
  for (const pl of plans) {
    const wk = Math.max(0, Math.floor(diffDays(week, monday(pl.startDate)) / 7));
    if (!pl.eventDate && wk >= pl.weeks) continue;
    let rs = requestsFor(pl, p, week, wk, deload);
    if (pl.startDate > week) { const left = 7 - diffDays(pl.startDate, week); rs = rs.slice(0, Math.max(rs.length ? 1 : 0, Math.round((rs.length * left) / 7))); }
    for (const r of rs) {
      const twin = reqs.find((q) => q.planId !== r.planId && !q.countsFor.includes(pl.id) && q.sport === r.sport && (q.tag === r.tag || (r.sport === 'run' && q.tag.startsWith('run') && r.tag !== 'run-long')));
      if (twin && !r.on) { twin.countsFor.push(pl.id); twin.minutes = Math.max(twin.minutes, r.minutes); twin.key ||= r.key; } else reqs.push(r);
    }
  }
  // a week that came from Claude is complete: do not pile the usual sessions on top
  if (all.some((s) => inWeek(s) && s.fromClaude)) reqs = reqs.filter((r) => r.on);
  // mobility plans are served by easy home days
  if (home) reqs = reqs.filter((r) => !(r.tag === 'mobility'));
  // no single session may eat more than about a third of the week
  for (const r of reqs) if (!r.on) { const cap = Math.max(20, Math.floor((budget * (r.long ? 0.36 : 0.3)) / RPE[r.intensity] / 5) * 5); if (r.minutes > cap) { r.minutes = cap; r.min = Math.min(r.min, Math.max(15, Math.round((cap * 0.7) / 5) * 5)); } }
  const order1 = plans.filter((x) => x.kind !== 'home').map((x) => x.id); const weight = (r: Req) => (order1[0] === r.planId ? (r.key ? -11 : -10) : order1.indexOf(r.planId) - (r.key ? 1.5 : 0));
  reqs.sort((a, b) => +!!b.on - +!!a.on || weight(a) - weight(b) || +b.long - +a.long || b.minutes - a.minutes);

  // 2. protect at least one easy day
  const cand = days.filter((d) => !on(d).some((s) => s.intensity !== 'easy' || s.long) && !reqs.some((r) => r.on === d));
  const easyScore = (d: ISODate) => { const c = ctx.get(d)!; return (c.paused ? 9 : 0) + (c.easyOnly ? 6 : 0) + (c.windows.length ? 0 : 3) + (c.off ? -3 : 0) + (p.days.length && !p.days.includes(dow(d)) ? 2 : 0) + (c.other ? -1 : 0) + (dow(d) === 4 ? 0.6 : dow(d) === 0 ? 0.4 : 0) + (d < from ? 1 : 0); };
  const easyDay = cand.sort((a, b) => easyScore(b) - easyScore(a))[0] ?? null;

  const misses: Miss[] = [];
  const busy = (d: ISODate): Slot[] => on(d).filter((s) => s.start).map((s) => [toMin(s.start!), toMin(s.start!) + s.minutes]);
  const nowT = (d: ISODate) => (d === now ? Math.min(20 * 60, clockMin(now)) : 0);
  const mk = (r: Req, date: ISODate, minutes: number, start: number | null, intensity: Intensity, why: string): Session =>
    withLoad({ id: r.id, date, start: start === null ? null : toTime(start), minutes, sport: r.sport, focus: r.focus, variant: r.variant, title: r.title, planId: r.planId, countsFor: r.countsFor, intensity, key: r.key, long: r.long, load: 0, upper: 0, lower: 0, hardPull: r.hardPull, heavyLegs: r.heavyLegs, status: 'planned' as const, locked: false, moved: false, why, tag: r.tag });

  // 3. give each request the best day that breaks no rule
  for (const r of reqs) {
    if (all.some((s) => s.id === r.id && s.status !== 'missed')) continue;
    if (all.some((s) => s.id === r.id && s.status === 'missed')) {
      if (!r.key || all.some((s) => s.id === r.id + ':again')) continue; // small missed sessions are let go
      r.id += ':again'; r.minutes = r.min; r.long = false;
    }
    const pl = plans.find((x) => x.id === r.planId)!;
    if (noSport(r)) { misses.push({ plan: pl, req: r, why: 'pain' }); continue; }
    if (r.on) { if (r.on >= from) all.push(mk(r, r.on, r.minutes, 9 * 60, 'hard', r.why)); continue; }
    let best: { s: Session; score: number } | null = null; const fail = { time: 0, load: 0, recovery: 0 };
    const sizes = [...new Set([r.minutes, Math.round((r.minutes * 0.8) / 5) * 5, r.min])].filter((m) => m >= r.min);
    for (const m of sizes) {
      for (const d of days) {
        if (d < from || d < (pl.startDate)) continue;
        const c = ctx.get(d)!; if (c.paused) { fail.recovery++; continue; }
        const y = addDays(d, -1), t = addDays(d, 1);
        const probe = withLoad({ ...r, minutes: m, sport: r.sport, focus: r.focus, intensity: r.intensity });
        const outMin = on(d).filter((s) => s.sport !== 'home').reduce((x, s) => x + s.minutes, 0) + actOn(d).reduce((x, a) => x + a.minutes, 0);
        if (outMin + m > c.maxMin - (home && c.maxMin > 30 ? 10 : 0)) { fail.time++; continue; }
        if (m > 30 && p.days.length && !p.days.includes(dow(d)) && !(c.off && st.shifts[d])) { fail.time++; continue; }
        if (c.easyOnly && (r.intensity !== 'easy' || m > 45 || r.heavyLegs)) { fail.recovery++; continue; }
        if (c.noHard && (r.intensity === 'hard' || r.heavyLegs)) { fail.recovery++; continue; }
        if (d === easyDay && (r.intensity !== 'easy' || m > 40)) { fail.recovery++; continue; }
        if (r.intensity === 'hard' || r.hardPull || r.heavyLegs) {
          if (hardOn(d) || on(d).some((s) => s.heavyLegs || s.hardPull)) { fail.recovery++; continue; }
          if (r.intensity === 'hard' && days.filter(hardOn).length >= hardCap) { fail.recovery++; continue; }
          const reg = region(probe); const clash = (x: ISODate) => on(x).some((s) => s.intensity === 'hard' && (reg === 'b' || region(s) === 'b' || region(s) === reg));
          if (r.intensity === 'hard' && (clash(y) || clash(t))) { fail.recovery++; continue; }
          if (hardOn(y) && hardOn(addDays(d, -2)) || hardOn(t) && hardOn(addDays(d, 2)) || hardOn(y) && hardOn(t)) { fail.recovery++; continue; }
        }
        if (r.hardPull && (pullOn(y) || pullOn(t))) { fail.recovery++; continue; }
        if (r.heavyLegs && (legsOn(y) || legsOn(t) || on(t).some(legKey) || on(d).some(legKey))) { fail.recovery++; continue; }
        if (legKey(r) && (legsOn(y) || legsOn(d))) { fail.recovery++; continue; }
        if (r.long && on(d).some((s) => s.long)) { fail.recovery++; continue; }
        if (on(d).filter((s) => s.sport !== 'home').length >= 2 || (!c.off && outMin > 0 && outMin + m > 60)) { fail.recovery++; continue; }
        if (used() + probe.load > budget - homeReserve || usedUp() + probe.upper > upMax) { fail.load++; continue; }
        const start = findSlot(c, m, isOut(r), isOut(r) && p.prefer === 'before' && m > 45 ? 'any' : p.prefer, busy(d), nowT(d));
        if (start === null) { fail.time++; continue; }
        const same = all.filter((s) => s.sport === r.sport && s.status !== 'missed').map((s) => Math.abs(diffDays(s.date, d)));
        let sc = r.long ? (c.off ? 6 : -2) : 0;
        sc += p.days.includes(dow(d)) ? 2 : 0; sc -= on(d).filter((s) => s.sport !== 'home').length * 4; sc += Math.min(3, ...(same.length ? same : [3])) * 1.2;
        if (r.key && hardOn(y)) sc -= 2; if (r.intensity === 'hard' && (hardOn(y) || hardOn(t))) sc -= 3;
        if (r.sport === 'swim' && (pullOn(d) || pullOn(y))) sc -= 1.5; if (r.hardPull && (on(y).some((s) => s.sport === 'swim') || on(d).some((s) => s.sport === 'swim'))) sc -= 1.5;
        if (c.other) sc -= 3; if (d === easyDay) sc -= 3; if (prevDates.get(r.id) === d) sc += 4; sc -= dow(d) * 0.05;
        if (!best || sc > best.score) best = { s: mk(r, d, m, start, r.intensity, ''), score: sc };
      }
      if (best) break;
    }
    if (!best) { const w = fail.load && fail.load >= fail.recovery ? 'load' : fail.time >= fail.recovery ? 'time' : 'recovery'; misses.push({ plan: pl, req: r, why: w }); continue; }
    const c = ctx.get(best.s.date)!; const shared = r.countsFor.length > 1 ? ' It counts for more than one plan.' : '';
    best.s.why = `${r.why}${r.long && c.off ? ` It sits on ${DAYS_LONG[dow(best.s.date)]} because you are off.` : ''}${best.s.minutes < r.minutes ? ' Shortened to fit your week.' : ''}${shared}`.trim();
    all.push(best.s);
  }

  // 4. fill in the daily home session around everything else
  if (home) fillHome();
  function fillHome() {
    const pl = home!; const hd = days.filter((d) => d >= from && d >= pl.startDate && !all.some((s) => s.id === `home:${d}`) && !on(d).some((s) => s.sport === 'home' && s.planId === pl.id));
    if (!pl.eventDate && diffDays(week, monday(pl.startDate)) / 7 >= pl.weeks) return;
    const n = Math.max(0, Math.round((pl.perWeek * Math.min(7, 7 - Math.max(0, diffDays(pl.startDate, week)))) / 7) - days.filter((d) => on(d).some((s) => s.planId === pl.id && s.sport === 'home')).length);
    const heavy = (d: ISODate) => on(d).reduce((x, s) => x + s.minutes, 0) + (ctx.get(d)!.windows.length ? 0 : 200) + (ctx.get(d)!.postNight ? 60 : 0);
    let use = [...hd]; while (use.length > n) { const gap = (d: ISODate) => heavy(d) + (days.filter((x) => !use.includes(x) && Math.abs(diffDays(x, d)) === 1).length ? -50 : 0); const drop = [...use].sort((a, b) => gap(b) - gap(a) || diffDays(b, a))[0]; use = use.filter((x) => x !== drop); }
    const t = TEMPLATE[pl.templateId]; const mix: Record<string, number> = { pull: 0, push: 0, core: 0, mobility: 0, ...t.mix };
    for (const f of p.home.focus) if (f === 'pull') mix.pull += 0.5; else if (f === 'push') mix.push += 0.5; else if (f === 'core') mix.core += 1; else if (f === 'mobility') mix.mobility += 1;
    const cover = { pull: 0, push: 0 };
    for (const s of all.filter((x) => inWeek(x) && x.sport === 'gym' && x.status !== 'missed')) { if (s.hardPull) cover.pull++; if (['upper', 'push', 'full'].includes(s.focus)) cover.push++; if (['upper', 'pull', 'push', 'full'].includes(s.focus) && !s.countsFor.includes(pl.id)) s.countsFor.push(pl.id); }
    const sum = Object.values(mix).reduce((a, b) => a + b, 0);
    const quota: Record<string, number> = Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, (v / sum) * pl.perWeek]));
    quota.pull = Math.max(0, quota.pull - cover.pull); quota.push = Math.max(0, quota.push - cover.push);
    for (const s of all.filter((x) => inWeek(x) && x.sport === 'home' && x.status !== 'skipped')) if (quota[s.focus] !== undefined) quota[s.focus]--;
    const tri = plans.find((x) => x.kind === 'tri'), mob = plans.find((x) => x.kind === 'mobility'); let mobN = mob?.perWeek ?? 0;
    const pushOn = (d: ISODate) => on(d).some((s) => (s.sport === 'home' && s.focus === 'push') || (s.sport === 'gym' && ['push', 'upper', 'full'].includes(s.focus)));
    use.forEach((d) => {
      const c = ctx.get(d)!; if (c.paused) return; const y = addDays(d, -1), tm = addDays(d, 1); const others = on(d); const mins = others.reduce((x, s) => x + s.minutes, 0);
      const strain = others.some((s) => s.intensity === 'hard' || s.long || s.heavyLegs) || actOn(d).some((a) => a.load > 200);
      const left = use.filter((x) => x >= d); let reason = '';
      const slot = c.preOk ? findSlot(c, 10, false, 'before', busy(d), nowT(d)) : null; const early = slot !== null && slot < toMin(c.shift!.start);
      const ok = (f: string): boolean => {
        if (f === 'mobility') return true;
        if (c.easyOnly && !(early && f !== 'mobility')) { reason ||= `Kept easy because ${c.why}.`; return false; }
        if (d === easyDay) { reason ||= 'This is your easy day this week, so your body can catch up.'; return false; }
        const len = mins >= 40 ? 10 : p.home.len; const load = len * (f === 'pull' ? RPE.hard : RPE.moderate);
        if (used() + load > budget - (left.length - 1) * 30) { reason ||= 'Kept easy because your week is already full.'; return false; }
        if (usedUp() + load * (f === 'core' ? 0.4 : 1) + (left.length - 1) * 5 > upMax) { reason ||= 'Upper body has done enough this week, counting home, gym and swimming.'; return false; }
        if (strain && (f === 'pull' || (f === 'push' && others.some((s) => s.upper > 60)))) { reason ||= 'Easy, because today already has a demanding session.'; return false; }
        if (f === 'pull') { if ((c.noHard && !early) || pullOn(y) || pullOn(tm) || pullOn(d) || days.filter(hardOn).length >= Math.max(hardCap, 3) || hardOn(d) || (hardOn(y) && hardOn(addDays(d, -2))) || (hardOn(tm) && hardOn(addDays(d, 2))) || (hardOn(y) && hardOn(tm))) { reason ||= c.noHard && !early && c.why ? `No hard pulling because ${c.why}.` : 'Your pulling muscles need a day between hard sessions.'; return false; } if (pain.includes('shoulder') || pain.includes('elbow')) return false; }
        if (f === 'push' && (pushOn(y) || pushOn(tm) || pushOn(d) || pain.includes('shoulder') || pain.includes('wrist'))) return false;
        return true;
      };
      const keep = prevDates.get(`focus:${d}`);
      const order = ['pull', 'push', 'core', 'mobility'].sort((a, b) => quota[b] + (keep === b ? 0.4 : 0) + (b === 'mobility' && ((c.easyOnly && !early) || d === easyDay) ? 5 : 0) - (quota[a] + (keep === a ? 0.4 : 0) + (a === 'mobility' && ((c.easyOnly && !early) || d === easyDay) ? 5 : 0)));
      // the pull focus needs gaps, so take it whenever it is legal and still wanted
      const gapOk = (f: string) => { const need = Math.round(quota[f]); const leftDays = left.length; const last = Math.min(9, ...[1, 2].filter((i) => on(addDays(d, -i)).some((s) => (f === 'pull' ? s.hardPull : s.focus === f)))); return need >= 3 || last >= 3 || leftDays <= need * 2; };
      const spaced = order.filter((f) => f === 'mobility' || f === 'core' || gapOk(f)); order.splice(0, order.length, ...spaced, ...order.filter((f) => !spaced.includes(f)));
      if (quota.pull >= 0.5 && gapOk('pull')) order.unshift('pull');
      const f = order.find((x) => (x === 'mobility' || quota[x] >= 0.34) && ok(x)) ?? 'mobility'; if (f === 'mobility') ok('push');
      quota[f]--;
      const easy = f === 'mobility'; const want = mins >= 40 || strain || (easy && used() + 45 > budget - (left.length - 1) * 30) ? 10 : easy ? Math.min(15, p.home.len) : p.home.len;
      let start: number | null = null, len = want;
      for (const m of [...new Set([want, 15, 10])].filter((m) => m <= want)) { start = findSlot(c, m, false, early && !easy ? 'before' : p.prefer, busy(d), nowT(d)); len = m; if (start !== null && (!early || easy || start < toMin(c.shift!.start))) break; }
      const w = c.windows.find((x) => start !== null && start >= x[0] && start < x[1]);
      const why = { pull: 'Pulling day. Tomorrow gives those muscles a rest.', push: 'Pushing balances your pulling and protects your shoulders.', core: 'Core strength carries over to every bar skill.', mobility: reason || 'Easy movement keeps your streak and helps you recover.' }[f]! + (start !== null && w?.[2] === 'pre' ? ' Planned before work.' : start !== null && w?.[2] === 'post' && p.prefer === 'before' ? ' Moved after work because the morning is too short.' : start === null ? ' No clear gap today, so do it whenever you can.' : '');
      const counts = [pl.id]; if (tri && f === 'core') counts.push(tri.id); if (mob && easy && mobN-- > 0) counts.push(mob.id);
      all.push(withLoad({ id: `home:${d}`, date: d, start: start === null ? null : toTime(start), minutes: len, sport: 'home' as const, focus: f as Focus, variant: p.home.len + '', title: FOCUS_TITLE[f], planId: pl.id, countsFor: counts, intensity: (easy ? 'easy' : f === 'pull' ? (p.exp === 0 && deload ? 'moderate' : 'hard') : 'moderate') as Intensity, key: false, long: false, load: 0, upper: 0, lower: 0, hardPull: f === 'pull', heavyLegs: false, status: 'planned' as const, locked: false, moved: false, why, tag: 'home' }));
    });
  }
  return { sessions: all.filter(inWeek), misses, budget, deload, easyDay };
}
let clock: () => number = () => 0;
/** The app supplies the time of day so today's sessions are never put in the past. */
export const setClock = (f: () => number) => { clock = f; };
const clockMin = (_: ISODate) => clock();

export function describeMisses(all: Miss[][], plans: ActivePlan[]): string[] {
  const out: string[] = []; const weeks = all.length || 1;
  for (const pl of plans) {
    const ms = all.flat().filter((m) => m.plan.id === pl.id); if (!ms.length) continue;
    const per = Math.max(1, Math.round(ms.length / weeks)); if (ms.length < Math.max(1, weeks * 0.5) && !ms.some((m) => m.why === 'pain')) continue;
    const c: Record<string, number> = {}; ms.forEach((m) => { c[m.why] = (c[m.why] ?? 0) + 1; }); const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
    const r = { time: 'there is not enough free time on your days', load: 'your weekly load would jump too fast', recovery: 'it would leave too little recovery between hard sessions', pain: 'it would load an area that hurts' }[top];
    const low = plans[plans.length - 1]; const target = Math.max(1, pl.perWeek - per);
    const fix = top === 'pain' ? 'It returns once you mark the pain as gone.' : pl.id !== low.id && plans.length > 1 ? `Suggested cut: pause ${low.name}, or lower ${pl.name} to ${target} a week.` : `Suggested cut: lower ${pl.name} to ${target} a week.`;
    out.push(`${pl.name}: about ${per} session${per > 1 ? 's' : ''} a week cannot fit because ${r}. ${fix}`);
  }
  return out;
}
export function planWarnings(st: State, now: ISODate): string[] {
  const p = profile(st.answers); const out: string[] = [];
  for (const pl of st.plans.filter((x) => !x.paused)) {
    if (pl.eventDate) { const need = ({ sprint: 8, olympic: 12, half: 16, full: 22, '5k': 6, '10k': 8, '21k': 10 } as Record<string, number>)[distOf(pl)] ?? 8; const left = Math.floor(diffDays(pl.eventDate, now) / 7); if (left >= 0 && left < need) out.push(`${pl.name}: your event is ${left} week${left === 1 ? '' : 's'} away and ${need} is a sensible minimum. Aim to finish comfortably, or pick a later date.`); }
    if (pl.kind === 'tri') {
      const min = ({ sprint: 3, olympic: 4.5, half: 7, full: 10 } as Record<string, number>)[distOf(pl)] ?? 3; if (p.tri.hours < min) out.push(`${pl.name}: this distance usually needs about ${min} hours a week. You have ${p.tri.hours}. Choose a shorter race or free up time.`);
      if (p.tri.kit === 'none') out.push(`${pl.name}: no bike yet, so there are no rides in your plan. Change "What can you ride?" in your answers once you have one.`);
      if (p.tri.pool === 0) out.push(`${pl.name}: no pool yet, so there are no swims in your plan. You will need several weeks of swimming before the race.`);
    }
    if (pl.kind === 'gym' && p.gym.access === 'none') out.push(`${pl.name}: you have no gym yet, so nothing is scheduled for it.`);
  }
  if (p.easyOnly) out.push('Everything is planned as easy until a doctor says exercise is fine for you. Change that answer once you are cleared.');
  return out;
}
export const WEEKS = 4;
/** Builds the schedule from `from` onwards. Finished, locked and hand-moved sessions stay put. */
export function buildSchedule(st: State, from: ISODate, now: ISODate, weeks = WEEKS): { sessions: Session[]; conflicts: string[]; weeksInfo: { week: ISODate; budget: number; deload: boolean }[] } {
  const p = profile(st.answers); const keep = st.sessions.filter((s) => s.date < from || s.status !== 'planned' || s.locked || s.moved || s.fromClaude || s.customId || (s.mods && s.date === now));
  const prevDates = new Map<string, any>(); for (const s of st.sessions) if (s.date >= from && s.status === 'planned') { prevDates.set(s.id, s.date); if (s.sport === 'home') prevDates.set('focus:' + s.date, s.focus); }
  let all = keep.map((s) => ({ ...s, countsFor: [...s.countsFor] })); const misses: Miss[][] = []; const weeksInfo = [];
  for (let i = 0; i < weeks; i++) {
    const w = addDays(monday(from), i * 7); const near = all.filter((s) => s.date >= addDays(w, -3) && s.date <= addDays(w, 9));
    const r = planWeek(st, p, w, i === 0 ? from : w, near, prevDates, now);
    all = [...all.filter((s) => s.date < w || s.date > addDays(w, 6)), ...r.sessions]; misses.push(r.misses); weeksInfo.push({ week: w, budget: r.budget, deload: r.deload });
  }
  all.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '99').localeCompare(b.start ?? '99'));
  const plans = st.plans.filter((x) => !x.paused).sort((a, b) => a.priority - b.priority);
  return { sessions: all, conflicts: [...planWarnings(st, now), ...describeMisses(misses, plans)], weeksInfo };
}
/** One sentence per meaningful difference. */
export function diffSchedules(before: Session[], after: Session[], from: ISODate, to: ISODate, reason: string): string[] {
  const inr = (s: Session) => s.date >= from && s.date <= to; const b = new Map(before.filter((s) => inr(s) && s.status === 'planned').map((s) => [s.id, s])), a = new Map(after.filter((s) => inr(s) && s.status === 'planned').map((s) => [s.id, s]));
  const out: string[] = [];
  for (const [id, x] of a) {
    const o = b.get(id);
    if (!o) { if (id.endsWith(':again')) out.push(`${x.title} gets a second, shorter chance on ${nice(x.date)}.`); else if (x.sport !== 'home') out.push(`${x.title} added on ${nice(x.date)}, because ${reason}.`); continue; }
    if (o.date !== x.date) out.push(`${x.title} moved from ${nice(o.date)} to ${nice(x.date)}, because ${reason}.`);
    else if (o.focus !== x.focus) out.push(`${nice(x.date)} changes from ${o.title.toLowerCase()} to ${x.title.toLowerCase()}. ${x.why.split('. ')[0].replace(/\.$/, '')}.`);
    else if (o.minutes !== x.minutes) out.push(`${x.title} on ${nice(x.date)} is now ${x.minutes} minutes instead of ${o.minutes}, because ${reason}.`);
    else if (o.start !== x.start && x.start) out.push(`${x.title} on ${nice(x.date)} now starts at ${x.start}, because ${reason}.`);
  }
  for (const [id, o] of b) if (!a.has(id)) { const same = after.find((s) => s.id === id); if (!same || same.status === 'planned') out.push(`${o.title} on ${nice(o.date)} was removed, because ${reason}.`); }
  return out;
}
export const noteFor = (texts: string[], reason: string): ChangeNote[] => texts.map((text) => ({ at: new Date(nowMs()).toISOString(), text, reason }));

/** Safety rules used by tests, manual moves and plans imported from Claude. */
export function checkRules(st: State, sessions: Session[], from: ISODate, to: ISODate, now: ISODate): string[] {
  const p = profile(st.answers); const out: string[] = []; const live = sessions.filter((s) => s.status === 'planned' || s.status === 'done');
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const c = dayCtx(st, p, d, now); const t = live.filter((s) => s.date === d), n = live.filter((s) => s.date === addDays(d, 1)); const plan = t.filter((s) => s.status === 'planned');
    if (t.some((s) => s.hardPull) && n.some((s) => s.hardPull)) out.push(`${nice(d)}: hard pulling on two days in a row.`);
    if (t.filter((s) => s.intensity === 'hard').length > 1) out.push(`${nice(d)}: more than one hard session.`);
    if (t.some((s) => s.heavyLegs) && n.some(legKey)) out.push(`${nice(d)}: heavy legs the day before a key run or ride.`);
    const fresh = (s: Session) => c.preOk && s.sport === 'home' && !!s.start && toMin(s.start) < toMin(c.shift!.start);
    if (c.easyOnly && plan.some((s) => s.sport !== 'race' && s.intensity !== 'easy' && !fresh(s))) out.push(`${nice(d)}: should be easy, because ${c.why}.`);
    else if (c.noHard && plan.some((s) => s.sport !== 'race' && s.intensity === 'hard' && !fresh(s))) out.push(`${nice(d)}: no hard session, because ${c.why}.`);
    if (c.paused && plan.length) out.push(`${nice(d)}: training is paused.`);
  }
  for (let w = monday(from); w <= to; w = addDays(w, 7)) {
    const e = addDays(w, 6); const wk = live.filter((s) => s.date >= w && s.date <= e && s.sport !== 'race'); const { total } = weekBudget(st, p, w, now);
    const load = wk.reduce((x, s) => x + s.load, 0); if (load > total * 1.05) out.push(`Week of ${nice(w)}: load ${load} is above your limit of ${total}.`);
    const easy = Array.from({ length: 7 }, (_, i) => addDays(w, i)).some((d) => !wk.some((s) => s.date === d && (s.intensity !== 'easy' || s.minutes > 60))); if (!easy) out.push(`Week of ${nice(w)}: there is no easy day.`);
    const swimGymHome = wk.reduce((x, s) => x + s.upper, 0); const um = weekBudget(st, p, w, now).upper; if (swimGymHome > um * 1.1) out.push(`Week of ${nice(w)}: too much upper body work.`);
  }
  return out;
}
export { TAPER };
