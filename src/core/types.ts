export type ISODate = string; // YYYY-MM-DD, local calendar day
export type Sport = 'home' | 'gym' | 'swim' | 'bike' | 'run' | 'brick' | 'mobility' | 'hiit' | 'other' | 'race';
export type PlanKind = 'home' | 'gym' | 'tri' | 'run' | 'hiit' | 'mobility' | 'mixed';
export type Intensity = 'easy' | 'moderate' | 'hard';
export type Area = 'shoulder' | 'elbow' | 'wrist' | 'neck' | 'back' | 'hip' | 'knee' | 'ankle';
export type Focus = 'pull' | 'push' | 'core' | 'mobility' | 'legs' | 'full' | 'upper' | 'lower' | 'cardio';
export type Answers = Record<string, any>;

export interface ExerciseSpec { id: string; sets: number; reps?: number; secs?: number; rest: number; kg?: number }
export interface Mods { quiet?: boolean; noBar?: boolean; noKit?: boolean; small?: boolean; tired?: boolean; short?: boolean; sore?: Focus[]; focus?: Focus; was?: { intensity: Intensity; variant: string } }
export interface Session {
  mods?: Mods;
  id: string; date: ISODate; start: string | null; minutes: number;
  sport: Sport; focus: Focus; variant: string; title: string;
  planId: string; countsFor: string[];
  intensity: Intensity; key: boolean; long: boolean;
  load: number; upper: number; lower: number;
  hardPull: boolean; heavyLegs: boolean;
  status: 'planned' | 'done' | 'missed' | 'skipped';
  locked: boolean; moved: boolean; why: string;
  tag: string; exercises?: ExerciseSpec[]; customId?: string; activityId?: string; fromClaude?: boolean;
}
export interface ActivePlan {
  id: string; templateId: string; kind: PlanKind; name: string; goal: string;
  priority: number; perWeek: number; startDate: ISODate; weeks: number; eventDate: ISODate | null; paused?: boolean;
}
export type ShiftKind = 'day' | 'late' | 'night' | 'oncall' | 'off';
export interface ShiftTemplate { id: string; name: string; kind: ShiftKind; start: string; end: string; codes: string[] }
export interface Shift { kind: ShiftKind; start: string; end: string; name: string }
export interface CheckIn { sleep: number; soreness: number; energy: number; stress: number; soreAreas: Focus[] }
export interface SetLog { reps?: number; secs?: number; kg?: number; target?: number }
export interface ExerciseLog { id: string; sets: SetLog[]; effort: 'easy' | 'right' | 'hard'; form: 'clean' | 'shaky'; pain?: boolean }
export interface Activity {
  id: string; date: ISODate; start: string | null; sport: Sport; name: string; minutes: number; rpe: number;
  km?: number; hr?: number; ascent?: number; load: number; upper: number; lower: number;
  source: 'player' | 'manual' | 'gps' | 'fit' | 'tcx' | 'gpx' | 'garmin'; extId?: string; sessionId?: string; countsFor: string[];
  exercises?: ExerciseLog[]; track?: [number, number][]; note?: string; focus?: Focus; hardPull?: boolean; startEpoch?: number;
}
export interface Rx { reps?: number; secs?: number; kg?: number; good: number; bad: number; lastUp?: ISODate }
export interface ChangeNote { at: string; text: string; reason: string }
export interface CustomWorkout { id: string; name: string; items: ExerciseSpec[]; rounds: number }
export interface PainFlag { area: Area; since: ISODate; moves: string[] }
export interface Settings {
  theme: 'auto' | 'light' | 'dark'; sound: boolean; voice: boolean; quiet: boolean; units: 'metric';
  overtime: number; quietFrom: string; quietTo: string;
  reminders: { daily: boolean; upcoming: boolean; missed: boolean; weekly: boolean; lead: number };
  pushUrl: string; pushId: string; pushSecret: string; pushOn: boolean;
}
export interface State {
  /** Version of the planning rules this calendar was built with. */
  rules?: number;
  v: 1; answers: Answers; interviewPos: string | null; interviewDone: boolean; approved: boolean; approvedAt: ISODate | null;
  plans: ActivePlan[]; sessions: Session[]; changes: ChangeNote[]; undo: { label: string; sessions: Session[]; plans: ActivePlan[]; answers?: Answers }[];
  shiftTemplates: ShiftTemplate[]; shifts: Record<ISODate, Shift>;
  checkins: Record<ISODate, CheckIn>; activities: Activity[];
  rx: Record<string, Rx>; best: Record<string, number>; skill: Record<string, number>;
  tests: ({ date: ISODate } & Partial<Record<import('./level').BenchKey, number>>)[];
  pains: PainFlag[]; pause: { from: ISODate; to: ISODate | null; why: 'ill' | 'injured' | 'break' }[];
  custom: CustomWorkout[]; lastReview: ISODate | null; volume: number; reviews: { date: ISODate; answers: Answers }[];
  food: Record<ISODate, { protein: number; water: number; items: { name: string; protein: number }[] }>;
  meals: Record<ISODate, string[]>; settings: Settings; conflicts: string[]; lastExport: ISODate | null; medicalHold: ISODate | null;
}
