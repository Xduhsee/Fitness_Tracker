import type { Program } from './plan';

export type Macro = { p: number; c: number; f: number };

export const kcalOf = (m: Macro, other = 0) => Math.round(m.p * 4 + m.c * 4 + m.f * 9 + other);

export type FoodSource = 'manual' | 'scan' | 'search' | 'saved' | 'quick' | 'copy';

export type FoodEntry = {
  id: string;
  date: string;
  meal: number; // 1-based
  t: string; // HH:MM when added
  name: string;
  grams?: number;
  p: number;
  c: number;
  f: number;
  other?: number; // extra kcal, e.g. alcohol
  kcal: number;
  src: FoodSource;
};

/** A reusable food. Macros are per 100 g when `per100` is set, otherwise per serving. */
export type SavedFood = {
  id: string;
  name: string;
  per100?: Macro;
  serving?: Macro;
  servingLabel?: string;
  barcode?: string;
};

export type SavedMeal = {
  id: string;
  name: string;
  items: { name: string; grams?: number; p: number; c: number; f: number; other?: number }[];
};

export type SetLog = { lb: number; reps: number; left?: number; tag?: 'burnout' | 'warmup'; done: boolean; pct?: number };

export type ExLog = {
  exId: string;
  name: string;
  version?: string; // e.g. "Leg press" when swapped
  sets: SetLog[];
};

export type Session = {
  id: string;
  date: string;
  dayKey: string; // plan day key or "free"
  title: string;
  week: number; // 0 = before the program starts
  startedAt: number;
  finishedAt?: number;
  exercises: ExLog[];
  note?: string;
};

export type Weigh = { date: string; lb: number };
export type Meas = { date: string; waist?: number; chest?: number; arm?: number };

export type Daily = {
  date: string;
  water?: number; // fl oz
  steps?: number; // no longer shown; kept so old backups still load
  sleep?: number; // hours
  walk?: boolean;
  pain?: string;
};

export type PTLog = { date: string; extraSets: number; extraMin: number; note?: string };

export type Settings = {
  programStart: string; // first Monday of week 1
  calStart: string;
  resetDate: string;
  goalLb: number;
  goalDate: string;
  targets: { train: Macro; rest: Macro };
  calorieFloor: number;
  resetApplied?: string;
  lastBackup?: string;
  conditioning?: boolean; // show the incline-walk and Friday PT cards (on unless turned off)
  setupDone?: boolean; // false until first-run setup is finished
};

export type AppState = {
  v: 1;
  settings: Settings;
  weights: Weigh[];
  meas: Meas[];
  daily: Daily[];
  food: FoodEntry[];
  savedFoods: SavedFood[];
  savedMeals: SavedMeal[];
  sessions: Session[];
  pt: PTLog[];
  restDays: string[]; // dates the user took off; the week's sessions slide forward
  program?: Program; // a custom training program; absent means the built-in 16-week cut
};

export type PhotoMeta = { id: string; date: string; label: 'Front' | 'Side' | 'Back'; };
