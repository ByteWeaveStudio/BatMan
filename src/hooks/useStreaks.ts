import { useCallback } from 'react';
import { yearMonthKey } from '../lib/dates';
import { useYearTasks } from './useYearTasks';

/** Habit streaks up to today. Reads last year too, so 1 January doesn't reset them. */
export function useStreaks(uid: string) {
  const year = new Date().getFullYear();
  const { monthTasks: current } = useYearTasks(uid, year);
  const { monthTasks: previous } = useYearTasks(uid, year - 1);

  const ticked = useCallback(
    (name: string, daysAgo: number) => {
      const now = new Date();
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
      const source = d.getFullYear() === year ? current : previous;
      return source[yearMonthKey(d.getFullYear(), d.getMonth() + 1)]?.[name]?.[String(d.getDate())] === true;
    },
    [current, previous, year],
  );

  /** An unticked today doesn't break the streak; the day isn't over. */
  const streak = useCallback(
    (name: string) => {
      const start = ticked(name, 0) ? 0 : 1;
      let n = 0;
      while (n < 730 && ticked(name, start + n)) n += 1;
      return n;
    },
    [ticked],
  );

  return { ticked, streak };
}
