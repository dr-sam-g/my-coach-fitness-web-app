import { useMemo, useState } from 'preact/hooks';
import type { Session, State } from '../core/types';
import { buildWorkout, type Workout } from '../core/workout';
import { moveSession, setLock, skipSession, undoLast, adapt } from '../core/engine';
import { TEMPLATE } from '../data/templates';
import { addDays, nice, relDay, today, DAYS, dow } from '../core/dates';
import { Btn, Card, Chip, EFFORT, Field, Icon, Note, Media, Row, Sheet, SportIcon, dur, mmss } from './kit';
import { Works } from './body';
import { fromWorkout } from '../core/muscles';
import { MOVE } from '../data/moves';
import { get, go, set, toast, useStore } from './store';
import { begin } from './live';

export const undo = () => { const l = get().undo.at(-1)?.label; set(undoLast); toast(l ? `Undone: ${l.toLowerCase()}` : 'Nothing to undo'); };
export function SessionRow({ s, open }: { s: Session; open: (s: Session) => void }) {
  return <button type="button" class={`ses ${s.status}`} onClick={() => open(s)}><SportIcon s={s.sport} /><span class="row-t"><b>{s.title}</b><small>{s.status === 'missed' ? 'Missed' : s.status === 'skipped' ? 'Skipped' : s.status === 'done' ? 'Done' : [s.start, dur(s.minutes), EFFORT[s.intensity].toLowerCase()].filter(Boolean).join(', ')}</small></span><span class="st">{s.status === 'done' ? <Icon n="check" /> : s.locked ? <Icon n="lock" s={19} /> : <Icon n="right" s={18} />}</span></button>;
}
export const amount = (i: Workout['items'][number]) => `${i.sets > 1 ? i.sets + ' × ' : ''}${i.reps !== undefined ? i.reps : i.secs ? (i.secs >= 90 ? mmss(i.secs) : i.secs + ' s') : ''}`;
/** The whole workout at a glance: one tile per exercise, the first one moving. */
export function Lineup({ w, pick }: { w: Workout; pick?: () => void }) {
  const main = w.items.filter((i) => i.part === 'main'); const l = main.length ? main : w.items;
  return <div class="lineup" role="group" aria-label="Exercises today">{l.map((i, n) => { const b = <>{MOVE[i.id] ? <span class="p"><Media id={i.id} still={n > 0} /></span> : <span class="p t">{i.secs ? `${Math.round(i.secs / 60) || 1}′` : amount(i)}</span>}<b>{i.name}</b><small>{w.mode === 'circuit' ? `${w.rounds} rounds` : amount(i)}{i.kg ? `, ${i.kg} kg` : ''}</small></>; return pick ? <button type="button" class="lt" aria-label={`${i.name}, ${amount(i)}. See all exercises`} onClick={pick}>{b}</button> : <div class="lt">{b}</div>; })}</div>;
}
export function ItemList({ w, pick }: { w: Workout; pick?: (id: string) => void }) {
  const part = { warm: 'Warm-up', main: w.mode === 'circuit' ? `${w.rounds} rounds` : 'Main part', cool: 'Cooldown' };
  return <>{(['warm', 'main', 'cool'] as const).map((p) => { const l = w.items.filter((i) => i.part === p); return l.length ? <div><h3 style={{ margin: '4px 2px 6px' }}>{part[p]}</h3><div class="card list">{l.map((i) => <Row title={i.name} sub={i.part === 'main' ? i.why && i.note ? `${i.why}. ${i.note}` : i.why ?? i.note : i.note} onClick={pick && i.id !== 'step' && i.id !== 'gymwarm' ? () => pick(i.id) : undefined} right={i.reps !== undefined || i.secs ? <span class="row-r">{i.sets > 1 ? i.sets + ' × ' : ''}{i.reps !== undefined ? i.reps : i.secs! >= 90 ? mmss(i.secs!) : i.secs + ' s'}{i.kg ? `, ${i.kg} kg` : ''}{i.side ? ' each side' : ''}</span> : <span />} />)}</div></div> : null; })}</>;
}
export function SessionSheet({ id, close }: { id: string; close: () => void }) {
  const st = useStore(); const s = st.sessions.find((x) => x.id === id); const [mode, setMode] = useState<'view' | 'move'>('view'); const [date, setDate] = useState(s?.date ?? today()); const [time, setTime] = useState(s?.start ?? '');
  const w = useMemo(() => (s ? buildWorkout(st, s) : null), [s, st.rx]); if (!s || !w) return null; const now = today(); const open = s.status === 'planned'; const plans = st.plans.filter((p) => s.countsFor.includes(p.id));
  const doMove = () => { const r = moveSession(get(), s.id, date, time || null); set(() => r.state); close(); toast(r.warnings.length ? `Moved. Careful: ${r.warnings[0]}` : `Moved to ${relDay(date).toLowerCase()}. The rest of the week adjusted.`, { label: 'Undo', run: undo }); };
  if (mode === 'move') return <Sheet title="Move session" close={close} foot={<><Btn onClick={() => setMode('view')}>Back</Btn><Btn kind="main" onClick={doMove}>Move here</Btn></>}><p>{s.title}</p><div class="chips">{Array.from({ length: 14 }, (_, i) => addDays(now, i)).map((d) => <Chip on={d === date} onClick={() => setDate(d)}>{d === now ? 'Today' : `${DAYS[dow(d)]} ${+d.slice(8)}`}</Chip>)}</div><Field label="Start time (optional)"><input type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} /></Field><Note>Your other sessions shift around it, so recovery days stay in place.</Note></Sheet>;
  return <Sheet title={s.title} close={close} foot={open && s.date <= now ? <Btn kind="go" big icon="play" onClick={() => { close(); begin(st, s); }}>Start</Btn> : open ? <Btn kind="main" icon="play" onClick={() => { close(); begin(st, s); }}>Do it now</Btn> : undefined}>
    <div class="tags"><span class="tag">{relDay(s.date)}{s.start ? `, ${s.start}` : ''}</span><span class="tag">{dur(s.minutes)}</span><span class="tag">{EFFORT[s.intensity]}</span>{s.key && <span class="tag y">Key session</span>}{s.fromClaude && <span class="tag">From Claude</span>}</div>
    <Note>{s.why}</Note>{plans.length > 0 && <small>Counts towards {plans.map((p) => p.name).join(' and ')}.</small>}{plans[0] && !s.customId && <small hidden>{TEMPLATE[plans[0].templateId]?.name}</small>}
    {open && <div class="two"><Btn icon="move" onClick={() => setMode('move')}>Move</Btn><Btn icon={s.locked ? 'unlock' : 'lock'} onClick={() => { set((x) => setLock(x, s.id, !s.locked)); toast(s.locked ? 'Unlocked. Your coach may move it.' : 'Locked. It stays exactly here.'); }}>{s.locked ? 'Unlock' : 'Lock'}</Btn>
      <Btn icon="clock" disabled={s.minutes <= 10} onClick={() => { set((x) => adapt(x, s.id, { minutes: s.minutes <= 20 ? Math.max(10, s.minutes - 5) : Math.max(15, Math.round((s.minutes * 0.75) / 5) * 5) })); }}>Shorter</Btn><Btn icon="heart" disabled={s.intensity === 'easy' && !s.mods?.tired} onClick={() => set((x) => adapt(x, s.id, { mods: { tired: !s.mods?.tired } }))}>{s.mods?.tired ? 'Normal' : 'Easier'}</Btn>
      <Btn icon="next" onClick={() => { set((x) => skipSession(x, s.id)); close(); toast('Skipped. It is not added back later.', { label: 'Undo', run: undo }); }}>Skip</Btn><Btn icon="check" onClick={() => { close(); go(`log/${s.id}`); }}>Log as done</Btn></div>}
    {w.notes.map((n) => <Note>{n}</Note>)}<Works load={fromWorkout(w)} /><ItemList w={w} pick={(x) => { close(); go(`exercise/${x}`); }} />{['home', 'gym', 'hiit'].includes(s.sport) && <Card class="list"><Row icon="edit" title="Too easy or too hard?" sub="Correct your numbers and every session refits" onClick={() => { close(); go('level'); }} /></Card>}
  </Sheet>;
}
export const dayText = (st: State, d: string) => { const s = st.sessions.filter((x) => x.date === d && x.status !== 'skipped'); return `${nice(d)}, ${s.length ? s.map((x) => x.title).join(', ') : 'nothing planned'}`; };
