import { addDays, diffDays, dow } from './dates';
import type { Macro } from './types';

export type Ex = {
  id: string;
  name: string;
  sets: number;
  reps: string; // text range, e.g. "8-10"
  rest: number; // seconds
  main?: boolean;
  maxSets?: number;
  perLeg?: boolean;
  perHand?: boolean;
  alt?: { name: string; perHand?: boolean };
  burnout?: boolean;
  bw?: boolean; // bodyweight lift: a logged weight of 0 is valid
  note?: string;
};

export type Day = {
  key: string;
  dow: number;
  title: string;
  focus: string;
  exercises: Ex[];
};

const BUILTIN_DAYS: Day[] = [
  {
    key: 'mon',
    dow: 0,
    title: 'Push, heavy',
    focus: 'Chest, shoulders, triceps',
    exercises: [
      { id: 'bench', name: 'Flat barbell bench press', sets: 4, reps: '6', rest: 180, main: true, alt: { name: 'Flat dumbbell press', perHand: true }, note: 'Use one version for a full block. Dumbbells: +5 lb per hand jumps.' },
      { id: 'ohp', name: 'Standing overhead press', sets: 3, reps: '5-6', rest: 150 },
      { id: 'incline-db', name: 'Incline dumbbell press', sets: 3, reps: '8-10', rest: 120, perHand: true },
      { id: 'cable-lat', name: 'Cable lateral raise', sets: 3, reps: '12-15', rest: 75 },
      { id: 'pec-fly', name: 'Cable fly or pec deck', sets: 3, reps: '12-15', rest: 75 },
      { id: 'oh-tri', name: 'Overhead cable triceps extension', sets: 3, reps: '10-12', rest: 75 },
      { id: 'cable-crunch', name: 'Cable crunch', sets: 3, reps: '12-15', rest: 60 },
    ],
  },
  {
    key: 'tue',
    dow: 1,
    title: 'Pull, heavy',
    focus: 'Back, biceps, rear delts',
    exercises: [
      { id: 'pullup', name: 'Weighted pull-up', sets: 4, reps: '6', rest: 180, main: true, bw: true, note: 'Log added weight. Bodyweight only? Enter 0.' },
      { id: 'bb-row', name: 'Barbell row', sets: 4, reps: '6-8', rest: 150 },
      { id: 'cable-row', name: 'Seated cable row', sets: 3, reps: '10-12', rest: 90 },
      { id: 'face-pull', name: 'Face pull', sets: 3, reps: '15-20', rest: 60 },
      { id: 'ez-curl', name: 'EZ-bar curl', sets: 3, reps: '8-10', rest: 90 },
      { id: 'hammer', name: 'Hammer curl', sets: 2, reps: '10-12', rest: 60, perHand: true },
    ],
  },
  {
    key: 'wed',
    dow: 2,
    title: 'Legs',
    focus: 'Quads, hamstrings, calves',
    exercises: [
      { id: 'hack', name: 'Hack squat', sets: 4, reps: '6', rest: 180, main: true, alt: { name: 'Leg press' }, note: 'Hack squat and leg press are interchangeable. Each is logged on its own, so compare loads only within the same version.' },
      { id: 'bss', name: 'Dumbbell Bulgarian split squat', sets: 3, reps: '8-10', rest: 120, perLeg: true, perHand: true },
      { id: 'rdl', name: 'Romanian deadlift', sets: 3, reps: '8-10', rest: 150 },
      { id: 'leg-curl', name: 'Seated leg curl', sets: 3, reps: '10-12', rest: 90 },
      { id: 'calf-stand', name: 'Standing calf raise', sets: 4, reps: '8-12', rest: 60 },
      { id: 'leg-raise', name: 'Hanging leg raise', sets: 3, reps: '10-15', rest: 60, bw: true },
    ],
  },
  {
    key: 'thu',
    dow: 3,
    title: 'Upper, volume',
    focus: 'Chest, back, shoulders, arms',
    exercises: [
      { id: 'inc-bb', name: 'Incline barbell press', sets: 4, reps: '6-8', rest: 150 },
      { id: 'cs-row', name: 'Chest-supported row', sets: 4, reps: '8-10', rest: 120 },
      { id: 'db-sp', name: 'Seated dumbbell shoulder press', sets: 3, reps: '8-10', rest: 120, perHand: true },
      { id: 'pulldown', name: 'Lat pulldown', sets: 3, reps: '10-12', rest: 90 },
      { id: 'db-lat', name: 'Dumbbell lateral raise', sets: 4, reps: '12-20', rest: 60, perHand: true },
      { id: 'cable-fly', name: 'Cable fly', sets: 3, reps: '12-15', rest: 60 },
      { id: 'ss-curl', name: 'Superset A: cable curl', sets: 3, reps: '10-12', rest: 30, burnout: true, note: 'Alternate with triceps pushdown. Burnout: one extra 20-25 rep set at about half the weight, 1 rep left. Skipped on deload weeks.' },
      { id: 'ss-push', name: 'Superset B: triceps pushdown', sets: 3, reps: '10-12', rest: 75, burnout: true },
      { id: 'ab-wheel', name: 'Ab wheel', sets: 3, reps: '10-15', rest: 60, bw: true },
    ],
  },
  {
    key: 'fri',
    dow: 4,
    title: 'Lower + conditioning',
    focus: 'Deadlift, glutes, calves',
    exercises: [
      { id: 'deadlift', name: 'Conventional deadlift', sets: 4, reps: '6', rest: 210, main: true, maxSets: 3, note: 'Three sets at most. No extra deadlift sets at PT.' },
      { id: 'lunge', name: 'Walking lunge', sets: 3, reps: '10', rest: 90, perLeg: true, perHand: true },
      { id: 'hip-thrust', name: 'Barbell hip thrust', sets: 3, reps: '8-10', rest: 120 },
      { id: 'calf-seat', name: 'Seated calf raise', sets: 3, reps: '12-15', rest: 60 },
    ],
  },
];

// ---------------------------------------------------------------- weeks

export type WeekKind = 'build' | 'deload' | 'retest';
export type MainRow = { reps: string; pct: number };

export type WeekInfo = {
  n: number;
  block: number;
  kind: WeekKind;
  label: string; // short grid label
  left: string; // reps left in the tank
  main: MainRow[];
  dietBreak?: boolean;
  blurb: string;
};

const rows = (sets: number, reps: string, pct = 100): MainRow[] => Array.from({ length: sets }, () => ({ reps, pct }));

function builtinWeek(n: number): WeekInfo | undefined {
  if (n < 1 || n > 16) return undefined;
  const mk = (block: number, kind: WeekKind, label: string, left: string, main: MainRow[], blurb: string, extra: Partial<WeekInfo> = {}): WeekInfo => ({ n, block, kind, label, left, main, blurb, ...extra });
  switch (n) {
    case 1: return mk(1, 'build', '4×6 · 3 left', '3', rows(4, '6'), 'Block 1, week 1. Leave 3 reps in the tank on every main set.');
    case 2: return mk(1, 'build', '4×6 · 2 left', '2', rows(4, '6'), 'Block 1, week 2. Add weight if week 1 was clean.');
    case 3: return mk(1, 'build', '4×6 · 1 left', '1', rows(4, '6'), 'Block 1, week 3. Hardest week of the block.');
    case 4: return mk(1, 'deload', 'Deload', '4+', rows(2, '6', 90), 'Deload. Half the main sets, about 10% lighter, accessories cut to half.');
    case 5: return mk(2, 'build', '5×4 · 2 left', '2', rows(5, '4'), 'Block 2, week 1. Heavier, five sets of four.');
    case 6: return mk(2, 'build', '5×4 · 2 left', '2', rows(5, '4'), 'Block 2, week 2.');
    case 7: return mk(2, 'build', '5×4 · 1 left', '1', rows(5, '4'), 'Block 2, week 3.');
    case 8: return mk(2, 'deload', 'Deload + break', '4+', rows(3, '4', 90), 'Deload and diet break. Eat at maintenance, about +300 kcal a day.', { dietBreak: true });
    case 9: return mk(3, 'build', '4×5 · 2 left', '2', rows(4, '5'), 'Block 3, week 1.');
    case 10: return mk(3, 'build', '4×5 · 1 left', '1', rows(4, '5'), 'Block 3, week 2.');
    case 11: return mk(3, 'build', '4×5 · 1 left', '1', rows(4, '5'), 'Block 3, week 3.');
    case 12: return mk(3, 'deload', 'Deload', '4+', rows(2, '5', 90), 'Deload. Half the sets, about 10% lighter.');
    case 13: return mk(4, 'build', 'Top 3 · 2 left', '2', [{ reps: '3', pct: 100 }, { reps: '5', pct: 92 }, { reps: '5', pct: 92 }], 'Block 4. One top set of 3, then two sets of 5 at 8% less.');
    case 14: return mk(4, 'build', 'Top 3 · 1 left', '1', [{ reps: '3', pct: 100 }, { reps: '5', pct: 92 }, { reps: '5', pct: 92 }], 'Block 4, week 2.');
    case 15: return mk(4, 'build', 'Top 3 · 1 left', '1', [{ reps: '3', pct: 100 }, { reps: '5', pct: 92 }, { reps: '5', pct: 92 }], 'Block 4, week 3.');
    default: return mk(4, 'retest', 'Retest', '0-1', [{ reps: '3-5', pct: 100 }], 'Retest. One top set of 3 to 5 on each main lift. Take photos.');
  }
}

/** A training program: the weekly sessions plus a table with one entry per week. */
export type Program = {
  name: string;
  author?: string;
  days: Day[];
  weeks: WeekInfo[];
};

export const BUILTIN: Program = {
  name: '16-week cut',
  days: BUILTIN_DAYS,
  weeks: Array.from({ length: 16 }, (_, i) => builtinWeek(i + 1)!),
};

/** The program in use. Replaced by the store whenever the saved state changes. */
let current: Program = BUILTIN;
export let DAYS: Day[] = current.days;

export function setProgram(p: Program | undefined) {
  current = p ?? BUILTIN;
  DAYS = current.days;
}
export const getProgram = (): Program => current;
export const programWeeks = (): number => current.weeks.length;
export const hasProgram = (): boolean => current.days.length > 0 && current.weeks.length > 0;

export const dayByDow = (d: number): Day | undefined => DAYS.find((x) => x.dow === d);
export const dayByKey = (k: string): Day | undefined => DAYS.find((x) => x.key === k);

export function weekInfo(n: number): WeekInfo | undefined {
  return current.weeks[n - 1];
}

export function weekStart(programStart: string, n: number): string {
  return addDays(programStart, (n - 1) * 7);
}

/** 0 before the program starts (or with no program), 1..N during, N+1 after. */
export function weekNumber(programStart: string, date: string): number {
  const n = current.weeks.length;
  if (!n) return 0;
  const d = diffDays(date, programStart);
  if (d < 0) return 0;
  return Math.min(n + 1, Math.floor(d / 7) + 1);
}

// ---------------------------------------------------------------- planned sets

export type PlannedSet = { reps: string; pct?: number; tag?: 'burnout' };

export function plannedSets(ex: Ex, week: number): PlannedSet[] {
  const w = weekInfo(week);
  if (ex.main) {
    const base = w && w.main.length ? w.main : w?.kind === 'deload' ? rows(Math.ceil(ex.sets / 2), ex.reps, 90) : rows(ex.sets, ex.reps);
    const capped = ex.maxSets ? base.slice(0, ex.maxSets) : base;
    return capped.map((r) => ({ reps: r.reps, pct: r.pct }));
  }
  const deload = w?.kind === 'deload';
  const n = deload ? Math.ceil(ex.sets / 2) : ex.sets;
  const list: PlannedSet[] = Array.from({ length: n }, () => ({ reps: ex.reps, pct: deload ? 90 : undefined }));
  if (ex.burnout && !deload) list.push({ reps: '20-25', pct: 50, tag: 'burnout' });
  return list;
}

export const firstRep = (reps: string): number => parseInt(reps, 10) || 0;

// ---------------------------------------------------------------- macros

export const isTrainingDay = (date: string): boolean => (DAYS.length ? DAYS.some((d) => d.dow === dow(date)) : dow(date) <= 4);

export function targetsFor(date: string, targets: { train: Macro; rest: Macro }, programStart: string): Macro & { dietBreak: boolean } {
  const base = isTrainingDay(date) ? targets.train : targets.rest;
  const wk = weekNumber(programStart, date);
  const w = weekInfo(wk);
  if (w?.dietBreak) return { p: base.p, c: base.c + 75, f: base.f, dietBreak: true };
  return { ...base, dietBreak: false };
}

export const DEFAULTS = {
  programStart: '2026-12-21',
  calStart: '2026-12-15',
  resetDate: '2026-12-27',
  goalLb: 160,
  goalDate: '2027-04-11',
  targets: {
    train: { p: 190, c: 240, f: 65 },
    rest: { p: 190, c: 140, f: 70 },
  },
  calorieFloor: 1900,
};
