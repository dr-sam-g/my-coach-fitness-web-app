import { GEAR } from './gear';
import { GOALS, MAX_GOALS } from './goals';
import { asks, BENCH, type BenchKey } from '../core/level';
import type { Answers, PlanKind } from '../core/types';
export interface Opt { v: string; l: string; d?: string }
export interface Q {
  id: string; sec: 'you' | 'health' | 'week' | 'plans' | PlanKind | 'test'; title: string; help?: string;
  type: 'one' | 'many' | 'num' | 'text' | 'date' | 'time' | 'rank' | 'timer';
  opts?: Opt[]; when?: (a: Answers) => boolean; pre?: any; min?: number; max?: number; step?: number; unit?: string; none?: string; /** most answers allowed */ cap?: number; start?: number; move?: string;
}
const o = (...l: [string, string, string?][]): Opt[] => l.map(([v, t, d]) => ({ v, l: t, d }));
const has = (a: Answers, k: string, v: string) => Array.isArray(a[k]) && a[k].includes(v);
const wants = (k: PlanKind) => (a: Answers) => has(a, 'plans', k);
const shifts = (a: Answers) => a.work === 'shifts';
const works = (a: Answers) => a.work !== 'none';
export const SECTION: Record<string, string> = { you: 'You', health: 'Health', week: 'Your week', plans: 'Your plans', home: 'Home plan', tri: 'Triathlon plan', gym: 'Gym plan', run: 'Running plan', hiit: 'Interval plan', mobility: 'Mobility plan', mixed: 'Mixed plan', test: 'Fitness check' };

export const QUESTIONS: Q[] = [
  // --- you
  { id: 'goal', sec: 'you', title: 'What matters most to you right now?', type: 'one', opts: o(['strength', 'Get stronger', 'Upper body, pull-ups, control'], ['event', 'Prepare for an event', 'Triathlon, run or race'], ['health', 'Feel healthy and energetic'], ['muscle', 'Build muscle'], ['fitness', 'Get fitter all round'], ['mobility', 'Move without stiffness']) },
  { id: 'why', sec: 'you', title: 'Why does that matter to you?', help: 'Your coach will remind you on hard days.', type: 'many', opts: o(['energy', 'More energy at work'], ['stress', 'Handle stress better'], ['proud', 'Prove it to myself'], ['health', 'Stay healthy long term'], ['body', 'Feel good in my body'], ['people', 'Keep up with family or friends'], ['pain', 'Fewer aches']) },
  { id: 'whyText', sec: 'you', title: 'Want to put it in your own words?', help: 'Optional. It stays on this phone.', type: 'text' },
  { id: 'history', sec: 'you', title: 'How long have you trained regularly?', type: 'one', opts: o(['none', 'I am just starting'], ['some', 'On and off'], ['one', 'About a year'], ['many', 'Two years or more']) },
  { id: 'gap', sec: 'you', title: 'When was your last regular training month?', type: 'one', when: (a) => a.history && a.history !== 'none', opts: o(['now', 'I am in one now'], ['weeks', 'A few weeks ago'], ['months', 'A few months ago'], ['year', 'More than a year ago']) },
  { id: 'activity', sec: 'you', title: 'How much exercise do you do in a normal week now?', help: 'Honest beats impressive. This sets your starting load.', type: 'one', opts: o(['0', 'Almost none'], ['1.5', '1 to 2 hours'], ['3.5', '3 to 4 hours'], ['6', '5 to 7 hours'], ['9', '8 hours or more']) },
  { id: 'age', sec: 'you', title: 'How old are you?', help: 'Optional. Used for recovery and heart rate guides.', type: 'num', min: 14, max: 95, start: 35, unit: 'years' },
  { id: 'height', sec: 'you', title: 'How tall are you?', help: 'Optional.', type: 'num', min: 120, max: 220, start: 175, unit: 'cm' },
  { id: 'weight', sec: 'you', title: 'What do you weigh?', help: 'Optional. Only used for protein, water and strength estimates.', type: 'num', min: 35, max: 220, start: 75, unit: 'kg' },
  // --- health
  { id: 'injuries', sec: 'health', title: 'Do any areas need care?', type: 'many', none: 'none', opts: o(['none', 'No, all good'], ['shoulder', 'Shoulder'], ['elbow', 'Elbow'], ['wrist', 'Wrist'], ['neck', 'Neck'], ['back', 'Lower back'], ['hip', 'Hip'], ['knee', 'Knee'], ['ankle', 'Ankle or foot']) },
  { id: 'injuryNow', sec: 'health', title: 'How do those areas feel at the moment?', type: 'one', when: (a) => Array.isArray(a.injuries) && a.injuries.some((x: string) => x !== 'none'), opts: o(['old', 'Fine, just an old issue', 'Keep an eye on it'], ['mild', 'Sometimes sore', 'Choose gentler options'], ['pain', 'Painful now', 'Leave those movements out']) },
  { id: 'medical', sec: 'health', title: 'Does any of this apply to you?', help: 'This keeps your plan safe. It is never uploaded.', type: 'many', none: 'none', opts: o(['none', 'None of these'], ['heart', 'Heart condition'], ['chest', 'Chest pain during exercise'], ['faint', 'Fainting or dizzy spells'], ['bp', 'High blood pressure'], ['preg', 'Pregnant or recently gave birth'], ['surgery', 'Surgery in the last 6 months'], ['other', 'Another condition or medication']) },
  { id: 'cleared', sec: 'health', title: 'Has a doctor said exercise is fine for you?', help: 'Until then, your coach only plans easy sessions.', type: 'one', when: (a) => Array.isArray(a.medical) && a.medical.some((x: string) => x !== 'none'), opts: o(['yes', 'Yes, I am cleared'], ['no', 'Not yet']) },
  { id: 'sleep', sec: 'health', title: 'How much do you usually sleep?', type: 'one', opts: o(['5', 'Less than 6 hours'], ['6.5', '6 to 7 hours'], ['7.5', '7 to 8 hours'], ['8.5', 'More than 8 hours']) },
  // --- week
  { id: 'work', sec: 'week', title: 'What does your work week look like?', type: 'one', opts: o(['regular', 'Regular weekdays'], ['shifts', 'Shifts or a changing roster'], ['flex', 'Flexible hours'], ['none', 'Not working at the moment']) },
  { id: 'nights', sec: 'week', title: 'Do you work night shifts?', type: 'one', when: shifts, opts: o(['no', 'No'], ['some', 'Sometimes'], ['often', 'Often']) },
  { id: 'workStart', sec: 'week', title: 'When does a normal day at work start?', type: 'time', when: works, pre: '08:00' },
  { id: 'workEnd', sec: 'week', title: 'When is it meant to end?', type: 'time', when: works, pre: '17:00' },
  { id: 'overtime', sec: 'week', title: 'How late do your shifts usually run over?', help: 'Your coach plans around the real end, not the official one.', type: 'one', when: works, pre: '2', opts: o(['0', 'They end on time'], ['1', 'About 1 hour'], ['2', 'About 2 hours'], ['3', 'About 3 hours']) },
  { id: 'commute', sec: 'week', title: 'How long is your way to work?', type: 'one', when: works, opts: o(['0', 'I work at home'], ['15', 'About 15 minutes'], ['30', 'About 30 minutes'], ['60', 'About an hour']) },
  { id: 'when', sec: 'week', title: 'When would you like to train at home?', type: 'one', pre: 'before', opts: o(['before', 'Before work'], ['after', 'After work'], ['any', 'Whenever it fits']) },
  { id: 'earliest', sec: 'week', title: 'What is the earliest you would start?', type: 'time', pre: '05:30' },
  { id: 'days', sec: 'week', title: 'Which days work for longer sessions?', help: 'Home workouts can still happen every day.', type: 'many', opts: o(['0', 'Mon'], ['1', 'Tue'], ['2', 'Wed'], ['3', 'Thu'], ['4', 'Fri'], ['5', 'Sat'], ['6', 'Sun']) },
  { id: 'workdayMax', sec: 'week', title: 'On a work day, how much time can you train in total?', type: 'one', opts: o(['20', 'Up to 20 minutes'], ['45', 'Up to 45 minutes'], ['75', 'Up to 75 minutes'], ['120', 'Up to 2 hours']) },
  { id: 'offMax', sec: 'week', title: 'And on a day off?', type: 'one', opts: o(['30', 'Up to 30 minutes'], ['60', 'Up to 1 hour'], ['120', 'Up to 2 hours'], ['240', 'Up to 4 hours'], ['360', 'Up to 6 hours']) },
  { id: 'other', sec: 'week', title: 'Do you play any other sports?', type: 'many', none: 'none', opts: o(['none', 'No'], ['tennis', 'Tennis or padel'], ['football', 'Football'], ['climbing', 'Climbing'], ['hiking', 'Hiking'], ['ski', 'Skiing'], ['yoga', 'Yoga or Pilates'], ['dance', 'Dance'], ['martial', 'Martial arts'], ['team', 'Another team sport']) },
  { id: 'otherDays', sec: 'week', title: 'Which days do you usually play?', help: 'Those days get lighter training.', type: 'many', when: (a) => Array.isArray(a.other) && a.other.some((x: string) => x !== 'none'), opts: o(['0', 'Mon'], ['1', 'Tue'], ['2', 'Wed'], ['3', 'Thu'], ['4', 'Fri'], ['5', 'Sat'], ['6', 'Sun']) },
  { id: 'style', sec: 'week', title: 'How should your coach talk to you?', type: 'one', opts: o(['calm', 'Calm and kind'], ['direct', 'Short and direct'], ['lively', 'Lively and upbeat']) },
  // --- plans
  { id: 'plans', sec: 'plans', title: 'Which plans do you want to run?', help: 'Pick as many as you like. They share one schedule and one weekly load.', type: 'many', pre: ['home'], opts: o(['home', 'Home strength', 'Daily, 10 to 20 minutes'], ['tri', 'Triathlon', 'Swim, bike and run'], ['gym', 'Gym', 'Sets, reps and load'], ['run', 'Running', '5 km to half marathon'], ['hiit', 'Intervals', 'Short and sweaty'], ['mobility', 'Mobility', 'Easy movement'], ['mixed', 'Mixed', 'A bit of everything']) },
  { id: 'rank', sec: 'plans', title: 'Put your plans in order', help: 'When a week gets full, the plan at the bottom gives way first.', type: 'rank', when: (a) => Array.isArray(a.plans) && a.plans.length > 1 },
  // --- home
  { id: 'home.kit', sec: 'home', title: 'What do you have at home?', type: 'one', pre: 'bar', when: wants('home'), opts: o(['bar', 'Pull-up bar and floor space'], ['none', 'Floor space only', 'No hanging moves will be planned']) },
  { id: 'home.extra', sec: 'home', title: 'Any other equipment at home?', help: 'Your plan only uses what you tick. Add things later under Train.', type: 'many', none: 'none', pre: ['none'], when: wants('home'), opts: o(['none', 'Nothing else'], ...GEAR.map((g) => [g.id, g.name] as [string, string])) },
  { id: 'home.dbmax', sec: 'home', title: 'Heaviest dumbbell you have?', help: 'The weight in one hand.', type: 'num', min: 1, max: 80, step: 1, start: 20, unit: 'kg', when: (a) => wants('home')(a) && Array.isArray(a['home.extra']) && a['home.extra'].includes('db') && !(Array.isArray(a['home.soon']) && a['home.soon'].includes('db')) },
  { id: 'home.focus', sec: 'home', title: 'What should home training focus on?', type: 'many', pre: ['upper'], when: wants('home'), opts: o(['upper', 'Upper body strength'], ['pull', 'Pull-ups and back'], ['push', 'Push-ups and handstand'], ['core', 'Core'], ['mobility', 'Mobility'], ['legs', 'A little more legs']) },
  { id: 'home.len', sec: 'home', title: 'How long should a normal session be?', help: 'You can switch between 10, 15 and 20 minutes on the day.', type: 'one', pre: '15', when: wants('home'), opts: o(['10', '10 minutes'], ['15', '15 minutes'], ['20', '20 minutes']) },
  { id: 'home.days', sec: 'home', title: 'How many days a week?', help: 'Every day is fine. Recovery days are easy mobility.', type: 'one', pre: '7', when: wants('home'), opts: o(['7', 'Every day'], ['6', '6 days'], ['5', '5 days'], ['4', '4 days'], ['3', '3 days']) },
  { id: 'home.space', sec: 'home', title: 'How much space do you have?', type: 'one', pre: 'mat', when: wants('home'), opts: o(['mat', 'About one mat'], ['room', 'Room to move around']) },
  { id: 'home.wall', sec: 'home', title: 'Do you have a clear wall?', help: 'Used for handstand practice.', type: 'one', pre: 'yes', when: wants('home'), opts: o(['yes', 'Yes'], ['no', 'No']) },
  { id: 'home.quiet', sec: 'home', title: 'Do you need to be quiet?', type: 'one', pre: 'yes', when: wants('home'), opts: o(['yes', 'Yes, no jumping'], ['no', 'Noise is fine']) },
  { id: 'home.skills', sec: 'home', title: 'Any big skills you want to learn?', help: 'Pick up to three. You get a path with clear steps, starting from what you can do now.', type: 'many', cap: MAX_GOALS, when: wants('home'), opts: [...o(['pull_up', 'My first clean pull-up', 'Slow and steady, from hanging to pulling']), ...GOALS.map((g) => ({ v: g.id, l: g.name, d: g.blurb }))] },
  { id: 'home.bartype', sec: 'home', title: 'What kind of pull-up bar is it?', help: 'Going over the bar is only safe on a fixed one.', type: 'one', when: (a) => wants('home')(a) && a['home.kit'] !== 'none' && Array.isArray(a['home.skills']) && a['home.skills'].includes('muscle_up'), opts: o(['door', 'Door-frame bar', 'You get every step up to explosive pull-ups'], ['fixed', 'Bolted to a wall or ceiling, or free-standing', 'With free space above it']) },
  { id: 'home.like', sec: 'home', title: 'Any moves you enjoy?', type: 'many', when: wants('home'), opts: o(['pull', 'Pull-ups and chin-ups'], ['push', 'Push-ups'], ['pike', 'Handstand work'], ['legraise', 'Hanging core'], ['hollow', 'Hollow holds'], ['core', 'Planks']) },
  { id: 'home.hate', sec: 'home', title: 'Any moves you want to avoid?', help: 'They will be swapped for something with the same purpose.', type: 'many', none: 'none', when: wants('home'), opts: o(['none', 'No, all fine'], ['burpee', 'Burpees'], ['climber', 'Mountain climbers'], ['lunge', 'Lunges'], ['plank', 'Planks'], ['hs_hold', 'Being upside down'], ['jump', 'Jumping']) },
  // --- level
  { id: 'test.mode', sec: 'test', title: 'What can you do right now?', help: 'A few numbers decide which exercises you get and how many reps. Rough guesses are fine.', type: 'one', opts: o(['guess', 'I know my numbers', 'Pull-ups, push-ups and a few more. 1 minute.'], ['now', 'Test me now', 'About 15 minutes. Warm up first.'], ['later', 'Later', 'I start easy until you tell me']) },
  ...((): Q[] => {
    const w = (a: Answers) => a['test.mode'] === 'now' || a['test.mode'] === 'guess'; const vals = (a: Answers) => Object.fromEntries(BENCH.map((b) => [b.key, a['test.' + b.key] === undefined ? undefined : Number(a['test.' + b.key])])); const on = (k: BenchKey) => (a: Answers) => w(a) && asks(k, vals(a), a['home.kit'] !== 'none');
    const q = (key: BenchKey, title: string, help: string, start: number, type: 'num' | 'timer' = 'num'): Q => { const b = BENCH.find((x) => x.key === key)!; return { id: 'test.' + key, sec: 'test', title, help, type, min: 0, max: b.max, start, unit: b.unit === 's' ? 'seconds' : 'reps', when: on(key), move: b.move }; };
    return [
      q('pushups', 'Clean push-ups in one go', 'Chest close to the floor, body in one line. Stop when form slips.', 10),
      q('kneepush', 'Knee push-ups in one go', 'Knees down, hips in line. Same depth as a full push-up.', 8),
      q('pike', 'Pike push-ups in one go', 'Hips high, head towards the floor. Zero is fine if you have never tried.', 5),
      q('pullups', 'Clean pull-ups in one go', 'Check your bar is secure first. Straight arms to chin over the bar. Zero is a fine answer.', 0),
      q('chinups', 'Clean chin-ups in one go', 'Palms facing you, from straight arms.', 3),
      q('negative', 'Slow lowering: how long can you take?', 'Step up so your chin is over the bar, then lower as slowly as you can. If that is too hard, leave it at zero.', 0, 'timer'),
      { id: 'test.row', sec: 'test', title: 'Rows, if you have a low bar at a gym or park', help: 'Body straight, chest to the bar. Skip this if you have nowhere to do it.', type: 'num', min: 0, max: 60, start: 5, unit: 'reps', when: (a) => w(a) && a['test.pullups'] === 0 },
      q('hang', 'Dead hang', 'Check your bar is secure first. Hang with straight arms until your grip fades.', 20, 'timer'),
      q('kneeraise', 'Hanging knee raises in one go', 'Hang still, then lift your knees above your hips without swinging.', 5),
      q('hollow', 'Hollow hold', 'On your back, lower back pressed down, arms and legs long and low.', 15, 'timer'),
      q('plank', 'Forearm plank', 'Stop when your hips sag.', 45, 'timer'),
      q('split', 'Split squats on one leg', 'One foot forward, back knee close to the floor. Count your weaker leg.', 10),
      q('squat', 'Squats in one go', 'Thighs level with the floor, heels down.', 15),
    ];
  })(),
  // --- triathlon
  { id: 'tri.dist', sec: 'tri', title: 'Which race distance?', type: 'one', when: wants('tri'), opts: o(['sprint', 'Sprint', '750 m, 20 km, 5 km'], ['olympic', 'Olympic', '1.5 km, 40 km, 10 km'], ['half', 'Half distance', '1.9 km, 90 km, 21 km'], ['full', 'Full distance', '3.8 km, 180 km, 42 km']) },
  { id: 'tri.date', sec: 'tri', title: 'When is the race?', help: 'Skip if you have not picked one yet.', type: 'date', when: wants('tri') },
  { id: 'tri.swim', sec: 'tri', title: 'How is your swimming?', type: 'one', when: wants('tri'), opts: o(['new', 'I cannot swim front crawl yet'], ['some', 'I can do a few lengths'], ['ok', '500 m without stopping'], ['strong', '1.5 km or more']) },
  { id: 'tri.pool', sec: 'tri', title: 'How often can you get to a pool?', type: 'one', when: wants('tri'), opts: o(['0', 'I have no pool right now'], ['1', 'Once a week'], ['2', 'Twice a week'], ['3', 'Three times or more']) },
  { id: 'tri.bike', sec: 'tri', title: 'How is your cycling?', type: 'one', when: wants('tri'), opts: o(['new', 'Complete beginner', 'Start with balance, braking and gears'], ['some', 'I ride now and then'], ['ok', 'I can ride 30 km'], ['strong', 'I ride 60 km or more']) },
  { id: 'tri.kit', sec: 'tri', title: 'What can you ride?', type: 'one', when: wants('tri'), opts: o(['road', 'Road or triathlon bike'], ['any', 'Any other bike'], ['indoor', 'Indoor bike or trainer only'], ['none', 'No bike yet', 'Your coach will use running and plan the bike in later']) },
  { id: 'tri.traffic', sec: 'tri', title: 'Do you have a quiet place to practise riding?', type: 'one', when: (a) => wants('tri')(a) && a['tri.bike'] === 'new' && a['tri.kit'] !== 'indoor' && a['tri.kit'] !== 'none', opts: o(['yes', 'Yes, away from traffic'], ['no', 'Not really', 'Start with an indoor bike or an empty car park']) },
  { id: 'tri.run', sec: 'tri', title: 'How is your running?', type: 'one', when: wants('tri'), opts: o(['new', 'I need walk breaks'], ['some', '20 minutes without stopping'], ['ok', '10 km'], ['strong', '15 km or more']) },
  { id: 'tri.hours', sec: 'tri', title: 'How many hours a week for triathlon?', type: 'one', when: wants('tri'), opts: o(['3', '2 to 3 hours'], ['5', '4 to 5 hours'], ['7', '6 to 8 hours'], ['10', '9 hours or more']) },
  // --- gym
  { id: 'gym.access', sec: 'gym', title: 'What kind of gym can you use?', type: 'one', when: wants('gym'), opts: o(['full', 'Full gym', 'Barbells, machines and dumbbells'], ['machines', 'Mostly machines'], ['db', 'Mostly dumbbells'], ['none', 'No gym yet']) },
  { id: 'gym.exp', sec: 'gym', title: 'How experienced are you with weights?', type: 'one', when: wants('gym'), opts: o(['new', 'New to it'], ['some', 'I know the main lifts'], ['adv', 'Several years']) },
  { id: 'gym.days', sec: 'gym', title: 'How many gym days a week?', type: 'one', when: wants('gym'), opts: o(['1', '1 day'], ['2', '2 days'], ['3', '3 days'], ['4', '4 days'], ['5', '5 days']) },
  { id: 'gym.goal', sec: 'gym', title: 'What is the gym for?', type: 'one', when: wants('gym'), opts: o(['strength', 'Get stronger', 'Fewer reps, more load'], ['muscle', 'Build muscle', 'Moderate reps, more sets'], ['support', 'Support my other sports', 'Short and useful']) },
  { id: 'gym.split', sec: 'gym', title: 'Which split do you prefer?', type: 'one', when: (a) => wants('gym')(a) && a['gym.exp'] !== 'new', opts: o(['coach', 'Let my coach choose'], ['full', 'Full body'], ['upperlower', 'Upper and lower'], ['ppl', 'Push, pull, legs']) },
  { id: 'gym.len', sec: 'gym', title: 'How long is a gym visit?', type: 'one', when: wants('gym'), opts: o(['35', 'About 35 minutes'], ['50', 'About 50 minutes'], ['70', 'About 70 minutes']) },
  { id: 'gym.lifts', sec: 'gym', title: 'Do you know your current lifts?', help: 'A weight you can lift for about 5 good reps, on the equipment you use. It sets your loads.', type: 'one', when: wants('gym'), opts: o(['yes', 'Yes, I will enter them'], ['no', 'No, start me light']) },
  ...([['bench', 'Bench or chest press', 40], ['squat', 'Squat or leg press', 60], ['deadlift', 'Deadlift', 60], ['press', 'Shoulder press', 25], ['row', 'Row', 40]] as const).map(([k, l, st]): Q => ({ id: 'gym.' + k, sec: 'gym', title: `${l}: weight for 5 reps`, help: 'With dumbbells, enter the weight in one hand. Skip it if you do not know.', type: 'num', min: 2.5, max: 350, step: 2.5, start: st, unit: 'kg', when: (a) => wants('gym')(a) && a['gym.lifts'] === 'yes' })),
  // --- run
  { id: 'run.dist', sec: 'run', title: 'What are you running for?', type: 'one', when: wants('run'), opts: o(['5k', '5 km'], ['10k', '10 km'], ['21k', 'Half marathon']) },
  { id: 'run.date', sec: 'run', title: 'Is there a race date?', help: 'Skip if not.', type: 'date', when: wants('run') },
  { id: 'run.lvl', sec: 'run', title: 'How far can you run today?', type: 'one', when: wants('run'), opts: o(['new', 'I need walk breaks'], ['some', '20 minutes without stopping'], ['ok', '10 km'], ['strong', '15 km or more']) },
  { id: 'run.days', sec: 'run', title: 'How many runs a week?', type: 'one', when: wants('run'), opts: o(['2', '2 runs'], ['3', '3 runs'], ['4', '4 runs']) },
  // --- hiit
  { id: 'hiit.days', sec: 'hiit', title: 'How many interval sessions a week?', type: 'one', when: wants('hiit'), opts: o(['1', '1 session'], ['2', '2 sessions'], ['3', '3 sessions']) },
  { id: 'hiit.impact', sec: 'hiit', title: 'Is jumping okay?', type: 'one', when: wants('hiit'), opts: o(['yes', 'Yes, jumping is fine'], ['no', 'No, keep it low impact']) },
  // --- mobility
  { id: 'mobility.area', sec: 'mobility', title: 'Where do you feel stiff?', type: 'many', when: wants('mobility'), opts: o(['shoulders', 'Shoulders and chest'], ['spine', 'Back and neck'], ['hips', 'Hips and legs']) },
  { id: 'mobility.days', sec: 'mobility', title: 'How many mobility days a week?', type: 'one', when: wants('mobility'), opts: o(['2', '2 days'], ['3', '3 days'], ['5', '5 days']) },
  // --- mixed
  { id: 'mixed.run', sec: 'mixed', title: 'How is your running?', type: 'one', when: wants('mixed'), opts: o(['new', 'I need walk breaks'], ['some', '20 minutes without stopping'], ['ok', '10 km'], ['strong', '15 km or more']) },
  { id: 'mixed.days', sec: 'mixed', title: 'How many mixed sessions a week?', type: 'one', when: wants('mixed'), opts: o(['3', '3 sessions'], ['4', '4 sessions'], ['5', '5 sessions']) },
];
export const QMAP: Record<string, Q> = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
export const visible = (a: Answers) => QUESTIONS.filter((q) => !q.when || q.when(a));
export function showAnswer(q: Q, v: any): string {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return 'Skipped';
  if (q.type === 'rank') return (v as string[]).map((k, i) => `${i + 1}. ${QMAP.plans.opts!.find((x) => x.v === k)?.l ?? k}`).join('  ');
  const lab = (x: string) => q.opts?.find((p) => p.v === String(x))?.l ?? String(x);
  if (Array.isArray(v)) return v.map(lab).join(', ');
  if (q.opts) return lab(v);
  return q.unit ? `${v} ${q.unit}` : String(v);
}
export function withPrefill(a: Answers): Answers { const n = { ...a }; for (const q of QUESTIONS) if (q.pre !== undefined && n[q.id] === undefined) n[q.id] = q.pre; return n; }
