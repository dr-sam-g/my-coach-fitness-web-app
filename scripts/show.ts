import { freshState, propose } from '../src/core/engine';
import { setNow, zurichToMs, DAYS, dow } from '../src/core/dates';
import { checkRules } from '../src/core/planner';
import { withPrefill } from '../src/data/questions';
import { addDays } from '../src/core/dates';
setNow(zurichToMs('2027-01-04', '05:00'));
const cases: Record<string, any> = {
  home: {}, 
  big: { history: 'many', activity: '6', plans: ['home', 'tri', 'gym'], days: ['0','1','2','3','4','5','6'], workdayMax: '75', offMax: '240', 'tri.dist': 'olympic', 'tri.date': '2027-05-30', 'gym.days': '2', 'gym.exp': 'some', 'tri.hours': '7' },
  tooMuch: { history: 'some', activity: '1.5', plans: ['home', 'tri', 'gym'], workdayMax: '45', offMax: '120', 'tri.dist': 'half', 'gym.days': '4', 'gym.exp': 'some', 'tri.hours': '10', 'tri.date': '2027-03-01' },
  run: { plans: ['home', 'run', 'mobility'], history: 'one', activity: '3.5', workdayMax: '75' },
};
for (const [k, a] of Object.entries(cases)) {
  const st = freshState(); st.answers = withPrefill(a); const r = propose(st);
  console.log('\n==', k, r.plans.map((p) => p.name + ' ' + p.perWeek + 'x' + p.weeks + 'w').join(', '), r.weeksInfo.map((w) => w.budget + (w.deload ? 'd' : '')).join(' '));
  for (let i = 0; i < 14; i++) { const d = addDays('2027-01-04', i); console.log(DAYS[dow(d)], r.sessions.filter((s) => s.date === d).map((s) => `${s.start} ${s.title} ${s.minutes}' ${s.intensity}${s.countsFor.length > 1 ? '*' : ''}`).join(' | ')); }
  for (let w = 0; w < 4; w++) console.log('load', w, r.sessions.filter((s) => s.date >= addDays('2027-01-04', w * 7) && s.date < addDays('2027-01-04', w * 7 + 7)).reduce((x, s) => x + s.load, 0));
  console.log(r.conflicts, checkRules({ ...st, plans: r.plans, approvedAt: '2027-01-04' }, r.sessions, '2027-01-04', '2027-01-31', '2027-01-04'));
}
