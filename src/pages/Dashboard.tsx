import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth, useUid } from '../context/AuthContext';
import { useYear } from '../context/YearContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../components/Confirm';
import { useTheme } from '../context/ThemeContext';
import { useStreaks } from '../hooks/useStreaks';
import { dayCompletion, useTasks } from '../hooks/useTasks';
import { MONTH_NAMES, WEEKDAY_INITIALS, currentMonth, daysInMonth, isToday, isWeekend, weekdayIndex } from '../lib/dates';
import { Card, EmptyState, PageHeader, Segmented, Spinner } from '../components/primitives';
import { Icon } from '../components/Icon';
import type { Task } from '../lib/types';

const GREETING = { dawn: 'Good morning', noon: 'Good afternoon', dusk: 'Good evening', night: 'Good evening' };

function firstName(user: { displayName: string | null; email: string | null } | null): string {
  const raw = user?.displayName?.trim().split(/\s+/)[0] ?? user?.email?.split('@')[0].split(/[._\d-]/)[0] ?? '';
  return raw ? `, ${raw[0].toUpperCase()}${raw.slice(1)}` : '';
}

export function Dashboard() {
  const uid = useUid();
  const { user } = useAuth();
  const { time } = useTheme();
  const { year, isCurrentYear } = useYear();
  const [month, setMonth] = useState(() => currentMonth());

  // Switching to a past year should land on December, not "today's month".
  useEffect(() => {
    setMonth(isCurrentYear ? currentMonth() : 12);
  }, [year, isCurrentYear]);

  const tasksApi = useTasks(uid, year, month);

  const isNow = isCurrentYear && month === currentMonth();
  const day = new Date().getDate();
  const total = tasksApi.tasks.length;
  const done = tasksApi.tasks.filter((t) => t.days[String(day)] === true).length;

  return (
    <>
      {isNow ? (
        <header className="hero">
          <h1 className="hero__title">
            {GREETING[time]}
            {firstName(user)}
          </h1>
          <p className="hero__sub">
            {total === 0
              ? 'Add a habit below to get off the ground.'
              : done === total
                ? 'All done for today. The lanterns are up.'
                : `${done} of ${total} habits done today. Each one lifts the balloon.`}
          </p>
        </header>
      ) : (
        <PageHeader title="Dashboard" sub={`${MONTH_NAMES[month - 1]} ${year}`} />
      )}

      {isNow ? <TodayCard uid={uid} tasks={tasksApi.tasks} onToggle={tasksApi.toggleDay} /> : null}

      <HabitGrid month={month} setMonth={setMonth} year={year} api={tasksApi} />
    </>
  );
}

/* ---------------- Today ---------------- */

const HABIT_COLORS = ['#f29a8a', '#efc956', '#86cd95', '#86b8f2', '#c0a3ee', '#f6b076', '#79cdc6'];
const LAST_WEEK = [6, 5, 4, 3, 2, 1, 0];

type Filter = 'all' | 'todo' | 'done';

function TodayCard({ uid, tasks, onToggle }: { uid: string; tasks: Task[]; onToggle: (name: string, day: number) => void }) {
  const day = new Date().getDate();
  const [filter, setFilter] = useState<Filter>('all');
  const { ticked, streak } = useStreaks(uid);
  if (tasks.length === 0) return null;

  const shown = tasks
    .map((task, i) => ({ task, color: HABIT_COLORS[i % HABIT_COLORS.length], done: task.days[String(day)] === true }))
    .filter((h) => filter === 'all' || (filter === 'done') === h.done);

  return (
    <Card
      title="Today’s habits"
      subtitle={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      actions={
        <Segmented
          value={filter}
          onChange={setFilter}
          ariaLabel="Filter habits"
          options={[
            { value: 'all', label: 'All' },
            { value: 'todo', label: 'To do' },
            { value: 'done', label: 'Done' },
          ]}
        />
      }
      className="today-card"
    >
      {shown.length === 0 ? (
        <p className="text-muted">{filter === 'todo' ? 'Nothing left to do today.' : 'Nothing ticked yet today.'}</p>
      ) : (
        <ul className="habit-cards">
          {shown.map(({ task, color, done }) => {
            const run = streak(task.name);
            return (
              <li key={task.name}>
                <button
                  type="button"
                  className="habit-tile"
                  style={{ ['--habit' as string]: color }}
                  aria-pressed={done}
                  onClick={() => onToggle(task.name, day)}
                >
                  <span className="habit-tile__check">
                    <Icon name="check" />
                  </span>
                  <span className="habit-tile__name">{task.name}</span>
                  <span className="habit-tile__foot">
                    <span>{run ? `${run} day${run === 1 ? '' : 's'}` : 'Start today'}</span>
                    <span className="habit-tile__week" title="Last 7 days" aria-hidden="true">
                      {LAST_WEEK.map((ago) => (
                        <i key={ago} className={ticked(task.name, ago) ? 'is-on' : undefined} />
                      ))}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ---------------- Habit grid ---------------- */

function HabitGrid({
  month,
  setMonth,
  year,
  api,
}: {
  month: number;
  setMonth: (m: number) => void;
  year: number;
  api: ReturnType<typeof useTasks>;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [draft, setDraft] = useState('');
  const [density, setDensity] = useState<'compact' | 'comfortable'>('comfortable');
  const total = daysInMonth(year, month);
  const days = useMemo(() => Array.from({ length: total }, (_, i) => i + 1), [total]);

  function add(e: FormEvent) {
    e.preventDefault();
    const res = api.addTask(draft);
    if (!res.ok) {
      if (res.reason === 'duplicate') toast.error('A habit with that name already exists.');
      if (res.reason === 'invalid') toast.error('Habit names can’t contain . # $ / [ or ]');
      return;
    }
    setDraft('');
  }

  async function copy() {
    const ok = await confirm({
      title: 'Copy habits from last month?',
      message: 'Habit names are copied across. Existing habits and all tick marks are left untouched.',
      confirmLabel: 'Copy habits',
    });
    if (!ok) return;
    const added = await api.copyFromPreviousMonth();
    if (added === 0) toast.toast('Nothing new to copy from last month.');
    else toast.success(`Copied ${added} habit${added === 1 ? '' : 's'}.`);
  }

  return (
    <Card
      title="Habit tracker"
      subtitle={`${MONTH_NAMES[month - 1]} ${year}`}
      flush
      className="habit-card"
      actions={
        <>
          <select
            className="select select--sm select--auto"
            value={month}
            onChange={(e) => setMonth(Number.parseInt(e.target.value, 10))}
            aria-label="Select month"
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <div className="habit-density">
            <Segmented
              value={density}
              onChange={setDensity}
              ariaLabel="Grid density"
              options={[
                { value: 'comfortable', label: 'Roomy' },
                { value: 'compact', label: 'Compact' },
              ]}
            />
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={copy}>
            <Icon name="copy" />
            <span className="habit-copy-label">Copy last month</span>
          </button>
        </>
      }
    >
      {api.loading ? (
        <Spinner label="Loading habits" />
      ) : api.tasks.length === 0 ? (
        <EmptyState
          icon="target"
          title="No habits for this month"
          sub="Add one below, or copy last month’s set to get going in one tap."
        />
      ) : (
        <div className={`scroll-x habit-scroll habit-scroll--${density}`}>
          <table className="habit-table">
            <thead>
              <tr>
                <th className="habit-table__name-head" scope="col">
                  Habit
                </th>
                {days.map((day) => {
                  const dow = weekdayIndex(year, month, day);
                  return (
                    <th
                      key={day}
                      scope="col"
                      className={`habit-table__day-head${isWeekend(year, month, day) ? ' is-weekend' : ''}${
                        isToday(year, month, day) ? ' is-today' : ''
                      }`}
                    >
                      <span className="habit-table__dow">{WEEKDAY_INITIALS[dow]}</span>
                      <span className="habit-table__dom">{day}</span>
                    </th>
                  );
                })}
                <th className="habit-table__score-head" scope="col">
                  %
                </th>
              </tr>
            </thead>
            <tbody>
              {api.tasks.map((task) => {
                const stat = api.stats.perTask.find((s) => s.name === task.name);
                return (
                  <tr key={task.name}>
                    <th scope="row" className="habit-table__name">
                      <TaskName
                        name={task.name}
                        onRename={async (next) => {
                          const res = await api.renameTask(task.name, next);
                          if (!res.ok && res.reason === 'duplicate') toast.error('A habit with that name already exists.');
                          if (!res.ok && res.reason === 'invalid') toast.error('Habit names can’t contain . # $ / [ or ]');
                          return res.ok;
                        }}
                        onDelete={async () => {
                          const ok = await confirm({
                            title: `Delete “${task.name}”?`,
                            message: 'Its tick marks for this month will be removed too.',
                            confirmLabel: 'Delete habit',
                            destructive: true,
                          });
                          if (ok) void api.deleteTask(task.name);
                        }}
                      />
                    </th>
                    {days.map((day) => {
                      const checked = task.days[String(day)] === true;
                      return (
                        <td
                          key={day}
                          className={`habit-table__cell${isWeekend(year, month, day) ? ' is-weekend' : ''}${
                            isToday(year, month, day) ? ' is-today' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="check check--accent habit-check"
                            checked={checked}
                            onChange={() => api.toggleDay(task.name, day)}
                            aria-label={`${task.name}, day ${day}`}
                          />
                        </td>
                      );
                    })}
                    <td className="habit-table__score">{Math.round(stat?.pct ?? 0)}%</td>
                  </tr>
                );
              })}
              <tr className="habit-table__totals">
                <th scope="row" className="habit-table__name">
                  Day score
                </th>
                {days.map((day) => {
                  const pct = dayCompletion(api.tasks, day);
                  return (
                    <td
                      key={day}
                      className={`habit-table__cell${isWeekend(year, month, day) ? ' is-weekend' : ''}${
                        isToday(year, month, day) ? ' is-today' : ''
                      }`}
                    >
                      <span className="habit-dot" style={{ opacity: pct === 0 ? 0.18 : 0.25 + (pct / 100) * 0.75 }} />
                    </td>
                  );
                })}
                <td className="habit-table__score" />
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <form className="habit-add" onSubmit={add}>
        <input
          className="input input--sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a habit…"
          aria-label="Add a habit"
        />
        <button type="submit" className="btn btn--primary btn--sm" disabled={!draft.trim()}>
          <Icon name="plus" />
          Add
        </button>
      </form>
    </Card>
  );
}

function TaskName({
  name,
  onRename,
  onDelete,
}: {
  name: string;
  onRename: (next: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [value, setValue] = useState(name);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setValue(name);
  }, [name, editing]);

  return (
    <div className="habit-name">
      <input
        className="habit-name__input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={async () => {
          setEditing(false);
          const next = value.trim();
          if (!next || next === name) {
            setValue(name);
            return;
          }
          const ok = await onRename(next);
          if (!ok) setValue(name);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setValue(name);
            e.currentTarget.blur();
          }
        }}
        aria-label={`Rename habit ${name}`}
      />
      <button type="button" className="icon-btn icon-btn--sm icon-btn--danger habit-name__delete" onClick={onDelete} aria-label={`Delete habit ${name}`}>
        <Icon name="trash" />
      </button>
    </div>
  );
}
