import { useEffect } from 'react';
import { CalendarDays, Check, Flame } from 'lucide-react';

/** The moment the last thing gets ticked. Shown once a day. */
export default function DayClosed({ inARow, total, streak, tomorrow, onClose }: {
  inARow: number;
  total: number;
  streak: number;
  /** tomorrow's planned workout or rest day, if there is one */
  tomorrow: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-6 bg-ink/90 backdrop-blur-md animate-fade-in" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Day closed" className="w-full max-w-xs text-center" onClick={e => e.stopPropagation()}>
        <div className="burst relative inline-flex w-24 h-24 rounded-full bg-success-500 shadow-glow-success items-center justify-center animate-pop-in">
          <Check size={46} strokeWidth={3} className="text-white" />
        </div>
        <h2 className="text-3xl font-extrabold tracking-tight text-white mt-7">Day closed</h2>
        <p className="text-sm text-slate-300 mt-2">
          {inARow > 1 ? `That's ${inARow} in a row, ` : 'Everything done, '}
          <span className="tabular">{total}</span> in the last year.
        </p>
        <div className="flex flex-col items-center gap-2 mt-5">
          {streak > 0 && <span className="chip-fire"><Flame size={11} strokeWidth={2.5} /> <span className="tabular">{streak}-day streak</span></span>}
          {tomorrow && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <CalendarDays size={12} className="text-cobalt-400" /> Tomorrow: {tomorrow}
            </span>
          )}
        </div>
        <button autoFocus onClick={onClose} className="btn-primary w-full min-h-[48px] mt-8">Done</button>
      </div>
    </div>
  );
}
