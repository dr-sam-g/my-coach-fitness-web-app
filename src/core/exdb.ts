import { MOVE } from '../data/moves';
export interface Ex { id: string; n: string; l: string; c: string; q: string; f: string; m: string; p: string[]; s: string[]; i: string[]; k: number }
let db: Ex[] = []; let map = new Map<string, Ex>();
let loading: Promise<Ex[]> | null = null;
/** The big list is loaded on demand and cached for offline use. */
export function loadDb(): Promise<Ex[]> { return (loading ??= import('../data/exercises.json').then((m) => { setDb(m.default as Ex[]); return db; })); }
export const setDb = (l: Ex[]) => { db = l; map = new Map(l.map((x) => [x.id, x])); };
export const getEx = (id: string) => map.get(id);
export const allEx = () => db;
export const exName = (id: string) => MOVE[id]?.name ?? map.get(id)?.n ?? id.replace(/_/g, ' ');
const LV = ['beginner', 'intermediate', 'expert'];
/** Easier and harder choices for library exercises: same main muscle, next level. */
export function neighbours(e: Ex) {
  const near = (dir: -1 | 1) => { const at = LV.indexOf(e.l); const pool = db.filter((x) => x.id !== e.id && x.p[0] === e.p[0] && x.c === e.c && (dir < 0 ? LV.indexOf(x.l) < at : LV.indexOf(x.l) > at)); const same = pool.filter((x) => x.q === e.q && x.f === e.f); return (same.length ? same : pool.filter((x) => x.f === e.f).length ? pool.filter((x) => x.f === e.f) : pool)[0]; };
  return { easier: near(-1), harder: near(1) };
}
export function genericTips(e: Ex): { cues: string[]; oops: string[] } {
  if (e.c === 'stretching') return { cues: ['Ease into the stretch as you breathe out', 'Hold 20 to 40 seconds', 'Stay below any sharp feeling'], oops: ['Bouncing', 'Holding your breath'] };
  if (e.c === 'plyometrics' || e.c === 'cardio') return { cues: ['Warm up fully first', 'Land softly with bent knees', 'Stop when speed or form drops'], oops: ['Stiff landings', 'Too many reps when tired'] };
  if (e.f === 'pull') return { cues: ['Start by setting your shoulder blades', 'Lead with the elbows', 'Lower for two to three seconds'], oops: ['Swinging to move the load', 'Cutting the bottom of the rep short'] };
  if (e.f === 'push') return { cues: ['Brace your middle before each rep', 'Move through a full, comfortable range', 'Breathe out as you push'], oops: ['Going too heavy to control the lowering', 'Locking joints hard'] };
  return { cues: ['Brace your middle', 'Hold steady and breathe', 'Stop when your position slips'], oops: ['Holding your breath', 'Holding longer than form allows'] };
}
