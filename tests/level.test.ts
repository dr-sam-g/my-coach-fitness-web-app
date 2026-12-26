import { beforeEach, describe, expect, it } from 'vitest';
import { at, go } from './helpers';
import { buildGym, buildHome, buildHiit, buildWorkout, envOf, type Workout } from '../src/core/workout';
import { aim, caps, goalAt, homeLoad, levelAsk } from '../src/core/level';
import { rollover, RULES, seedFromTest, setLevel } from '../src/core/engine';
import { learn } from '../src/core/coach';
import { addDays } from '../src/core/dates';
import { setDb } from '../src/core/exdb';
import db from '../src/data/exercises.json';
import { MOVE } from '../src/data/moves';
import { GOAL, GOALS } from '../src/data/goals';
import { visible } from '../src/data/questions';
const M = '2027-01-04'; beforeEach(() => { at(M); setDb(db as any); });
const num = (pull: number, push: number, x: any = {}) => ({ history: 'one', gap: 'now', 'test.mode': 'guess', 'test.pullups': pull, 'test.pushups': push, 'test.hang': 20 + pull * 4, 'test.kneeraise': pull, 'test.hollow': 10 + push, 'test.plank': 30 + push * 2, 'test.split': 4 + Math.round(push / 3), ...x });
const main = (w: Workout) => w.items.filter((i) => i.part === 'main');
const home = (s: any, focus: any, d = 0, mods = {}) => main(buildHome(s, { focus, minutes: 20, date: addDays(M, d), variant: '', mods }));
describe('levels', () => {
  it('never prescribes more than the person can do, at any level', () => {
    for (const [a, b] of [[0, 0], [0, 3], [1, 6], [2, 12], [4, 18], [6, 25], [12, 40], [18, 55]]) { const s = go(num(a, b)); const { cap } = caps(s);
      for (const f of ['pull', 'push', 'core', 'legs', 'full']) for (let d = 0; d < 6; d++) for (const i of home(s, f, d)) { const n = i.reps ?? i.secs!; expect(n, `${a}/${b} ${i.id} ${n}`).toBeGreaterThan(0); if (cap[i.id] !== undefined) expect(n, `${a}/${b} ${f} ${i.id} of ${cap[i.id]}`).toBeLessThanOrEqual(Math.max(1, cap[i.id])); } }
  });
  it('gives real pulling work at 2, 6 and 12 pull-ups', () => {
    const l2 = home(go(num(2, 12)), 'pull'); expect(l2[0].id).toBe('negative'); expect(l2.find((i) => i.id === 'pull_up')?.reps).toBe(1);
    const l6 = home(go(num(6, 25)), 'pull'); expect(l6[0]).toMatchObject({ id: 'pull_up', reps: 4 });
    expect(home(go(num(12, 40)), 'pull')[0].id).toMatch(/pause_pull|chest_bar/);
  });
  it('strong people get hard moves, not easy floor drills first', () => { const s = go(num(12, 45, { history: 'many' })); for (let d = 0; d < 6; d++) { expect(MOVE[home(s, 'push', d)[0].id].lvl).toBeGreaterThanOrEqual(4); expect(home(s, 'push', d)[0].id).not.toBe('push_up'); } });
  it('beginners get no full push-ups in intervals', () => { const s = go({ history: 'none', 'test.mode': 'guess', 'test.pushups': 3 }); for (let d = 0; d < 12; d++) for (const v of ['low', 'high']) for (const i of buildHiit(s, { minutes: 15, date: addDays(M, d), variant: v, mods: { quiet: false } } as any).items) expect(['push_up', 'burpee']).not.toContain(i.id); });
  it('new numbers, even lower ones, replace the old targets', () => { let s = go(num(8, 30)); s = { ...s, rx: { pull_up: { reps: 6, good: 0, bad: 0 }, Barbell_Squat: { reps: 5, kg: 60, good: 0, bad: 0 } } }; const n = setLevel(s, { 'test.pullups': 4, 'test.pushups': 30 }); expect(n.rx.pull_up).toBeUndefined(); expect(n.rx.Barbell_Squat.kg).toBe(60); expect(home(n, 'pull').find((i) => i.id === 'pull_up')!.reps).toBeLessThanOrEqual(3); expect(n.best.pull_up).toBe(8); });
  it('saving the same numbers again keeps progress', () => { const s = { ...go(num(8, 30)), rx: { pull_up: { reps: 7, good: 0, bad: 0 } } }; expect(seedFromTest(s).rx.pull_up.reps).toBe(7); });
  it('follow-up questions fit the answers', () => { const ids = (x: any) => visible({ plans: ['home'], 'test.mode': 'guess', ...x }).map((q) => q.id); expect(ids({ 'test.pullups': 0 })).toContain('test.negative'); expect(ids({ 'test.pullups': 0 })).not.toContain('test.chinups'); expect(ids({ 'test.pullups': 5 })).toContain('test.chinups'); expect(ids({ 'test.pushups': 3 })).toContain('test.kneepush'); expect(ids({ 'test.pushups': 3 })).not.toContain('test.pike'); expect(ids({ 'home.kit': 'none' })).not.toContain('test.pullups'); });
  it('goals are a small step up', () => { expect(aim('pullups', 3)).toBe(4); expect(aim('pullups', 8)).toBe(10); expect(aim('pushups', 20)).toBe(24); expect(aim('pullups', 0)).toBeNull(); expect(aim('plank', 200)).toBeNull(); });
  it('asks for numbers when missing or four weeks old', () => { expect(levelAsk(go())).toBe('new'); const s = go(num(5, 20, { 'test.chinups': 6 })); expect(levelAsk(s)).toBeNull(); at('2027-02-03'); expect(levelAsk(s)).toBe('old'); });
  it('an older saved plan is refitted once', () => { const s = { ...go(num(6, 25)), rules: 2, rx: { knee_push: { reps: 5, good: 0, bad: 0 } }, skill: { push: 1 } } as any; const n = rollover(s); expect(n.rules).toBe(RULES); expect(n.skill).toEqual({}); });
});
describe('gym loads', () => {
  const gym = (x: any) => { const s = go({ plans: ['gym'], weight: 75, ...x }); return s.sessions.filter((i) => i.sport === 'gym').slice(0, 6).flatMap((i) => main(buildWorkout(s, i))); };
  it('come from the person’s own lifts and stay below them', () => { const l = gym({ 'gym.exp': 'some', 'gym.lifts': 'yes', 'gym.bench': 70, 'gym.squat': 90 }); const b = l.find((i) => i.name === 'Bench press')!; expect(b.kg).toBeGreaterThan(55); expect(b.kg).toBeLessThan(70); expect(l.every((i) => i.kg! > 0)).toBe(true); });
  it('are light guesses when unknown, and never an impossible barbell', () => { for (const e of ['new', 'some']) for (const i of gym({ 'gym.exp': e })) { expect(i.kg, i.id).toBeGreaterThan(0); if (/Barbell|Military|Romanian/.test(i.id)) expect(i.kg, i.id).toBeGreaterThanOrEqual(20); expect(i.note).toMatch(/guess/); } });
});
describe('equipment', () => {
  const kit = (x: any) => go(num(6, 25, { weight: 75, ...x }));
  it('is never used unless owned, and not while it is only ordered', () => { for (const x of [{}, { 'home.extra': ['none'] }, { 'home.soon': ['db'] }, { 'home.extra': ['db'], 'home.soon': ['db'] }]) { const s = kit(x); for (const f of ['pull', 'push', 'core', 'legs', 'full']) for (let d = 0; d < 8; d++) for (const i of home(s, f, d)) expect(MOVE[i.id].kit).toBeUndefined(); } });
  it('dumbbells join the sessions, bodyweight strength stays in', () => { const s = kit({ 'home.extra': ['db'], 'home.dbmax': 20 }); for (const f of ['pull', 'push', 'legs', 'full']) for (let d = 0; d < 4; d++) { const l = home(s, f, d); expect(l.some((i) => MOVE[i.id].kit), f).toBe(true); expect(l.some((i) => !MOVE[i.id].kit), f).toBe(true); for (const i of l) if (i.kg) { expect(i.kg).toBeLessThanOrEqual(20); expect((i.kg - 2) % 2).toBe(0); } } expect(home(s, 'push', 0, { noKit: true }).every((i) => !MOVE[i.id].kit)).toBe(true); });
  it('one fixed pair gives reps, not a weight you do not have', () => { const s = kit({ 'home.extra': ['db'], 'home.dbmin': 10, 'home.dbmax': 10 }); for (const f of ['pull', 'push', 'legs']) for (let d = 0; d < 4; d++) for (const i of home(s, f, d)) if (i.kg) expect(i.kg).toBe(10); });
  it('leaves out a weight that is too heavy', () => { const s = go(num(0, 2, { weight: 50, history: 'none', 'home.extra': ['db'], 'home.dbmin': 30, 'home.dbmax': 30 })); expect(homeLoad(s, MOVE.db_press, ['db'])).toBeNull(); });
  it('never plans past the heaviest weight', () => { const s = { ...kit({ 'home.extra': ['db'], 'home.dbmax': 20 }), rx: { db_curl: { kg: 20, reps: 14, good: 1, bad: 0 } } }; const r = learn(s, [{ id: 'db_curl', sets: [{ reps: 14, target: 14, kg: 20 }, { reps: 14, target: 14, kg: 20 }], effort: 'right', form: 'clean' }]).state; expect(r.rx.db_curl).toMatchObject({ kg: 20, reps: 15 }); });
});
describe('big skills', () => {
  it('every path is made of real moves that build up', () => { expect(GOALS.length).toBe(10); for (const g of GOALS) for (const [id, n] of g.steps) { expect(MOVE[id], id).toBeTruthy(); expect(n).toBeGreaterThan(0); expect(MOVE[id].kit).toBeUndefined(); } });
  it('puts the next step first in the right session', () => { const s = go(num(6, 30, { 'home.skills': ['one_arm_push'], 'test.pike': 12 })); expect(home(s, 'push')[0].why).toMatch(/one-arm push-up/); expect(home(s, 'pull').every((i) => !/one-arm push/.test(i.why ?? ''))).toBe(true); });
  it('a beginner never gets the skill itself', () => { const s = go(num(1, 6, { history: 'none', 'home.skills': ['one_arm_push', 'front_lever', 'hspu'] })); for (const f of ['pull', 'push', 'core', 'full']) for (let d = 0; d < 9; d++) for (const i of home(s, f, d)) expect(MOVE[i.id].lvl, i.id).toBeLessThanOrEqual(3); });
  it('muscle-ups need a fixed bar', () => { const x = { 'home.skills': ['muscle_up'] }; for (const [t, ok] of [['door', false], ['fixed', true]] as const) { const s = go(num(15, 40, { ...x, 'home.bartype': t })); s.best = { ...s.best, chest_bar: 8, high_pull: 6 }; expect(home(s, 'pull').some((i) => i.id === 'mu_neg')).toBe(ok); } });
  it('moves on after the number is reached for real, and says so', () => { const s = go(num(6, 30, { 'home.skills': ['pistol'], 'test.split': 14 })); const a = goalAt(GOAL.pistol, envOf(s)); expect(a.steps[a.at].id).toBe('pistol_neg'); const r = learn(s, [{ id: 'pistol_neg', sets: [{ reps: 5, target: 5 }], effort: 'right', form: 'clean' }]); expect(r.notes[0]).toMatch(/Pistol squat: step 2 done/); expect(goalAt(GOAL.pistol, envOf(r.state)).at).toBe(2); });
  it('the goal itself is never counted from an estimate', () => { const s = go(num(18, 60, { 'test.kneeraise': 40 })); for (const g of GOALS) expect(goalAt(g, envOf(s)).done, g.id).toBe(false); });
});
void buildGym;
