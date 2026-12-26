import type { ActivePlan, Answers, Session, State } from './types';
import { propose, replan, seedFromTest, plansAfterEdit } from './engine';
import { diffSchedules, weekBudget } from './planner';
import { profile, phaseOf } from './profile';
import { TEMPLATE } from '../data/templates';
import { addDays, monday, nice, today, toTime } from './dates';

/** Answers that also live in settings stay in step. */
export function withAnswers(st: State, answers: Answers): State {
  const s = { ...st.settings }; if (answers.overtime !== st.answers.overtime && answers.overtime !== undefined) s.overtime = Number(answers.overtime);
  if (answers['home.quiet'] !== st.answers['home.quiet']) s.quiet = answers['home.quiet'] !== 'no'; return { ...st, answers, settings: s };
}
const prune = (l: Session[], plans: ActivePlan[]) => l.filter((s) => s.status !== 'planned' || s.date < today() || s.customId || s.fromClaude || plans.some((p) => p.id === s.planId));
/** What the calendar would look like. Changes nothing. */
export function previewPlans(st: State, answers: Answers, plans?: ActivePlan[]) {
  const t0 = withAnswers(st, answers); const ps = plans ?? plansAfterEdit(st, answers); const t = { ...seedFromTest(t0), sessions: prune(st.sessions, ps) }; const r = propose(t, ps); const now = today(), to = addDays(monday(now), 13);
  const count = (l: Session[], id: string) => l.filter((s) => s.status === 'planned' && s.date > now && s.date <= addDays(now, 14) && s.countsFor.includes(id)).length;
  const list = [...ps.map((p) => { const o = st.plans.find((x) => x.kind === p.kind); return { plan: p, was: o, state: !o ? 'new' : o.templateId !== p.templateId ? 'changed' : 'same', before: o ? count(st.sessions, o.id) : 0, after: count(r.sessions, p.id) }; }), ...st.plans.filter((o) => !ps.some((p) => p.kind === o.kind)).map((o) => ({ plan: o, was: o, state: 'removed', before: count(st.sessions, o.id), after: 0 }))];
  return { plans: ps, sessions: r.sessions, conflicts: r.conflicts, list, changes: diffSchedules(st.sessions, r.sessions, now, to, 'your answers changed') };
}
export function applyPlans(st: State, answers: Answers, plans: ActivePlan[], reason: string, label: string): State {
  const t = seedFromTest({ ...withAnswers(st, answers), plans, sessions: prune(st.sessions, plans) }); const r = replan(t, reason, label, st.sessions);
  if (r.undo.length === t.undo.length) return r; const u = r.undo.slice(); u[u.length - 1] = { ...u[u.length - 1], plans: st.plans, answers: st.answers }; return { ...r, undo: u };
}
/** The reason behind each main choice, in plain words. */
export function reasons(st: State, plans: ActivePlan[], sessions: Session[]): { what: string; why: string }[] {
  const p = profile(st.answers), out: { what: string; why: string }[] = [], now = today(); const add = (what: string, why: string) => out.push({ what, why }); const has = (k: string) => plans.find((x) => x.kind === k);
  const home = has('home'); if (home) {
    const t = TEMPLATE[home.templateId]; const h = sessions.find((s) => s.sport === 'home' && s.start); const pre = h && p.prefer === 'before' && p.work !== 'none';
    add(`${t.name}, ${p.home.len} minutes, ${home.perWeek === 7 ? 'every day' : home.perWeek + ' days a week'}`, `${t.tagline}. ${p.test.pullups === 0 || p.test.pullups === undefined ? 'It starts below a full pull-up and builds from there.' : `It starts from your ${p.test.pullups} clean pull-up${p.test.pullups === 1 ? '' : 's'}.`}`.replace(/ It starts below a full pull-up and builds from there\./, (m) => (p.home.bar ? m : '')));
    if (pre) add(`Home sessions before work`, `You prefer mornings, so a normal work day starts with training at about ${h!.start}.`);
    add(p.home.bar ? 'Pull, push, core and mobility take turns' : 'Floor pulling instead of hanging', p.home.bar ? 'Hard pulling never lands on two days in a row, which protects elbows and shoulders.' : 'You have no bar, so your back works with floor moves. No other equipment is ever used at home.');
    if (plans.some((x) => ['tri', 'run', 'gym', 'mixed'].includes(x.kind))) add('Very little leg work at home', 'Your other plans already train your legs.');
  }
  const tri = has('tri'); if (tri) { const t = TEMPLATE[tri.templateId]; add(`${t.name}: ${tri.perWeek} sessions a week at most`, `${{ sprint: 'A sprint', olympic: 'An Olympic', half: 'A half', full: 'A full' }[p.tri.dist]} distance fits ${p.tri.hours} hours a week.${tri.eventDate ? ` ${tri.weeks} weeks to go, starting with “${phaseOf(tri, now).name}” and an easier taper before ${nice(tri.eventDate)}.` : ' Add a race date to get a taper.'}`); if (p.tri.bike === 'new') add('Cycling starts with skills', p.tri.kit === 'none' ? 'You have no bike yet, so running fills in until you do.' : p.tri.kit === 'indoor' || !p.tri.traffic ? 'Balance, braking and gears come first, away from traffic or indoors.' : 'Balance, braking and gears come before distance.'); if (p.tri.pool === 0) add('No swims for now', 'You have no pool. Change that answer once you find one, because the race needs it.'); }
  const gym = has('gym'); if (gym) add(gym.perWeek ? `${TEMPLATE[gym.templateId].name}: ${gym.perWeek} gym day${gym.perWeek > 1 ? 's' : ''}` : 'Gym plan on hold', gym.perWeek ? `${p.gym.exp === 'new' ? 'You are new to weights, so each visit covers the whole body with loads you can control.' : 'The split matches your days and experience, and load goes up only after clean reps.'}${home ? ' Pulling at the gym counts with pulling at home.' : ''}` : 'You have no gym yet. Your other plans cover the time.');
  const run = has('run'); if (run) add(`${TEMPLATE[run.templateId].name}: ${run.perWeek} runs a week`, p.run.lvl === 'new' ? 'It begins with walk breaks so your tendons can catch up.' : 'Most runs are easy, with one quicker day and one longer day.');
  const hi = has('hiit'); if (hi) add(`${TEMPLATE[hi.templateId].name}: ${hi.perWeek} a week`, p.hiit.low ? 'No jumping, as you asked.' : 'Kept away from other hard days so you recover.'); const mo = has('mobility'); if (mo) add(`${TEMPLATE[mo.templateId].name}`, 'Easy sessions on your recovery days, so they add very little load.'); const mx = has('mixed'); if (mx) add(TEMPLATE[mx.templateId].name, 'A bit of strength, running and intervals without a single focus.');
  const b = weekBudget({ ...st, plans }, p, addDays(monday(now), 7), now); add('Your starting load', `You do ${p.hours < 1 ? 'very little' : `about ${p.hours} hours`} of exercise a week now, so week one stays close to that. It grows about 7% a week, with an easier week every fourth.`); void b;
  if (p.easyOnly) add('Only easy sessions for now', 'You mentioned a medical issue that a doctor has not cleared yet. Get checked, then change that answer.');
  if (p.painNow.length) add(`Nothing that loads your ${p.painNow.join(' or ')}`, 'You said it hurts at the moment. Those moves return when you tell your coach it is better.'); else if (p.mild.length) add(`Gentler options for your ${p.mild.join(' and ')}`, 'You said it is sometimes sore, so the toughest versions stay locked.');
  if (p.work === 'shifts') add('Your roster shapes the week', `Add your shifts after this. Your coach assumes they end ${st.settings.overtime || p.overtime / 60} hours late and gives you only easy work or rest after nights.`); else if (p.work !== 'none') add(`Work is planned to end at ${toTime((+p.workEnd.slice(0, 2)) * 60 + +p.workEnd.slice(3) + p.overtime)}`, p.overtime ? `That is your ${p.workEnd} finish plus the usual overtime.` : 'You said you finish on time.');
  if (plans.length > 1) add(`${plans[0].name} comes first`, 'When a week gets full, the lowest plan in your order gives way.');
  return out;
}
