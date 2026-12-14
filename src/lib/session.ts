import { lastSets } from './calc';
import { uid } from './dates';
import { dayByKey, firstRep, plannedSets, weekInfo, type Day, type Ex } from './plan';
import type { ExLog, Session, SetLog } from './types';

export const round5 = (n: number) => Math.round(n / 5) * 5;

export const FREE = 'free';

/** The plan definition behind a logged exercise, or a plain fallback for custom ones. */
export function defFor(sess: Session, ex: ExLog): Ex {
  const found = dayByKey(sess.dayKey)?.exercises.find((e) => e.id === ex.exId);
  return found ?? { id: ex.exId, name: ex.name, sets: 3, reps: '8-12', rest: 90 };
}

export function leftTarget(week: number): number | undefined {
  const w = weekInfo(week);
  if (!w) return undefined;
  const n = parseInt(w.left, 10);
  return Number.isFinite(n) ? n : undefined;
}

/** Sets for one exercise, filled from last time. */
export function buildSets(ex: Ex, week: number, version: string | undefined, sessions: Session[], date: string): SetLog[] {
  const planned = plannedSets(ex, week);
  const last = lastSets(sessions, ex.id, version, date);
  const work = last?.sets.filter((s) => !s.tag) ?? [];
  const topLb = work.length ? Math.max(...work.map((s) => s.lb)) : 0;
  const left = ex.main ? leftTarget(week) : undefined;
  return planned.map((ps, i) => {
    let lb = 0;
    if (ps.tag === 'burnout') lb = topLb ? round5(topLb * 0.5) : (work[work.length - 1]?.lb ? round5(work[work.length - 1].lb * 0.5) : 0);
    else if (ex.main) lb = topLb ? round5((topLb * (ps.pct ?? 100)) / 100) : 0;
    else {
      const base = work[i]?.lb ?? work[work.length - 1]?.lb ?? 0;
      lb = ps.pct && base ? round5((base * ps.pct) / 100) : base;
    }
    return { lb, reps: ps.tag === 'burnout' ? 20 : firstRep(ps.reps), left: ps.tag === 'burnout' ? 1 : left, tag: ps.tag, pct: ex.main ? ps.pct : undefined, done: false };
  });
}

export function buildSession(date: string, day: Day | undefined, week: number, sessions: Session[]): Session {
  return {
    id: uid(),
    date,
    dayKey: day?.key ?? FREE,
    title: day ? day.title : 'Free workout',
    week,
    startedAt: Date.now(),
    exercises: (day?.exercises ?? []).map((ex) => ({ exId: ex.id, name: ex.name, sets: buildSets(ex, week, undefined, sessions, date) })),
  };
}

/** When last time's sets all hit the top of the rep range, suggest a bump. */
export function bumpHint(ex: Ex, last: SetLog[] | undefined): string | undefined {
  if (!last?.length || ex.main) return undefined;
  const top = parseInt(ex.reps.split('-').pop() ?? '', 10);
  if (!top || !ex.reps.includes('-')) return undefined;
  const work = last.filter((s) => !s.tag);
  if (work.length >= ex.sets && work.every((s) => s.reps >= top)) {
    return ex.perHand || /lateral|curl|fly|raise/i.test(ex.name) ? 'All sets hit the top of the range. Try the next weight up.' : 'All sets hit the top of the range. Try +5 lb.';
  }
  return undefined;
}

export const fmtSets = (sets: SetLog[]) => sets.map((s) => `${s.lb}×${s.reps}`).join(', ');

export const mmss = (ms: number) => {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
