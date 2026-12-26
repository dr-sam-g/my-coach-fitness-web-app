import { describe, expect, it, beforeEach } from 'vitest';
import { at, go, ALL } from './helpers';
import { buildHome, buildWorkout, toSteps, swaps, HIIT_SETS, itemSeconds } from '../src/core/workout';
import { MOVES, MOVE, LADDERS } from '../src/data/moves';
import { TEMPLATES } from '../src/data/templates';
import { learn, reportPain } from '../src/core/coach';
import { setDb } from '../src/core/exdb';
import db from '../src/data/exercises.json';
import { addDays } from '../src/core/dates';
import { G, SPLITS } from '../src/data/gym';
const M = '2027-01-04'; beforeEach(() => { at(M); setDb(db as any); });
const levels = [{ history: 'none', 'test.pullups': 0, 'test.pushups': 0, 'test.hang': 5 }, {}, { history: 'one', gap: 'now' }, { history: 'many', gap: 'now', 'test.pullups': 12, 'test.pushups': 40, 'test.hang': 90, 'test.plank': 120 }];
describe('home workouts', () => {
  it('fit 10, 15 and 20 minutes with warm-up and cooldown, only floor, wall and bar', () => {
    for (const a of levels) { const s = go(a); for (const focus of ['pull', 'push', 'core', 'legs', 'full', 'mobility'] as const) for (const minutes of [10, 15, 20]) for (const mods of [{}, { quiet: true }, { quiet: false }, { noBar: true }, { small: true }, { tired: true }, { sore: [focus] as any }]) for (let d = 0; d < 6; d++) {
      const w = buildHome(s, { focus, minutes, mods, date: addDays(M, d), variant: '' }); const tag = `${focus} ${minutes} ${JSON.stringify(mods)} ${JSON.stringify(a)}`; const secs = toSteps(w).reduce((x, t) => x + (t.secs ?? (t.reps ?? 0) * w.items[t.item].tempo), 0);
      expect(secs, tag).toBeLessThanOrEqual(minutes * 60 + 60); expect(secs, tag).toBeGreaterThanOrEqual(minutes * 60 * 0.8); expect(w.items.some((i) => i.part === 'cool'), tag).toBe(true); expect(w.items.some((i) => i.part === 'warm'), tag).toBe(true);
      for (const i of w.items) { const m = MOVE[i.id]; expect(m, i.id).toBeTruthy(); if (mods.noBar) expect(m.bar).toBeFalsy(); if (mods.quiet) expect(m.loud).toBeFalsy(); } expect(new Set(w.items.filter((i) => i.part === 'main' && focus !== 'mobility').map((i) => i.id)).size).toBe(w.items.filter((i) => i.part === 'main' && focus !== 'mobility').length); if (w.items.some((i) => MOVE[i.id].bar)) expect(w.barCheck).toBe(true);
    } }
  });
  it('plain home moves never mention other equipment', () => { const plain = MOVES.filter((m) => !m.kit); const t = JSON.stringify(plain) + JSON.stringify(HIIT_SETS); expect(t).not.toMatch(/dumbbell[^"]*["]?,"?cue|barbell|kettlebell|resistance band|machine|bench press/i); for (const m of plain) expect([m.name, ...m.cues, ...m.oops].join(' ')).not.toMatch(/dumbbell|barbell|kettlebell|band|machine|bench|chair/i); });
  it('no-bar home setups never hang', () => { const s = go({ 'home.kit': 'none' }); for (const x of s.sessions) for (const i of buildWorkout(s, x).items) expect(MOVE[i.id].bar).toBeFalsy(); });
  it('avoids disliked and painful moves', () => { const s = go({ 'home.hate': ['plank', 'jump'], injuries: ['wrist'], injuryNow: 'pain' }); for (const x of s.sessions) for (const i of buildWorkout(s, x).items) { expect(['plank', 'side_plank', 'shoulder_tap']).not.toContain(i.id); expect(MOVE[i.id].stress).not.toContain('wrist'); } });
  it('advanced skills stay locked until prerequisites are met', () => { const s = go({ history: 'many', gap: 'now' }); for (const x of s.sessions) for (const i of buildWorkout(s, x).items) expect(MOVE[i.id].lvl).toBeLessThan(4); });
  it('every ladder and link points to a real move', () => { for (const l of Object.values(LADDERS)) for (const i of l.steps) expect(MOVE[i], i).toBeTruthy(); for (const m of MOVES) { for (const k of [m.easier, m.harder, ...Object.keys(m.needs ?? {})]) if (k) expect(MOVE[k], k).toBeTruthy(); expect(m.cues.length).toBeGreaterThanOrEqual(3); expect(m.oops.length).toBeGreaterThanOrEqual(2); } });
});
describe('other sessions', () => {
  it('every planned session builds into something real', () => { for (const a of [ALL, { ...ALL, 'gym.goal': 'muscle', 'gym.days': '4', 'gym.access': 'db' }, { plans: ['hiit', 'run', 'mobility', 'mixed'], activity: '6', workdayMax: '75' }]) { const s = go(a); for (const x of s.sessions) { const w = buildWorkout(s, x); expect(w.items.length).toBeGreaterThan(0); if (x.sport === 'gym') expect(w.items.length).toBeGreaterThan(3); if (['run', 'bike', 'brick'].includes(x.sport)) expect(Math.abs(w.seconds / 60 - x.minutes), x.variant + x.minutes).toBeLessThan(6); } } });
  it('gym exercises exist in the library', () => { const ids = new Set((db as any[]).map((x) => x.id)); for (const g of Object.values(G)) for (const i of [g.id, ...g.alt]) expect(ids.has(i), i).toBe(true); expect(SPLITS.full.length).toBe(3); });
  it('has at least 12 templates across all kinds', () => { expect(TEMPLATES.length).toBeGreaterThanOrEqual(12); expect(new Set(TEMPLATES.map((t) => t.kind)).size).toBe(7); });
});
describe('progression', () => {
  const log = (id: string, v: number, target: number, effort: any = 'right', form: any = 'clean') => [{ id, sets: [{ reps: v, target }, { reps: v, target }], effort, form }];
  it('adds one rep after two clean sessions, not more', () => { let s = go({ 'test.pushups': 12 }); s = learn(s, log('push_up', 8, 8)).state; expect(s.rx.push_up.reps).toBe(8); s = learn(s, log('push_up', 8, 8)).state; expect(s.rx.push_up.reps).toBe(9); s = learn(s, log('push_up', 9, 9, 'easy')).state; expect(s.rx.push_up.reps).toBe(9); at(addDays(M, 3)); s = learn(s, log('push_up', 9, 9, 'easy')).state; expect(s.rx.push_up.reps).toBe(10); });
  it('holds on hard effort, backs off on shaky form', () => { let s = go({ 'test.pushups': 20 }); s = learn(s, log('push_up', 10, 10, 'hard')).state; expect(s.rx.push_up.reps).toBe(10); s = learn(s, log('push_up', 10, 10, 'hard', 'shaky')).state; s = learn(s, log('push_up', 10, 10, 'hard', 'shaky')).state; expect(s.rx.push_up.reps).toBe(9); });
  it('unlocks the next skill only when prerequisites are met', () => { let s = go({ 'test.pushups': 11 }); s = learn({ ...s, rx: { push_up: { reps: 15, good: 1, bad: 0 } }, best: { ...s.best, push_up: 11 } }, log('push_up', 15, 15)).state; expect(s.skill.push).toBe(LADDERS.push.steps.indexOf('slow_push')); let t = go({ 'test.pullups': 5 }); const r = learn({ ...t, rx: { pull_up: { reps: 8, good: 1, bad: 0 } }, skill: { pull: 3 } }, log('pull_up', 5, 5)); expect(r.state.skill.pull).toBe(3); });
  it('gym load rises in small steps after reps are complete', () => { let s = go(ALL); const id = 'Barbell_Bench_Press_-_Medium_Grip'; s.rx[id] = { reps: 10, kg: 60, good: 1, bad: 0 }; s = learn(s, [{ id, sets: [{ reps: 10, target: 10, kg: 60 }, { reps: 10, target: 10, kg: 60 }], effort: 'right', form: 'clean' }]).state; expect(s.rx[id].kg).toBe(62.5); expect(s.rx[id].reps).toBe(5); });
  it('pain stops a move everywhere until cleared', () => { let s = go(); s = reportPain(s, 'elbow', 'pull_up'); expect(swaps(s, 'pull_up', undefined, ['elbow']).every((m) => !m.stress.includes('elbow'))).toBe(true); for (const x of s.sessions) for (const i of buildWorkout(s, x).items) expect(MOVE[i.id].stress).not.toContain('elbow'); });
});
void itemSeconds;
