import { addDays, ymd } from './dates';
import { allPhotoRows, clearPhotos, putPhotoRow } from './photos';
import { actions, getState, normalize, replaceState } from './store';
import type { AppState, PhotoMeta } from './types';

type PhotoDump = PhotoMeta & { data: string };
type Dump = { app: 'fitness-tracker'; version: 1; exported: string; state: AppState; photos?: PhotoDump[] };

const toDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

const fromDataUrl = async (u: string) => (await fetch(u)).blob();

export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportAll(withPhotos: boolean): Promise<number> {
  const dump: Dump = { app: 'fitness-tracker', version: 1, exported: new Date().toISOString(), state: getState() };
  if (withPhotos) {
    const rows = await allPhotoRows();
    dump.photos = await Promise.all(rows.map(async (r) => ({ id: r.id, date: r.date, label: r.label, data: await toDataUrl(r.blob) })));
  }
  const text = JSON.stringify(dump);
  download(`fitness-tracker-backup-${ymd()}.json`, text);
  actions.markBackup();
  return text.length;
}

export async function importAll(file: File): Promise<{ photos: number }> {
  const raw = JSON.parse(await file.text()) as Partial<Dump> & Partial<AppState>;
  // Accept both a full dump and a bare state object.
  const state = raw.app === 'fitness-tracker' ? raw.state : (raw as AppState);
  if (!state || typeof state !== 'object' || !('settings' in state)) throw new Error('This file is not a Fitness Tracker backup.');
  replaceState(normalize(state));
  let photos = 0;
  if (raw.photos?.length) {
    await clearPhotos();
    for (const p of raw.photos) {
      await putPhotoRow({ id: p.id, date: p.date, label: p.label, blob: await fromDataUrl(p.data) });
      photos++;
    }
  }
  return { photos };
}

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');

export function exportCsv() {
  const s = getState();
  download(`weights-${ymd()}.csv`, csv(['date', 'lb'], s.weights.map((w) => [w.date, w.lb])), 'text/csv');
  download(
    `food-${ymd()}.csv`,
    csv(['date', 'time', 'meal', 'name', 'grams', 'protein_g', 'carbs_g', 'fat_g', 'other_kcal', 'kcal'], s.food.map((f) => [f.date, f.t, f.meal, f.name, f.grams, f.p, f.c, f.f, f.other, f.kcal])),
    'text/csv',
  );
  const sets: unknown[][] = [];
  for (const x of s.sessions) for (const e of x.exercises) e.sets.forEach((st, i) => st.done && sets.push([x.date, x.title, e.version ?? e.name, i + 1, st.lb, st.reps, st.left, st.tag]));
  download(`workouts-${ymd()}.csv`, csv(['date', 'session', 'exercise', 'set', 'lb', 'reps', 'reps_left', 'tag'], sets), 'text/csv');
}

export const backupDue = (last: string | undefined, today: string) => !last || last < addDays(today, -7);
