import { describe, expect, it, beforeEach } from 'vitest';
import { ALL, at, base, go, roster, on } from './helpers';
import { adapt, extra, undoLast, replan, freshState } from '../src/core/engine';
import { applyPlans, previewPlans, reasons, withAnswers } from '../src/core/apply';
import { buildWorkout, toSteps, unlocked, envOf } from '../src/core/workout';
import { makePlans } from '../src/core/profile';
import { proven, streak } from '../src/core/stats';
import { reminders } from '../src/core/reminders';
import { exportIcs, parseIcs } from '../src/core/roster';
import { addDays, today, zurich } from '../src/core/dates';
import { TEMPLATES } from '../src/data/templates';
import { MOVES, MOVE } from '../src/data/moves';
import { ANIMS, ANIM } from '../src/anim/moves';
import { poseAt, solve } from '../src/anim/figure';

beforeEach(() => at('2027-01-04'));
describe('changing answers', () => {
  it('previews without touching anything, then applies and undoes completely', () => {
    const st = go({ history: 'one', activity: '3.5' }); const frozen = JSON.stringify(st); const a = { ...st.answers, plans: ['home', 'run'], rank: ['home', 'run'], 'run.dist': '5k' };
    const pv = previewPlans(st, a); expect(JSON.stringify(st)).toBe(frozen); expect(pv.list.find((x) => x.plan.kind === 'run')).toMatchObject({ state: 'new' }); expect(pv.sessions.some((s) => s.sport === 'run')).toBe(true);
    const n = applyPlans(st, a, pv.plans, 'you changed your answers', 'Changed answers'); expect(n.sessions.some((s) => s.sport === 'run')).toBe(true);
    const u = undoLast(n); expect(u.plans.map((p) => p.kind)).toEqual(['home']); expect(u.answers.plans).toEqual(['home']); expect(u.sessions.some((s) => s.sport === 'run')).toBe(false);
  });
  it('removes open sessions of a plan that was stopped, locked ones too', () => {
    let st = go(ALL); const s = st.sessions.find((x) => x.planId.startsWith('gym') && x.status === 'planned')!; st = { ...st, sessions: st.sessions.map((x) => (x.id === s.id ? { ...x, locked: true } : x)) };
    const n = applyPlans(st, { ...st.answers, plans: ['home', 'tri'] }, st.plans.filter((p) => p.kind !== 'gym'), 'x', 'x'); expect(n.sessions.filter((x) => x.sport === 'gym' && x.status === 'planned')).toHaveLength(0);
  });
  it('keeps overtime and quiet in step with settings', () => { const st = go(); const n = withAnswers(st, { ...st.answers, overtime: '3', 'home.quiet': 'no' }); expect(n.settings.overtime).toBe(3); expect(n.settings.quiet).toBe(false); });
  it('gives a reason for every chosen plan', () => { const st = base(ALL); const ps = makePlans(st.answers, today()); const r = reasons(st, ps, []); expect(r.length).toBeGreaterThan(5); for (const x of r) { expect(x.what.length).toBeGreaterThan(4); expect(x.why.length).toBeGreaterThan(10); expect(x.what + x.why).not.toMatch(/undefined|NaN|null/); } });
});
describe('adapting today', () => {
  it('shortens, eases, drops the bar and restores again', () => {
    const st = go({ history: 'many', gap: 'now' }); const s = st.sessions.find((x) => x.sport === 'home' && x.focus === 'pull')!; const get = (x: typeof st) => x.sessions.find((y) => y.id === s.id)!;
    const a = adapt(st, s.id, { minutes: 10, mods: { noBar: true, tired: true } }); expect(get(a).minutes).toBe(10); expect(get(a).load).toBeLessThan(s.load); expect(get(a).hardPull).toBe(false);
    const w = buildWorkout(a, get(a)); expect(w.barCheck).toBe(false); expect(w.items.every((i) => !MOVE[i.id].bar)).toBe(true); expect(w.seconds).toBeLessThanOrEqual(10 * 60 + 30);
    const b = adapt(a, s.id, { minutes: s.minutes, mods: { noBar: false, tired: false } }); expect(get(b)).toMatchObject({ intensity: s.intensity, hardPull: true, load: s.load });
  });
  it('swaps the focus away from sore muscles', () => { const st = go(); const s = st.sessions.find((x) => x.focus === 'push')!; const n = adapt(st, s.id, { mods: { sore: ['push'] } }); const w = buildWorkout(n, n.sessions.find((x) => x.id === s.id)!); expect(w.focus).not.toBe('push'); });
  it('keeps the adapted session when the week is replanned', () => { at('2027-01-04', '05:00'); const st = go(); const s = on(st, today()).find((x) => x.sport === 'home')!; const n = replan(adapt(st, s.id, { minutes: 20 }), 'test'); expect(n.sessions.find((x) => x.id === s.id)!.minutes).toBe(20); });
  it('extra sessions are playable from start to end', () => { const st = go(); for (const f of ['pull', 'push', 'core', 'legs', 'full', 'mobility'] as const) for (const m of [10, 15, 20]) { const w = buildWorkout(st, extra('home', f, m, f)); expect(toSteps(w).length).toBeGreaterThan(5); expect(w.seconds).toBeLessThanOrEqual(m * 60 + 30); } });
});
describe('honest numbers', () => {
  it('assumed levels are not shown as personal bests', () => { const st = go({ 'test.pushups': 14, 'test.pullups': 2 }); expect(Object.keys(envOf(st).best).length).toBeGreaterThan(2); expect(proven(st)).toEqual({ push_up: 14, pull_up: 2 }); });
  it('advanced skills stay locked for a beginner', () => { const e = envOf(go({ history: 'none' })); for (const id of ['chest_bar', 'archer_pull', 'hs_neg', 'toes_bar', 'archer_push']) expect(unlocked(MOVE[id], e.best)).toBe(false); });
  it('illness pauses the streak without breaking it', () => { const st = go(); const act = (d: string) => ({ id: d, date: d, start: null, sport: 'home' as const, name: 'x', minutes: 10, rpe: 4, load: 40, upper: 20, lower: 20, source: 'manual' as const, countsFor: [] }); at('2027-01-10'); const n = { ...st, activities: ['2027-01-04', '2027-01-05', '2027-01-09'].map(act), pause: [{ from: '2027-01-06', to: '2027-01-08', why: 'ill' as const }] }; expect(streak(n).now).toBe(3); expect(streak({ ...n, pause: [] }).now).toBe(1); });
});
describe('reminders', () => {
  it('send only a time and a kind, and stay out of shifts, sleep and quiet hours', () => {
    const st = { ...go(ALL), shifts: roster('2027-01-04', 'DDNNOLLDDNNOLL') }; const n = replan(st, 'roster'); const r = reminders(n); expect(r.length).toBeGreaterThan(8);
    for (const x of r) { expect(Object.keys(x).sort()).toEqual(['at', 'kind']); const z = zurich(Date.parse(x.at)); expect(z.time >= '05:00' && z.time < '21:30').toBe(true); if (z.date === '2027-01-07') expect(z.time < '09:30' || z.time > '16:30').toBe(true); if (z.date === '2027-01-04') expect(z.time < '07:00' || z.time >= '18:00').toBe(true); }
  });
  it('none before approval', () => expect(reminders(freshState())).toEqual([]));
});
it('the exported calendar can be read back', () => { const st = go(ALL); const l = st.sessions.filter((s) => s.status === 'planned'); const ev = parseIcs(exportIcs(l, '20270104T050000Z'), today(), addDays(today(), 60)); expect(ev.length).toBe(l.length); const first = l.find((s) => s.start)!; expect(ev.some((e) => e.date === first.date && e.start === first.start && e.title === first.title)).toBe(true); });
it('has the promised breadth', () => { expect(TEMPLATES.length).toBeGreaterThanOrEqual(12); expect(new Set(TEMPLATES.map((t) => t.kind)).size).toBeGreaterThanOrEqual(7); expect(ANIMS.length).toBeGreaterThanOrEqual(30); });
it('drawings: every move has a picture, feet stay above the floor and nobody jumps between loops', () => {
  for (const m of MOVES) expect(m.anim ? !!ANIM[m.anim] : !!m.db, m.id).toBe(true);
  for (const a of ANIMS) { for (let i = 0; i <= 40; i++) { const j = solve(poseAt(a, i / 40), a.view); const pts = [...j.arms.flat(), ...j.legs.flat(), j.head, j.sho, j.hip]; for (const [x, y] of pts) { expect(isFinite(x) && isFinite(y), a.id).toBe(true); if (a.floor !== false && !a.above) expect(y, `${a.id} at ${i / 40}`).toBeLessThan(243); } }
    const p = solve(poseAt(a, 0), a.view), q = solve(poseAt(a, 0.99999), a.view); expect(Math.hypot(p.hip[0] - q.hip[0], p.hip[1] - q.hip[1]), a.id).toBeLessThan(1); }
});
