import { addDays, dow, range } from './dates';
import { DAYS, isTrainingDay, programWeeks, targetsFor, weekNumber, type Day } from './plan';
import type { AppState, Macro } from './types';

// The plan is a fixed order of sessions each week. A "rest day" blocks a date and every
// later movable session slides to the next free date. A session planned for Friday stays on
// Friday (PT day) unless Friday itself is the rest day. Sessions that no longer fit by
// Sunday are dropped.

type Key = Day['key'];

export type Slot = {
  date: string;
  key: Key | null; // null = no lifting
  rest: boolean; // a rest day the user took
  moved: boolean; // not on its usual weekday
};

export type WeekSchedule = { slots: Slot[]; dropped: Key[] };

export const mondayOf = (date: string) => addDays(date, -dow(date));

type DoneSession = { dayKey: string; date: string };

export function weekSchedule(monday: string, restDays: string[], done: DoneSession[] = []): WeekSchedule {
  const ORDER: Key[] = [...DAYS].sort((a, b) => a.dow - b.dow).map((d) => d.key);
  const dowOf = (k: Key) => DAYS.find((d) => d.key === k)?.dow ?? 0;
  const anchor: Key | undefined = DAYS.find((d) => d.dow === 4)?.key;
  const dates = range(monday, addDays(monday, 6));
  const blocked = new Set(restDays.filter((d) => dates.includes(d)));
  const assigned = new Map<string, Key>(); // date -> key
  const placed = new Set<Key>();

  // Sessions already done or started keep the date they happened on.
  for (const s of done) {
    const k = s.dayKey as Key;
    if (ORDER.includes(k) && dates.includes(s.date) && !placed.has(k) && !assigned.has(s.date)) {
      assigned.set(s.date, k);
      placed.add(k);
    }
  }

  const friDate = dates[4];
  const fridayFree = !!anchor && !blocked.has(friDate);
  const movable: Key[] = fridayFree ? ORDER.filter((k) => k !== anchor) : [...ORDER];
  const dropped: Key[] = [];
  let last = -1;

  for (const k of movable) {
    if (placed.has(k)) {
      const d = [...assigned.entries()].find(([, v]) => v === k)![0];
      last = Math.max(last, dates.indexOf(d));
      continue;
    }
    let spot = -1;
    for (let i = last + 1; i < 7; i++) {
      if (blocked.has(dates[i]) || assigned.has(dates[i])) continue;
      if (fridayFree && i === 4 && !placed.has(anchor!)) continue; // Friday is reserved for Friday's session
      spot = i;
      break;
    }
    if (spot < 0) {
      dropped.push(k);
      continue;
    }
    assigned.set(dates[spot], k);
    placed.add(k);
    last = spot;
  }

  if (fridayFree && !placed.has(anchor!)) {
    let spot = -1;
    for (let i = 4; i < 7; i++) {
      if (!assigned.has(dates[i]) && !blocked.has(dates[i])) {
        spot = i;
        break;
      }
    }
    if (spot < 0) dropped.push(anchor!);
    else assigned.set(dates[spot], anchor!);
  }

  const slots: Slot[] = dates.map((date, i) => {
    const key = assigned.get(date) ?? null;
    return { date, key, rest: blocked.has(date), moved: key !== null && dowOf(key) !== i };
  });
  return { slots, dropped };
}

export function scheduleFor(s: AppState, date: string, extraRest: string[] = []): WeekSchedule | undefined {
  const wk = weekNumber(s.settings.programStart, date);
  if (wk < 1 || wk > programWeeks()) return undefined;
  const monday = mondayOf(date);
  const done = s.sessions.filter((x) => x.date >= monday && x.date <= addDays(monday, 6)).map((x) => ({ dayKey: x.dayKey, date: x.date }));
  return weekSchedule(monday, [...s.restDays, ...extraRest], done);
}

/** The plan day scheduled on a date, or undefined for a rest day, weekend gap or outside the program. */
export function dayOn(s: AppState, date: string): Day | undefined {
  const sch = scheduleFor(s, date);
  const key = sch?.slots.find((x) => x.date === date)?.key;
  return key ? DAYS.find((d) => d.key === key) : undefined;
}

export function isTrainingOn(s: AppState, date: string): boolean {
  const sch = scheduleFor(s, date);
  if (!sch) return isTrainingDay(date); // before and after the program: weekday pattern
  return sch.slots.find((x) => x.date === date)?.key != null;
}

/** Macro targets for a date. A day with a session uses training macros, a rest day uses rest macros. */
export function targetsOn(s: AppState, date: string): Macro & { dietBreak: boolean } {
  const base = targetsFor(date, s.settings.targets, s.settings.programStart); // weekday pattern
  const training = isTrainingOn(s, date);
  if (training === isTrainingDay(date)) return base;
  // A session moved onto the weekend (or off a weekday): swap the day type, keep the diet-break carbs.
  const t = training ? s.settings.targets.train : s.settings.targets.rest;
  return { p: t.p, c: t.c + (base.dietBreak ? 75 : 0), f: t.f, dietBreak: base.dietBreak };
}

export const isRestTaken = (s: AppState, date: string) => s.restDays.includes(date);

/** Can this date be switched to a rest day? Not if a workout was started or finished on it. */
export function canRest(s: AppState, date: string): boolean {
  const wk = weekNumber(s.settings.programStart, date);
  if (wk < 1 || wk > programWeeks()) return false;
  return !s.sessions.some((x) => x.date === date && x.exercises.some((e) => e.sets.some((t) => t.done)));
}
