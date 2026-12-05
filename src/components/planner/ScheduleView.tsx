import { useMemo } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, Dumbbell, Check, Play, Moon,
} from 'lucide-react';
import { WorkoutPlan } from '../../types';
import { addDaysLocal } from '../../utils/habitStreak';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Monday-anchored start of the week containing `dateStr`. */
export function weekStart(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  const dow = dt.getDay();              // 0 = Sun
  return addDaysLocal(dateStr, -(dow === 0 ? 6 : dow - 1));
}

function dayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return DAY_NAMES[new Date(y, m - 1, d, 12).getDay()];
}
function dayNum(dateStr: string): string {
  return String(Number(dateStr.split('-')[2]));
}

/**
 * The week planner: workouts and rest days for each day, so the week is
 * legible at a glance rather than decided session by session.
 */
export default function ScheduleView({
  anchorDate, today, plans, restDates, onToggleRest,
  onPrevWeek, onNextWeek, onThisWeek,
  onAddWorkout, onStartWorkout,
}: {
  anchorDate: string;
  today: string;
  plans: WorkoutPlan[];
  restDates: ReadonlySet<string>;
  onToggleRest: (date: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onThisWeek: () => void;
  onAddWorkout: (date: string) => void;
  onStartWorkout: (p: WorkoutPlan) => void;
}) {
  const start = weekStart(anchorDate);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysLocal(start, i)),
    [start],
  );

  const byDate = useMemo(() => {
    const map: Record<string, { plans: WorkoutPlan[] }> = {};
    for (const d of days) map[d] = { plans: [] };
    for (const p of plans) if (p.date && map[p.date]) map[p.date].plans.push(p);
    return map;
  }, [days, plans]);

  // Week summary — the numbers you actually plan against.
  const totals = useMemo(() => {
    let sessions = 0, done = 0, rest = 0;
    for (const d of days) {
      const c = byDate[d];
      sessions += c.plans.length;
      done += c.plans.filter(p => p.status === 'done').length;
      if (restDates.has(d)) rest++;
    }
    return { sessions, done, rest };
  }, [days, byDate, restDates]);

  const inThisWeek = weekStart(today) === start;
  const [sy, sm, sd] = start.split('-').map(Number);
  const monthLabel = new Date(sy, sm - 1, sd, 12)
    .toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-3">
      {/* Week nav */}
      <div className="flex items-center justify-between">
        <button onClick={onPrevWeek} className="btn-icon relative before:absolute before:-inset-1.5" aria-label="Previous week">
          <ChevronLeft size={15} />
        </button>
        <button onClick={onThisWeek} className="text-center" aria-label="Jump to this week">
          <p className="text-sm font-bold text-slate-900 dark:text-white">{monthLabel}</p>
          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
            {inThisWeek ? 'This week' : 'Tap for this week'}
          </p>
        </button>
        <button onClick={onNextWeek} className="btn-icon relative before:absolute before:-inset-1.5" aria-label="Next week">
          <ChevronRight size={15} />
        </button>
      </div>

      {/* Week totals */}
      {totals.sessions > 0 && (
        <div className="card flex divide-x divide-slate-200 dark:divide-line py-2.5">
          {[
            ['Sessions', String(totals.sessions)],
            ['Rest days', String(totals.rest)],
            ['Done', `${totals.done}/${totals.sessions}`],
          ].map(([label, value]) => (
            <div key={label} className="flex-1 text-center">
              <p className="tabular text-base font-extrabold text-slate-900 dark:text-white">{value}</p>
              <p className="eyebrow mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Days */}
      <div className="space-y-2">
        {days.map(d => {
          const cell = byDate[d];
          const isToday = d === today;
          const isPast = d < today;
          const empty = cell.plans.length === 0;
          const rest = restDates.has(d);
          return (
            <div
              key={d}
              className={`card overflow-hidden ${isToday ? 'border-cobalt-500/40' : ''} ${
                isPast && empty && !rest ? 'bg-slate-50 dark:bg-ink-muted' : ''
              }`}
            >
              <div className="flex items-center gap-3 px-3.5 py-2 border-b border-slate-100 dark:border-line">
                <div className={`flex flex-col items-center justify-center w-9 shrink-0 ${
                  isToday ? 'text-cobalt-500' : 'text-slate-500 dark:text-slate-400'}`}>
                  <span className="text-[10px] font-bold uppercase tracking-wider">{dayLabel(d)}</span>
                  <span className="tabular text-sm font-extrabold">{dayNum(d)}</span>
                </div>
                <span className="flex-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {rest
                    ? <span className="chip-muted"><Moon size={10} /> Rest day</span>
                    : empty ? (isPast ? 'Nothing logged' : 'Tap + to plan') : ''}
                </span>
                <button
                  onClick={() => onToggleRest(d)}
                  aria-pressed={rest}
                  className={`btn-icon relative before:absolute before:-inset-1.5 ${rest ? 'text-cobalt-500 border-cobalt-500/40' : ''}`}
                  aria-label={`${rest ? 'Unmark' : 'Mark'} rest day ${dayLabel(d)} ${dayNum(d)}`}
                >
                  <Moon size={15} />
                </button>
                <button
                  onClick={() => onAddWorkout(d)}
                  className="btn-icon relative before:absolute before:-inset-1.5"
                  aria-label={`Plan workout for ${dayLabel(d)} ${dayNum(d)}`}
                >
                  <Dumbbell size={15} />
                </button>
              </div>

              {!empty && (
                <div className="divide-y divide-slate-100 dark:divide-line">
                  {cell.plans.map(p => (
                    <div key={p.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
                      <Dumbbell size={13} className="text-cobalt-500 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${
                          p.status === 'done'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'}`}>
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p.exercises.length} exercise{p.exercises.length !== 1 ? 's' : ''}
                        </p>
                      </div>
                      {p.status === 'done' ? (
                        <span className="chip-success"><Check size={10} strokeWidth={3} /> Done</span>
                      ) : (
                        <button
                          onClick={() => onStartWorkout(p)}
                          className="chip-accent px-3 py-2 active:scale-95 transition-transform"
                        >
                          <Play size={10} /> Start
                        </button>
                      )}
                    </div>
                  ))}

                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        onClick={() => onAddWorkout(days.includes(today) ? today : start)}
        className="btn-secondary w-full justify-center gap-1.5"
      >
        <Plus size={14} /> Plan a workout
      </button>
    </div>
  );
}
