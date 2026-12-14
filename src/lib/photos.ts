import { uid } from './dates';
import type { PhotoMeta } from './types';

// Photos live in IndexedDB as JPEG blobs so they never bloat the main data.

const DB = 'ft-photos';
const STORE = 'photos';

type Row = PhotoMeta & { blob: Blob };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const r = fn(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(r.result);
        };
        t.onerror = () => {
          db.close();
          reject(t.error);
        };
      }),
  );
}

/** Downscale to at most 1600 px on the long side so a year of photos stays small. */
export async function shrink(file: Blob, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', 0.85));
}

export async function addPhoto(file: Blob, date: string, label: PhotoMeta['label']): Promise<PhotoMeta> {
  const blob = await shrink(file);
  const row: Row = { id: uid(), date, label, blob };
  await tx('readwrite', (s) => s.put(row));
  return { id: row.id, date, label };
}

export async function listPhotos(): Promise<PhotoMeta[]> {
  const rows = await tx<Row[]>('readonly', (s) => s.getAll());
  return rows.map(({ id, date, label }) => ({ id, date, label })).sort((a, b) => b.date.localeCompare(a.date));
}

export async function getPhotoBlob(id: string): Promise<Blob | undefined> {
  const row = await tx<Row | undefined>('readonly', (s) => s.get(id));
  return row?.blob;
}

export async function deletePhoto(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

export async function allPhotoRows(): Promise<Row[]> {
  return tx<Row[]>('readonly', (s) => s.getAll());
}

export async function putPhotoRow(row: Row): Promise<void> {
  await tx('readwrite', (s) => s.put(row));
}

export async function clearPhotos(): Promise<void> {
  await tx('readwrite', (s) => s.clear());
}
