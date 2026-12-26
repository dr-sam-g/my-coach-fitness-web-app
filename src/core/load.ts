import type { CheckIn, Focus, Intensity, Session, Sport } from './types';
/** Load = minutes × effort (0–10). One number for every sport. */
export const RPE: Record<Intensity, number> = { easy: 3, moderate: 4.5, hard: 6.5 };
/** Share of the load that falls on upper and lower body. */
export function split(sport: Sport, focus: Focus): [number, number] {
  switch (sport) {
    case 'swim': return [0.7, 0.15];
    case 'bike': return [0.05, 0.6];
    case 'run': return [0.05, 0.8];
    case 'brick': return [0.05, 0.7];
    case 'race': return [0.25, 0.7];
    case 'hiit': return [0.4, 0.6];
    case 'mobility': return [0.1, 0.1];
    case 'other': return [0.4, 0.6];
    default:
      return ({ pull: [1, 0], push: [1, 0], upper: [1, 0], core: [0.4, 0.2], legs: [0, 1], lower: [0, 1], full: [0.6, 0.5], mobility: [0.1, 0.1], cardio: [0.2, 0.7] } as Record<Focus, [number, number]>)[focus];
  }
}
export function withLoad<T extends Pick<Session, 'minutes' | 'intensity' | 'sport' | 'focus'>>(s: T): T & { load: number; upper: number; lower: number } {
  const load = Math.round(s.minutes * RPE[s.intensity]); const [u, l] = split(s.sport, s.focus);
  return { ...s, load, upper: Math.round(load * u), lower: Math.round(load * l) };
}
/** 0–100. Sleep counts most. All inputs 1–5; soreness and stress: 5 = a lot. */
export function readiness(c: CheckIn): number {
  return Math.round(((c.sleep - 1) * 0.35 + (c.energy - 1) * 0.25 + (5 - c.soreness) * 0.25 + (5 - c.stress) * 0.15) * 25);
}
