import type { ExerciseLog, State, Rx } from './types';
import { goalAt, goalReach, homeLoad, myGoals } from './level';
import { profile } from './profile';
import { MOVE, LADDERS } from '../data/moves';
import { G } from '../data/gym';
import { envOf, allowed, open, ready } from './workout';
import { diffDays, today } from './dates';

const gymSlot = (id: string) => Object.values(G).find((s) => s.id === id || (s.alt as string[]).includes(id));
/** Updates targets after a workout. Never more than one small step per exercise every two days. */
export function learn(st: State, logs: ExerciseLog[], deload = false): { state: State; notes: string[]; pbs: { id: string; value: number }[] } {
  const rxs = { ...st.rx }, best = { ...st.best }, skill = { ...st.skill }; const notes: string[] = [], pbs: { id: string; value: number }[] = []; const now = today();
  // the workout being learned from counts too, whether or not it is already saved
  const rest = st.activities.filter((a) => a.exercises !== logs), with1 = [...rest, { date: now, exercises: logs } as State['activities'][number]];
  for (const l of logs) {
    const m = MOVE[l.id]; const own = m?.load ? homeLoad(st, m, profile(st.answers).home.kit) : null; const slot = m ? (own ? { id: m.id, name: m.name, lo: m.lo, hi: m.hi, step: own.step } : undefined) : gymSlot(l.id); if (l.pain || !l.sets.length || (!m && !slot)) continue; if (m && ['mob', 'warm', 'cardio'].includes(m.fam)) continue;
    const unit = m?.unit ?? 'reps'; const val = (s: any) => Number(unit === 'reps' ? s.reps : s.secs) || 0; const vals = l.sets.map(val); const goal = Math.max(0, ...l.sets.map((s) => s.target ?? 0)) || Math.max(...vals); const top = Math.max(...vals);
    const old = best[l.id] ?? 0; const key = slot ? Math.max(...l.sets.map((s) => (s.kg ?? 0) * (1 + (s.reps ?? 0) / 30))) : top;
    if (l.form === 'clean' && key > old && key > 0) { best[l.id] = slot ? Math.round(key * 10) / 10 : key; if (old > 0) pbs.push({ id: l.id, value: best[l.id] }); }
    const r: Rx = rxs[l.id] ? { ...rxs[l.id] } : { good: 0, bad: 0 }; const name = m?.name ?? slot!.name;
    const lo = m?.lo ?? slot!.lo, hi = m ? Math.max(m.hi, goalReach(st, l.id)) : slot!.hi + 2; const field = unit === 'reps' ? 'reps' : 'secs'; if (r[field] === undefined) r[field] = Math.max(1, Math.round(goal));
    if (slot) { const kg = Math.max(0, ...l.sets.map((s) => s.kg ?? 0)); if (kg > 0) r.kg = r.kg ? Math.min(kg, r.kg + slot.step * 2) : kg; }
    const met = vals.every((v) => v >= goal), poor = l.form === 'shaky' || vals.some((v) => v < goal * 0.8);
    if (deload) { rxs[l.id] = r; continue; }
    if (met && !poor && l.effort !== 'hard') {
      r.good++; r.bad = 0; const rested = !r.lastUp || diffDays(now, r.lastUp) >= 2;
      if ((r.good >= 2 || l.effort === 'easy') && rested) {
        const cur = r[field]!; const step = unit === 'reps' ? 1 : cur >= 40 ? 5 : cur >= 20 ? 5 : 3;
        if (own && r.kg && cur >= hi && r.kg + own.step > own.max) { if (cur < hi * 1.5) { r[field] = cur + 1; r.good = 0; r.lastUp = now; notes.push(`${name}: your heaviest weight, so ${cur + 1} reps next time.`); } }
        else if (slot && r.kg && cur >= hi) { const up = own ? own.step : Math.min(slot.step, Math.max(slot.step / 2, r.kg * 0.05)); r.kg = Math.round((r.kg + up) * 100) / 100; r.reps = lo; r.good = 0; r.lastUp = now; notes.push(`${name}: next time ${r.kg} kg for ${lo} reps.`); }
        else if (cur + step <= hi) { r[field] = cur + step; r.good = 0; r.lastUp = now; notes.push(`${name}: next target is ${r[field]}${unit === 'secs' ? ' seconds' : ' reps'}.`); }
        else if (m) {
          const lad = Object.entries(LADDERS).find(([, v]) => v.steps.includes(l.id) && (LADDERS[m.fam] ? v === LADDERS[m.fam] : true)); const at = lad ? lad[1].steps.indexOf(l.id) : -1; const nx = lad?.[1].steps[at + 1];
          if (nx) { const e = envOf({ ...st, best, activities: with1 }); if (open(MOVE[nx], e)) { if (allowed(MOVE[nx], e)) { skill[lad![0]] = at + 1; r.good = 0; r.lastUp = now; notes.push(`New level: ${MOVE[nx].name}. You earned it with ${name.toLowerCase()}.`); } } else { const miss = Object.entries(MOVE[nx].needs!).filter(([k, v]) => !ready(MOVE[nx], e, k, v)).map(([k, v]) => `${MOVE[k].name.toLowerCase()} × ${v}`); notes.push(`${MOVE[nx].name} unlocks after ${miss.join(' and ')}.`); } }
        }
      }
    } else if (poor) {
      r.bad++; r.good = 0;
      if (r.bad >= 2) { r.bad = 0; const cur = r[field]!; if (slot && r.kg) { r.kg = own ? Math.max(own.step, r.kg - own.step) : Math.round((r.kg * 0.93) / 0.5) * 0.5; notes.push(`${name}: dropping to ${r.kg} kg to rebuild clean reps.`); } else if (cur > lo) { r[field] = Math.max(lo, unit === 'reps' ? cur - 1 : cur - 5); notes.push(`${name}: a little less next time, so every rep stays clean.`); } else if (m) { const fam = Object.keys(LADDERS).find((f) => LADDERS[f].steps.includes(l.id)); const at = fam ? LADDERS[fam].steps.indexOf(l.id) : 0; if (fam && at > 0) { skill[fam] = at - 1; notes.push(`Back to ${MOVE[LADDERS[fam].steps[at - 1]].name.toLowerCase()} for a while. That is how it gets solid.`); } } }
    } else r.good = Math.max(0, r.good); // completed but hard: hold steady
    rxs[l.id] = r;
  }
  const was = envOf({ ...st, activities: rest }), is = envOf({ ...st, best, activities: with1 });
  for (const g of myGoals(st)) { const a = goalAt(g, was), b = goalAt(g, is); if (b.done && !a.done) notes.unshift(`Goal reached: ${g.name}. That is a big one.`); else if (b.at > a.at) notes.unshift(`${g.name}: step ${a.at + 1} done. Next is ${MOVE[b.steps[b.at].id].name.toLowerCase()}.`); }
  return { state: { ...st, rx: rxs, best, skill }, notes, pbs };
}
/** Pain: stop the move, remember the area, and leave both out until the user clears it. */
export function reportPain(st: State, area: import('./types').Area, moveId: string): State {
  const ex = st.pains.find((p) => p.area === area); const pains = ex ? st.pains.map((p) => (p === ex ? { ...p, moves: [...new Set([...p.moves, moveId])] } : p)) : [...st.pains, { area, since: today(), moves: MOVE[moveId] ? [moveId] : [] }];
  return { ...st, pains };
}
