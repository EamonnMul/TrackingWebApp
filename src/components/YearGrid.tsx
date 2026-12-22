import { useMemo } from 'react';
import { addDaysLocal, parseLocalDate } from '../utils/habitStreak';
import { closedRun } from '../utils/engagement';
import { weekStart } from './planner/ScheduleView';

const CELL = 10, GAP = 3, TOP = 16, WEEKS = 53;
const SHADE = ['fill-slate-200 dark:fill-white/[0.06]', 'fill-cobalt-500/25', 'fill-cobalt-500/40', 'fill-cobalt-500/60', 'fill-cobalt-500/80'];

/** A year at a glance: blue for days you showed up, green for days you closed. */
export default function YearGrid({ scores, closed, today }: {
  scores: Record<string, number>;
  closed: ReadonlySet<string>;
  today: string;
}) {
  const { cells, months, year, showedUp } = useMemo(() => {
    const start = addDaysLocal(weekStart(today), -(WEEKS - 1) * 7);
    const cells: { d: string; x: number; y: number }[] = [];
    const months: { label: string; x: number }[] = [];
    let year = 0, showedUp = 0, month = -1, lastX = -99;
    for (let i = 0, d = start; d <= today; i++, d = addDaysLocal(d, 1)) {
      const col = Math.floor(i / 7);
      const x = col * (CELL + GAP);
      cells.push({ d, x, y: TOP + (i % 7) * (CELL + GAP) });
      if (closed.has(d)) year++;
      if (closed.has(d) || scores[d]) showedUp++;
      const m = parseLocalDate(d).getMonth();
      if (i % 7 === 0 && m !== month) {
        if (month !== -1 && x - lastX > 40) {
          months.push({ label: parseLocalDate(d).toLocaleDateString('en-GB', { month: 'short' }), x });
          lastX = x;
        }
        month = m;
      }
    }
    return { cells, months, year, showedUp };
  }, [scores, closed, today]);
  const run = closedRun(closed, today);
  const w = WEEKS * (CELL + GAP) - GAP;

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="numeric-hero text-slate-900 dark:text-white">{year || showedUp}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {year
              ? `closed day${year !== 1 ? 's' : ''} this past year`
              : `day${showedUp !== 1 ? 's' : ''} you showed up. Do everything above to turn today green.`}
          </p>
        </div>
        {run > 0 && <span className="chip-success tabular shrink-0 whitespace-nowrap">{run} in a row</span>}
      </div>
      <svg
        viewBox={`0 0 ${w} ${TOP + 7 * (CELL + GAP) - GAP}`}
        className="w-full"
        role="img"
        aria-label={`${year} closed days in the last year, ${run} in a row`}
      >
        {months.map(m => (
          <text key={m.x} x={m.x} y={10} className="fill-slate-400 dark:fill-slate-500 font-semibold" fontSize={14}>{m.label}</text>
        ))}
        {cells.map(c => (
          <rect
            key={c.d} x={c.x} y={c.y} width={CELL} height={CELL} rx={2.5}
            className={`${closed.has(c.d) ? 'fill-success-500' : SHADE[Math.min(4, scores[c.d] ?? 0)]} ${
              c.d === today ? 'stroke-slate-900 dark:stroke-white [stroke-width:2]' : ''}`}
          />
        ))}
      </svg>
      <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-success-500" /> Everything done</span>
        <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-cobalt-500/60" /> Showed up{year > 0 && ` · ${showedUp} days`}</span>
      </div>
    </div>
  );
}
