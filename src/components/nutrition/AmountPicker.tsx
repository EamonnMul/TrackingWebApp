import { useState, useEffect } from 'react';
import { Minus, Plus } from 'lucide-react';
import { AmountPick, PortionSpec } from '../../types';
import {
  unitOptions, findUnit, convertPick, stepPick, parseQty, totalAmount, fmt, BASE,
} from '../../utils/portion';

/**
 * "How much did you eat?" — unit chips (g / 100 g / 1 breast, ml / 100 ml,
 * or Small / Medium / Large for eggs) plus a quantity you can type or step.
 * Switching unit keeps the amount eaten the same.
 */
export default function AmountPicker({
  spec, value, onChange,
}: {
  spec?: PortionSpec;
  value: AmountPick;
  onChange: (p: AmountPick) => void;
}) {
  const opts = unitOptions(spec);
  const opt = findUnit(spec, value.unit);
  const [text, setText] = useState(fmt(value.qty));

  // Resync the field when qty changes from outside (stepper, unit switch), but
  // not while the user is mid-typing "1." — that parses to the same number.
  useEffect(() => {
    if (parseQty(text) !== value.qty) setText(fmt(value.qty));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.qty, value.unit]);

  function typed(v: string) {
    setText(v);
    const n = parseQty(v);
    if (!Number.isNaN(n)) onChange({ unit: opt.id, qty: n });
  }

  function blurred() {
    const n = parseQty(text);
    if (Number.isNaN(n) || n < opt.min) {
      const q = Number.isNaN(n) ? value.qty : opt.min;
      onChange({ unit: opt.id, qty: q });
      setText(fmt(q));
    }
  }

  const total = totalAmount(spec, value);
  const showTotal = total != null && opt.id !== BASE && spec;

  return (
    <div className="space-y-2">
      {opts.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Unit">
          {opts.map(o => {
            const on = o.id === opt.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(convertPick(spec, value, o.id))}
                className={`min-h-[40px] min-w-[44px] px-3 rounded-xl text-xs font-bold border transition-all ${
                  on
                    ? 'bg-cobalt-500/15 border-cobalt-500/40 text-cobalt-500'
                    : 'bg-slate-100 dark:bg-ink-inset border-slate-200 dark:border-line text-slate-500 dark:text-slate-400'
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(stepPick(spec, value, -1))}
          disabled={stepPick(spec, value, -1).qty === value.qty}
          className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-inset border border-slate-200 dark:border-line
                     flex items-center justify-center text-cobalt-500 active:scale-95 transition-all disabled:opacity-40"
          aria-label="Less"
        >
          <Minus size={16} />
        </button>
        <div className="flex-1 flex items-baseline justify-center gap-1.5">
          <input
            type="text"
            inputMode="decimal"
            value={text}
            onChange={e => typed(e.target.value)}
            onBlur={blurred}
            onFocus={e => e.target.select()}
            aria-label={`Amount in ${opt.label}`}
            className="w-28 py-1 rounded-xl bg-slate-100 dark:bg-ink-inset border border-slate-200 dark:border-line
                       text-center tabular text-2xl font-extrabold text-slate-900 dark:text-white
                       focus:outline-none focus:ring-2 focus:ring-cobalt-500/50 focus:border-cobalt-500/60 transition-colors"
          />
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">{opt.suffix}</span>
        </div>
        <button
          type="button"
          onClick={() => onChange(stepPick(spec, value, 1))}
          className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-inset border border-slate-200 dark:border-line
                     flex items-center justify-center text-cobalt-500 active:scale-95 transition-all"
          aria-label="More"
        >
          <Plus size={16} />
        </button>
      </div>

      {showTotal && (
        <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 tabular">
          = {fmt(total!)} {spec!.baseUnit}
        </p>
      )}
    </div>
  );
}
