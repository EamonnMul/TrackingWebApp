/**
 * Portion units — how much of a food was eaten, in units that suit the food:
 * grams for solids, millilitres for liquids, named sizes for eggs.
 *
 * A food's nutrition describes ONE serving of `spec.servingAmount` (in
 * `spec.baseUnit`). Each unit option has an `amount` in that base unit, so any
 * pick reduces to `qty × amount / servingAmount` servings. Pure functions —
 * no React, no Firebase — tested in portion.test.ts.
 */
import { AmountPick, NamedPortion, PortionSpec } from '../types';

/** Unit ids. Named portions use their own ids ('serving', 'medium', 'tbsp'…). */
export const SERVINGS = 'servings'; // no known weight: plain serving multiplier
export const BASE = 'base';         // 1 g / 1 ml
export const HUNDRED = 'hundred';   // 100 g / 100 ml

export interface UnitOption {
  id: string;
  label: string;
  /** base units per 1 qty; null = plain serving multiplier (no known weight) */
  amount: number | null;
  step: number;
  min: number;
  /** shown beside the quantity, e.g. "g", "× 100 g" */
  suffix: string;
}

export function unitOptions(spec?: PortionSpec | null): UnitOption[] {
  if (!spec || !(spec.servingAmount > 0)) {
    return [{ id: SERVINGS, label: 'Servings', amount: null, step: 0.5, min: 0.25, suffix: '×' }];
  }
  const named = (spec.portions ?? []).filter(p => p.amount > 0).map(p => ({
    id: p.id,
    label: p.label,
    amount: p.amount,
    // + adds one portion; halves can be typed.
    step: 1,
    min: spec.portionsOnly ? 1 : 0.25,
    suffix: '×',
  }));
  if (spec.portionsOnly && named.length > 0) return named;

  const u = spec.baseUnit;
  return [
    // The chip you pick is the increment: + adds 1 g, or 100 g.
    { id: BASE, label: u, amount: 1, step: 1, min: 1, suffix: u },
    { id: HUNDRED, label: `100 ${u}`, amount: 100, step: 1, min: 0.01, suffix: `× 100 ${u}` },
    ...named,
  ];
}

export function findUnit(spec: PortionSpec | null | undefined, unitId: string): UnitOption {
  const opts = unitOptions(spec);
  return opts.find(o => o.id === unitId) ?? opts[0];
}

/** How many servings (of spec.servingAmount) a pick represents. */
export function multiplier(spec: PortionSpec | null | undefined, pick: AmountPick): number {
  const opt = findUnit(spec, pick.unit);
  if (opt.amount == null || !spec) return pick.qty;
  return (pick.qty * opt.amount) / spec.servingAmount;
}

/** Total in base units (g / ml), or null when the food has no known weight. */
export function totalAmount(spec: PortionSpec | null | undefined, pick: AmountPick): number | null {
  const opt = findUnit(spec, pick.unit);
  return opt.amount == null ? null : pick.qty * opt.amount;
}

/** Up to 2 decimal places, no trailing zeros: 1.5, 173, 0.25. */
export function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** Round to 2dp to keep stepper arithmetic free of float fuzz. */
function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Human label for what was eaten: "173 g", "250 ml", "2 × Medium", "1.5 × 1 breast". */
export function describePick(
  spec: PortionSpec | null | undefined,
  pick: AmountPick,
  servingLabel?: string,
): string {
  const opt = findUnit(spec, pick.unit);
  if (opt.amount == null || !spec) {
    const label = servingLabel ?? spec?.servingLabel;
    if (pick.qty === 1) return label ?? '';
    return label ? `${fmt(pick.qty)} × ${label}` : `${fmt(pick.qty)} servings`;
  }
  if (opt.id === BASE || opt.id === HUNDRED) {
    return `${fmt(pick.qty * opt.amount)} ${spec.baseUnit}`;
  }
  return pick.qty === 1 ? opt.label : `${fmt(pick.qty)} × ${opt.label}`;
}

/** The pick to start from when a food is opened for logging. */
export function defaultPick(spec?: PortionSpec | null): AmountPick {
  const opts = unitOptions(spec);
  if (!spec || opts[0].amount == null) return { unit: SERVINGS, qty: 1 };
  const preferred = spec.defaultUnit ? opts.find(o => o.id === spec.defaultUnit) : undefined;
  if (preferred && preferred.id === HUNDRED) return { unit: HUNDRED, qty: r2(spec.servingAmount / 100) };
  if (preferred && preferred.id !== BASE) return { unit: preferred.id, qty: 1 };
  if (spec.portionsOnly) return { unit: opts[0].id, qty: 1 };
  return { unit: BASE, qty: spec.servingAmount };
}

/**
 * Switch unit while keeping the same amount eaten: 150 g → 1.5 × 100 g → 1 breast.
 * Counted sizes keep the count instead (2 medium eggs → 2 large).
 */
export function convertPick(
  spec: PortionSpec | null | undefined,
  pick: AmountPick,
  toUnit: string,
): AmountPick {
  const to = unitOptions(spec).find(o => o.id === toUnit);
  if (!to) return pick;
  if (spec?.portionsOnly) return { unit: to.id, qty: pick.qty };
  const total = totalAmount(spec, pick);
  if (total == null || to.amount == null) return { unit: to.id, qty: pick.qty };
  const raw = total / to.amount;
  const qty = to.id === BASE ? Math.round(raw) : r2(raw);
  return { unit: to.id, qty: Math.max(to.min, qty) };
}

/**
 * Snap to the next/previous multiple of the step: 1.73 × 100 g → 2 or 1.
 * Stepping down never reaches zero — at one step or less it stays put, so −
 * on "1 × 100 g" doesn't collapse to a token gram.
 */
export function stepPick(spec: PortionSpec | null | undefined, pick: AmountPick, dir: 1 | -1): AmountPick {
  const opt = findUnit(spec, pick.unit);
  const s = opt.step;
  const next = r2(dir > 0
    ? Math.floor(r2(pick.qty / s)) * s + s
    : Math.ceil(r2(pick.qty / s)) * s - s);
  if (next <= 0) return { unit: pick.unit, qty: Math.max(opt.min, pick.qty) };
  return { unit: pick.unit, qty: Math.max(opt.min, next) };
}

/** Parse typed input, accepting a comma decimal ("1,5"). NaN when unusable. */
export function parseQty(text: string): number {
  const n = parseFloat(text.trim().replace(',', '.'));
  return isFinite(n) && n > 0 ? n : NaN;
}

// ─── Legacy data (logged before portions existed) ────────────────────────────

/** Grams stated in a serving label: "1 breast (150g)" → 150, "250ml (258g)" → 258, "100g" → 100. */
export function gramsInLabel(label?: string): number | undefined {
  if (!label) return undefined;
  const paren = label.match(/\(\s*([\d.]+)\s*g\s*\)/i);
  if (paren) return parseFloat(paren[1]);
  const plain = label.match(/^\s*([\d.]+)\s*g\b/i);
  return plain ? parseFloat(plain[1]) : undefined;
}

/**
 * "1 breast (150g)" → "1 breast". Returns null when the label is just an amount
 * ("100g", "75g dry") or a volume restated as weight ("250ml (258g)") — those
 * are covered by the g / ml units and don't need their own portion.
 */
export function pieceLabel(label?: string): string | null {
  if (!label) return null;
  const m = label.match(/^(.*?)\s*\(\s*[\d.]+\s*(?:g|ml)\s*\)\s*$/i);
  if (!m) return null;
  const head = m[1].trim();
  if (!head || /^[\d./]+\s*(?:g|ml)$/i.test(head)) return null;
  return head;
}

/** Portion spec for a food that only recorded a gram weight (pre-portion data). */
export function legacySpec(servingGrams?: number, servingLabel?: string): PortionSpec | undefined {
  if (!servingGrams || !(servingGrams > 0)) return undefined;
  const piece = pieceLabel(servingLabel);
  const portions: NamedPortion[] = piece ? [{ id: 'serving', label: piece, amount: servingGrams }] : [];
  return {
    baseUnit: 'g',
    servingAmount: servingGrams,
    servingLabel,
    portions,
    defaultUnit: piece ? 'serving' : BASE,
  };
}

/** Best-effort pick for a log made before picks were stored. */
export function legacyPick(
  spec: PortionSpec | undefined,
  quantity: number,
  grams?: number,
): AmountPick {
  const q = quantity || 1;
  if (!spec) return { unit: SERVINGS, qty: r2(q) };
  if (grams != null && grams > 0 && spec.baseUnit === 'g') return { unit: BASE, qty: grams };
  const serving = spec.portions?.find(p => p.amount === spec.servingAmount);
  if (serving) return { unit: serving.id, qty: r2(q) };
  return { unit: BASE, qty: Math.round(q * spec.servingAmount) };
}

/** Resolve the spec + pick for any log, old or new. */
export function resolveLogPortion(log: {
  portion?: PortionSpec;
  pick?: AmountPick;
  servingGrams?: number;
  grams?: number;
  servingSize?: string;
  quantity: number;
}): { spec: PortionSpec | undefined; pick: AmountPick } {
  const label = !log.portion && log.grams != null && log.servingGrams
    ? `${fmt(log.servingGrams)}g` // weighed legacy log: servingSize holds the meal's weight
    : log.servingSize;
  const spec = log.portion ?? legacySpec(log.servingGrams, label);
  const pick = log.pick ?? legacyPick(spec, log.quantity, log.grams);
  return { spec, pick };
}

/** One-line description of how much of a logged food was eaten. */
export function logAmountText(log: Parameters<typeof resolveLogPortion>[0]): string {
  // Pre-portion weighed logs stored their weight in servingSize already ("173g").
  if (!log.portion && log.grams != null) return `${fmt(log.grams)} g`;
  const { spec, pick } = resolveLogPortion(log);
  return describePick(spec, pick, log.servingSize);
}
