import { useMemo } from 'preact/hooks';
import type { ActivePlan, Answers, Session, State } from '../core/types';
import { sampleWeek } from '../core/engine';
import { reasons, previewPlans } from '../core/apply';
import { TEMPLATE } from '../data/templates';
import { DAYS, addDays, dow, nice } from '../core/dates';
import { Btn, Card, EFFORT, Note, SportIcon, dur, useSettled } from './kit';

export function WeekList({ list }: { list: Session[] }) {
  if (!list.length) return <p class="hint">Nothing fits in this week.</p>; const first = addDays(list[0].date, -dow(list[0].date));
  return <div class="card list">{Array.from({ length: 7 }, (_, i) => { const d = addDays(first, i); const l = list.filter((s) => s.date === d); return <div class="row" style={{ alignItems: 'flex-start' }}><b style={{ width: '42px', paddingTop: '9px' }}>{DAYS[i]}</b><div style={{ flex: 1, display: 'grid', gap: '8px' }}>{l.length ? l.map((s) => <div class="inl"><SportIcon s={s.sport} /><span class="row-t"><b>{s.title}</b><small>{s.start ? s.start + ', ' : ''}{dur(s.minutes)}, {EFFORT[s.intensity].toLowerCase()}</small></span></div>) : <small style={{ paddingTop: '10px' }}>Rest day</small>}</div></div>; })}</div>;
}
export function Conflicts({ list }: { list: string[] }) { return list.length ? <Note icon="pain" tone="warn"><b>This does not all fit</b><ul class="bul" style={{ marginTop: '4px' }}>{list.map((c) => <li>{c}</li>)}</ul></Note> : <Note icon="check" tone="ok">Everything fits into your week with room to recover.</Note>; }
export function Proposal({ st, plans, conflicts }: { st: State; plans: ActivePlan[]; conflicts: string[] }) {
  const wk = useMemo(() => sampleWeek(st, plans), [st.answers]); const why = useMemo(() => reasons(st, plans, wk), [wk]);
  return <>
    {plans.map((p) => <Card><div class="inl sb"><h2>{p.name}</h2><span class="tag y">{p.weeks} weeks</span></div><p>{TEMPLATE[p.templateId].about}</p><div class="tags"><span class="tag">{p.goal}</span><span class="tag">{p.perWeek} a week</span>{p.eventDate && <span class="tag">Event {nice(p.eventDate)}</span>}</div></Card>)}
    <Conflicts list={conflicts} />
    <div class="sec"><h2>A sample week</h2><small>{dur(wk.reduce((x, s) => x + s.minutes, 0))} in total</small></div><WeekList list={wk} />
    <div class="sec"><h2>Why this plan</h2></div><div class="card list">{why.map((r) => <div class="row"><span class="row-t"><b>{r.what}</b><small>{r.why}</small></span></div>)}</div>
  </>;
}
/** Shows the effect of changed answers before anything is saved. */
export function ChangePreview({ st, answers, plans, apply, cancel, title = 'What would change' }: { st: State; answers: Answers; plans?: ActivePlan[]; apply: (p: ActivePlan[]) => void; cancel: () => void; title?: string }) {
  const ready = useSettled(); const r = useMemo(() => previewPlans(st, answers, plans), [answers, plans]); const word: Record<string, string> = { new: 'New', changed: 'Switched', removed: 'Stops', same: 'Stays' };
  return <div class="iv"><main class="iv-m"><h1>{title}</h1><p class="hint">Nothing is saved until you tap Apply.</p>
    <div class="card list">{r.list.map((x) => <div class="row"><span class="row-t"><b>{x.plan.name}</b><small>{x.state === 'changed' ? `Replaces ${x.was!.name}. ` : ''}Next 14 days: {x.before} → {x.after} sessions</small></span><span class={`tag ${x.state !== 'same' ? 'y' : ''}`}>{word[x.state]}</span></div>)}</div>
    <Conflicts list={r.conflicts} />
    <div class="sec"><h2>In your calendar</h2></div>{r.changes.length ? <Card><ul class="bul">{r.changes.slice(0, 12).map((c) => <li>{c}</li>)}</ul>{r.changes.length > 12 && <small>and {r.changes.length - 12} smaller changes</small>}</Card> : <p class="hint">Your next two weeks stay as they are. Exercises and targets may still adjust.</p>}
  </main><div class="iv-f"><Btn big disabled={!ready} onClick={cancel}>Keep as is</Btn><Btn kind="main" big disabled={!ready} onClick={() => apply(r.plans)}>Apply</Btn></div></div>;
}
