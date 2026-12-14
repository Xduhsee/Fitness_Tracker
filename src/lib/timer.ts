import { useSyncExternalStore } from 'react';

// Rest timer shared across screens. Not persisted: a reload clears it.

type T = { endsAt: number; total: number; label: string } | null;
let timer: T = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export const startRest = (seconds: number, label: string) => {
  timer = { endsAt: Date.now() + seconds * 1000, total: seconds, label };
  emit();
};
export const addRest = (seconds: number) => {
  if (timer) {
    timer = { ...timer, endsAt: timer.endsAt + seconds * 1000, total: timer.total + seconds };
    emit();
  }
};
export const stopRest = () => {
  timer = null;
  emit();
};

export const useRest = (): T =>
  useSyncExternalStore(
    (l) => {
      subs.add(l);
      return () => subs.delete(l);
    },
    () => timer,
  );
