/**
 * Getting stronger: what you did last time, what to try next, and how a lift
 * is trending. Pure — tested in progression.test.ts.
 */
import { DayWorkout, WorkoutSet } from '../types';
import { addDaysLocal } from './habitStreak';
import { checkPR, estimated1RM, prMessage } from './records';

/** The most recent day this lift was trained before `date`. */
export function lastSession(days: DayWorkout[], date: string): DayWorkout | null {
  return days
    .filter(d => d.date < date && d.sets.some(s => s.reps > 0))
    .reduce<DayWorkout | null>((best, d) => (!best || d.date > best.date ? d : best), null);
}

export interface NextTarget {
  weight: number;
  reps: number;
}

/** Smallest sensible jump: plates for anything loaded, small steps for light weights. */
function stepFor(weight: number): number {
  return weight >= 20 ? 2.5 : 1;
}

/**
 * What to try next, judged on the heaviest sets of the last session.
 *  • Hit the reps on every top set → add weight.
 *  • Missed some → same weight, get the reps everywhere first.
 *  • One top set → one more rep, or more weight once it reaches 12.
 */
export function nextTarget(lastSets: WorkoutSet[], plannedReps?: number): NextTarget | null {
  const done = lastSets.filter(s => s.reps > 0);
  if (!done.length) return null;
  const weight = Math.max(...done.map(s => s.weight));
  const top = done.filter(s => s.weight === weight).map(s => s.reps);
  const best = Math.max(...top);
  const worst = Math.min(...top);
  if (weight <= 0) return { weight: 0, reps: best + 1 };
  const heavier = Math.round((weight + stepFor(weight)) * 100) / 100;

  if (plannedReps) {
    return worst >= plannedReps ? { weight: heavier, reps: plannedReps } : { weight, reps: plannedReps };
  }
  if (top.length === 1) {
    return best >= 12 ? { weight: heavier, reps: best } : { weight, reps: best + 1 };
  }
  return worst === best ? { weight: heavier, reps: best } : { weight, reps: best };
}

/** The set that says most about strength: heaviest, then most reps. */
export function topSet<T extends { weight: number; reps: number }>(sets: T[]): T | null {
  return sets
    .filter(s => s.reps > 0)
    .reduce<T | null>((b, s) =>
      (!b || s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b), null);
}

export function volumeOf(sets: { weight: number; reps: number }[]): number {
  return Math.round(sets.reduce((a, s) => a + s.weight * s.reps, 0));
}

export type Comparison = { text: string; better: boolean };

/** Today's top set against last time's, in plain words. Never scolds. */
export function compareTopSet(now: WorkoutSet[], last: WorkoutSet[]): Comparison | null {
  const a = topSet(now), b = topSet(last);
  if (!a) return null;
  if (!b) return { text: 'First time', better: false };
  const dw = Math.round((a.weight - b.weight) * 100) / 100;
  if (dw > 0) return { text: `+${dw} kg`, better: true };
  if (dw === 0 && a.reps > b.reps) return { text: `+${a.reps - b.reps} rep${a.reps - b.reps !== 1 ? 's' : ''}`, better: true };
  if (dw === 0 && a.reps === b.reps) return { text: 'Matched last time', better: false };
  return { text: `Last time ${b.weight} × ${b.reps}`, better: false };
}

/**
 * Personal bests among `session`, given everything done before it.
 * Keyed by set id, so unticking a set simply makes its PB disappear.
 */
export function sessionPRs(history: WorkoutSet[], session: WorkoutSet[], name: string): Map<string, string> {
  const seen = [...history];
  const out = new Map<string, string>();
  for (const s of [...session].sort((a, b) => a.createdAt - b.createdAt)) {
    const pr = checkPR(seen, s);
    if (pr) out.set(s.id, prMessage(s, pr, name));
    seen.push(s);
  }
  return out;
}

export interface StrengthLine {
  /** best estimated 1RM per session, oldest first */
  points: number[];
  current: number;
  /** kg gained since the first session in the window */
  changeKg: number;
  changePct: number;
}

/** A lift's estimated 1RM over the window, or null if there's no trend to show. */
export function strengthLine(days: DayWorkout[], today: string, windowDays = 90): StrengthLine | null {
  const since = addDaysLocal(today, -windowDays);
  const points = days
    .filter(d => d.date >= since && d.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => Math.max(0, ...d.sets.map(s => estimated1RM(s.weight, s.reps))))
    .filter(v => v > 0);
  if (points.length < 2) return null;
  const first = points[0], current = points[points.length - 1];
  return {
    points, current,
    changeKg: Math.round((current - first) * 10) / 10,
    changePct: Math.round(((current - first) / first) * 100),
  };
}
