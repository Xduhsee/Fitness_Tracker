import { useEffect, useState } from 'react';
import { ymd } from './dates';

/** Today's date, refreshed when the app returns to the foreground or the day rolls over. */
export function useToday(): string {
  const [today, setToday] = useState(ymd());
  useEffect(() => {
    const tick = () => setToday((t) => (ymd() !== t ? ymd() : t));
    const id = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return today;
}

/** Re-render every second while `active` is true. */
export function useTick(active: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setN((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
  return n;
}
