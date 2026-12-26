import type { ExerciseSpec, Focus, ISODate, Intensity, Session, Sport, State } from './types';
import { MOVE, MOVES } from '../data/moves';
import { G } from '../data/gym';
import { visible, showAnswer, SECTION } from '../data/questions';
import { GEARS } from '../data/gear';
import { TEMPLATE } from '../data/templates';
import { addDays, monday, nice, today, validDate, diffDays, toMin, toTime } from './dates';
import { buildSchedule, checkRules, weekBudget, dayCtx } from './planner';
import { profile } from './profile';
import { withLoad } from './load';
import { envOf, allowed, unlocked } from './workout';
import { getEx, exName } from './exdb';
import { proven, streak } from './stats';

export interface ShareOpts { body: boolean; health: boolean; words: boolean; shifts: boolean }
export function summaryForClaude(st: State, o: ShareOpts): string {
  const p = profile(st.answers), now = today(), to = addDays(monday(now), 27); const L: string[] = []; const hide = new Set([...(o.body ? [] : ['age', 'height', 'weight']), ...(o.health ? [] : ['injuries', 'injuryNow', 'medical', 'cleared', 'sleep']), ...(o.words ? [] : ['whyText'])]);
  L.push('I use a training app called My Coach. Please review my plan and suggest a better next 2 to 4 weeks. Reply with a short explanation, then one JSON block in the exact format at the end so I can import it.', '', `Today: ${now}`, '', '## My answers');
  let sec = ''; for (const q of visible(st.answers)) { if (hide.has(q.id)) continue; const v = st.answers[q.id]; if (v === undefined || v === null || v === '') continue; if (q.sec !== sec) { sec = q.sec; L.push(`### ${SECTION[sec]}`); } L.push(`- ${q.title} ${showAnswer(q, v)}`); }
  L.push('', '## Active plans'); for (const x of st.plans) L.push(`- ${x.priority}. ${x.name} (${x.kind}), ${x.perWeek} sessions a week, goal: ${x.goal}${x.eventDate ? `, event on ${x.eventDate}` : ''}${x.paused ? ', paused' : ''}. ${TEMPLATE[x.templateId]?.tagline ?? ''}`);
  L.push('', '## Upcoming schedule'); for (const s of st.sessions.filter((x) => x.date >= now && x.date <= to && x.status === 'planned')) L.push(`- ${s.date}${s.start ? ' ' + s.start : ''}: ${s.title}, ${s.minutes} min, ${s.intensity}${s.locked ? ' (locked)' : ''}`);
  if (o.shifts) { L.push('', '## Days with limits'); for (let d = now; d <= to; d = addDays(d, 1)) { const c = dayCtx(st, p, d, now); if (c.easyOnly || c.noHard) L.push(`- ${d}: ${c.easyOnly ? 'easy only' : 'no hard session'}${c.why ? `, because ${c.why}` : ''}`); } }
  L.push('', '## Progress'); const s = streak(st); L.push(`- Streak: ${s.now} days (best ${s.best})`); for (const [k, v] of Object.entries(proven(st))) L.push(`- Best ${exName(k)}: ${v}${MOVE[k]?.unit === 'secs' ? ' s' : ''}`);
  L.push('- Last 14 days:'); for (const a of st.activities.filter((x) => diffDays(now, x.date) <= 14)) L.push(`  - ${a.date}: ${a.sport}, ${a.minutes} min, effort ${a.rpe}/10${a.km ? `, ${a.km} km` : ''}`);
  if (o.health && st.pains.length) L.push(`- Sore areas to avoid: ${st.pains.map((x) => x.area).join(', ')}`);
  const b = weekBudget(st, p, monday(now), now); const e = envOf(st); const ok = MOVES.filter((m) => !['warm'].includes(m.fam) && allowed(m, { ...e, small: false })).map((m) => m.id);
  L.push('', '## Rules the app will check', `- Weekly load (minutes × effort: easy 3, moderate 4.5, hard 6.5) must stay under ${b.total}`, '- No hard pulling on two days in a row, home and gym counted together', '- At most one hard session a day, at least one easy day a week', '- No heavy legs the day before a key run or ride', `- Home sessions use only bodyweight${p.home.bar ? ', a pull-up bar' : ''}${p.home.kit.map((k) => ', ' + GEARS[k].name.toLowerCase()).join('')}`, `- Exercise ids allowed at home: ${ok.join(', ')}`);
  if (st.plans.some((x) => x.kind === 'gym')) L.push(`- Exercise ids for gym: ${Object.values(G).map((x) => x.id).join(', ')}`);
  L.push('', '## Reply format', '```json', JSON.stringify({ mycoach: 1, note: 'one sentence on what changed', sessions: [{ date: addDays(now, 1), start: '06:30', sport: 'home', focus: 'core', title: 'Core and control', minutes: 15, intensity: 'moderate', why: 'one sentence', exercises: [{ id: ok.includes('hollow') ? 'hollow' : 'tuck_hollow', sets: 3, seconds: 20, rest: 45 }, { id: 'dead_bug', sets: 3, reps: 6, rest: 45 }] }, { date: addDays(now, 2), sport: 'run', focus: 'cardio', title: 'Easy run', minutes: 30, intensity: 'easy', why: 'one sentence' }] }, null, 1), '```', 'sport: home, gym, swim, bike, run, brick, mobility or hiit. focus: pull, push, core, legs, mobility, full, upper, lower or cardio. intensity: easy, moderate or hard. Exercises are optional.');
  return L.join('\n');
}
const SP: Sport[] = ['home', 'gym', 'swim', 'bike', 'run', 'brick', 'mobility', 'hiit']; const FO: Focus[] = ['pull', 'push', 'core', 'mobility', 'legs', 'full', 'upper', 'lower', 'cardio']; const INT: Intensity[] = ['easy', 'moderate', 'hard'];
const str = (x: any, n: number) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n) : '');
export interface ImportResult { note: string; accepted: Session[]; rejected: { what: string; why: string }[]; removed: Session[]; next: Session[] }
export function extractJson(text: string): any {
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]); const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a >= 0 && b > a) blocks.push(text.slice(a, b + 1));
  for (const x of blocks) { try { const j = JSON.parse(x.replace(/[\u201c\u201d]/g, '"').replace(/,\s*([}\]])/g, '$1')); if (j && typeof j === 'object' && Array.isArray(j.sessions)) return j; } catch { /* try the next block */ } }
  throw new Error('No plan found. Copy the whole reply, including the part between { and }.');
}
/** Checks every session on its own, then adds them one by one against the safety rules. */
export function checkImport(st: State, text: string): ImportResult {
  const j = extractJson(text); if (j.mycoach !== 1) throw new Error('This reply does not use the My Coach format. Ask Claude to use the reply format at the end of the copied text.'); if (j.sessions.length > 120) throw new Error('That plan is too long. Ask for 4 weeks at most.');
  const now = today(), max = addDays(now, 28), rejected: ImportResult['rejected'] = [], good: Session[] = []; const e = envOf(st); const p = profile(st.answers);
  for (const x of j.sessions) {
    const what = `${str(x?.title, 50) || 'Session'}${validDate(x?.date) ? ' on ' + nice(x.date) : ''}`; const no = (why: string) => rejected.push({ what, why });
    if (!x || typeof x !== 'object' || !validDate(x.date)) { no('The date is missing or wrong.'); continue; } if (x.date < now || x.date > max) { no('The date is outside the next 4 weeks.'); continue; }
    if (!SP.includes(x.sport)) { no('Unknown sport.'); continue; } if (!INT.includes(x.intensity)) { no('Effort must be easy, moderate or hard.'); continue; }
    const mins = Math.round(Number(x.minutes)); if (!(mins >= 5 && mins <= 360)) { no('The length is not realistic.'); continue; } if (x.sport === 'home' && mins > 30) { no('Home sessions stay at 30 minutes or less.'); continue; }
    const sport = x.sport as Sport; const focus: Focus = FO.includes(x.focus) ? x.focus : ['home', 'gym'].includes(sport) ? 'full' : sport === 'mobility' ? 'mobility' : 'cardio'; let bad = ''; const ex: ExerciseSpec[] = [];
    if (['home', 'mobility', 'hiit', 'gym'].includes(sport)) for (const y of Array.isArray(x.exercises) ? x.exercises.slice(0, 14) : []) {
      const id = str(y?.id, 80), m = MOVE[id]; if (sport !== 'gym' && !m) { bad = `“${id || 'unnamed'}” is not a home move in this app.`; break; } if (!m && !getEx(id) && !Object.values(G).some((g) => g.id === id)) { bad = `Unknown exercise “${id}”.`; break; }
      if (m) { if (!unlocked(m, e.best)) { bad = `${m.name} is not unlocked yet.`; break; } if (!allowed({ ...m, wide: false }, { ...e, quiet: false })) { bad = `${m.name} does not suit your equipment, dislikes or sore areas.`; break; } }
      const sets = Math.round(Number(y.sets)), reps = y.reps === undefined ? undefined : Math.round(Number(y.reps)), secs = y.seconds === undefined && y.secs === undefined ? undefined : Math.round(Number(y.seconds ?? y.secs)); if (!(sets >= 1 && sets <= 8) || (reps === undefined && secs === undefined) || (reps !== undefined && !(reps >= 1 && reps <= 40)) || (secs !== undefined && !(secs >= 5 && secs <= 180))) { bad = 'Sets, reps or seconds are out of a safe range.'; break; }
      const shown = st.best[id] ?? 0; const cap = m && shown > 0 ? Math.ceil(shown * 1.1) : m ? m.hi : 0; if (m && (reps ?? secs)! > Math.max(cap, m.lo)) { bad = `${m.name}: ${reps ?? secs} is a big jump from what you have shown.`; break; }
      const kg = y.kg === undefined ? undefined : Number(y.kg); const last = st.rx[id]?.kg; if (kg !== undefined && (!(kg >= 0 && kg <= 400) || (last && kg > last * 1.1))) { bad = `${exName(id)}: the load jumps too much.`; break; }
      ex.push({ id, sets, reps, secs: reps === undefined ? secs : undefined, rest: Math.min(300, Math.max(0, Math.round(Number(y.rest)) || 60)), kg });
    }
    if (bad) { no(bad); continue; }
    const pullish = ex.some((y) => ['pull', 'chin'].includes(MOVE[y.id]?.fam ?? '')) || ['pull', 'full', 'upper'].includes(focus); const hardPull = ['home', 'gym'].includes(sport) && pullish && x.intensity !== 'easy' && (sport === 'gym' || focus === 'pull' || ex.some((y) => ['pull', 'chin'].includes(MOVE[y.id]?.fam ?? '')));
    const start = typeof x.start === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.start) ? x.start : null; const plan = st.plans.find((q) => q.kind === sport) ?? st.plans.find((q) => (q.kind === 'tri' && ['swim', 'bike', 'run', 'brick'].includes(sport)) || (q.kind === 'home' && sport === 'mobility')) ?? st.plans[0];
    good.push(withLoad({ id: sport === 'home' ? `home:${x.date}` : `claude:${x.date}:${good.length}`, date: x.date, start: start ? toTime(toMin(start)) : null, minutes: mins, sport, focus, variant: mins >= 60 && sport !== 'gym' ? 'long' : sport === 'gym' ? ({ upper: 'upperA', lower: 'lowerA', push: 'pushA', pull: 'pullA', legs: 'legsA' } as Record<string, string>)[focus] ?? 'fullA' : x.intensity === 'hard' ? 'intervals' : 'easy', title: str(x.title, 60) || 'Session', planId: plan?.id ?? 'claude', countsFor: plan ? [plan.id] : [], intensity: x.intensity as Intensity, key: ['run', 'bike', 'brick'].includes(sport) && x.intensity === 'hard', long: mins >= 60 && ['run', 'bike', 'brick'].includes(sport), load: 0, upper: 0, lower: 0, hardPull, heavyLegs: sport === 'gym' && ['lower', 'legs', 'full'].includes(focus), status: 'planned' as const, locked: false, moved: false, why: str(x.why, 200) || 'Suggested by Claude and checked by your coach.', tag: 'claude', exercises: ex.length ? ex : undefined, fromClaude: true }));
  }
  good.sort((a, b) => a.date.localeCompare(b.date)); if (!good.length) return { note: str(j.note, 300), accepted: [], rejected, removed: [], next: st.sessions };
  const from = good[0].date, to = good[good.length - 1].date; const replaceable = (s: Session) => s.date >= from && s.date <= to && s.status === 'planned' && !s.locked && !s.moved;
  let cur = st.sessions.filter((s) => !replaceable(s)); const accepted: Session[] = []; const base = new Set(checkRules(st, cur, monday(from), addDays(monday(to), 6), now));
  for (const s of good) {
    const c = dayCtx(st, p, s.date, now); if (cur.some((q) => q.id === s.id)) { rejected.push({ what: `${s.title} on ${nice(s.date)}`, why: 'A locked, moved or second home session is already there.' }); continue; }
    if (c.easyOnly && s.minutes > 60) { rejected.push({ what: `${s.title} on ${nice(s.date)}`, why: `Too long, because ${c.why}.` }); continue; }
    const nx = [...cur, s]; const issue = checkRules(st, nx, monday(from), addDays(monday(to), 6), now).filter((r) => !base.has(r)); if (issue.length) { rejected.push({ what: `${s.title} on ${nice(s.date)}`, why: issue[0].replace(/^[^:]+: /, '').replace(/^./, (ch) => ch.toUpperCase()) }); continue; }
    cur = nx; accepted.push(s);
  }
  const next = buildSchedule({ ...st, sessions: cur }, now, now).sessions;
  return { note: str(j.note, 300), accepted, rejected, removed: st.sessions.filter(replaceable), next };
}
