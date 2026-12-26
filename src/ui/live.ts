import type { Focus, Mods, Session, SetLog, State } from '../core/types';
import { buildWorkout, toSteps, type Step, type Workout } from '../core/workout';
import { nowMs } from '../core/dates';
import { go, toast } from './store';
import { unlock } from './audio';

/** The running workout. Mirrored to localStorage on every change, so a closed app can pick it up again. */
export interface Live {
  w: Workout; steps: Step[]; i: number; phase: 'check' | 'run' | 'finish'; began: number; stepAt: number; pausedAt: number | null; idle: number;
  sessionId?: string; countsFor: string[]; hardPull: boolean; focus: Focus; mods?: Mods; logs: Record<number, SetLog[]>; /** sets done before a swap */ old: { id: string; sets: SetLog[] }[]; pain: string[]; seen: number; adj: Record<number, { reps?: number; kg?: number }>; ended?: number;
}
const KEY = 'my-coach-live'; let live: Live | null = null; let read = false;
export const getLive = (): Live | null => { if (!read) { read = true; try { const j = JSON.parse(localStorage.getItem(KEY) ?? 'null'); live = j && j.w && Array.isArray(j.steps) && nowMs() - j.seen < 12 * 36e5 ? j : null; } catch { live = null; } } return live; };
export const putLive = (l: Live | null) => { live = l; read = true; try { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* still runs, only crash recovery is lost */ } };
export function begin(st: State, s: Session) { beginWorkout(st, buildWorkout(st, s), s); }
export function beginWorkout(st: State, w: Workout, s?: Session) {
  if (st.medicalHold) { go('stop'); return; } const old = getLive(); if (old && old.phase !== 'finish' && Object.keys(old.logs).length) { toast('A workout is still open. Finish or end it first.'); go('play'); return; }
  unlock(); const n = nowMs(); const real = s && st.sessions.some((x) => x.id === s.id);
  putLive({ w, steps: toSteps(w), i: 0, phase: w.barCheck ? 'check' : 'run', began: n, stepAt: n, pausedAt: null, idle: 0, sessionId: real ? s!.id : undefined, countsFor: s?.countsFor.length ? s.countsFor : st.plans.filter((p) => p.kind === w.sport).map((p) => p.id), hardPull: s?.hardPull ?? false, focus: w.focus, mods: s?.mods, logs: {}, old: [], pain: [], seen: n, adj: {} });
  go('play');
}
