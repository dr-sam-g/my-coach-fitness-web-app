import type { Focus } from '../core/types';
/** Big skills. Every step is a real move with a number to reach before the next one opens. */
export interface Goal { id: string; name: string; focus: Focus; pic: string; blurb: string; time: string; steps: [string, number][]; bar?: boolean; wall?: boolean; note?: string }
export const GOALS: Goal[] = [
  { id: 'one_arm_push', name: 'One-arm push-up', focus: 'push', pic: 'oap', blurb: 'Full pressing strength on a single hand', time: 'Often 6 to 18 months', steps: [['push_up', 25], ['close_push', 12], ['archer_push', 8], ['oap_neg', 5], ['oap', 3]] },
  { id: 'hspu', name: 'Handstand push-up', focus: 'push', pic: 'hspu', blurb: 'Press your whole body overhead', time: 'Often 6 to 18 months', wall: true, steps: [['pike_push', 12], ['pike_slow', 8], ['wall_walk', 3], ['hs_hold', 40], ['hs_neg', 5], ['hspu', 3]], note: 'Learn to come down safely before you bend your arms upside down.' },
  { id: 'handstand', name: 'Free handstand', focus: 'push', pic: 'hs_free', blurb: 'Balance on your hands without the wall', time: 'Often 4 to 12 months', wall: true, steps: [['pike_push', 8], ['wall_walk', 3], ['hs_hold', 45], ['hs_tap', 8], ['hs_free', 10]], note: 'Clear the space around you and learn to step out sideways first.' },
  { id: 'planche', name: 'Tuck planche', focus: 'push', pic: 'tuck_planche', blurb: 'Float on straight arms, knees tucked', time: 'Often 6 to 18 months', steps: [['push_up', 20], ['lean_push', 8], ['planche_lean', 25], ['tuck_planche', 10], ['adv_planche', 8]], note: 'Build this slowly. Wrists and elbows need longer than muscles.' },
  { id: 'muscle_up', name: 'Muscle-up', focus: 'pull', pic: 'muscle_up', blurb: 'From hanging below the bar to pressing above it', time: 'Often 6 to 18 months', bar: true, steps: [['pull_up', 10], ['chest_bar', 6], ['high_pull', 5], ['mu_neg', 3], ['muscle_up', 1]], note: 'The last two steps need a fixed bar with free space above it. Never do them on a door-frame bar.' },
  { id: 'front_lever', name: 'Front lever', focus: 'pull', pic: 'front_lever', blurb: 'Hold your body level under the bar', time: 'Often 1 to 2 years', bar: true, steps: [['pull_up', 8], ['active_hang', 30], ['tuck_fl', 15], ['adv_fl', 12], ['one_fl', 8], ['front_lever', 5]] },
  { id: 'one_arm_pull', name: 'One-arm chin-up', focus: 'pull', pic: 'oac', blurb: 'The rarest pulling skill of all', time: 'Often 2 years or more', bar: true, steps: [['pull_up', 12], ['chest_bar', 5], ['archer_pull', 5], ['oac_neg', 3], ['oac', 1]], note: 'Hard on the elbows. Stop at the first ache and give it a week.' },
  { id: 'l_sit', name: 'L-sit', focus: 'core', pic: 'l_sit', blurb: 'Lift yourself off the floor, legs straight ahead', time: 'Often 2 to 6 months', steps: [['hollow', 30], ['tuck_l', 15], ['one_l', 10], ['l_sit', 10]] },
  { id: 'toes', name: 'Toes to bar', focus: 'core', pic: 'toes_bar', blurb: 'Strict hanging core strength', time: 'Often 2 to 6 months', bar: true, steps: [['hang_knee', 12], ['hang_leg', 8], ['toes_bar', 5]] },
  { id: 'pistol', name: 'Pistol squat', focus: 'legs', pic: 'pistol', blurb: 'A full squat on one leg', time: 'Often 2 to 8 months', steps: [['split_squat', 12], ['pistol_neg', 5], ['pistol', 5]] },
];
export const GOAL: Record<string, Goal> = Object.fromEntries(GOALS.map((g) => [g.id, g]));
export const MAX_GOALS = 3;
