import { describe, expect, it, beforeEach } from 'vitest';
import { ALL, at, base, go, on, roster, S } from './helpers';
import { propose, replan, rollover, moveSession, setLock, undoLast, approve, skipSession } from '../src/core/engine';
import { checkRules, dayCtx, shiftOn, weekBudget, buildSchedule } from '../src/core/planner';
import { profile, makePlans } from '../src/core/profile';
import { addDays, dow, monday, rng, toMin, today } from '../src/core/dates';
import { MOVE } from '../src/data/moves';
import { buildWorkout, buildHome } from '../src/core/workout';
const M = '2027-01-04';
beforeEach(() => at(M));

describe('approval', () => {
  it('schedules nothing before approval', () => { const s = base(ALL); const before = JSON.stringify(s); const p = propose(s); expect(p.sessions.length).toBeGreaterThan(20); expect(JSON.stringify(s)).toBe(before); expect(s.sessions).toEqual([]); expect(rollover(s).sessions).toEqual([]); expect(replan(s, 'x').sessions).toEqual([]); });
  it('schedules after approval', () => { const s = go(); expect(s.approved).toBe(true); expect(s.sessions.length).toBe(28); });
});
describe('different answers give different plans', () => {
  it('produces distinct weeks', () => {
    const cs = [{}, { 'home.focus': ['core'], 'home.skills': ['hang_leg'], 'home.len': '20' }, { 'home.kit': 'none', 'home.days': '4' }, { plans: ['tri'], 'tri.dist': 'sprint' }, { plans: ['gym'], 'gym.days': '4', 'gym.exp': 'adv', history: 'many', activity: '6', workdayMax: '75' }, { plans: ['run', 'home'], 'run.dist': '21k', 'run.lvl': 'ok', activity: '3.5' }, ALL, { ...ALL, 'tri.dist': 'half', 'tri.hours': '10', 'gym.days': '4' }];
    const sig = cs.map((c) => { const p = propose(base(c)); return p.plans.map((x) => x.templateId).join() + '|' + p.sessions.map((s) => s.date + s.title + s.minutes).join(); }); expect(new Set(sig).size).toBe(cs.length); expect(new Set(sig.map((s) => s.split('|')[0])).size).toBeGreaterThanOrEqual(7);
  });
  it('gives a zero-pull-up beginner and a strong user different exercises', () => { const a = go({ history: 'none', 'test.pullups': 0, 'test.pushups': 3, 'test.hang': 12 }), b = go({ history: 'many', gap: 'now', 'test.pullups': 12, 'test.pushups': 40, 'test.hang': 80 }); const ids = (s: any) => buildHome(s, { focus: 'pull', minutes: 15, date: M, variant: '15' }).items.filter((i) => i.part === 'main').map((i) => i.id); expect(ids(a)).not.toContain('pull_up'); expect(ids(a)[0]).toBe('dead_hang'); expect(ids(b)[0]).toMatch(/pause_pull|chest_bar|archer_pull/); });
  it('complete beginner cyclists start with bike skills', () => { const s = go({ plans: ['tri'], 'tri.bike': 'new', workdayMax: '75' }); expect(s.sessions.filter((x) => x.sport === 'bike').every((x) => x.variant === 'skills')).toBe(true); expect(s.sessions.some((x) => x.sport === 'bike')).toBe(true); });
});
describe('home rules', () => {
  it('daily by default, before work, never pulls hard twice in a row', () => { const s = go(); for (let i = 0; i < 28; i++) { const d = addDays(M, i); const t = on(s, d); expect(t.length).toBe(1); if (dow(d) < 5) expect(toMin(t[0].start!) + t[0].minutes).toBeLessThanOrEqual(8 * 60 - 30); if (t[0].hardPull) expect(on(s, addDays(d, 1)).some((x) => x.hardPull)).toBe(false); } });
  it('has at least two pull, two push and one easy day each week', () => { const s = go(); for (let w = 0; w < 4; w++) { const wk = s.sessions.filter((x) => monday(x.date) === addDays(M, 7 * w)); const n = (f: string) => wk.filter((x) => x.focus === f).length; expect(n('pull')).toBeGreaterThanOrEqual(2); expect(n('push')).toBeGreaterThanOrEqual(2); expect(n('mobility')).toBeGreaterThanOrEqual(1); } });
});
describe('three plans at once', () => {
  it('fits home, triathlon and gym without breaking a rule', () => { const s = go(ALL); expect(checkRules(s, s.sessions, M, addDays(M, 27), M)).toEqual([]); for (const k of ['home', 'gym', 'swim', 'bike', 'run']) expect(s.sessions.some((x) => x.sport === k)).toBe(true); });
  it('shares sessions between plans', () => { const s = go(ALL); expect(s.sessions.some((x) => x.sport === 'gym' && x.countsFor.length > 1)).toBe(true); });
  it('counts home, gym and swim upper body work together', () => { const solo = go({ ...ALL, plans: ['home'], rank: ['home'] }), all = go(ALL); const pulls = (s: any) => s.sessions.filter((x: any) => x.sport === 'home' && x.focus === 'pull').length; expect(pulls(all)).toBeLessThan(pulls(solo)); });
  it('puts long sessions on days off', () => { const s = go({ ...ALL, work: 'regular' }); const long = s.sessions.filter((x) => x.long); expect(long.length).toBeGreaterThan(2); expect(long.filter((x) => dow(x.date) >= 5).length / long.length).toBeGreaterThan(0.8); });
  it('says plainly when plans do not fit', () => { const s = go({ ...ALL, history: 'some', activity: '1.5', workdayMax: '20', 'tri.hours': '10', 'gym.days': '5', 'tri.dist': 'half' }); expect(s.conflicts.join(' ')).toMatch(/cannot fit/); expect(s.conflicts.join(' ')).toMatch(/Suggested cut/); expect(checkRules(s, s.sessions, M, addDays(M, 27), M)).toEqual([]); });
  it('respects priority when load is short', () => { const few = { ...ALL, activity: '3.5' }; const t = go({ ...few, rank: ['tri', 'home', 'gym'] }), g = go({ ...few, rank: ['gym', 'home', 'tri'] }); const gym = (s: any) => s.sessions.filter((x: any) => x.sport === 'gym').length; expect(gym(g)).toBeGreaterThan(gym(t)); });
});
describe('work and recovery', () => {
  it('only easy work after nights and very long shifts', () => { const s = go(ALL, { shifts: roster(M, 'N N N O O D X X O O L L N N O O O D D O O') as any }); const p = profile(s.answers); let checked = 0; for (let i = 0; i < 21; i++) { const d = addDays(M, i); const c = dayCtx(s, p, d, M); if (c.easyOnly) { checked++; for (const x of on(s, d)) if (!(c.preOk && x.sport === 'home' && x.start && toMin(x.start) < toMin(c.shift!.start))) expect(x.intensity).toBe('easy'); } } expect(checked).toBeGreaterThan(5); expect(on(s, addDays(M, 1)).every((x) => x.start === null || toMin(x.start) >= 14 * 60)).toBe(true); });
  it('assumes shifts end two hours late, and this can change', () => { const s = go(ALL, { shifts: roster(M, 'D') as any }); const p = profile(s.answers); expect(dayCtx(s, p, M, M).realEnd).toBe(18 * 60); expect(dayCtx({ ...s, settings: { ...s.settings, overtime: 0 } }, p, M, M).realEnd).toBe(16 * 60); });
  it('never overlaps a shift', () => { const s = go(ALL, { shifts: roster(M, 'D L N N O O D C X O L D O O') as any }); const p = profile(s.answers); for (const x of s.sessions.filter((y) => y.start && y.date < addDays(M, 14))) { const c = dayCtx(s, p, x.date, M); const a = toMin(x.start!); expect(c.windows.some(([u, v]) => a >= u && a + x.minutes <= v)).toBe(true); } });
  it('makes every fourth week easier and grows gently', () => { const s = go(ALL); const p = profile(s.answers); const b = [0, 1, 2, 3, 4].map((i) => weekBudget(s, p, addDays(M, i * 7), M)); expect(b[1].total / b[0].total).toBeLessThan(1.1); expect(b[2].total).toBeGreaterThan(b[1].total); expect(b[3].deload).toBe(true); expect(b[3].total).toBeLessThan(b[0].total); });
  it('low sleep makes today easy', () => { const s = go(ALL, { shifts: roster(M, 'OOOOOOO') as any }); const d = s.sessions.find((x) => x.intensity !== 'easy')!.date; at(d); const t = replan({ ...s, checkins: { [d]: { sleep: 1, soreness: 3, energy: 2, stress: 3, soreAreas: [] } } }, 'you slept badly'); expect(on(t, d).filter((x) => x.status === 'planned').every((x) => x.intensity === 'easy')).toBe(true); expect(t.changes.length).toBeGreaterThan(0); expect(t.changes.every((c) => c.text.length < 220)).toBe(true); });
  it('illness pauses everything and returns gently', () => { let s = go(ALL); s = replan({ ...s, pause: [{ from: M, to: addDays(M, 3), why: 'ill' }] }, 'you are ill'); for (let i = 0; i < 4; i++) expect(on(s, addDays(M, i)).length).toBe(0); for (let i = 4; i < 7; i++) expect(on(s, addDays(M, i)).every((x) => x.intensity === 'easy')).toBe(true); });
  it('without medical clearance everything is easy', () => { const s = go({ ...ALL, medical: ['heart'], cleared: 'no' }); expect(s.sessions.length).toBeGreaterThan(10); expect(s.sessions.every((x) => x.intensity === 'easy')).toBe(true); });
  it('knee pain removes running, shoulder pain removes swimming and hard pulling', () => { const k = go({ ...ALL, injuries: ['knee'], injuryNow: 'pain' }), sh = go({ ...ALL, injuries: ['shoulder'], injuryNow: 'pain' }); expect(k.sessions.some((x) => ['run', 'brick'].includes(x.sport))).toBe(false); expect(sh.sessions.some((x) => x.sport === 'swim')).toBe(false); expect(sh.sessions.some((x) => x.sport === 'home' && x.hardPull)).toBe(false); });
  it('tapers and schedules race day', () => { const ev = addDays(M, 20); const s = go({ ...ALL, 'tri.date': ev }); const wl = (w: number) => s.sessions.filter((x) => monday(x.date) === addDays(M, w * 7) && x.sport !== 'race').reduce((a, x) => a + x.load, 0); expect(on(s, ev).some((x) => x.sport === 'race')).toBe(true); expect(wl(2)).toBeLessThan(wl(0)); expect(on(s, addDays(ev, -1)).every((x) => x.intensity === 'easy')).toBe(true); expect(on(s, addDays(ev, 1)).every((x) => x.intensity === 'easy')).toBe(true); expect(s.conflicts.join()).toMatch(/weeks away/); });
});
describe('replanning', () => {
  it('missed sessions are never crammed', () => { let s = go(ALL); at(addDays(M, 3)); const before = s; s = rollover(s); expect(s.sessions.filter((x) => x.status === 'missed').length).toBeGreaterThan(3); expect(checkRules(s, s.sessions, addDays(M, 3), addDays(M, 27), today())).toEqual([]); const sum = (z: any, a: string, b: string) => z.sessions.filter((x: any) => x.date >= a && x.date <= b && x.status === 'planned').reduce((t: number, x: any) => t + x.load, 0); expect(sum(s, addDays(M, 3), addDays(M, 6))).toBeLessThanOrEqual(sum(before, addDays(M, 3), addDays(M, 6)) * 1.45); expect(s.changes.some((c) => /missed/.test(c.text))).toBe(true); });
  it('a new shift moves sessions and explains it', () => { let s = go(ALL); const hard = s.sessions.find((x) => x.intensity === 'hard' && x.date > M)!; const d = hard.date; s = replan({ ...s, shifts: { [addDays(d, -1)]: S.N, [d]: S.N } }, 'your shifts changed'); expect(on(s, d).every((x) => x.intensity === 'easy')).toBe(true); expect(s.changes.length).toBeGreaterThan(0); expect(checkRules(s, s.sessions, M, addDays(M, 27), M)).toEqual([]); });
  it('locked and moved sessions stay, undo restores', () => { let s = go(ALL); const x = s.sessions.find((y) => y.sport === 'gym')!; s = setLock(s, x.id, true); const t = replan({ ...s, shifts: roster(M, 'NNOONNOONNOO') as any }, 'shifts'); expect(t.sessions.find((y) => y.id === x.id)!.date).toBe(x.date); const u = undoLast(t); expect(u.sessions.map((y) => y.id + y.date).join()).toBe(s.sessions.map((y) => y.id + y.date).join()); const mv = moveSession(s, s.sessions.find((y) => y.sport === 'run')!.id, addDays(M, 9)); expect(mv.state.sessions.some((y) => y.moved && y.date === addDays(M, 9))).toBe(true); });
  it('warns when a manual move breaks a rule', () => { const s = go(); const p = s.sessions.filter((x) => x.hardPull); const r = moveSession(setLock(s, p[1].id, true), p[0].id, addDays(p[1].date, -1)); expect(r.warnings.join()).toMatch(/hard pulling|hard/); });
  it('does not shuffle the week when nothing changed', () => { const s = go(ALL); const t = replan(s, 'x'); expect(t.sessions.map((x) => x.id + x.date + x.focus).join()).toBe(s.sessions.map((x) => x.id + x.date + x.focus).join()); expect(t.changes.length).toBe(0); });
  it('skipping keeps the day free of that session', () => { const s = go(ALL); const x = s.sessions.find((y) => y.sport === 'gym')!; const t = skipSession(s, x.id); expect(t.sessions.find((y) => y.id === x.id)!.status).toBe('skipped'); });
});
describe('random schedules', () => {
  it('300 random people and rosters never break a safety rule', () => {
    const r = rng('fuzz'); const pick = <T,>(l: T[]) => l[Math.floor(r() * l.length)]; const some = (l: string[]) => l.filter(() => r() > 0.45); let total = 0;
    for (let n = 0; n < 300; n++) {
      at(addDays(M, Math.floor(r() * 14))); const now = today();
      const a: any = { history: pick(['none', 'some', 'one', 'many']), gap: pick(['now', 'months', 'year']), activity: pick(['0', '1.5', '3.5', '6', '9']), plans: ['home', ...some(['tri', 'gym', 'run', 'hiit', 'mobility', 'mixed'])], days: some(['0', '1', '2', '3', '4', '5', '6']), work: pick(['regular', 'shifts', 'flex', 'none']), workdayMax: pick(['20', '45', '75', '120']), offMax: pick(['30', '60', '120', '240', '360']), overtime: pick(['0', '1', '2', '3']), commute: pick(['0', '15', '30', '60']), sleep: pick(['5', '6.5', '8.5']), age: pick([25, 45, 66]), other: pick([['none'], ['tennis']]), otherDays: some(['1', '3', '5']), 'home.len': pick(['10', '15', '20']), 'home.days': pick(['3', '5', '7']), 'home.focus': some(['upper', 'pull', 'push', 'core', 'mobility']), 'tri.dist': pick(['sprint', 'olympic', 'half', 'full']), 'tri.date': pick([undefined, addDays(now, 10 + Math.floor(r() * 90))]), 'tri.hours': pick(['3', '5', '7', '10']), 'tri.pool': pick(['0', '1', '2', '3']), 'tri.kit': pick(['road', 'none', 'indoor']), 'tri.bike': pick(['new', 'some', 'strong']), 'tri.run': pick(['new', 'some', 'ok', 'strong']), 'gym.days': pick(['1', '2', '3', '4', '5']), 'gym.exp': pick(['new', 'some', 'adv']), 'run.days': pick(['2', '3', '4']), 'hiit.days': pick(['1', '2', '3']), injuries: pick([['none'], ['shoulder'], ['knee'], ['back']]), injuryNow: pick(['old', 'mild', 'pain']) };
      a.rank = [...a.plans].sort(() => r() - 0.5); const codes = Array.from({ length: 28 }, () => pick(['D', 'D', 'L', 'N', 'O', 'O', 'C', 'X'])).join('');
      let s = go(a, r() > 0.4 ? { shifts: roster(now, codes) as any } : {}); const end = addDays(monday(now), 27);
      const bad = checkRules(s, s.sessions, now, end, now); if (bad.length) throw new Error(`case ${n}: ${bad.join(' / ')} ${JSON.stringify(a)}`);
      for (const x of s.sessions) { total++; expect(x.date >= now).toBe(true); if (x.sport === 'home') for (const i of buildWorkout(s, x).items) expect(MOVE[i.id], i.id).toBeTruthy(); }
      // skip a few days, get new shifts, replan: still safe
      const later = addDays(now, 1 + Math.floor(r() * 5)); at(later); s = rollover(s); s = replan({ ...s, shifts: { ...s.shifts, [addDays(later, 1)]: S.N } }, 'your shifts changed'); const bad2 = checkRules(s, s.sessions.filter((x) => x.status !== 'missed'), later, end, later); if (bad2.length) throw new Error(`replan ${n}: ${bad2.join(' / ')} ${JSON.stringify(a)}`);
    }
    expect(total).toBeGreaterThan(5000);
  });
  it('plans 4 weeks quickly', () => { const s = go(ALL); const t = performance.now(); buildSchedule(s, M, M); expect(performance.now() - t).toBeLessThan(400); });
});
void shiftOn; void approve; void makePlans;

it('before a night shift you train in the daytime, and the day after has no normal work', () => {
  at('2027-01-04'); const st = replan({ ...go(ALL), shifts: roster('2027-01-06', 'N') }, 'roster'); const day = on(st, '2027-01-06').filter((s) => s.start);
  expect(day.length).toBeGreaterThan(0); for (const s of day) expect(toMin(s.start!) + s.minutes, s.title + s.start).toBeLessThanOrEqual(21 * 60 + 30 - 90); expect(shiftOn(st, profile(st.answers), '2027-01-07')).toBeNull(); for (const s of on(st, '2027-01-07')) { expect(s.intensity).toBe('easy'); if (s.start) expect(toMin(s.start)).toBeGreaterThanOrEqual(14 * 60); }
});

describe('home training is mostly strength', () => {
  const week = (s: any, w = 1) => s.sessions.filter((x: any) => monday(x.date) === addDays(M, 7 * w) && x.sport === 'home');
  const strong = (s: any, w = 1) => week(s, w).filter((x: any) => ['pull', 'push', 'core'].includes(x.focus)).length;
  const y = { history: 'one', gap: 'now', activity: '3.5' };
  it('for ordinary, 10 hour and 12 hour work days', () => { for (const a of [{}, { workStart: '08:00', workEnd: '17:00' }, { workStart: '07:00', workEnd: '17:00' }, { workStart: '07:00', workEnd: '17:00', when: 'after' }, { workStart: '07:00', workEnd: '19:00' }]) { const s = go({ ...y, ...a }); expect(strong(s), JSON.stringify(a)).toBeGreaterThanOrEqual(6); for (const f of ['pull', 'push', 'core']) expect(week(s).filter((x: any) => x.focus === f).length).toBeGreaterThanOrEqual(2); } });
  it('for beginners and with other plans', () => { expect(strong(go({ history: 'none', activity: '0' }))).toBeGreaterThanOrEqual(4); // the weekly load limit protects complete beginners
    expect(strong(go({ ...y, plans: ['home', 'tri', 'gym'], rank: ['home', 'tri', 'gym'] }))).toBeGreaterThanOrEqual(5); });
  it('never strength straight after a night, or after a very long shift', () => { const s = go(ALL, { shifts: roster(M, 'N N O X X O O N N N O X O O') as any }); const p = profile(s.answers); for (let i = 0; i < 14; i++) { const d = addDays(M, i), c = dayCtx(s, p, d, M); for (const x of on(s, d)) { if (c.postNight) expect(x.intensity).toBe('easy'); if (c.preOk && x.intensity !== 'easy') expect(toMin(x.start!)).toBeLessThan(toMin(c.shift!.start)); } } });
  it('rebuilds a calendar saved with the old rules, once, and it can be undone', () => { const s = go(y); const old = { ...s, rules: 1, sessions: s.sessions.map((x) => (x.focus === 'core' && x.sport === 'home' ? { ...x, focus: 'mobility' as const, title: 'Easy mobility', intensity: 'easy' as const } : x)) }; const n = rollover(old); expect(strong(n)).toBeGreaterThanOrEqual(6); expect(n.answers).toEqual(old.answers); expect(n.undo.length).toBe(old.undo.length + 1); expect(rollover(n)).toBe(n); });
});
