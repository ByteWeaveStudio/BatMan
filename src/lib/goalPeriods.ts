import type { ArchivedGoal, Goal, GoalType, GoalsNode } from './types';

/*
 * Where a period's goals live under goals/:
 *   {type}          the live period, named by _metadata.last*
 *   m01…m12, q01…q04  planned periods
 *   history/{type}  archived periods, told apart by their `period` label
 */

export type PeriodType = Exclude<GoalType, 'yearly'>;

export interface Now {
  year: number;
  month: number;
  quarter: number;
}

export interface GoalEntry {
  goal: Goal;
  /** List the goal is stored in, relative to goals/. */
  path: string;
  index: number;
}

export type PeriodStatus = 'past' | 'current' | 'future';

export const PERIOD_COUNT: Record<PeriodType, number> = { monthly: 12, quarterly: 4 };

const META_KEY = { monthly: 'lastMonth', quarterly: 'lastQuarter' } as const;

export function currentPeriod(type: PeriodType, now: Now): number {
  return type === 'monthly' ? now.month : now.quarter;
}

export function planPath(type: PeriodType, n: number): string {
  return `${type === 'monthly' ? 'm' : 'q'}${String(n).padStart(2, '0')}`;
}

/** The label v1 wrote into history; changing it orphans archived goals. */
export function historyLabel(type: PeriodType, n: number, year: number): string {
  return type === 'monthly' ? `Month ${n}/${year}` : `Q${n} ${year}`;
}

export function periodStatus(type: PeriodType, n: number, year: number, now: Now): PeriodStatus {
  const diff = year - now.year || n - currentPeriod(type, now);
  return diff < 0 ? 'past' : diff > 0 ? 'future' : 'current';
}

/** RTDB hands sparse arrays back as objects. */
export function readGoals<T extends Goal = Goal>(node: GoalsNode, path: string): T[] {
  let value: unknown = node;
  for (const key of path.split('/')) value = (value as Record<string, unknown> | null | undefined)?.[key];
  if (!value || typeof value !== 'object') return [];
  const list = Array.isArray(value)
    ? value
    : Object.keys(value)
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => (value as Record<string, unknown>)[k]);
  return list.filter((g): g is T => !!g && typeof g === 'object' && typeof (g as Goal).text === 'string');
}

/** Which period the live list belongs to. */
function livePeriod(node: GoalsNode, type: PeriodType, year: number, now: Now): number {
  const last = node._metadata?.[META_KEY[type]];
  if (last) return last;
  if (year === now.year) return currentPeriod(type, now);
  return year < now.year ? PERIOD_COUNT[type] : 1;
}

export function periodEntries(node: GoalsNode, type: PeriodType, n: number, year: number, now: Now): GoalEntry[] {
  const historyPath = `history/${type}`;
  const label = historyLabel(type, n, year);
  const out = readGoals<ArchivedGoal>(node, historyPath)
    .map((goal, index) => ({ goal, path: historyPath, index }))
    .filter((e) => e.goal.period === label) as GoalEntry[];
  if (livePeriod(node, type, year, now) === n) out.push(...listEntries(node, type));
  out.push(...listEntries(node, planPath(type, n)));
  return out;
}

export function listEntries(node: GoalsNode, path: string): GoalEntry[] {
  return readGoals(node, path).map((goal, index) => ({ goal, path, index }));
}

/** New goals for the running period join the live list; anything else is a plan. */
export function addPath(node: GoalsNode, type: PeriodType, n: number, year: number, now: Now): string {
  const isLive = year === now.year && n === currentPeriod(type, now) && livePeriod(node, type, year, now) === n;
  return isLive ? type : planPath(type, n);
}

/**
 * Archives finished periods and promotes the plan for the running one.
 * Returns the same reference when there is nothing to do.
 */
export function rollOver(node: GoalsNode, now: Now, archivedAt: number): GoalsNode {
  let next: Record<string, unknown> = node as Record<string, unknown>;
  const put = (patch: Record<string, unknown>) => {
    next = { ...next, ...patch };
  };

  for (const type of ['monthly', 'quarterly'] as const) {
    const metaKey = META_KEY[type];
    const current = currentPeriod(type, now);
    const last = node._metadata?.[metaKey];
    let live = readGoals(node, type);

    if (last !== current) {
      if (last && live.length > 0) {
        const period = historyLabel(type, last, now.year);
        const archived = live.map((g) => ({ ...g, period, archivedAt }));
        const history = (next.history ?? {}) as Record<string, unknown>;
        put({ history: { ...history, [type]: [...readGoals(node, `history/${type}`), ...archived] }, [type]: null });
        live = [];
      }
      put({ _metadata: { ...(next._metadata as object | undefined), [metaKey]: current } });
    }

    const plan = planPath(type, current);
    const planned = readGoals(node, plan);
    if (planned.length > 0) put({ [type]: [...live, ...planned], [plan]: null });
  }
  return next as GoalsNode;
}
