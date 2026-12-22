import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface Rest { endsAt: number; total: number; }

export function startRest(seconds: number): Rest {
  return { endsAt: Date.now() + seconds * 1000, total: seconds };
}

/**
 * Countdown between sets. Works from the end time rather than counting ticks,
 * so it's still right after the phone has been locked.
 */
export default function RestTimer({ rest, onChange, aboveNav }: {
  rest: Rest;
  /** null = finished or skipped */
  onChange: (r: Rest | null) => void;
  /** sit above the bottom navigation instead of at the screen edge */
  aboveNav?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  const buzzed = useRef(false);
  const left = Math.ceil((rest.endsAt - now) / 1000);
  const over = left <= 0;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { buzzed.current = false; setNow(Date.now()); }, [rest.endsAt]);
  useEffect(() => {
    if (!over) return;
    if (!buzzed.current) { buzzed.current = true; navigator.vibrate?.([120, 80, 120]); }
    const t = setTimeout(() => onChange(null), 6000);
    return () => clearTimeout(t);
  }, [over, rest.endsAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (s: number) => onChange({
    endsAt: Math.max(Date.now(), rest.endsAt + s * 1000),
    total: Math.max(15, rest.total + s),
  });
  const mmss = `${Math.floor(Math.max(0, left) / 60)}:${String(Math.max(0, left) % 60).padStart(2, '0')}`;

  return (
    <div
      className="fixed left-0 right-0 z-40 px-4 pointer-events-none"
      style={{ bottom: `calc(env(safe-area-inset-bottom) + ${aboveNav ? 76 : 12}px)` }}
    >
      <div
        role="timer"
        aria-label={over ? 'Rest over' : `Rest, ${mmss} left`}
        className={`max-w-lg mx-auto pointer-events-auto rounded-2xl border shadow-deep overflow-hidden animate-fade-in
          bg-white dark:bg-ink-elevated ${over ? 'border-success-500/50' : 'border-slate-200 dark:border-line'}`}
      >
        <div className="flex items-center gap-2 pl-4 pr-2 py-2">
          <div className="flex-1 min-w-0">
            <p className="eyebrow">{over ? 'Rest over' : 'Rest'}</p>
            <p className={`tabular text-2xl font-extrabold leading-tight ${over ? 'text-success-500' : 'text-slate-900 dark:text-white'}`}>
              {over ? 'Go' : mmss}
            </p>
          </div>
          {!over && (
            <>
              <button onClick={() => add(-15)} className="btn-secondary tabular px-3 min-h-[44px] text-sm">−15</button>
              <button onClick={() => add(15)} className="btn-secondary tabular px-3 min-h-[44px] text-sm">+15</button>
            </>
          )}
          <button onClick={() => onChange(null)} className="btn-ghost w-11 h-11 p-0" aria-label={over ? 'Dismiss' : 'Skip rest'}>
            <X size={17} />
          </button>
        </div>
        <div className="h-1 bg-slate-200 dark:bg-ink-inset">
          <div
            className={`h-full transition-[width] duration-300 ease-linear ${over ? 'bg-success-500' : 'bg-cobalt-500'}`}
            style={{ width: `${over ? 100 : Math.min(100, ((rest.endsAt - now) / (rest.total * 1000)) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
