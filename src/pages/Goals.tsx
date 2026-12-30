import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useUid } from '../context/AuthContext';
import { useYear } from '../context/YearContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../components/Confirm';
import { useGoals, type GoalsApi } from '../hooks/useGoals';
import { PERIOD_COUNT, currentPeriod, periodStatus, planPath, type GoalEntry, type PeriodStatus, type PeriodType } from '../lib/goalPeriods';
import { MONTH_NAMES, MONTH_SHORT } from '../lib/dates';
import { percent } from '../lib/format';
import { PageHeader, Progress, Spinner } from '../components/primitives';
import { DotNumber } from '../components/DotNumber';
import { Icon } from '../components/Icon';

const QUARTERS = [1, 2, 3, 4];
const STATUS_LABEL: Record<PeriodStatus, string> = { past: 'Past', current: 'Now', future: 'Upcoming' };

const quarterOf = (month: number) => Math.ceil(month / 3);
const quarterRange = (q: number) => `${MONTH_SHORT[q * 3 - 3]} – ${MONTH_SHORT[q * 3 - 1]}`;
const doneCount = (entries: GoalEntry[]) => entries.filter((e) => e.goal.completed).length;
const rate = (entries: GoalEntry[]) => (entries.length ? (doneCount(entries) / entries.length) * 100 : 0);
const periodsOf = (type: PeriodType) => Array.from({ length: PERIOD_COUNT[type] }, (_, i) => i + 1);

interface Selection {
  year: number;
  quarter: number;
  month: number;
}

interface CarryTarget {
  year: number;
  path: string;
  label: string;
  /** Upcoming and running goals move; past ones are copied so the record stays. */
  move: boolean;
}

export function Goals() {
  const uid = useUid();
  const { year, setYear } = useYear();
  const api = useGoals(uid, year);
  const { now } = api;
  const [picked, setPicked] = useState<Selection | null>(null);
  const board = useRef<HTMLDivElement>(null);

  const fallback: Selection =
    year === now.year
      ? { year, quarter: now.quarter, month: now.month }
      : year < now.year
        ? { year, quarter: 4, month: 12 }
        : { year, quarter: 1, month: 1 };
  const sel = picked?.year === year ? picked : fallback;

  function select(next: Selection) {
    setPicked(next);
    if (next.year !== year) setYear(next.year);
  }

  const selectMonth = (month: number, y = year) => select({ year: y, month, quarter: quarterOf(month) });
  function selectQuarter(quarter: number, y = year) {
    const running = y === now.year && quarter === now.quarter;
    const month = y === year && quarterOf(sel.month) === quarter ? sel.month : running ? now.month : quarter * 3 - 2;
    select({ year: y, quarter, month });
  }

  function step(type: PeriodType, delta: number) {
    const count = PERIOD_COUNT[type];
    const from = type === 'monthly' ? sel.month : sel.quarter;
    const target = from + delta;
    const y = target < 1 ? year - 1 : target > count ? year + 1 : year;
    const n = ((target - 1 + count) % count) + 1;
    if (type === 'monthly') selectMonth(n, y);
    else selectQuarter(n, y);
  }

  function carryTarget(type: PeriodType, n: number): CarryTarget {
    const name = (t: number, y: number) => `${type === 'monthly' ? MONTH_NAMES[t - 1] : `Q${t}`}${y === year ? '' : ` ${y}`}`;
    if (periodStatus(type, n, year, now) === 'past') {
      const t = currentPeriod(type, now);
      return { year: now.year, path: planPath(type, t), label: `Bring to ${name(t, now.year)}`, move: false };
    }
    const last = n === PERIOD_COUNT[type];
    const t = last ? 1 : n + 1;
    const y = last ? year + 1 : year;
    return { year: y, path: planPath(type, t), label: `Move to ${name(t, y)}`, move: true };
  }

  const yearStatus: PeriodStatus = year < now.year ? 'past' : year > now.year ? 'future' : 'current';
  const yearCarry: CarryTarget =
    yearStatus === 'past'
      ? { year: now.year, path: 'yearly', label: `Bring to ${now.year}`, move: false }
      : { year: year + 1, path: 'yearly', label: `Move to ${year + 1}`, move: true };

  const monthStatus = periodStatus('monthly', sel.month, year, now);
  const quarterStatus = periodStatus('quarterly', sel.quarter, year, now);

  return (
    <>
      <PageHeader title="Goals" sub={`Look back, stay on course and plan ahead in ${year}`} />

      {api.loading ? (
        <Spinner large label="Loading your goals" />
      ) : (
        <>
          <AchievementRates api={api} year={year} />
          <Roadmap api={api} year={year} sel={sel} onMonth={selectMonth} onQuarter={selectQuarter} />

          <div className="goals-board" ref={board}>
            <GoalPanel
              key={`y-${year}`}
              tone="year"
              title={String(year)}
              kind="Year"
              status={yearStatus}
              entries={api.yearly}
              api={api}
              carry={yearCarry}
              onAdd={(text) => void api.addYearly(text)}
              onPrev={() => setYear(year - 1)}
              onNext={year <= now.year ? () => setYear(year + 1) : undefined}
            />
            <GoalPanel
              key={`q-${year}-${sel.quarter}`}
              tone="quarter"
              title={`Q${sel.quarter}`}
              kind={quarterRange(sel.quarter)}
              status={quarterStatus}
              entries={api.period('quarterly', sel.quarter)}
              api={api}
              carry={carryTarget('quarterly', sel.quarter)}
              onAdd={(text) => void api.add('quarterly', sel.quarter, text)}
              onPrev={() => step('quarterly', -1)}
              onNext={year > now.year && sel.quarter === 4 ? undefined : () => step('quarterly', 1)}
              onNow={quarterStatus === 'current' ? undefined : () => selectQuarter(now.quarter, now.year)}
            />
            <GoalPanel
              key={`m-${year}-${sel.month}`}
              tone="month"
              title={MONTH_NAMES[sel.month - 1]}
              kind={`Q${quarterOf(sel.month)} ${year}`}
              status={monthStatus}
              entries={api.period('monthly', sel.month)}
              api={api}
              carry={carryTarget('monthly', sel.month)}
              onAdd={(text) => void api.add('monthly', sel.month, text)}
              onPrev={() => step('monthly', -1)}
              onNext={year > now.year && sel.month === 12 ? undefined : () => step('monthly', 1)}
              onNow={monthStatus === 'current' ? undefined : () => selectMonth(now.month, now.year)}
            />
          </div>

          <LookingBack
            api={api}
            year={year}
            onOpen={(type, n) => {
              if (type === 'monthly') selectMonth(n);
              else selectQuarter(n);
              board.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
            }}
            onPreviousYear={() => setYear(year - 1)}
          />
        </>
      )}
    </>
  );
}

/* ---------------- Year roadmap ---------------- */

function Roadmap({
  api,
  year,
  sel,
  onMonth,
  onQuarter,
}: {
  api: GoalsApi;
  year: number;
  sel: Selection;
  onMonth: (month: number) => void;
  onQuarter: (quarter: number) => void;
}) {
  return (
    <nav className="roadmap" aria-label={`Quarters and months of ${year}`}>
      {QUARTERS.map((q) => {
        const status = periodStatus('quarterly', q, year, api.now);
        const goals = api.period('quarterly', q);
        return (
          <section key={q} className={`roadmap__quarter is-${status}`}>
            <button type="button" className="roadmap__head" aria-pressed={sel.quarter === q} onClick={() => onQuarter(q)}>
              <span className="roadmap__name">Q{q}</span>
              <span className="roadmap__range">{status === 'current' ? 'This quarter' : quarterRange(q)}</span>
              <Tally entries={goals} status={status} />
            </button>
            <div className="roadmap__months">
              {[q * 3 - 2, q * 3 - 1, q * 3].map((m) => {
                const monthStatus = periodStatus('monthly', m, year, api.now);
                const entries = api.period('monthly', m);
                return (
                  <button
                    key={m}
                    type="button"
                    className={`roadmap__month is-${monthStatus}`}
                    aria-pressed={sel.month === m}
                    aria-current={monthStatus === 'current' ? 'date' : undefined}
                    aria-label={`${MONTH_NAMES[m - 1]}, ${entries.length ? `${doneCount(entries)} of ${entries.length} goals done` : 'no goals'}`}
                    onClick={() => onMonth(m)}
                  >
                    <span>{MONTH_SHORT[m - 1]}</span>
                    <span className="roadmap__pips" aria-hidden="true">
                      {entries.slice(0, 6).map((e, i) => (
                        <i key={i} className={e.goal.completed ? 'is-done' : undefined} />
                      ))}
                      {entries.length === 0 ? <em>{monthStatus === 'past' ? '–' : 'Plan'}</em> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  );
}

function Tally({ entries, status }: { entries: GoalEntry[]; status: PeriodStatus }) {
  if (entries.length === 0) return <span className="roadmap__tally">{status === 'past' ? 'None' : 'Plan'}</span>;
  return (
    <span className="roadmap__tally">
      {doneCount(entries)}/{entries.length}
    </span>
  );
}

/* ---------------- Achievement ---------------- */

function AchievementRates({ api, year }: { api: GoalsApi; year: number }) {
  // Upcoming periods are left out: a plan isn't a miss.
  const started = (type: PeriodType) =>
    periodsOf(type)
      .filter((n) => periodStatus(type, n, year, api.now) !== 'future')
      .flatMap((n) => api.period(type, n));
  const groups = [
    { tone: 'year', label: 'Yearly', entries: year > api.now.year ? [] : api.yearly },
    { tone: 'quarter', label: 'Quarterly', entries: started('quarterly') },
    { tone: 'month', label: 'Monthly', entries: started('monthly') },
  ];
  return (
    <section className="goal-rates" aria-label={`Goal achievement in ${year}`}>
      {groups.map(({ tone, label, entries }) => {
        const pct = rate(entries);
        return (
          <div key={tone} className={`card goal-rate goal-tone--${tone}`}>
            <h2 className="goal-rate__label">{label}</h2>
            <div className="goal-rate__value">{entries.length ? <DotNumber value={percent(pct)} /> : '–'}</div>
            <Progress value={pct} />
            <p className="goal-rate__meta">
              {entries.length ? `${doneCount(entries)} of ${entries.length} achieved` : year > api.now.year ? 'Not started yet' : 'No goals yet'}
            </p>
          </div>
        );
      })}
    </section>
  );
}

function LookingBack({
  api,
  year,
  onOpen,
  onPreviousYear,
}: {
  api: GoalsApi;
  year: number;
  onOpen: (type: PeriodType, n: number) => void;
  onPreviousYear: () => void;
}) {
  const past = (type: PeriodType) => periodsOf(type).filter((n) => periodStatus(type, n, year, api.now) === 'past');
  const groups = [
    { type: 'quarterly' as const, title: 'Past quarters', periods: past('quarterly') },
    { type: 'monthly' as const, title: 'Past months', periods: past('monthly') },
  ].filter((g) => g.periods.length > 0);

  return (
    <section className="look-back" aria-labelledby="look-back-title">
      <h2 id="look-back-title" className="look-back__title">
        Looking back
      </h2>
      {groups.length === 0 ? (
        <div className="card look-back__empty">
          <p>Finished months and quarters of {year} will collect here.</p>
          <button type="button" className="btn btn--secondary" onClick={onPreviousYear}>
            See {year - 1}
          </button>
        </div>
      ) : null}
      {groups.map(({ type, title, periods }) => {
        const all = periods.flatMap((n) => api.period(type, n));
        return (
          <section key={type} className={`card goal-tone--${type === 'monthly' ? 'month' : 'quarter'}`} aria-label={title}>
            <header className="card__header">
              <h3 className="card__title">{title}</h3>
              <span className="look-back__total">
                {all.length ? `${doneCount(all)} of ${all.length} achieved, ${percent(rate(all))}` : 'No goals were set'}
              </span>
            </header>
            <div className="look-back__grid">
              {periods.map((n) => (
                <PastPeriod
                  key={n}
                  name={type === 'monthly' ? MONTH_NAMES[n - 1] : `Q${n}`}
                  detail={type === 'quarterly' ? quarterRange(n) : undefined}
                  entries={api.period(type, n)}
                  onOpen={() => onOpen(type, n)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

function PastPeriod({ name, detail, entries, onOpen }: { name: string; detail?: string; entries: GoalEntry[]; onOpen: () => void }) {
  return (
    <article className="past-period">
      <button type="button" className="past-period__head" onClick={onOpen} aria-label={`Open ${name}`}>
        <span className="past-period__name">{name}</span>
        {detail ? <span className="past-period__detail">{detail}</span> : null}
        <span className="past-period__score">{entries.length ? `${doneCount(entries)}/${entries.length}` : ''}</span>
      </button>
      {entries.length === 0 ? (
        <p className="past-period__none">No goals set</p>
      ) : (
        <>
          <Progress value={rate(entries)} />
          <ul className="past-period__list">
            {entries.map((e) => (
              <li key={`${e.path}-${e.index}`} className={e.goal.completed ? 'is-done' : undefined}>
                <Icon name={e.goal.completed ? 'check' : 'close'} />
                <span>
                  <span className="sr-only">{e.goal.completed ? 'Achieved: ' : 'Missed: '}</span>
                  {e.goal.text}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

/* ---------------- One period ---------------- */

function GoalPanel({
  tone,
  title,
  kind,
  status,
  entries,
  api,
  carry,
  onAdd,
  onPrev,
  onNext,
  onNow,
}: {
  tone: 'year' | 'quarter' | 'month';
  title: string;
  kind: string;
  status: PeriodStatus;
  entries: GoalEntry[];
  api: GoalsApi;
  carry: CarryTarget;
  onAdd: (text: string) => void;
  onPrev: () => void;
  onNext?: () => void;
  onNow?: () => void;
}) {
  const confirm = useConfirm();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const done = doneCount(entries);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    onAdd(draft);
    setDraft('');
  }

  async function carryGoal(entry: GoalEntry) {
    try {
      await api.carry(entry, carry.year, carry.path, carry.move);
      toast.success(`${carry.move ? 'Moved' : 'Added'} to ${carry.label.replace(/^(Move|Bring) to /, '')}.`);
    } catch {
      toast.error('Couldn’t move that goal. Try again.');
    }
  }

  async function removeGoal(entry: GoalEntry) {
    const ok = await confirm({
      title: 'Delete goal?',
      message: `“${entry.goal.text}” will be removed. This can’t be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (ok) void api.remove(entry);
  }

  return (
    <section className={`card goal-panel goal-panel--${tone} goal-tone--${tone}`} aria-label={`${title} goals`}>
      <header className="goal-panel__header">
        <div className="goal-panel__top">
          <span className="goal-panel__kind">{kind}</span>
          <span className={`goal-panel__status is-${status}`}>{STATUS_LABEL[status]}</span>
          <span className="spacer" />
          {onNow ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={onNow}>
              Today
            </button>
          ) : null}
          <button type="button" className="icon-btn" onClick={onPrev} aria-label={`Before ${title}`}>
            <Icon name="chevronLeft" />
          </button>
          <button type="button" className="icon-btn" onClick={onNext} disabled={!onNext} aria-label={`After ${title}`}>
            <Icon name="chevronRight" />
          </button>
        </div>
        <h2 className="goal-panel__title">{title}</h2>
        <p className="goal-panel__count">
          {entries.length ? `${done} of ${entries.length} done` : status === 'past' ? 'No goals were set' : 'Nothing planned yet'}
        </p>
        <Progress value={entries.length ? (done / entries.length) * 100 : 0} />
      </header>

      <div className="goal-panel__body">
        {entries.length > 0 ? (
          <ul className="goal-list">
            {entries.map((entry) => (
              <GoalRow
                key={`${entry.path}-${entry.index}-${entry.goal.createdAt}`}
                entry={entry}
                carryLabel={entry.goal.completed ? null : carry.label}
                onToggle={() => void api.toggle(entry)}
                onCommit={(text) => void api.rename(entry, text)}
                onCarry={() => void carryGoal(entry)}
                onDelete={() => void removeGoal(entry)}
              />
            ))}
          </ul>
        ) : null}

        {status === 'past' ? null : (
          <form className="goal-add" onSubmit={submit}>
            <input
              className="input"
              value={draft}
              maxLength={300}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={status === 'future' ? `Plan something for ${title}` : `Add a goal for ${title}`}
              aria-label={`Add a goal for ${title}`}
            />
            <button type="submit" className="btn btn--primary btn--icon" disabled={!draft.trim()} aria-label="Add goal">
              <Icon name="plus" />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

function GoalRow({
  entry,
  carryLabel,
  onToggle,
  onCommit,
  onCarry,
  onDelete,
}: {
  entry: GoalEntry;
  carryLabel: string | null;
  onToggle: () => void;
  onCommit: (text: string) => void;
  onCarry: () => void;
  onDelete: () => void;
}) {
  const { text, completed } = entry.goal;
  const [value, setValue] = useState(text);
  const [editing, setEditing] = useState(false);

  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // Adopt remote edits, but never while the field is being typed in.
  useEffect(() => {
    if (!editing) setValue(text);
  }, [text, editing]);

  return (
    <li className={`goal-row${completed ? ' is-done' : ''}`}>
      <input
        type="checkbox"
        className="check check--accent check--lg"
        checked={completed}
        onChange={onToggle}
        aria-label={completed ? `Mark “${text}” as not done` : `Mark “${text}” as done`}
      />
      <textarea
        ref={ref}
        className="goal-row__text"
        rows={1}
        value={value}
        maxLength={300}
        onChange={(e) => setValue(e.target.value.replace(/\n/g, ' '))}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          if (!value.trim()) setValue(text);
          else if (value.trim() !== text) onCommit(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') setValue(text);
        }}
        aria-label="Goal text"
      />
      <span className="goal-row__actions">
        {carryLabel ? (
          <button type="button" className="icon-btn" onClick={onCarry} aria-label={`${carryLabel}: ${text}`} title={carryLabel}>
            <Icon name="arrowRight" />
          </button>
        ) : null}
        <button type="button" className="icon-btn icon-btn--danger" onClick={onDelete} aria-label={`Delete goal “${text}”`} title="Delete">
          <Icon name="close" />
        </button>
      </span>
    </li>
  );
}
