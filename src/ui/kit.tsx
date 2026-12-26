import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { back } from './store';
import { ANIM } from '../anim/moves';
import { draw } from '../anim/figure';
import { MOVE } from '../data/moves';
import { getEx, loadDb } from '../core/exdb';
import type { Sport } from '../core/types';

const I: Record<string, string> = {
  today: 'M12 3v2M12 19v2M4.2 4.2l1.5 1.5M18.3 18.3l1.5 1.5M3 12h2M19 12h2M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5M12 8a4 4 0 100 8 4 4 0 000-8z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', train: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12', progress: 'M4 20V12M10 20V5M16 20v-9M21 20H3', more: 'M5 7h14M5 12h14M5 17h14',
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', next: 'M6 5l9 7-9 7zM18 5v14', prev: 'M18 5l-9 7 9 7zM6 5v14', check: 'M5 12.5l4.5 4.5L19 7', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3', unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 016.8-1.2',
  move: 'M4 12h16M15 7l5 5-5 5', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.5 4.5', swap: 'M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4', pain: 'M12 3l9.5 17h-19zM12 9.5v5M12 17.4v.2', sound: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11', mute: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 10l5 5M21 10l-5 5',
  watch: 'M8 7h8a2 2 0 012 2v6a2 2 0 01-2 2H8a2 2 0 01-2-2V9a2 2 0 012-2zM9 7l.6-4h4.8L15 7M9 17l.6 4h4.8l.6-4M12 10v2.2l1.6 1', flame: 'M12 3c1 4 5 5.5 5 10.5A5 5 0 017 14c0-2 1-3.2 2-4 .2 1.5 1 2.3 2 2.5C10.5 9 11 6 12 3z', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', up: 'M5 15l7-7 7 7', clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4.5l3 2', pin: 'M12 21c4-5 6-8 6-11a6 6 0 10-12 0c0 3 2 6 6 11zM12 8.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z', file: 'M6 3h8l4 4v14H6zM14 3v4h4', edit: 'M4 20l1-4L16 5l3 3L8 19z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', food: 'M7 3v7a2 2 0 004 0V3M9 12v9M17 3c-2 1-3 4-3 7h3zM17 10v11', bell: 'M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z', info: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 11v5M12 8v.2', share: 'M12 15V4M8 7.5L12 3.5l4 4M6 11H5v9h14v-9h-1', drop: 'M12 3.5c4 5 6 7.5 6 10.5a6 6 0 01-12 0c0-3 2-5.5 6-10.5z', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', heart: 'M12 20C5 15 3.5 11.5 3.5 8.8A4.3 4.3 0 0112 7.5a4.3 4.3 0 018.5 1.3C20.5 11.5 19 15 12 20z',
};
export const Icon = ({ n, s = 24, fill }: { n: string; s?: number; fill?: boolean }) => <svg width={s} height={s} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={I[n]} /></svg>;

type BP = Omit<JSX.IntrinsicElements['button'], 'size' | 'icon'> & { kind?: 'go' | 'main' | 'soft' | 'ghost' | 'bad'; icon?: string; big?: boolean; wide?: boolean };
/** False for the first half second, so a double tap on Next cannot also press Apply on the page that follows. */
export function useSettled(ms = 500) { const [ok, set] = useState(false); useEffect(() => { const t = setTimeout(() => set(true), ms); return () => clearTimeout(t); }, []); return ok; }
export const Btn = ({ kind = 'soft', icon, big, wide, children, class: c, ...p }: BP) => <button type="button" {...p} class={`btn b-${kind}${big ? ' big' : ''}${wide ? ' wide' : ''} ${c ?? ''}`}>{icon && <Icon n={icon} s={big ? 26 : 20} fill={icon === 'play'} />}{children && <span>{children}</span>}</button>;
export const IconBtn = ({ n, label, ...p }: { n: string; label: string } & Omit<JSX.IntrinsicElements['button'], 'label'>) => <button type="button" {...p} class={`ib ${p.class ?? ''}`} aria-label={label}><Icon n={n} /></button>;
export const Top = ({ title, to, right, onBack }: { title: string; to?: string; right?: ComponentChildren; onBack?: () => void }) => <header class="top"><IconBtn n="back" label="Back" onClick={() => (onBack ? onBack() : back(to))} /><h1>{title}</h1><div class="top-r">{right}</div></header>;
export const Card = ({ children, class: c, onClick }: { children: ComponentChildren; class?: string; onClick?: () => void }) => onClick ? <button type="button" class={`card tap ${c ?? ''}`} onClick={onClick}>{children}</button> : <section class={`card ${c ?? ''}`}>{children}</section>;
export const Row = ({ icon, title, sub, right, onClick, tone }: { icon?: ComponentChildren; title: ComponentChildren; sub?: ComponentChildren; right?: ComponentChildren; onClick?: () => void; tone?: string }) => { const b = <>{icon && <span class={`row-i ${tone ?? ''}`}>{typeof icon === 'string' ? <Icon n={icon} s={22} /> : icon}</span>}<span class="row-t"><b>{title}</b>{sub && <small>{sub}</small>}</span>{right ?? (onClick && <span class="row-r"><Icon n="right" s={18} /></span>)}</>; return onClick ? <button type="button" class="row" onClick={onClick}>{b}</button> : <div class="row">{b}</div>; };
export function Seg<T extends string | number>({ v, opts, on, label }: { v: T; opts: [T, string][]; on: (v: T) => void; label: string }) { return <div class="seg" role="radiogroup" aria-label={label}>{opts.map(([k, l]) => <button type="button" role="radio" aria-checked={k === v} class={k === v ? 'on' : ''} onClick={() => on(k)}>{l}</button>)}</div>; }
export const Chip = ({ on, children, ...p }: { on?: boolean; children: ComponentChildren } & JSX.IntrinsicElements['button']) => <button type="button" {...p} aria-pressed={!!on} class={`chip ${on ? 'on' : ''} ${p.class ?? ''}`}>{children}</button>;
export const Toggle = ({ on, set, title, sub }: { on: boolean; set: (v: boolean) => void; title: string; sub?: string }) => <button type="button" role="switch" aria-checked={on} class="row" onClick={() => set(!on)}><span class="row-t"><b>{title}</b>{sub && <small>{sub}</small>}</span><span class={`sw ${on ? 'on' : ''}`} /></button>;
export const Stepper = ({ v, set, min = 0, max = 999, step = 1, unit, label }: { v: number; set: (n: number) => void; min?: number; max?: number; step?: number; unit?: string; label: string }) => { const r = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100)); return <div class="stepper" role="group" aria-label={label}><button type="button" aria-label={`Less, ${label}`} disabled={v <= min} onClick={() => set(r(v - step))}><Icon n="minus" /></button><output><b>{v}</b>{unit && <small>{unit}</small>}</output><button type="button" aria-label={`More, ${label}`} disabled={v >= max} onClick={() => set(r(v + step))}><Icon n="plus" /></button></div>; };
export const Field = ({ label, children }: { label: string; children: ComponentChildren }) => <label class="field"><span>{label}</span>{children}</label>;
export const Bar = ({ v, tone }: { v: number; tone?: string }) => <span class="bar"><i style={{ width: `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`, background: tone }} /></span>;
export const Note = ({ icon = 'info', tone = '', children }: { icon?: string; tone?: string; children: ComponentChildren }) => <div class={`note ${tone}`}><Icon n={icon} s={20} /><div>{children}</div></div>;

/** Bottom sheet: focus moves in, Escape and the dimmed area close it. */
export function Sheet({ title, close, children, foot }: { title: string; close: () => void; children: ComponentChildren; foot?: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null; ref.current?.focus(); document.body.classList.add('locked'); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); if (e.key === 'Tab' && ref.current) { const f = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea,select,a[href]')]; if (!f.length) return; const a = document.activeElement; if (e.shiftKey && (a === f[0] || a === ref.current)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } } }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); if (!document.querySelector('.sheet-w ~ .sheet-w')) document.body.classList.remove('locked'); was?.focus?.(); }; }, []);
  return <div class="sheet-w" onClick={(e) => { if (e.target === e.currentTarget) close(); }}><div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}><header><h2>{title}</h2><IconBtn n="close" label="Close" onClick={close} /></header><div class="sheet-b">{children}</div>{foot && <footer>{foot}</footer>}</div></div>;
}

// ---- pictures
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function Figure({ id, still, speed = 1 }: { id: string; still?: boolean; speed?: number }) {
  const a = ANIM[id]; const g = useRef<SVGGElement>(null); const wrap = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = g.current; if (!el) return; const at = a.still ?? 0.5; el.innerHTML = draw(a, at); if (still || calm()) return;
    let raf = 0, vis = true; const t0 = performance.now(); const f = (t: number) => { el.innerHTML = draw(a, (((t - t0) / 1000) * speed) / a.dur); raf = requestAnimationFrame(f); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting !== vis || !raf) { vis = e.isIntersecting; cancelAnimationFrame(raf); raf = 0; if (vis) raf = requestAnimationFrame(f); } }); io.observe(wrap.current!);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [id, still, speed]);
  return <svg ref={wrap} class="fig" viewBox={a.vb.join(' ')} role="img" aria-label={`${a.name}, animated drawing`}><g ref={g} /></svg>;
}
export const exImg = (id: string, n: 0 | 1) => `./ex/${id}-${n}.webp`;
export function Photos({ id, name, still, count = 2 }: { id: string; name: string; still?: boolean; count?: number }) {
  const [bad, setBad] = useState(false); useEffect(() => setBad(false), [id]);
  if (bad || !count) return <div class="nopic"><Icon n="train" s={40} /><small>{count ? 'Picture not saved for offline use yet' : 'No picture for this one'}</small></div>;
  return <div class={`photos ${still || count < 2 ? 'still' : ''}`} role="img" aria-label={`${name}, start and end position`}><img src={exImg(id, 0)} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} />{!still && count > 1 && <img src={exImg(id, 1)} alt="" loading="lazy" decoding="async" />}</div>;
}
/** Drawing if there is one, otherwise the two photos. */
export function Media({ id, still, photo }: { id: string; still?: boolean; photo?: boolean }) {
  const m = MOVE[id]; const [, r] = useState(0); useEffect(() => { if (!m && !getEx(id)) void loadDb().then(() => r(1)); }, [id]);
  if (m) { if (m.anim && !(photo && m.db)) return <Figure id={m.anim} still={still} />; return <Photos id={m.db ?? ''} name={m.name} still={still} count={m.db ? 2 : 0} />; }
  const e = getEx(id); return <Photos id={id} name={e?.n ?? 'Exercise'} still={still} count={e ? e.k : 2} />;
}
export const SPORT: Record<Sport, { l: string; c: string; e: string }> = { home: { l: 'Home', c: 'var(--c-home)', e: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6' }, gym: { l: 'Gym', c: 'var(--c-gym)', e: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12' }, swim: { l: 'Swim', c: 'var(--c-swim)', e: 'M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0M5 13l6-4 4 4M17 8.5a1.5 1.5 0 100-.1' }, bike: { l: 'Bike', c: 'var(--c-bike)', e: 'M6 13a4 4 0 100 8 4 4 0 000-8zM18 13a4 4 0 100 8 4 4 0 000-8zM6 17l4-8h5l3 8M10 9l4 8M9 6h3' }, run: { l: 'Run', c: 'var(--c-run)', e: 'M14 4.5a1.5 1.5 0 100 .1M6 11l4-3 4 2 2 3h3M12 9l-2 5 4 2-1 5M9 15l-4 3' }, brick: { l: 'Bike to run', c: 'var(--c-bike)', e: 'M6 13a4 4 0 100 8 4 4 0 000-8zM14 5l6 6-6 6M11 11h9' }, mobility: { l: 'Mobility', c: 'var(--c-mob)', e: 'M12 4a1.5 1.5 0 100 .1M12 8v6M5 9l7-1 7 1M12 14l-5 6M12 14l5 6' }, hiit: { l: 'Intervals', c: 'var(--c-hiit)', e: I.bolt }, other: { l: 'Other', c: 'var(--c-other)', e: I.star }, race: { l: 'Race', c: 'var(--c-run)', e: 'M6 21V4h12l-3 4 3 4H6' } };
export const SportIcon = ({ s, size = 22 }: { s: Sport; size?: number }) => <span class="si" style={{ '--sc': SPORT[s].c } as any}><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={SPORT[s].e} /></svg></span>;
export const mmss = (s: number) => { const x = Math.max(0, Math.ceil(s)); return x >= 3600 ? `${Math.floor(x / 3600)}:${String(Math.floor((x % 3600) / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` : `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
export const dur = (m: number) => (m < 90 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`);
export const EFFORT = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' } as const;
