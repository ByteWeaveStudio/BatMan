import { useCallback, useEffect, useMemo, useRef } from 'react';
import { get, runTransaction, set, update as dbUpdate } from 'firebase/database';
import { pathRef, sectionPath } from '../lib/paths';
import { useDbValue } from './useDbValue';
import { currentMonth, currentQuarter } from '../lib/dates';
import { addPath, listEntries, periodEntries, readGoals, rollOver, type GoalEntry, type Now, type PeriodType } from '../lib/goalPeriods';
import type { Goal, GoalsNode } from '../lib/types';

const EMPTY: GoalsNode = {};

function normalize(raw: unknown): GoalsNode {
  return (raw as GoalsNode) ?? EMPTY;
}

export function useGoals(uid: string, year: number) {
  const { data, loading, error } = useDbValue<GoalsNode>(uid ? sectionPath(uid, year, 'goals') : null, normalize);

  const nowYear = new Date().getFullYear();
  const month = currentMonth();
  const quarter = currentQuarter();
  const now = useMemo<Now>(() => ({ year: nowYear, month, quarter }), [nowYear, month, quarter]);

  const yearly = useMemo(() => listEntries(data, 'yearly'), [data]);
  const period = useCallback((type: PeriodType, n: number) => periodEntries(data, type, n, year, now), [data, year, now]);

  const write = useCallback(
    (path: string, next: Goal[]) => (uid ? set(pathRef(sectionPath(uid, year, 'goals', path)), next) : Promise.resolve()),
    [uid, year],
  );

  const append = useCallback(
    (path: string, text: string) => {
      const clean = text.trim();
      if (!clean) return Promise.resolve();
      return write(path, [...readGoals(data, path), { text: clean, completed: false, createdAt: Date.now() }]);
    },
    [data, write],
  );

  const addYearly = useCallback((text: string) => append('yearly', text), [append]);
  const add = useCallback(
    (type: PeriodType, n: number, text: string) => append(addPath(data, type, n, year, now), text),
    [append, data, year, now],
  );

  /** `change` returns null to drop the goal. */
  const edit = useCallback(
    (entry: GoalEntry, change: (goal: Goal) => Goal | null) => {
      const next = readGoals(data, entry.path);
      if (!next[entry.index]) return Promise.resolve();
      const changed = change(next[entry.index]);
      if (changed) next[entry.index] = changed;
      else next.splice(entry.index, 1);
      return write(entry.path, next);
    },
    [data, write],
  );

  const rename = useCallback(
    (entry: GoalEntry, text: string) => edit(entry, (g) => (text.trim() ? { ...g, text: text.trim() } : null)),
    [edit],
  );
  const toggle = useCallback((entry: GoalEntry) => edit(entry, (g) => ({ ...g, completed: !g.completed })), [edit]);
  const remove = useCallback((entry: GoalEntry) => edit(entry, () => null), [edit]);

  /** Copies a goal to another list, possibly in another year; `move` also removes the original. */
  const carry = useCallback(
    async (entry: GoalEntry, toYear: number, toPath: string, move: boolean) => {
      if (!uid) return;
      const target = sectionPath(uid, toYear, 'goals');
      const snap = await get(pathRef(target));
      const existing = readGoals(normalize(snap.val()), toPath);
      const patch: Record<string, Goal[]> = {
        [`${toYear}/goals/${toPath}`]: [...existing, { text: entry.goal.text, completed: false, createdAt: Date.now() }],
      };
      if (move) patch[`${year}/goals/${entry.path}`] = readGoals(data, entry.path).filter((_, i) => i !== entry.index);
      await dbUpdate(pathRef(`users/${uid}/years`), patch);
    },
    [uid, year, data],
  );

  useRollover(uid, year, data, loading || !!error, now);

  return { loading, now, yearly, period, addYearly, add, rename, toggle, remove, carry };
}

export type GoalsApi = ReturnType<typeof useGoals>;

/** A transaction, so two open devices can't archive the same period twice. */
function useRollover(uid: string, year: number, node: GoalsNode, blocked: boolean, now: Now) {
  const running = useRef(false);

  useEffect(() => {
    // Only the live year rolls over; browsing another year must not mutate it.
    if (!uid || blocked || year !== now.year || running.current) return;
    if (rollOver(node, now, 0) === node) return;
    running.current = true;
    runTransaction(
      pathRef(sectionPath(uid, year, 'goals')),
      (raw: GoalsNode | null) => {
        const current = raw ?? {};
        const next = rollOver(current, now, Date.now());
        return next === current ? undefined : next;
      },
      { applyLocally: false },
    )
      .catch((err) => console.error('Goal rollover failed', err))
      .finally(() => {
        running.current = false;
      });
  }, [uid, year, node, blocked, now]);
}
