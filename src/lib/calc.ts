import { addDays, diffDays, dow, fmtShort, range } from './dates';
import { dayByKey, programWeeks, weekNumber } from './plan';
import { scheduleFor, targetsOn } from './schedule';
import { kcalOf } from './types';
import type { AppState, Daily, FoodEntry, Macro, Session, Settings, Weigh } from './types';

export const r1 = (n: number) => Math.round(n * 10) / 10;
export const r0 = (n: number) => Math.round(n);

// ---------------------------------------------------------------- food

export function foodOn(s: AppState, date: string): FoodEntry[] {
  return s.food.filter((f) => f.date === date);
}

export function totals(list: FoodEntry[]): Macro & { kcal: number } {
  let p = 0, c = 0, f = 0, kcal = 0;
  for (const e of list) {
    p += e.p;
    c += e.c;
    f += e.f;
    kcal += e.kcal;
  }
  return { p: r1(p), c: r1(c), f: r1(f), kcal: r0(kcal) };
}

export const scale = (per100: Macro, grams: number): Macro => ({
  p: r1((per100.p * grams) / 100),
  c: r1((per100.c * grams) / 100),
  f: r1((per100.f * grams) / 100),
});

export function targetKcal(m: Macro): number {
  return kcalOf(m);
}

// ---------------------------------------------------------------- weight

export function weightOn(ws: Weigh[], date: string): number | undefined {
  return ws.find((w) => w.date === date)?.lb;
}

/** Average of weigh-ins in the 7 days ending on `date` (needs at least one). */
export function avg7(ws: Weigh[], date: string): number | undefined {
  const from = addDays(date, -6);
  const xs = ws.filter((w) => w.date >= from && w.date <= date);
  if (!xs.length) return undefined;
  return xs.reduce((a, w) => a + w.lb, 0) / xs.length;
}

/** Change in 7-day average vs. the 7 days before, in lb. Needs at least 4 weigh-ins in each window. */
export function weekDelta(ws: Weigh[], date: string): number | undefined {
  const count = (end: string) => ws.filter((w) => w.date >= addDays(end, -6) && w.date <= end).length;
  if (count(date) < 4 || count(addDays(date, -7)) < 4) return undefined;
  const a = avg7(ws, date);
  const b = avg7(ws, addDays(date, -7));
  if (a === undefined || b === undefined) return undefined;
  return a - b;
}

/** Least-squares slope of weight over a window, in lb per week. */
export function slopePerWeek(ws: Weigh[], from: string, to: string): number | undefined {
  const xs = ws.filter((w) => w.date >= from && w.date <= to);
  if (xs.length < 5) return undefined;
  const t0 = xs[0].date;
  const pts = xs.map((w) => [diffDays(w.date, t0), w.lb] as const);
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let num = 0, den = 0;
  for (const [x, y] of pts) {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  }
  if (den === 0) return undefined;
  return (num / den) * 7;
}

// ---------------------------------------------------------------- calibration

export type Calibration = {
  days: number; // days with food logged in window
  avgKcal?: number;
  slope?: number; // lb/week (negative when losing)
  maintenance?: number;
  suggested?: number; // maintenance - 300
  ready: boolean;
  reason?: string;
};

export function calibration(s: AppState, today: string): Calibration {
  const { calStart, resetDate } = s.settings;
  const to = today < resetDate ? today : resetDate;
  const dates = range(calStart, to);
  const logged = dates.filter((d) => s.food.some((f) => f.date === d));
  const kcals = logged.map((d) => totals(foodOn(s, d)).kcal).filter((k) => k > 0);
  const slope = slopePerWeek(s.weights, calStart, to);
  const avgKcal = kcals.length ? kcals.reduce((a, b) => a + b, 0) / kcals.length : undefined;
  const base: Calibration = { days: kcals.length, avgKcal, slope, ready: false };
  if (kcals.length < 7) return { ...base, reason: `Log food on at least 7 days (${kcals.length} so far).` };
  if (slope === undefined) return { ...base, reason: 'Weigh in on at least 5 days.' };
  const maintenance = avgKcal! + 500 * -slope;
  return { ...base, maintenance: r0(maintenance), suggested: r0(maintenance - 300), ready: true };
}

/** Shift carbs equally on both day types so the weekly average lands on `avgTarget`. */
export function retarget(settings: Settings, avgTarget: number): Settings['targets'] {
  const { train, rest } = settings.targets;
  const avgNow = (kcalOf(train) * 5 + kcalOf(rest) * 2) / 7;
  const grams = Math.round((avgTarget - avgNow) / 4 / 5) * 5;
  return {
    train: { ...train, c: Math.max(0, train.c + grams) },
    rest: { ...rest, c: Math.max(0, rest.c + grams) },
  };
}

export const weeklyAvgKcal = (t: Settings['targets']) => r0((kcalOf(t.train) * 5 + kcalOf(t.rest) * 2) / 7);

// ---------------------------------------------------------------- sessions & lifts

export const est1RM = (lb: number, reps: number) => (reps <= 1 ? lb : lb * (1 + reps / 30));

export function liftKey(exId: string, version?: string) {
  return version ? `${exId}::${version}` : exId;
}

export type LiftPoint = { date: string; lb: number; reps: number; e1rm: number; sessionId: string };

export function liftHistory(sessions: Session[]): Map<string, { name: string; points: LiftPoint[] }> {
  const out = new Map<string, { name: string; points: LiftPoint[] }>();
  const sorted = sessions.slice().sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  for (const sess of sorted) {
    for (const ex of sess.exercises) {
      const done = ex.sets.filter((x) => x.done && x.tag !== 'warmup' && x.tag !== 'burnout' && x.reps > 0);
      if (!done.length) continue;
      const best = done.reduce((a, b) => (est1RM(b.lb, b.reps) > est1RM(a.lb, a.reps) ? b : a));
      const k = liftKey(ex.exId, ex.version);
      const entry = out.get(k) ?? { name: ex.version ?? ex.name, points: [] };
      entry.points.push({ date: sess.date, lb: best.lb, reps: best.reps, e1rm: r1(est1RM(best.lb, best.reps)), sessionId: sess.id });
      out.set(k, entry);
    }
  }
  return out;
}

/** Sets from the most recent earlier session that logged this lift. */
export function lastSets(sessions: Session[], exId: string, version: string | undefined, before: string) {
  const prior = sessions
    .filter((s) => s.date < before || (s.date === before && s.finishedAt))
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);
  for (const s of prior) {
    const ex = s.exercises.find((e) => e.exId === exId && (e.version ?? '') === (version ?? ''));
    const sets = ex?.sets.filter((x) => x.done && x.tag !== 'warmup') ?? [];
    if (sets.length) return { date: s.date, sets };
  }
  return undefined;
}

export function sessionVolume(s: Session): number {
  return r0(s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).reduce((b, x) => b + x.lb * x.reps, 0), 0));
}

// ---------------------------------------------------------------- report

export type Report = {
  date: string;
  avgWeight?: number;
  weightDelta?: number;
  waist?: number;
  waistChange?: number;
  avgKcal?: number;
  avgP?: number;
  avgC?: number;
  avgF?: number;
  loggedDays: number;
  proteinDays: number;
  sessions: number;
  planned: number;
  restTaken: string[];
  topSets: { name: string; lb: number; reps: number; left?: number }[];
  sleep?: number;
  pt?: { extraSets: number; extraMin: number };
  pain: string[];
  week: number;
};

export function buildReport(s: AppState, date: string): Report {
  const from = addDays(date, -6);
  const days = range(from, date);
  const wk = weekNumber(s.settings.programStart, date);

  const dayTotals = days.map((d) => ({ d, t: totals(foodOn(s, d)) })).filter((x) => x.t.kcal > 0);
  const n = dayTotals.length;
  const mean = (f: (t: ReturnType<typeof totals>) => number) => (n ? r0(dayTotals.reduce((a, x) => a + f(x.t), 0) / n) : undefined);

  const proteinDays = dayTotals.filter((x) => x.t.p >= targetsOn(s, x.d).p - 5).length;

  const sessions = s.sessions.filter((x) => x.date >= from && x.date <= date && x.finishedAt);
  const main = new Map<string, { name: string; lb: number; reps: number; left?: number }>();
  for (const sess of sessions) {
    const day = dayByKey(sess.dayKey);
    for (const ex of sess.exercises) {
      const isMain = day?.exercises.find((e) => e.id === ex.exId)?.main;
      if (!isMain) continue;
      for (const st of ex.sets) {
        if (!st.done || st.tag) continue;
        const key = ex.version ?? ex.name;
        const cur = main.get(key);
        if (!cur || est1RM(st.lb, st.reps) > est1RM(cur.lb, cur.reps)) main.set(key, { name: key, lb: st.lb, reps: st.reps, left: st.left });
      }
    }
  }

  const dd: Daily[] = s.daily.filter((x) => x.date >= from && x.date <= date);
  const sleeps = dd.filter((x) => x.sleep).map((x) => x.sleep!);
  const pt = s.pt.filter((x) => x.date >= from && x.date <= date);
  const meas = s.meas.filter((m) => m.waist !== undefined && m.date <= date);
  const lastW = meas[meas.length - 1];
  const prevW = meas.length > 1 ? meas[meas.length - 2] : undefined;

  return {
    date,
    avgWeight: avg7(s.weights, date) !== undefined ? r1(avg7(s.weights, date)!) : undefined,
    weightDelta: weekDelta(s.weights, date) !== undefined ? r1(weekDelta(s.weights, date)!) : undefined,
    waist: lastW?.waist,
    waistChange: lastW && prevW ? r1(lastW.waist! - prevW.waist!) : undefined,
    avgKcal: mean((t) => t.kcal),
    avgP: mean((t) => t.p),
    avgC: mean((t) => t.c),
    avgF: mean((t) => t.f),
    loggedDays: n,
    proteinDays,
    sessions: sessions.length,
    planned: scheduleFor(s, date) ? scheduleFor(s, date)!.slots.filter((x) => x.key).length : 5,
    restTaken: s.restDays.filter((d) => d >= from && d <= date),
    topSets: [...main.values()],
    sleep: sleeps.length ? r1(sleeps.reduce((a, b) => a + b, 0) / sleeps.length) : undefined,
    pt: pt.length ? { extraSets: pt.reduce((a, b) => a + b.extraSets, 0), extraMin: pt.reduce((a, b) => a + b.extraMin, 0) } : undefined,
    pain: dd.filter((x) => x.pain).map((x) => `${fmtShort(x.date)}: ${x.pain}`),
    week: wk,
  };
}

export function reportText(r: Report): string {
  const L: string[] = [];
  L.push(`CHECK-IN · ${fmtShort(addDays(r.date, -6))} to ${fmtShort(r.date)}${r.week >= 1 && r.week <= programWeeks() ? ` · Week ${r.week}` : ''}`);
  L.push(`Avg weight: ${r.avgWeight ?? 'n/a'} lb${r.weightDelta !== undefined ? ` (${r.weightDelta > 0 ? '+' : ''}${r.weightDelta} vs last week)` : ''}`);
  L.push(`Waist: ${r.waist ?? 'n/a'} in${r.waistChange !== undefined ? ` (${r.waistChange > 0 ? '+' : ''}${r.waistChange})` : ''}`);
  L.push(`Avg intake: ${r.avgKcal ?? 'n/a'} kcal · ${r.avgP ?? '-'}P / ${r.avgC ?? '-'}C / ${r.avgF ?? '-'}F (${r.loggedDays}/7 days logged)`);
  L.push(`Protein on target: ${r.proteinDays}/${r.loggedDays || 7} days`);
  L.push(`Sessions: ${r.sessions}/${r.planned}${r.planned < 5 ? ' (schedule shifted)' : ''}`);
  if (r.restTaken.length) L.push(`Rest days taken: ${r.restTaken.map(fmtShort).join(', ')}`);
  if (r.topSets.length) L.push(`Top sets: ${r.topSets.map((t) => `${t.name} ${t.lb}×${t.reps}${t.left !== undefined ? ` (${t.left} left)` : ''}`).join(', ')}`);
  L.push(`Sleep: ${r.sleep ?? 'n/a'} h avg`);
  if (r.pt) L.push(`Friday extras: ${r.pt.extraSets} sets, ${r.pt.extraMin} min`);
  L.push(`Pain or issues: ${r.pain.length ? r.pain.join('; ') : 'none'}`);
  return L.join('\n');
}

// ---------------------------------------------------------------- misc

export function lastSaturday(today: string): string {
  const d = dow(today); // Sat = 5
  return addDays(today, d >= 5 ? 5 - d : -(d + 2));
}

export function streakDaysLogged(s: AppState, today: string): number {
  let n = 0;
  for (let d = today; s.food.some((f) => f.date === d); d = addDays(d, -1)) n++;
  return n;
}
