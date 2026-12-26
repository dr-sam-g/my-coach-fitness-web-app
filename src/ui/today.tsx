import { levelAsk } from '../core/level';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CheckIn, Focus, Session, State } from '../core/types';
import { adapt, extra, replan } from '../core/engine';
import { buildWorkout, envOf } from '../core/workout';
import { shiftOn } from '../core/planner';
import { readiness } from '../core/load';
import { coachLine, streak } from '../core/stats';
import { profile } from '../core/profile';
import { QMAP } from '../data/questions';
import { addDays, dow, diffDays, monday, nice, nowMs, today, zurich, DAYS } from '../core/dates';
import { Btn, Card, Chip, EFFORT, Icon, Media, Note, Row, Seg, Sheet, SPORT, Toggle, dur } from './kit';
import { get, go, set, standalone, isIos, toast, useStore } from './store';
import { begin, getLive, putLive } from './live';
import { SessionRow, SessionSheet, undo, ItemList, amount } from './session';
import { ArrivedRow, LevelRow } from './level';
import { MOVE } from '../data/moves';
import { Night } from './garmin';
import { getLink } from './garmin-sync';
import { sleepGrade } from '../core/garmin';
import { Welcome } from './interview';

const HOMEY = ['home', 'mobility', 'hiit'];
export const pausedOn = (st: State, d: string) => st.pause.find((x) => d >= x.from && (!x.to || d <= x.to));
export const FOCI: [Focus, string][] = [['pull', 'Back and arms'], ['push', 'Chest and shoulders'], ['core', 'Core'], ['legs', 'Legs']];

export function Today() {
  const st = useStore(); const [open, setOpen] = useState<string | null>(null); const [sheet, setSheet] = useState<'adapt' | 'check' | 'list' | null>(null);
  if (!st.approved) return <Welcome />;
  const now = today(); const all = st.sessions.filter((s) => s.date === now && s.status !== 'skipped'); const hero = all.find((s) => s.status === 'planned' && HOMEY.includes(s.sport)) ?? all.find((s) => s.status === 'planned'); const rest = all.filter((s) => s !== hero); const did = st.activities.filter((a) => a.date === now); const pause = pausedOn(st, now); const sk = streak(st); const live = getLive(); const p = profile(st.answers); const shift = shiftOn(st, p, now);
  const w0 = monday(now); const review = st.lastReview && diffDays(now, st.lastReview) >= 28; const news = st.changes.filter((c) => nowMs() - Date.parse(c.at) < 36 * 36e5).slice(0, 3); const missed = st.sessions.some((s) => s.date === addDays(now, -1) && s.status === 'missed');
  const sub = shift ? `${shift.name} ${shift.start} to ${shift.end}` : p.work !== 'none' ? 'Day off' : 'Today'; const flame = <button type="button" class="streak" aria-label={`Streak: ${sk.now} days`} onClick={() => go('progress')}><Icon n="flame" fill />{sk.now}</button>;
  const stage = !!hero && !st.medicalHold && !pause; const days = <div class="days" aria-label="This week">{Array.from({ length: 7 }, (_, i) => { const d = addDays(w0, i); const got = st.activities.some((a) => a.date === d); return <button type="button" class={`${got ? 'got' : ''} ${d === now ? 'is' : ''}`} aria-label={`${nice(d)}${got ? ', trained' : ''}`} onClick={() => go(`calendar/${d}`)}><small>{DAYS[i]}</small>{got ? <Icon n="check" s={18} /> : <span class="dots">{st.sessions.filter((s) => s.date === d && s.status === 'planned').slice(0, 3).map((s) => <i style={{ '--sc': SPORT[s.sport].c } as any} />)}</span>}</button>; })}</div>;
  return <div class={`app ${stage ? 'staged' : ''}`}>{stage ? <Hero s={hero} st={st} top={<div class="pt"><div><h1>{nice(now)}</h1><p>{sub}</p></div>{flame}</div>} adapt={() => setSheet('adapt')} list={() => setSheet('list')} /> : <div class="pt"><div><h1>{nice(now)}</h1><p>{sub}</p></div>{flame}</div>}
    {days}
    {live && live.phase !== 'finish' && <Note icon="play" tone="warn"><b>{live.w.title} is still open.</b><div class="inl" style={{ marginTop: '8px' }}><Btn kind="main" onClick={() => go('play')}>Continue</Btn><Btn onClick={() => { putLive(null); toast('Workout discarded'); }}>Discard</Btn></div></Note>}
    {live?.phase === 'finish' && <Note icon="check" tone="ok"><b>Save your last workout.</b><div style={{ marginTop: '8px' }}><Btn kind="main" onClick={() => go('play')}>Finish it</Btn></div></Note>}
    {st.medicalHold ? <Note icon="pain" tone="bad"><b>Training is on hold.</b> You reported a warning sign on {nice(st.medicalHold)}. Please see a doctor first.<div style={{ marginTop: '10px' }}><Btn onClick={() => go('stop')}>What to do now</Btn></div></Note>
      : pause ? <Card><h2>{pause.why === 'ill' ? 'Get well first' : pause.why === 'injured' ? 'Time to heal' : 'Taking a break'}</h2><p>{coachLine(st, 'paused')}</p>{pause.to && <small>Paused until {nice(pause.to)}</small>}<Btn kind="main" wide onClick={() => { endPause(); }}>I am ready again</Btn></Card>
      : hero ? <><p class="say">{coachLine(st, missed ? 'missed' : hero.focus === 'mobility' ? 'rest' : 'start')}{whyLine(st, hero)}</p>{levelAsk(st) === 'new' && <LevelRow st={st} />}<Card class="list">{levelAsk(st) !== 'new' && <LevelRow st={st} />}<ArrivedRow st={st} /></Card></>
      : did.length ? <section class="hero done"><h2>Done for today</h2><p>{coachLine(st, 'done')}</p><small>{dur(did.reduce((x, a) => x + a.minutes, 0))} trained. {st.sessions.find((s) => s.date === addDays(now, 1) && s.status === 'planned') ? `Tomorrow: ${st.sessions.find((s) => s.date === addDays(now, 1) && s.status === 'planned')!.title.toLowerCase()}.` : 'Nothing planned tomorrow.'}</small></section>
      : <section class="hero"><h2>Rest day</h2><p>{coachLine(st, 'rest')}</p><Btn kind="go" big wide icon="play" onClick={() => begin(st, extra('home', 'mobility', 10, 'Easy mobility'))}>10 easy minutes</Btn></section>}
    {rest.length > 0 && <><div class="sec"><h2>{hero ? 'Also today' : 'Today'}</h2></div>{rest.map((s) => <SessionRow s={s} open={(x) => setOpen(x.id)} />)}</>}
    <Night />
    {!st.checkins[now] ? <Card class="list"><Row icon="heart" title="How are you today?" sub="Four taps. Your plan adjusts to it." onClick={() => setSheet('check')} /></Card> : <Card class="list"><Row icon="heart" title={`Readiness ${readiness(st.checkins[now])} of 100`} sub={readiness(st.checkins[now]) < 45 ? 'A low day. Keep it easy.' : readiness(st.checkins[now]) > 70 ? 'Good to go.' : 'Fine for normal training.'} onClick={() => setSheet('check')} /></Card>}
    {review && <Card><h2>Four weeks done</h2><p>A few short questions keep your plan honest.</p><Btn kind="main" wide onClick={() => go('review')}>Start the review</Btn></Card>}
    {news.length > 0 && <><div class="sec"><h2>What changed</h2>{st.undo.length > 0 && <button type="button" onClick={undo}>Undo</button>}</div><Card class="list">{news.map((c) => <Row title={c.text} sub={c.reason && !c.text.includes('because') ? `Because ${c.reason}.` : undefined} />)}</Card></>}
    <div class="sec"><h2>Quick actions</h2></div><Card class="list"><Row icon="plus" title="Log an activity" sub="Tennis, a run, anything" onClick={() => go('log')} /><Row icon="calendar" title="Enter shifts" sub="Your week adapts to work" onClick={() => go('calendar/shifts')} /><Row icon="heart" title="I am ill, hurt or away" sub="Pause without losing your streak" onClick={() => go('pause')} /></Card>
    {isIos() && !standalone() && <Note icon="share">Add this page to your home screen to use it offline and get reminders.</Note>}
    {open && <SessionSheet id={open} close={() => setOpen(null)} />}{sheet === 'adapt' && hero && <Adapt id={hero.id} close={() => setSheet(null)} />}{sheet === 'check' && <Check close={() => setSheet(null)} />}{sheet === 'list' && hero && <SessionSheet id={hero.id} close={() => setSheet(null)} />}
  </div>;
}
export const endPause = () => { const n = today(); set((s) => replan({ ...s, pause: s.pause.map((x) => (n >= x.from && (!x.to || n <= x.to) ? { ...x, to: addDays(n, -1) } : x)).filter((x) => !x.to || x.to >= x.from) }, 'you are back', 'End pause')); toast('Welcome back. The first days start gently.'); };
const whyLine = (st: State, s: Session) => { if (s.focus === 'mobility') return ''; const why = (Array.isArray(st.answers.why) ? st.answers.why : []).map((x: string) => QMAP.why.opts!.find((o) => o.v === x)?.l).filter(Boolean); const w = String(st.answers.whyText || why[dow(s.date) % Math.max(1, why.length)] || ''); return w ? ` Remember why: ${w.charAt(0).toLowerCase() + w.slice(1)}${/[.!?]$/.test(w) ? '' : '.'}` : ''; };
/** Colour family of a session. Same colour on Today, in quick workouts and in the player. */
export const tone = (sport: string, focus: string) => (sport === 'hiit' ? 'cardio' : ['home', 'gym', 'mobility'].includes(sport) ? focus : 'sport');
function Hero({ s, st, top, adapt: ad, list }: { s: Session; st: State; top: any; adapt: () => void; list: () => void }) {
  const w = useMemo(() => buildWorkout(st, s), [s, st.rx, st.settings.quiet, st.pains, st.answers, st.best, st.tests]); const homey = s.sport === 'home' || s.sport === 'mobility'; const ref = useRef<HTMLElement>(null); const t = tone(s.sport, w.focus ?? s.focus);
  useEffect(() => { const c = getComputedStyle(ref.current!).backgroundColor; const m = [...document.querySelectorAll('meta[name=theme-color]')]; const old = m.map((x) => x.getAttribute('content')); m.forEach((x) => x.setAttribute('content', c)); document.body.style.setProperty('--strip', c); return () => { m.forEach((x, i) => x.setAttribute('content', old[i]!)); document.body.style.removeProperty('--strip'); }; }, [t, st.settings.theme]);
  const main = w.items.filter((i) => i.part === 'main'); const l = main.length ? main : w.items; const lead = l.find((i) => MOVE[i.id]?.anim) ?? l.find((i) => MOVE[i.id]); const n = l.length > 5 ? 4 : 5;
  return <section class="hero stage" data-focus={t} ref={ref}>{top}
    <div class="lead"><div><h2>{w.title}</h2><p>{[s.start ? `At ${s.start}` : 'Any time', EFFORT[s.intensity].toLowerCase()].join(', ')}</p></div>{lead && <span class="fig-w"><Media id={lead.id} /></span>}</div>
    <button type="button" class="menu" aria-label="Details. See every exercise and how to do it" onClick={list}>{l.slice(0, n).map((i) => <span class="mi"><b>{amount(i)}</b><span>{i.name}{i.kg || i.side ? <small>{[i.kg && ` ${i.kg} kg`, i.side && ' each side'].filter(Boolean).join(',')}</small> : null}</span></span>)}{l.length > n && <span class="mi more"><span>and {l.length - n} more</span></span>}</button>
    {homey && <Seg label="Length" v={s.minutes} opts={[[10, '10 min'], [15, '15 min'], [20, '20 min']]} on={(m) => set((x) => adapt(x, s.id, { minutes: m }))} />}
    <div class="acts"><Btn kind="go" big icon="play" onClick={() => begin(get(), s)}>Start{homey ? '' : ` ${dur(s.minutes)}`}</Btn><Btn big class="on" icon="edit" onClick={ad}>Adapt</Btn></div>
  </section>;
}
function Adapt({ id, close }: { id: string; close: () => void }) {
  const st = useStore(); const s = st.sessions.find((x) => x.id === id)!; const m = s.mods ?? {}; const e = envOf(st, m); const p = profile(st.answers); const w = useMemo(() => buildWorkout(st, s), [s]); const mod = (x: Session['mods']) => set((y) => adapt(y, id, { mods: x })); const homey = ['home', 'mobility', 'hiit'].includes(s.sport);
  return <Sheet title="Adapt today" close={close} foot={<Btn kind="go" big icon="play" onClick={() => { close(); begin(get(), get().sessions.find((x) => x.id === id)!); }}>Start</Btn>}>
    <Card class="list"><Toggle title="Less time" sub={homey ? '10 minutes, warm-up included' : 'A quarter shorter'} on={homey ? s.minutes === 10 : !!m.short} set={(v) => set((y) => adapt(y, id, { minutes: homey ? (v ? 10 : p.home.len) : v ? Math.round((s.minutes * 0.75) / 5) * 5 : Math.round(s.minutes / 0.75 / 5) * 5, mods: { short: v } }))} />
      <Toggle title="Tired" sub="Easier versions, longer rest" on={!!m.tired} set={(v) => mod({ tired: v })} />
      {s.sport === 'home' && p.home.bar && <Toggle title="No pull-up bar" sub="Travelling, or the bar is taken" on={!!m.noBar} set={(v) => mod({ noBar: v })} />}
      {homey && <><Toggle title="Small space" sub="Everything on one mat" on={e.small} set={(v) => mod({ small: v })} /><Toggle title="Quiet" sub="No jumping, no thuds" on={e.quiet} set={(v) => mod({ quiet: v })} /></>}{s.sport === 'home' && p.home.kit.length > 0 && <Toggle title="Bodyweight only" sub="Leave the extra equipment out" on={!!m.noKit} set={(v) => mod({ noKit: v })} />}</Card>
    {s.sport === 'home' && <div><h3 style={{ marginBottom: '8px' }}>Anything sore?</h3><div class="chips">{FOCI.map(([f, l]) => <Chip on={m.sore?.includes(f)} onClick={() => mod({ sore: m.sore?.includes(f) ? m.sore.filter((x) => x !== f) : [...(m.sore ?? []), f] })}>{l}</Chip>)}</div></div>}
    {w.notes.map((n) => <Note>{n}</Note>)}<div class="sec"><h2>{w.title}</h2><small>{Math.round(w.seconds / 60)} min</small></div><ItemList w={w} />
    <Btn kind="bad" icon="pain" onClick={() => { close(); go('pain'); }}>Something hurts</Btn></Sheet>;
}
const Q5: [keyof Omit<CheckIn, 'soreAreas'>, string, string, string][] = [['sleep', 'Sleep', 'Terrible', 'Great'], ['energy', 'Energy', 'Empty', 'Full'], ['soreness', 'Soreness', 'None', 'A lot'], ['stress', 'Stress', 'None', 'A lot']];
function Check({ close }: { close: () => void }) {
  const st = useStore(); const now = today(); const slept = st.checkins[now] ? null : sleepGrade(getLink()?.well.find((w) => w.date === now)); const [c, setC] = useState<Partial<CheckIn>>(st.checkins[now] ?? { soreAreas: [], ...(slept ? { sleep: slept } : {}) }); const ok = Q5.every(([k]) => c[k]);
  const save = () => {
    const before = get().sessions; set((s) => { let n = replan({ ...s, checkins: { ...s.checkins, [now]: c as CheckIn } }, readiness(c as CheckIn) < 45 ? 'your check-in says you need an easier day' : 'of your check-in', 'Check-in'); const h = n.sessions.find((x) => x.date === now && x.sport === 'home' && x.status === 'planned'); if (h && (c.soreAreas?.length || h.mods?.sore?.length)) n = adapt(n, h.id, { mods: { sore: c.soreAreas } }); return n; });
    close(); const r = readiness(c as CheckIn); toast(get().sessions !== before && r < 45 ? 'Thanks. Today is easier now.' : r >= 45 ? 'Thanks. Your plan fits how you feel.' : 'Thanks. Take it easy today.');
  };
  return <Sheet title="How are you today?" close={close} foot={<Btn kind="main" big disabled={!ok} onClick={save}>Save</Btn>}>{Q5.map(([k, l, a, b]) => <Card><h3>{l}</h3><div><div class="faces" role="radiogroup" aria-label={l}>{[1, 2, 3, 4, 5].map((n) => <button type="button" role="radio" aria-checked={c[k] === n} aria-label={`${l} ${n} of 5`} class={c[k] === n ? 'on' : ''} onClick={() => setC({ ...c, [k]: n })}>{n}</button>)}</div><div class="ends"><small>{a}</small><small>{b}</small></div>{k === 'sleep' && slept ? <small>Filled in from your watch. Change it if it felt different.</small> : null}</div></Card>)}
    {(c.soreness ?? 0) >= 3 && <Card><h3>Where?</h3><div class="chips">{FOCI.map(([f, l]) => <Chip on={c.soreAreas?.includes(f)} onClick={() => setC({ ...c, soreAreas: c.soreAreas?.includes(f) ? c.soreAreas.filter((x) => x !== f) : [...(c.soreAreas ?? []), f] })}>{l}</Chip>)}</div></Card>}</Sheet>;
}
