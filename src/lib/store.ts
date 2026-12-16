import { useSyncExternalStore } from 'react';
import { DEFAULTS, setProgram } from './plan';
import { parseProgram } from './program';
import { addDays, uid, ymd } from './dates';
import type { Program } from './plan';
import { kcalOf, type AppState, type Daily, type FoodEntry, type Macro, type Meas, type PTLog, type SavedFood, type SavedMeal, type Session, type Settings } from './types';

const KEY = 'ft.v1';

function fresh(): AppState {
  return {
    v: 1,
    settings: { ...DEFAULTS, setupDone: false, targets: { train: { ...DEFAULTS.targets.train }, rest: { ...DEFAULTS.targets.rest } } },
    weights: [],
    meas: [],
    daily: [],
    food: [],
    savedFoods: [],
    savedMeals: [],
    sessions: [],
    pt: [],
    restDays: [],
  };
}

/** Fill any missing fields so older backups and partial imports keep working. */
export function normalize(raw: unknown): AppState {
  const base = fresh();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppState>;
  return {
    v: 1,
    settings: {
      ...base.settings,
      ...(r.settings ?? {}),
      // Anything saved before first-run setup existed counts as set up.
      setupDone: r.settings ? r.settings.setupDone ?? true : false,
      targets: {
        train: { ...base.settings.targets.train, ...(r.settings?.targets?.train ?? {}) },
        rest: { ...base.settings.targets.rest, ...(r.settings?.targets?.rest ?? {}) },
      },
    },
    weights: Array.isArray(r.weights) ? r.weights : [],
    meas: Array.isArray(r.meas) ? r.meas : [],
    daily: Array.isArray(r.daily) ? r.daily : [],
    food: Array.isArray(r.food) ? r.food : [],
    savedFoods: Array.isArray(r.savedFoods) ? r.savedFoods : [],
    savedMeals: Array.isArray(r.savedMeals) ? r.savedMeals : [],
    sessions: Array.isArray(r.sessions) ? r.sessions : [],
    pt: Array.isArray(r.pt) ? r.pt : [],
    restDays: Array.isArray(r.restDays) ? r.restDays : [],
    program: r.program ? parseProgram(r.program).program : undefined,
  };
}

function load(): AppState {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return normalize(JSON.parse(s));
  } catch {
    /* fall through to a fresh state */
  }
  return fresh();
}

let state: AppState = load();
setProgram(state.program);
const listeners = new Set<() => void>();
export let saveError = false;

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveError = false;
  } catch {
    saveError = true;
  }
}

export function update(fn: (s: AppState) => AppState) {
  state = fn(state);
  setProgram(state.program);
  persist();
  listeners.forEach((l) => l());
}

export function replaceState(next: AppState) {
  update(() => normalize(next));
}

export function getState(): AppState {
  return state;
}

export function useStore(): AppState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}

// ---------------------------------------------------------------- helpers

const upsertBy = <T,>(list: T[], item: T, same: (a: T) => boolean): T[] => {
  const i = list.findIndex(same);
  if (i < 0) return [...list, item];
  const next = list.slice();
  next[i] = item;
  return next;
};

// ---------------------------------------------------------------- actions

export const actions = {
  setSettings(patch: Partial<Settings>) {
    update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  },

  logWeight(date: string, lb: number) {
    update((s) => ({ ...s, weights: upsertBy(s.weights, { date, lb }, (w) => w.date === date).sort((a, b) => a.date.localeCompare(b.date)) }));
  },
  deleteWeight(date: string) {
    update((s) => ({ ...s, weights: s.weights.filter((w) => w.date !== date) }));
  },

  logMeas(m: Meas) {
    update((s) => {
      const prev = s.meas.find((x) => x.date === m.date);
      const merged = { ...prev, ...m };
      return { ...s, meas: upsertBy(s.meas, merged, (x) => x.date === m.date).sort((a, b) => a.date.localeCompare(b.date)) };
    });
  },

  setDaily(date: string, patch: Partial<Daily>) {
    update((s) => {
      const prev = s.daily.find((d) => d.date === date) ?? { date };
      return { ...s, daily: upsertBy(s.daily, { ...prev, ...patch }, (d) => d.date === date) };
    });
  },

  addFood(e: Omit<FoodEntry, 'id'>): string {
    const id = uid();
    update((s) => ({ ...s, food: [...s.food, { ...e, id }] }));
    return id;
  },
  addFoods(list: Omit<FoodEntry, 'id'>[]): string[] {
    const ids = list.map(() => uid());
    update((s) => ({ ...s, food: [...s.food, ...list.map((e, i) => ({ ...e, id: ids[i] }))] }));
    return ids;
  },
  updateFood(id: string, patch: Partial<FoodEntry>) {
    update((s) => ({ ...s, food: s.food.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  },
  deleteFood(id: string) {
    update((s) => ({ ...s, food: s.food.filter((f) => f.id !== id) }));
  },

  saveFood(f: Omit<SavedFood, 'id'>) {
    update((s) => {
      const dup = s.savedFoods.find((x) => x.name.toLowerCase() === f.name.toLowerCase() && (x.barcode ?? '') === (f.barcode ?? ''));
      if (dup) return { ...s, savedFoods: s.savedFoods.map((x) => (x.id === dup.id ? { ...f, id: dup.id } : x)) };
      return { ...s, savedFoods: [...s.savedFoods, { ...f, id: uid() }] };
    });
  },
  deleteSavedFood(id: string) {
    update((s) => ({ ...s, savedFoods: s.savedFoods.filter((f) => f.id !== id) }));
  },
  saveMeal(m: Omit<SavedMeal, 'id'>) {
    update((s) => ({ ...s, savedMeals: [...s.savedMeals, { ...m, id: uid() }] }));
  },
  deleteSavedMeal(id: string) {
    update((s) => ({ ...s, savedMeals: s.savedMeals.filter((m) => m.id !== id) }));
  },

  saveSession(sess: Session) {
    update((s) => ({ ...s, sessions: upsertBy(s.sessions, sess, (x) => x.id === sess.id) }));
  },
  deleteSession(id: string) {
    update((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
  },

  logPT(p: PTLog) {
    update((s) => ({ ...s, pt: upsertBy(s.pt, p, (x) => x.date === p.date) }));
  },

  toggleRestDay(date: string, on: boolean) {
    update((s) => ({ ...s, restDays: on ? [...new Set([...s.restDays, date])].sort() : s.restDays.filter((d) => d !== date) }));
  },

  markBackup() {
    update((s) => ({ ...s, settings: { ...s.settings, lastBackup: ymd() } }));
  },

  wipe() {
    update(() => fresh());
  },

  setProgramData(p: Program | undefined) {
    update((s) => ({ ...s, program: p }));
  },

  /** Finish first-run setup: goals, macros, program and the calibration window. */
  completeSetup(i: { weight?: number; goalLb: number; goalDate: string; train: Macro; rest: Macro; program?: Program; programStart: string; today: string }) {
    update((s) => {
      const lowest = Math.min(kcalOf(i.train), kcalOf(i.rest));
      return {
        ...s,
        settings: {
          ...s.settings,
          goalLb: i.goalLb,
          goalDate: i.goalDate,
          targets: { train: i.train, rest: i.rest },
          programStart: i.programStart,
          calStart: i.today,
          resetDate: addDays(i.today, 13),
          calorieFloor: Math.max(1200, Math.round((lowest - 300) / 50) * 50),
          resetApplied: undefined,
          setupDone: true,
        },
        program: i.program,
        weights: i.weight ? upsertBy(s.weights, { date: i.today, lb: i.weight }, (w) => w.date === i.today) : s.weights,
      };
    });
  },
};
