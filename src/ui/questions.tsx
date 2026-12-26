import { useEffect, useRef, useState } from 'preact/hooks';
import type { Answers } from '../core/types';
import { QMAP, SECTION, visible, type Q } from '../data/questions';
import { today } from '../core/dates';
import { Bar, Btn, Icon, IconBtn, Media, Note, Stepper, mmss } from './kit';

const arr = (v: any): string[] => (Array.isArray(v) ? v : []);
export const rankOf = (a: Answers): string[] => { const p = arr(a.plans); return [...arr(a.rank).filter((x) => p.includes(x)), ...p.filter((x) => !arr(a.rank).includes(x))]; };
function NumBox({ q, v, set }: { q: Q; v: number; set: (n: number) => void }) {
  const [t, setT] = useState(String(v)); useEffect(() => { if (Number(t.replace(',', '.')) !== v) setT(String(v)); }, [v]); const lim = (n: number) => Math.min(q.max ?? 999, Math.max(q.min ?? 0, n)); const st = q.step ?? 1;
  return <div class="card"><div class="stepper"><button type="button" aria-label="Less" onClick={() => set(lim(v - st))}><Icon n="minus" /></button><input aria-label={q.title} style={{ textAlign: 'center', fontSize: '36px', fontWeight: 850, padding: '8px 4px' }} inputMode="decimal" value={t} onFocus={(e) => e.currentTarget.select()} onInput={(e) => { setT(e.currentTarget.value); const n = Number(e.currentTarget.value.replace(',', '.')); if (e.currentTarget.value && isFinite(n) && n >= (q.min ?? 0) && n <= (q.max ?? 999)) set(n); }} onBlur={() => setT(String(v))} /><button type="button" aria-label="More" onClick={() => set(lim(v + st))}><Icon n="plus" /></button></div><small style={{ textAlign: 'center' }}>{q.unit}</small></div>;
}
function Timer({ v, set, q, live }: { q: Q; v: number; set: (n: number) => void; live: boolean }) {
  const [from, setFrom] = useState<number | null>(null); const [, r] = useState(0); useEffect(() => { if (from === null) return; const t = setInterval(() => r((x) => x + 1), 200); return () => clearInterval(t); }, [from]);
  const lead = from === null ? 0 : (from - Date.now()) / 1000; const s = from === null ? v : Math.max(0, Math.floor((Date.now() - from) / 1000));
  return <>{live && <div class="card"><div class="bigtime" role="timer">{lead > 0 ? Math.ceil(lead) : mmss(s)}</div>{lead > 0 && <p class="hint" style={{ textAlign: 'center' }}>Get into position</p>}<Btn kind={from === null ? 'main' : 'go'} big wide icon={from === null ? 'play' : 'check'} onClick={() => { if (from === null) setFrom(Date.now() + 5000); else { set(Math.min(q.max ?? 999, s)); setFrom(null); } }}>{from === null ? (v ? 'Start again' : 'Start') : 'Stop'}</Btn></div>}{from === null && <div class="card"><Stepper v={v} set={set} min={q.min} max={q.max} step={live ? 1 : 5} unit="s" label={q.title} /></div>}</>;
}
export function QBody({ q, a, set, next }: { q: Q; a: Answers; set: (v: any) => void; next: () => void }) {
  const v = a[q.id];
  if (q.type === 'one' || q.type === 'many') {
    const many = q.type === 'many'; const on = (x: string) => (many ? arr(v).includes(x) : String(v) === x); const grid = many && q.opts!.length > 6 && !q.opts!.some((o) => o.d);
    const tap = (x: string) => { if (!many) { set(x); setTimeout(next, 170); return; } const l = arr(v); set(x === q.none ? (l.includes(x) ? [] : [x]) : l.includes(x) ? l.filter((y) => y !== x) : [...l.filter((y) => y !== q.none), x].slice(-(q.cap ?? 99))); };
    return <div class={`opts ${grid ? 'grid' : ''}`} role={many ? 'group' : 'radiogroup'} aria-label={q.title}>{q.opts!.map((o) => <button type="button" role={many ? 'checkbox' : 'radio'} aria-checked={on(o.v)} class={`opt ${many ? '' : 'one'} ${on(o.v) ? 'on' : ''}`} onClick={() => tap(o.v)}><span>{o.l}{o.d && <small>{o.d}</small>}</span><i class="tick">{on(o.v) && <Icon n="check" s={18} />}</i></button>)}</div>;
  }
  if (q.type === 'num') return <NumBox q={q} v={Number(v ?? q.start ?? 0)} set={set} />;
  if (q.type === 'timer') return <Timer q={q} v={Number(v ?? (a['test.mode'] === 'now' ? 0 : q.start ?? 0))} set={set} live={a['test.mode'] === 'now'} />;
  if (q.type === 'text') return <textarea aria-label={q.title} maxLength={400} value={v ?? ''} placeholder="For example: I want to climb the stairs without puffing." onInput={(e) => set(e.currentTarget.value)} />;
  if (q.type === 'date') return <input type="date" aria-label={q.title} min={today()} value={v ?? ''} onInput={(e) => set(e.currentTarget.value)} />;
  if (q.type === 'time') return <input type="time" aria-label={q.title} value={v ?? ''} onInput={(e) => e.currentTarget.value && set(e.currentTarget.value)} />;
  const l = rankOf(a); const mv = (i: number, d: number) => { const n = l.slice(); [n[i], n[i + d]] = [n[i + d], n[i]]; set(n); };
  return <div class="opts">{l.map((k, i) => { const nm = QMAP.plans.opts!.find((o) => o.v === k)?.l ?? k; return <div class="rank"><i>{i + 1}</i><b>{nm}</b><IconBtn n="up" label={`Move ${nm} up`} disabled={!i} onClick={() => mv(i, -1)} /><IconBtn n="down" label={`Move ${nm} down`} disabled={i === l.length - 1} onClick={() => mv(i, 1)} /></div>; })}</div>;
}
const shown = (q: Q, a: Answers) => (q.type === 'num' ? Number(a[q.id] ?? q.start ?? 0) : q.type === 'timer' ? Number(a[q.id] ?? (a['test.mode'] === 'now' ? 0 : q.start ?? 0)) : q.type === 'rank' ? rankOf(a) : a[q.id]);
/** One question per screen. Used by the interview, plan setup, single edits and the fitness test. */
export function Flow({ a, setA, pos, setPos, list, done, exit, exitLabel, later, last = 'Next' }: { a: Answers; setA: (a: Answers) => void; pos: string; setPos: (id: string) => void; list: (a: Answers) => Q[]; done: (a: Answers) => void; exit: () => void; exitLabel: string; later?: () => void; last?: string }) {
  const top = useRef<HTMLDivElement>(null); const qs = list(a); let i = qs.findIndex((q) => q.id === pos); if (i < 0) i = 0; const q = qs[i]; const ar = useRef(a); ar.current = a;
  useEffect(() => { scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [q?.id]);
  if (!q) return null;
  const step = (n: Answers) => { const l = list(n); const at = l.findIndex((x) => x.id === q.id); const nx = l[at + 1]; if (nx) setPos(nx.id); else done(n); };
  const next = () => { const c = ar.current; const v = shown(q, c); const n = v !== c[q.id] ? { ...c, [q.id]: v } : c; if (n !== c) setA(n); step(n); };
  const skip = () => { const n = { ...ar.current }; if (q.pre === undefined) delete n[q.id]; setA(n); step(n); };
  const empty = (() => { const v = shown(q, a); return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); })(); const need = q.id === 'plans';
  return <div class="iv" key={q.id}>
    <div class="iv-h">{i > 0 ? <IconBtn n="back" label="Previous question" onClick={() => setPos(qs[i - 1].id)} /> : <IconBtn n="close" label={exitLabel} onClick={exit} />}<Bar v={(i + 1) / (qs.length + 1)} />{later && <Btn kind="ghost" onClick={later}>Save for later</Btn>}</div>
    <main class="iv-m"><div class="kick">{SECTION[q.sec]}, {i + 1} of {qs.length}</div><h1 ref={top} tabIndex={-1} class="quiet-focus">{q.title}</h1>{q.help && <p class="hint">{q.help}</p>}
      {q.move && a['test.mode'] === 'now' && <div class="movebox"><Media id={q.move} /></div>}{q.id === 'test.pushups' && a['test.mode'] === 'now' && <Note icon="pain" tone="warn">Stop at once if you feel chest pain, faint or badly short of breath.</Note>}
      <QBody q={q} a={a} set={(v) => { const n = { ...ar.current, [q.id]: v }; ar.current = n; setA(n); }} next={next} /></main>
    <div class="iv-f">{!need && <Btn class="sk" big onClick={skip}>Skip</Btn>}<Btn kind="main" big disabled={empty} onClick={next}>{i === qs.length - 1 ? last : 'Next'}</Btn></div>
  </div>;
}
export { visible };
