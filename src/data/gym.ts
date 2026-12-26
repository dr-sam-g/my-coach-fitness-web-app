import type { Focus } from '../core/types';
export interface GymSlot { id: string; alt: string[]; name: string; lo: number; hi: number; sets: number; rest: number; step: number; lift?: 'bench' | 'squat' | 'deadlift' | 'press' | 'row'; frac?: number; big?: boolean; stress?: string[] }
const s = (id: string, name: string, sets: number, lo: number, hi: number, rest: number, step: number, x: Partial<GymSlot> = {}): GymSlot => ({ id, name, sets, lo, hi, rest, step, alt: [], ...x });
/** id = free-exercise-db id. alt[0] = machine option, alt[1] = dumbbell option. */
export const G = {
  squat: s('Barbell_Squat', 'Back squat', 3, 5, 8, 150, 2.5, { lift: 'squat', frac: 0.72, big: true, alt: ['Leg_Press', 'Dumbbell_Squat'], stress: ['knee', 'back'] }),
  legpress: s('Leg_Press', 'Leg press', 3, 8, 12, 120, 5, { big: true, alt: ['Leg_Press', 'Dumbbell_Lunges'], stress: ['knee'] }),
  deadlift: s('Barbell_Deadlift', 'Deadlift', 3, 4, 6, 180, 2.5, { lift: 'deadlift', frac: 0.75, big: true, alt: ['Leverage_Deadlift', 'Stiff-Legged_Dumbbell_Deadlift'], stress: ['back'] }),
  rdl: s('Romanian_Deadlift', 'Romanian deadlift', 3, 6, 10, 120, 2.5, { lift: 'deadlift', frac: 0.55, big: true, alt: ['Lying_Leg_Curls', 'Stiff-Legged_Dumbbell_Deadlift'], stress: ['back'] }),
  bench: s('Barbell_Bench_Press_-_Medium_Grip', 'Bench press', 3, 5, 8, 150, 2.5, { lift: 'bench', frac: 0.75, big: true, alt: ['Machine_Bench_Press', 'Dumbbell_Bench_Press'], stress: ['shoulder', 'elbow'] }),
  incline: s('Incline_Dumbbell_Press', 'Incline dumbbell press', 3, 8, 12, 90, 2, { alt: ['Smith_Machine_Incline_Bench_Press', 'Incline_Dumbbell_Press'], stress: ['shoulder'] }),
  press: s('Standing_Military_Press', 'Overhead press', 3, 5, 8, 120, 1.25, { lift: 'press', frac: 0.72, big: true, alt: ['Machine_Shoulder_Military_Press', 'Dumbbell_Shoulder_Press'], stress: ['shoulder', 'back'] }),
  row: s('Seated_Cable_Rows', 'Seated cable row', 3, 8, 12, 90, 2.5, { lift: 'row', frac: 0.7, alt: ['Seated_Cable_Rows', 'One-Arm_Dumbbell_Row'], stress: ['elbow'] }),
  bbrow: s('Bent_Over_Barbell_Row', 'Bent-over row', 3, 6, 10, 120, 2.5, { lift: 'row', frac: 0.75, big: true, alt: ['Leverage_Iso_Row', 'Bent_Over_Two-Dumbbell_Row'], stress: ['back', 'elbow'] }),
  pulldown: s('Wide-Grip_Lat_Pulldown', 'Lat pulldown', 3, 8, 12, 90, 2.5, { alt: ['Wide-Grip_Lat_Pulldown', 'One-Arm_Dumbbell_Row'], stress: ['shoulder', 'elbow'] }),
  lateral: s('Side_Lateral_Raise', 'Lateral raise', 2, 12, 16, 60, 1, { alt: ['Side_Lateral_Raise', 'Side_Lateral_Raise'], stress: ['shoulder'] }),
  face: s('Face_Pull', 'Face pull', 2, 12, 16, 60, 1.25, { alt: ['Face_Pull', 'Reverse_Flyes'] }),
  curl: s('Dumbbell_Bicep_Curl', 'Dumbbell curl', 2, 8, 12, 60, 1, { alt: ['Machine_Bicep_Curl', 'Dumbbell_Bicep_Curl'], stress: ['elbow'] }),
  tri: s('Triceps_Pushdown', 'Triceps pushdown', 2, 10, 14, 60, 1.25, { alt: ['Triceps_Pushdown', 'Seated_Triceps_Press'], stress: ['elbow'] }),
  legcurl: s('Lying_Leg_Curls', 'Leg curl', 3, 10, 14, 75, 2.5, { alt: ['Lying_Leg_Curls', 'Stiff-Legged_Dumbbell_Deadlift'], stress: ['knee'] }),
  lunge: s('Dumbbell_Lunges', 'Dumbbell lunge', 3, 8, 12, 90, 2, { alt: ['Leg_Press', 'Dumbbell_Lunges'], stress: ['knee', 'hip'] }),
  calf: s('Standing_Calf_Raises', 'Standing calf raise', 3, 10, 15, 60, 2.5, { alt: ['Standing_Calf_Raises', 'Standing_Dumbbell_Calf_Raise'], stress: ['ankle'] }),
  thrust: s('Barbell_Hip_Thrust', 'Hip thrust', 3, 8, 12, 90, 2.5, { alt: ['Leg_Press', 'Dumbbell_Squat'], stress: [] }),
} satisfies Record<string, GymSlot>;
export type GymDay = { key: string; title: string; focus: Focus; slots: (keyof typeof G)[]; upper: number; lower: number; pull: boolean; legs: boolean };
export const SPLITS: Record<'full' | 'upperlower' | 'ppl', GymDay[]> = {
  full: [
    { key: 'fullA', title: 'Full body A', focus: 'full', slots: ['squat', 'bench', 'row', 'legcurl', 'face'], upper: 0.6, lower: 0.5, pull: true, legs: true },
    { key: 'fullB', title: 'Full body B', focus: 'full', slots: ['rdl', 'press', 'pulldown', 'lunge', 'curl'], upper: 0.6, lower: 0.5, pull: true, legs: true },
    { key: 'fullC', title: 'Full body C', focus: 'full', slots: ['legpress', 'incline', 'row', 'thrust', 'tri'], upper: 0.6, lower: 0.5, pull: true, legs: true },
  ],
  upperlower: [
    { key: 'upperA', title: 'Upper body A', focus: 'upper', slots: ['bench', 'bbrow', 'incline', 'pulldown', 'lateral', 'tri'], upper: 1, lower: 0, pull: true, legs: false },
    { key: 'lowerA', title: 'Lower body A', focus: 'lower', slots: ['squat', 'rdl', 'lunge', 'legcurl', 'calf'], upper: 0, lower: 1, pull: false, legs: true },
    { key: 'upperB', title: 'Upper body B', focus: 'upper', slots: ['press', 'pulldown', 'bench', 'row', 'face', 'curl'], upper: 1, lower: 0, pull: true, legs: false },
    { key: 'lowerB', title: 'Lower body B', focus: 'lower', slots: ['deadlift', 'legpress', 'thrust', 'legcurl', 'calf'], upper: 0, lower: 1, pull: false, legs: true },
  ],
  ppl: [
    { key: 'pushA', title: 'Push day', focus: 'push', slots: ['bench', 'press', 'incline', 'lateral', 'tri'], upper: 0.9, lower: 0, pull: false, legs: false },
    { key: 'pullA', title: 'Pull day', focus: 'pull', slots: ['bbrow', 'pulldown', 'row', 'face', 'curl'], upper: 0.9, lower: 0, pull: true, legs: false },
    { key: 'legsA', title: 'Leg day', focus: 'legs', slots: ['squat', 'rdl', 'legpress', 'legcurl', 'calf'], upper: 0, lower: 1, pull: false, legs: true },
    { key: 'pushB', title: 'Push day 2', focus: 'push', slots: ['press', 'incline', 'bench', 'lateral', 'tri'], upper: 0.9, lower: 0, pull: false, legs: false },
    { key: 'pullB', title: 'Pull day 2', focus: 'pull', slots: ['pulldown', 'row', 'bbrow', 'face', 'curl'], upper: 0.9, lower: 0, pull: true, legs: false },
    { key: 'legsB', title: 'Leg day 2', focus: 'legs', slots: ['deadlift', 'legpress', 'lunge', 'legcurl', 'calf'], upper: 0, lower: 1, pull: false, legs: true },
  ],
};
