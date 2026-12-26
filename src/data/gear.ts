export type Kit = 'db' | 'kb' | 'band' | 'dip' | 'rings' | 'vest' | 'wheel';
export const GEAR: { id: Kit; name: string; adds: string; min: number; max: number; step: number }[] = [
  { id: 'db', name: 'Dumbbells', adds: 'Presses, rows, squats, curls', min: 2, max: 20, step: 2 },
  { id: 'kb', name: 'Kettlebell', adds: 'Swings, presses, rows, squats', min: 8, max: 16, step: 4 },
  { id: 'band', name: 'Resistance bands', adds: 'Assisted pull-ups, pull-aparts', min: 0, max: 0, step: 0 },
  { id: 'dip', name: 'Dip bars', adds: 'Dips', min: 0, max: 0, step: 0 },
  { id: 'rings', name: 'Gymnastic rings', adds: 'Ring rows and ring dips', min: 0, max: 0, step: 0 },
  { id: 'vest', name: 'Weight vest or belt', adds: 'Weighted pull-ups and push-ups', min: 2.5, max: 10, step: 2.5 },
  { id: 'wheel', name: 'Ab wheel', adds: 'Roll-outs', min: 0, max: 0, step: 0 },
];
export const GEARS = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<Kit, (typeof GEAR)[number]>;
