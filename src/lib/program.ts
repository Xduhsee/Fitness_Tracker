import type { Day, Ex, Program, WeekInfo, WeekKind } from './plan';

// A program file is plain JSON, so a coach can write one by hand or from a tool.
// See PROGRAM_FORMAT.md for the full description.

export const FORMAT = 'ft-program/1';

export const NO_PROGRAM: Program = { name: 'No program yet', days: [], weeks: [] };

const DOW_NAMES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const KINDS: WeekKind[] = ['build', 'deload', 'retest'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined);
const int = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : undefined;
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'x';

function parseDow(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 6 ? v : undefined;
  const t = str(v)?.toLowerCase();
  if (!t) return undefined;
  const i = DOW_NAMES.indexOf(t.slice(0, 3));
  return i >= 0 ? i : undefined;
}

/** Weeks for a program that doesn't spell them out: steady build weeks with an optional deload. */
export function autoWeeks(count: number, deloadEvery: number): WeekInfo[] {
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    const deload = deloadEvery > 0 && n % deloadEvery === 0;
    return {
      n,
      block: deloadEvery > 0 ? Math.ceil(n / deloadEvery) : 1,
      kind: deload ? 'deload' : 'build',
      label: deload ? 'Deload' : `Week ${n}`,
      left: '',
      main: [],
      blurb: deload ? 'Deload. Half the sets, about 10% lighter.' : `Week ${n} of ${count}.`,
    } as WeekInfo;
  });
}

function parseWeeks(raw: unknown, deloadEvery: number, errors: string[]): WeekInfo[] | undefined {
  if (raw === undefined) {
    errors.push('"weeks" is missing. Use a number (like 12) or a list of weeks.');
    return undefined;
  }
  if (typeof raw === 'number' || typeof raw === 'string') {
    const n = int(raw, 1, 52);
    if (!n) {
      errors.push('"weeks" must be between 1 and 52.');
      return undefined;
    }
    return autoWeeks(n, deloadEvery);
  }
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 52) {
    errors.push('"weeks" must be a number or a list of 1 to 52 weeks.');
    return undefined;
  }
  const out: WeekInfo[] = [];
  raw.forEach((w, i) => {
    const o = isObj(w) ? w : {};
    const kind = KINDS.includes(o.kind as WeekKind) ? (o.kind as WeekKind) : 'build';
    const main = Array.isArray(o.main)
      ? o.main.flatMap((r) => {
          if (!isObj(r)) return [];
          const reps = str(r.reps);
          const pct = typeof r.pct === 'number' && r.pct > 0 && r.pct <= 120 ? r.pct : 100;
          return reps ? [{ reps, pct }] : [];
        })
      : [];
    out.push({
      n: i + 1,
      block: int(o.block, 1, 20) ?? 1,
      kind,
      label: str(o.label) ?? (kind === 'deload' ? 'Deload' : `Week ${i + 1}`),
      left: str(o.left) ?? '',
      main,
      blurb: str(o.blurb) ?? '',
      ...(o.dietBreak === true ? { dietBreak: true } : {}),
    });
  });
  return out;
}

function parseEx(raw: unknown, where: string, errors: string[], used: Set<string>): Ex | undefined {
  if (!isObj(raw)) {
    errors.push(`${where}: each exercise must be an object.`);
    return undefined;
  }
  const name = str(raw.name);
  if (!name) {
    errors.push(`${where}: an exercise has no "name".`);
    return undefined;
  }
  const sets = int(raw.sets, 1, 12);
  if (!sets) errors.push(`${where} · ${name}: "sets" must be 1 to 12.`);
  const reps = str(raw.reps);
  if (!reps) errors.push(`${where} · ${name}: "reps" is missing (a number or a range like "8-10").`);
  if (!sets || !reps) return undefined;
  let id = str(raw.id) ?? slug(name);
  if (used.has(id)) {
    let k = 2;
    while (used.has(`${id}-${k}`)) k++;
    id = `${id}-${k}`;
  }
  used.add(id);
  const ex: Ex = { id, name, sets, reps, rest: int(raw.rest, 0, 900) ?? 90 };
  if (raw.main === true) ex.main = true;
  const maxSets = int(raw.maxSets, 1, 12);
  if (maxSets) ex.maxSets = maxSets;
  if (raw.perLeg === true) ex.perLeg = true;
  if (raw.perHand === true) ex.perHand = true;
  if (raw.burnout === true) ex.burnout = true;
  if (raw.bw === true) ex.bw = true;
  if (isObj(raw.alt) && str(raw.alt.name)) ex.alt = { name: str(raw.alt.name)!, ...(raw.alt.perHand === true ? { perHand: true } : {}) };
  const note = str(raw.note);
  if (note) ex.note = note;
  return ex;
}

export function parseProgram(raw: unknown): { program?: Program; errors: string[] } {
  const errors: string[] = [];
  if (!isObj(raw)) return { errors: ['This is not a program file.'] };
  if (raw.format !== undefined && raw.format !== FORMAT) errors.push(`Unknown format "${String(raw.format)}". Expected "${FORMAT}".`);
  const name = str(raw.name);
  if (!name) errors.push('"name" is missing.');
  if (!Array.isArray(raw.days) || raw.days.length < 1 || raw.days.length > 7) errors.push('"days" must be a list of 1 to 7 training days.');

  const days: Day[] = [];
  const keys = new Set<string>();
  const dows = new Set<number>();
  if (Array.isArray(raw.days)) {
    raw.days.forEach((d, i) => {
      const where = `Day ${i + 1}`;
      if (!isObj(d)) return errors.push(`${where}: must be an object.`);
      const title = str(d.title);
      if (!title) return errors.push(`${where}: "title" is missing.`);
      const dw = parseDow(d.dow ?? d.day);
      if (dw === undefined) return errors.push(`${where} (${title}): "dow" must be 0 (Monday) to 6 (Sunday), or a day name like "Wed".`);
      if (dows.has(dw)) return errors.push(`${where} (${title}): two sessions are on the same weekday.`);
      dows.add(dw);
      let key = str(d.key) ?? slug(title);
      while (keys.has(key)) key += '-2';
      keys.add(key);
      if (!Array.isArray(d.exercises) || d.exercises.length < 1 || d.exercises.length > 20) return errors.push(`${where} (${title}): "exercises" must list 1 to 20 exercises.`);
      const used = new Set<string>();
      const exercises = d.exercises.flatMap((e) => {
        const x = parseEx(e, `${where} (${title})`, errors, used);
        return x ? [x] : [];
      });
      days.push({ key, dow: dw, title, focus: str(d.focus) ?? '', exercises });
    });
  }

  const deloadEvery = int(raw.deloadEvery, 0, 12) ?? 0;
  const weeks = parseWeeks(raw.weeks, deloadEvery, errors);
  if (errors.length || !weeks || !name) return { errors };
  days.sort((a, b) => a.dow - b.dow);
  const author = str(raw.author);
  return { program: { name, ...(author ? { author } : {}), days, weeks }, errors: [] };
}

/** Parse program text pasted or loaded from a file. */
export function parseProgramText(text: string): { program?: Program; errors: string[] } {
  try {
    return parseProgram(JSON.parse(text));
  } catch {
    return { errors: ['That is not valid JSON. Check for a missing comma or quote.'] };
  }
}

export function programToFile(p: Program): Obj {
  return { format: FORMAT, name: p.name, ...(p.author ? { author: p.author } : {}), days: p.days, weeks: p.weeks };
}

/** A small starting point for a coach to edit. */
export function templateFile(): Obj {
  return {
    format: FORMAT,
    name: 'My 12-week program',
    author: 'Coach name',
    weeks: 12,
    deloadEvery: 4,
    days: [
      {
        dow: 'Mon',
        title: 'Push',
        focus: 'Chest, shoulders, triceps',
        exercises: [
          { name: 'Bench press', sets: 4, reps: '6', rest: 180, main: true, note: 'Add weight when every set feels clean.' },
          { name: 'Overhead press', sets: 3, reps: '8-10', rest: 120 },
          { name: 'Dumbbell lateral raise', sets: 3, reps: '12-15', rest: 60, perHand: true },
        ],
      },
      {
        dow: 'Wed',
        title: 'Pull',
        focus: 'Back, biceps',
        exercises: [
          { name: 'Pull-up', sets: 4, reps: '6-8', rest: 150, main: true, bw: true },
          { name: 'Barbell row', sets: 3, reps: '8-10', rest: 120 },
          { name: 'Dumbbell curl', sets: 3, reps: '10-12', rest: 60, perHand: true },
        ],
      },
      {
        dow: 'Fri',
        title: 'Legs',
        focus: 'Quads, hamstrings, calves',
        exercises: [
          { name: 'Leg press', sets: 4, reps: '8-10', rest: 150, main: true },
          { name: 'Romanian deadlift', sets: 3, reps: '8-10', rest: 120 },
          { name: 'Standing calf raise', sets: 4, reps: '10-15', rest: 60 },
        ],
      },
    ],
  };
}
