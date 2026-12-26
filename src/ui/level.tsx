import { useState } from 'preact/hooks';
import type { Answers, State } from '../core/types';
import { aim, aimDate, asks, BENCH, goalAt, levelAsk, LIFTS, myGoals, startLoad, type Bench, type BenchKey } from '../core/level';
import { setLevel } from '../core/engine';
import { envOf, prescribe, rung } from '../core/workout';
import { profile } from '../core/profile';
import { nice } from '../core/dates';
import { MOVE } from '../data/moves';
import { GOAL, GOALS, MAX_GOALS, type Goal } from '../data/goals';
import { GEAR, GEARS, type Kit } from '../data/gear';
import { Bar, Btn, Card, Icon, Media, Note, Row, Seg, Stepper, Toggle, Top } from './kit';
import { go, set, toast, useStore } from './store';

const arr = (v: any): string[] => (Array.isArray(v) ? v : []);
export const homeOn = (st: State) => st.plans.some((p) => p.kind === 'home');
const val = (b: Bench, n: number) => `${n}${b.unit === 's' ? ' s' : ''}`;
export const levelLine = (st: State) => { const t = st.tests.at(-1); const l = t ? BENCH.filter((b) => t[b.key] !== undefined).slice(0, 3).map((b) => `${b.name.toLowerCase()} ${val(b, t[b.key]!)}`) : []; return l.length ? l.join(', ') : 'Tell your coach what you can do'; };
/** On Today: only when the coach is guessing or the numbers are old. */
export function LevelRow({ st }: { st: State }) {
  const a = levelAsk(st); if (!a) return null;
  if (a === 'new') return <button type="button" class="pick" data-focus="pull" onClick={() => go('level')}><span class="t"><b>What can you do today?</b><small>Tell me your pull-ups and push-ups. Every exercise, rep and weight then fits you.</small></span><span class="fig-w"><Media id="pull_up" /></span></button>;
  return <Row icon="star" title={a === 'old' ? 'Time to update your numbers' : 'Finish your level'} sub={a === 'more' ? 'A few more numbers and every exercise fits' : 'Four weeks have passed. Are you stronger?'} onClick={() => go('level')} />;
}

const GROUPS = ['Pull', 'Push', 'Core', 'Legs'] as const;
export function Level() {
  const st = useStore(); const p = profile(st.answers); const saved: Partial<Record<BenchKey, number>> = st.tests.at(-1) ?? {}; const [d, setD] = useState<Partial<Record<BenchKey, number>>>({}); const [lift, setLift] = useState<Record<string, number>>({}); const [open, setOpen] = useState<string | null>(null);
  const v = { ...saved, ...d }; const gym = st.plans.some((x) => x.kind === 'gym'); const n = Object.keys(d).length + Object.keys(lift).length; const have = BENCH.some((b) => saved[b.key] !== undefined); const e = envOf(st);
  const save = () => { const a: Answers = { 'test.mode': 'guess' }; for (const b of BENCH) if (v[b.key] !== undefined && asks(b.key, v, p.home.bar)) a['test.' + b.key] = v[b.key]; else a['test.' + b.key] = undefined; for (const [k, x] of Object.entries(lift)) { a['gym.' + k] = x; a['gym.lifts'] = 'yes'; } set((s) => setLevel(s, a)); setD({}); setLift({}); setOpen(null); toast('Saved. Your workouts now fit these numbers.'); };
  const row = (b: Bench) => {
    const x = v[b.key]; const goal = x === undefined ? null : aim(b.key, x, v.negative); const is = open === b.key; const m = MOVE[b.move]; const now = saved[b.key] !== undefined && d[b.key] === undefined && (m.lvl <= 3 || e.best[m.id]) ? prescribe(st, m, e) : null;
    return <div class="lv"><button type="button" class="lv-r" aria-expanded={is} onClick={() => setOpen(is ? null : b.key)}><span class="row-t"><b>{b.name}</b><small>{x === undefined ? 'Not measured yet' : goal ? `Goal ${val(b, goal)}${have ? ` by ${nice(aimDate(st))}` : ''}` : x === 0 ? 'Built up with easier steps first' : 'Strong. Harder versions come next.'}</small></span>{x === undefined ? <span class="lv-a"><Icon n="plus" s={20} />Add</span> : <b class="lv-n">{x}{b.unit === 's' && <small>s</small>}</b>}</button>
      {is && <div class="lv-e"><Stepper v={x ?? 0} set={(k) => setD({ ...d, [b.key]: k })} max={b.max} step={b.unit === 's' ? 5 : 1} unit={b.unit === 's' ? 'seconds' : 'clean reps'} label={b.name} /><small>{b.key === 'negative' ? 'From chin over the bar to straight arms, as slowly as you can.' : b.unit === 's' ? 'Your longest hold with good form.' : 'Your best single set with good form. Zero is a fine answer.'}{now && b.key !== 'negative' && x ? ` Your working sets now: ${now.reps ?? `${now.secs} s`}${now.reps ? ' reps' : ''}.` : ''}</small></div>}</div>;
  };
  const cur = (['pull', 'push', 'legs'] as const).map((f) => rung(st, f, e)).filter((m) => m && have);
  return <div class="app full"><Top title="Your level" to="progress" /><p>{have ? 'These numbers choose your exercises, reps and weights. Tap one to change it.' : 'Tell your coach what you can do today. Guesses are fine, and zero counts too.'}</p>
    {cur.length > 0 && <div class="lvnow" role="group" aria-label="Main exercises at your level">{cur.map((m) => { const t = prescribe(st, m!, e); return <button type="button" onClick={() => go(`exercise/${m!.id}`)}><span class="p"><Media id={m!.id} still /></span><b>{m!.name}</b><small>{t.reps ? `sets of ${t.reps}` : `${t.secs} s holds`}</small></button>; })}</div>}
    {GROUPS.map((g) => { const l = BENCH.filter((b) => b.group === g && asks(b.key, v, p.home.bar)); return l.length ? <section><h2 class="gh">{g}</h2>{l.map(row)}</section> : null; })}
    {gym && <section><h2 class="gh">Gym lifts</h2><p class="hint">{p.gym.access === 'db' ? 'The weight in one hand that you can lift 5 times.' : 'The weight you can lift 5 times.'}</p>{LIFTS.map(([k, name]) => { const x = lift[k] ?? p.gym.lifts[k]; const is = open === k; const s = startLoad(st, k === 'press' ? 'press' : k, 5, 2.5); return <div class="lv"><button type="button" class="lv-r" aria-expanded={is} onClick={() => setOpen(is ? null : k)}><span class="row-t"><b>{name}</b><small>{x ? `Goal ${Math.round((x + Math.max(2.5, Math.round((x * 0.05) / 2.5) * 2.5)) * 10) / 10} kg by ${nice(aimDate(st))}` : s && s.kg < 20 && k !== 'row' && p.gym.access !== 'db' && p.gym.access !== 'machines' ? 'Starting light, with dumbbells' : s ? `Starting light, about ${s.kg} kg` : 'Not set'}</small></span>{x ? <b class="lv-n">{x}<small>kg</small></b> : <span class="lv-a"><Icon n="plus" s={20} />Add</span>}</button>{is && <div class="lv-e"><Stepper v={x || 20} set={(q) => setLift({ ...lift, [k]: q })} min={2.5} max={350} step={2.5} unit="kg for 5" label={name} /></div>}</div>; })}</section>}
    <Card class="list"><Row icon="clock" title="Measure it with me" sub="A guided test with timers, about 15 minutes" onClick={() => go('test')} /></Card>
    {n > 0 && <div class="save"><Btn kind="go" big wide icon="check" onClick={save}>Save my numbers</Btn></div>}</div>;
}

// ---- big skills
const goalFocus = (g: Goal) => g.focus;
export function GoalStrip({ st }: { st: State }) {
  const l = myGoals(st); const e = envOf(st); if (!l.length) return <button type="button" class="pick" data-focus="push" onClick={() => go('goals')}><span class="t"><b>What would you love to do?</b><small>Handstand push-up, muscle-up, front lever and more</small></span><span class="fig-w"><Media id="hspu" /></span></button>;
  return <div class="goals">{l.map((g) => { const a = goalAt(g, e); const s = a.steps[a.at]; return <button type="button" class="goal" data-focus={goalFocus(g)} onClick={() => go(`goals/${g.id}`)}><span class="p"><Media id={g.pic} still /></span><span class="t"><b>{g.name}</b><small>{a.done ? 'You can do it' : `Step ${a.at + 1} of ${a.steps.length}: ${MOVE[s.id].name.toLowerCase()}`}</small><Bar v={a.progress} tone="var(--go)" /></span></button>; })}</div>;
}
export function Goals() {
  const st = useStore(); const mine = profile(st.answers).home.goals; const bar = profile(st.answers).home.bar;
  return <div class="app full"><Top title="Big skills" to="train" /><p>Pick up to {MAX_GOALS}. Each one becomes a path from what you can do today, and its next step leads your sessions.</p>
    <div class="tiles">{GOALS.map((g) => <button type="button" class="tile" data-focus={g.focus} onClick={() => go(`goals/${g.id}`)}><span class="p"><Media id={g.pic} still /></span><span class="t"><b>{g.name}</b><small>{g.bar && !bar ? 'Needs a bar' : mine.includes(g.id) ? 'My goal' : g.time.replace('Often ', '')}</small></span>{mine.includes(g.id) && <span class="tick"><Icon n="check" s={18} /></span>}</button>)}</div></div>;
}
export function GoalPage({ id }: { id: string }) {
  const st = useStore(); const g = GOAL[id]; if (!g) return <div class="app full"><Top title="Goal" to="goals" /><p>This goal does not exist.</p></div>;
  const p = profile(st.answers); const mine = p.home.goals.includes(id); const a = goalAt(g, envOf(st)); const amt = (x: string, n: number) => `${n}${MOVE[x].unit === 'secs' ? ' s' : ''}`;
  const turn = () => { const l = arr(st.answers['home.skills']); if (!mine && p.home.goals.length >= MAX_GOALS) { toast(`You already have ${MAX_GOALS} goals. Drop one first.`); return; } set((s) => ({ ...s, answers: { ...s.answers, 'home.skills': mine ? l.filter((x) => x !== id) : [...l, id] } })); toast(mine ? `${g.name} is no longer a goal` : `${g.name} is your goal. The next step is in your plan.`); };
  const fixed = st.answers['home.bartype'] === 'fixed';
  return <div class="app full"><Top title={g.name} to="goals" /><div class="stagepic" data-focus={g.focus}><Media id={g.pic} /></div><p>{g.blurb}. {g.time}, depending on your body and how often you train.</p>{g.note && <Note icon="pain" tone="warn">{g.note}</Note>}{g.bar && !p.home.bar && <Note tone="warn">You said you have no pull-up bar. This path starts once you do.</Note>}
    {id === 'muscle_up' && mine && <Card class="list"><Toggle title="My bar is fixed" sub="Bolted on or free-standing, with space above" on={fixed} set={(v) => set((s) => ({ ...s, answers: { ...s.answers, 'home.bartype': v ? 'fixed' : 'door' } }))} /></Card>}
    <section><h2 class="gh">Your path</h2><div class="ladder path">{a.steps.map((s, i) => { const m = MOVE[s.id]; const is = !a.done && i === a.at; return <button type="button" class={s.ok ? 'past' : is ? 'cur' : ''} onClick={() => go(`exercise/${s.id}`)}><span class="n">{s.ok ? <Icon n="check" s={17} /> : i + 1}</span><span class="row-t"><b>{m.name}</b><small>{is ? `You are here${s.best ? `, best ${amt(s.id, s.best)}` : ''}` : s.ok ? 'Done' : ''}</small></span><span class="row-r">{amt(s.id, s.reach)}{m.side ? ' a side' : ''}</span></button>; })}</div></section>
    <small>Your coach moves you to the next step when you reach the number with clean form.</small>
    <Btn kind={mine ? 'soft' : 'go'} big wide onClick={turn}>{mine ? 'Stop this goal' : 'Make this my goal'}</Btn></div>;
}

// ---- equipment
export const gearText = (st: State) => { const p = profile(st.answers); const soon = arr(st.answers['home.soon']); return [p.home.bar ? 'Pull-up bar' : 'Floor only', ...p.home.kit.map((k) => GEARS[k].name.toLowerCase()), ...soon.map((k) => `${GEARS[k as Kit].name.toLowerCase()} on the way`)].join(', '); };
const setGear = (k: Kit, to: 'no' | 'soon' | 'have') => set((s) => { const drop = (key: string) => arr(s.answers[key]).filter((x) => x !== k && x !== 'none'); const extra = drop('home.extra'), soon = drop('home.soon'); if (to === 'have') extra.push(k); if (to === 'soon') soon.push(k); return { ...s, answers: { ...s.answers, 'home.extra': extra.length ? extra : ['none'], 'home.soon': soon } }; });
const arrived = (k: Kit) => { setGear(k, 'have'); toast(`${GEARS[k].name} added. Your next sessions use them.`); };
export function ArrivedRow({ st }: { st: State }) {
  return <>{arr(st.answers['home.soon']).filter((k) => k in GEARS).map((k) => <div class="row"><span class="row-t"><b>{GEARS[k as Kit].name} ordered</b><small>Tap when they are here and your plan starts using them</small></span><Btn onClick={() => { arrived(k as Kit); go('gear'); }}>Arrived</Btn></div>)}</>;
}
export function Gear() {
  const st = useStore(); const p = profile(st.answers); const soon = arr(st.answers['home.soon']); const num = (key: string, v: number) => set((s) => ({ ...s, answers: { ...s.answers, [key]: v } }));
  return <div class="app full"><Top title="My equipment" to="train" /><p>Your home sessions only use what you have. Mark things you ordered, and tap again when they arrive.</p>
    <Card class="list"><Toggle title="Pull-up bar" sub="Hangs, pull-ups, leg raises" on={p.home.bar} set={(v) => set((s) => ({ ...s, answers: { ...s.answers, 'home.kit': v ? 'bar' : 'none' } }))} /></Card>
    {GEAR.map((g) => { const at = p.home.kit.includes(g.id) ? 'have' : soon.includes(g.id) ? 'soon' : 'no'; const r = p.home.range[g.id]; return <section class="gear"><div><h2>{g.name}</h2><small>{g.adds}</small></div><Seg label={g.name} v={at} opts={[['no', 'No'], ['soon', 'Ordered'], ['have', 'I have it']]} on={(x) => { if (x === 'have' && at !== 'have') arrived(g.id); else setGear(g.id, x); }} />
      {at !== 'no' && r && <div class="kgs">{([['min', 'Lightest', r.min, r.min < 5 ? 0.5 : 1], ['max', 'Heaviest', r.max, 0.5], ['step', 'Steps between', r.step, 0.5]] as const).map(([k, l, x, st1]) => <div><b>{l}</b><Stepper label={`${g.name}, ${l.toLowerCase()}`} v={x} min={k === 'max' ? r.min : 0.5} max={k === 'step' ? 20 : 80} step={k === 'max' ? Math.max(0.5, r.step) : st1} unit="kg" set={(n) => num(`home.${g.id}${k}`, n)} /></div>)}<small>{g.id === 'vest' ? 'The weight you add to your body.' : 'The weight in one hand. With one fixed pair, set lightest and heaviest to the same number.'}</small></div>}</section>; })}</div>;
}
