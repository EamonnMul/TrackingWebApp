/**
 * The daily loop: one ring for the day, a streak that forgives rest days,
 * milestones, and the weekly recap numbers. Pure — tested in engagement.test.ts.
 */
import { addDaysLocal } from './habitStreak';

// ─── The daily ring ──────────────────────────────────────────────────────────

export interface DayItem {
  key: 'habits' | 'protein' | 'training' | 'weighin';
  label: string;
  done: boolean;
  /** shown under the label, e.g. "3/5" or "142/180 g" */
  detail?: string;
}

/**
 * Everything that makes up "today done". Items only appear when they apply:
 * no habits set up → no habits item; no protein target → no protein item;
 * nothing planned → no training item. So the ring can always close.
 */
export function dailyItems(input: {
  habitsDone: number;
  habitsTotal: number;
  protein?: { eaten: number; target: number } | null;
  plannedTotal: number;
  plannedDone: number;
  /** null = weight tracking not used, so don't nag about it */
  weighedIn: boolean | null;
}): DayItem[] {
  const items: DayItem[] = [];
  if (input.habitsTotal > 0) {
    items.push({
      key: 'habits', label: 'Habits',
      done: input.habitsDone >= input.habitsTotal,
      detail: `${input.habitsDone}/${input.habitsTotal}`,
    });
  }
  if (input.protein && input.protein.target > 0) {
    items.push({
      key: 'protein', label: 'Protein',
      done: input.protein.eaten >= input.protein.target,
      detail: `${Math.round(input.protein.eaten)}/${input.protein.target} g`,
    });
  }
  if (input.plannedTotal > 0) {
    items.push({
      key: 'training', label: 'Training',
      done: input.plannedDone >= input.plannedTotal,
      detail: `${input.plannedDone}/${input.plannedTotal}`,
    });
  }
  if (input.weighedIn !== null) {
    items.push({ key: 'weighin', label: 'Weigh-in', done: input.weighedIn });
  }
  return items;
}

// ─── Streak with rest days and freezes ───────────────────────────────────────

export const FREEZE_EVERY = 7; // earn a freeze for every 7 days kept
export const MAX_FREEZES = 2;

export interface StreakState {
  streak: number;
  /** freezes banked right now */
  freezes: number;
  /** days a freeze was spent on, so the UI can show them */
  frozenDates: string[];
}

/**
 * A day is kept if you did anything (active) or it was a planned rest day.
 * A missed day spends a banked freeze instead of breaking the streak — losing
 * a long streak to one bad day is when people quit. Freezes are earned one per
 * 7 kept days, banked up to 2. A frozen day keeps the streak but doesn't add
 * to it. Today is "in progress": not having done anything yet costs nothing.
 *
 * Computed from history every time, so there's no stored state to drift.
 */
export function computeStreak(
  activeDates: ReadonlySet<string>,
  restDates: ReadonlySet<string>,
  today: string,
  lookbackDays = 180,
): StreakState {
  const start = addDaysLocal(today, -lookbackDays);
  // Start from the first kept day in the window.
  let first: string | null = null;
  for (let d = start; d < today; d = addDaysLocal(d, 1)) {
    if (activeDates.has(d) || restDates.has(d)) { first = d; break; }
  }
  let streak = 0;
  let freezes = 0;
  let frozenDates: string[] = [];
  let sinceFreeze = 0;

  if (first) {
    for (let d = first; d < today; d = addDaysLocal(d, 1)) {
      if (activeDates.has(d) || restDates.has(d)) {
        streak++;
        sinceFreeze++;
        if (sinceFreeze >= FREEZE_EVERY) {
          freezes = Math.min(MAX_FREEZES, freezes + 1);
          sinceFreeze = 0;
        }
      } else if (freezes > 0 && streak > 0) {
        freezes--;
        frozenDates.push(d);
      } else {
        streak = 0;
        freezes = 0;
        sinceFreeze = 0;
        frozenDates = [];
      }
    }
  }
  if (activeDates.has(today) || restDates.has(today)) streak++;
  return { streak, freezes, frozenDates };
}

// ─── Milestones ──────────────────────────────────────────────────────────────

export interface Milestone {
  id: string;
  label: string;
}

export interface MilestoneStats {
  totalSets: number;
  heaviestKg: number;
  bestMonthKm: number;
  daysLogged: number;
  streak: number;
}

const SET_STEPS = [100, 250, 500, 1000, 2500, 5000];
const WEIGHT_STEPS = [60, 80, 100, 120, 140, 160, 180, 200];
const KM_STEPS = [50, 100, 150, 200, 300];
const DAY_STEPS = [7, 30, 100, 200, 365];
const STREAK_STEPS = [7, 14, 30, 60, 100, 200, 365];

/** Every milestone currently reached. */
export function milestonesReached(s: MilestoneStats): Milestone[] {
  const out: Milestone[] = [];
  for (const n of SET_STEPS) if (s.totalSets >= n) out.push({ id: `sets-${n}`, label: `${n.toLocaleString()} sets logged` });
  for (const n of WEIGHT_STEPS) if (s.heaviestKg >= n) out.push({ id: `kg-${n}`, label: `First ${n} kg lift` });
  for (const n of KM_STEPS) if (s.bestMonthKm >= n) out.push({ id: `km-${n}`, label: `${n} km in a month` });
  for (const n of DAY_STEPS) if (s.daysLogged >= n) out.push({ id: `days-${n}`, label: `${n} days logged` });
  for (const n of STREAK_STEPS) if (s.streak >= n) out.push({ id: `streak-${n}`, label: `${n}-day streak` });
  return out;
}

/** Milestones reached that haven't been celebrated yet. */
export function newMilestones(reached: Milestone[], seen: ReadonlySet<string>): Milestone[] {
  return reached.filter(m => !seen.has(m.id));
}

/** The next target in each series — something to aim for between PBs. */
export function nextMilestones(s: MilestoneStats): Milestone[] {
  const next = (steps: number[], v: number) => steps.find(n => n > v);
  const out: Milestone[] = [];
  const kg = next(WEIGHT_STEPS, s.heaviestKg);
  if (kg) out.push({ id: `kg-${kg}`, label: `${kg} kg lift — ${Math.round(kg - s.heaviestKg)} kg to go` });
  const sets = next(SET_STEPS, s.totalSets);
  if (sets) out.push({ id: `sets-${sets}`, label: `${sets.toLocaleString()} sets — ${sets - s.totalSets} to go` });
  const st = next(STREAK_STEPS, s.streak);
  if (st) out.push({ id: `streak-${st}`, label: `${st}-day streak — ${st - s.streak} to go` });
  return out;
}

/** Highest kilometres run in any calendar month. */
export function bestMonthKm(runs: { date: string; distanceKm: number }[]): number {
  const byMonth: Record<string, number> = {};
  for (const r of runs) {
    const m = r.date.slice(0, 7);
    byMonth[m] = (byMonth[m] ?? 0) + r.distanceKm;
  }
  return Math.max(0, ...Object.values(byMonth));
}

// ─── Weekly recap ────────────────────────────────────────────────────────────

export interface WeekInput {
  sets: { date: string; weight: number; reps: number }[];
  runs: { date: string; distanceKm: number }[];
  nutrition: { date: string; calories: number; protein: number }[];
  weights: { date: string; kg: number }[];
  prs: { date: string }[];
}

export interface WeekNumbers {
  sessions: number;   // days with at least one set
  sets: number;
  volumeKg: number;   // Σ weight × reps
  km: number;
  runs: number;
  avgCalories: number | null;
  avgProtein: number | null;
  daysTracked: number;
  /** last weigh-in of the week minus last weigh-in before it; null if unknown */
  weightChangeKg: number | null;
  prs: number;
}

/** Numbers for the 7 days starting `weekStart` (inclusive). */
export function weekNumbers(input: WeekInput, weekStart: string): WeekNumbers {
  const end = addDaysLocal(weekStart, 6);
  const inWeek = (d: string) => d >= weekStart && d <= end;

  const sets = input.sets.filter(s => inWeek(s.date));
  const runs = input.runs.filter(r => inWeek(r.date));
  const food = input.nutrition.filter(n => inWeek(n.date) && n.calories > 0);

  const sortedW = [...input.weights].sort((a, b) => a.date.localeCompare(b.date));
  const lastIn = [...sortedW].reverse().find(w => inWeek(w.date));
  const lastBefore = [...sortedW].reverse().find(w => w.date < weekStart);

  return {
    sessions: new Set(sets.map(s => s.date)).size,
    sets: sets.length,
    volumeKg: Math.round(sets.reduce((a, s) => a + s.weight * s.reps, 0)),
    km: Math.round(runs.reduce((a, r) => a + r.distanceKm, 0) * 10) / 10,
    runs: runs.length,
    avgCalories: food.length ? Math.round(food.reduce((a, n) => a + n.calories, 0) / food.length) : null,
    avgProtein: food.length ? Math.round(food.reduce((a, n) => a + n.protein, 0) / food.length) : null,
    daysTracked: food.length,
    weightChangeKg: lastIn && lastBefore ? Math.round((lastIn.kg - lastBefore.kg) * 10) / 10 : null,
    prs: input.prs.filter(p => inWeek(p.date)).length,
  };
}

/** Percent change, or null when there's nothing to compare against. */
export function pctChange(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / before) * 100);
}
