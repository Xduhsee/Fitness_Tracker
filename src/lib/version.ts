import { useEffect, useSyncExternalStore } from 'react';

declare const __APP_VERSION__: string;
declare const __BUILD_ID__: string;
declare const __BUILT_AT__: string;

export const VERSION = __APP_VERSION__;
export const BUILD = __BUILD_ID__;
export const BUILT_AT = __BUILT_AT__;

export type Latest = { version: string; build: string; builtAt: string };
export type UpdateState = 'idle' | 'checking' | 'current' | 'available' | 'offline';

export const fmtBuilt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Asks the server which build is live. Never cached. */
export async function fetchLatest(): Promise<Latest> {
  const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('bad status');
  return (await r.json()) as Latest;
}

/** Loads the newest files and restarts the app on them. */
export async function applyUpdate() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch {
    /* fall through to a plain reload */
  }
  setTimeout(() => location.reload(), 800);
}

// One shared check, so the top bar, the tag and the Settings card always agree.
type Snap = { state: UpdateState; latest: Latest | null; checkedAt: number | null };
let snap: Snap = { state: 'idle', latest: null, checkedAt: null };
const subs = new Set<() => void>();
const set = (n: Snap) => {
  snap = n;
  subs.forEach((f) => f());
};
let started = false;

export async function checkForUpdate() {
  set({ ...snap, state: 'checking' });
  try {
    const l = await fetchLatest();
    set({ latest: l, checkedAt: Date.now(), state: l.build !== BUILD && BUILD !== 'local' ? 'available' : 'current' });
  } catch {
    set({ ...snap, state: 'offline' });
  }
}

/** Checks on open, when the app comes back to the front, and on demand. */
export function useUpdate() {
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => snap,
  );
  useEffect(() => {
    if (started) return;
    started = true;
    checkForUpdate();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkForUpdate());
  }, []);
  return { ...s, check: checkForUpdate };
}
