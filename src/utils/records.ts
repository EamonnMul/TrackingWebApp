/**
 * Personal bests for lifting. Pure — tested in records.test.ts.
 */
import { DayWorkout, WorkoutSet } from '../types';

/**
 * Estimated one-rep max (Epley). Only meaningful up to ~12 reps; beyond that
 * the formula overstates strength, so high-rep sets don't count toward it.
 */
export function estimated1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  if (reps > 12) return 0;
  return weight * (1 + reps / 30);
}

export type PRKind = 'weight' | 'e1rm' | 'reps';

export interface PRResult {
  kinds: PRKind[];
  /** The best value this set beat, for the message ("previous best 100 kg"). */
  previousBestWeight: number;
  previousBestE1RM: number;
  /** Most reps previously done at this exact weight (or heavier). */
  previousRepsAtWeight: number;
}

/**
 * Did `set` beat everything in `history`? `history` must NOT contain `set`.
 *
 * The first time an exercise is logged there's nothing to beat, so no PR —
 * otherwise every new exercise would fire a celebration on its first set and
 * the moment would stop meaning anything.
 */
export function checkPR(history: WorkoutSet[], set: WorkoutSet): PRResult | null {
  const prior = history.filter(s => s.reps > 0);
  if (prior.length === 0 || set.reps <= 0) return null;

  const previousBestWeight = Math.max(...prior.map(s => s.weight));
  const previousBestE1RM = Math.max(...prior.map(s => estimated1RM(s.weight, s.reps)));
  const atOrAbove = prior.filter(s => s.weight >= set.weight);
  const previousRepsAtWeight = atOrAbove.length ? Math.max(...atOrAbove.map(s => s.reps)) : 0;

  const kinds: PRKind[] = [];
  if (set.weight > previousBestWeight) kinds.push('weight');
  const e = estimated1RM(set.weight, set.reps);
  // Tiny tolerance so float noise can't manufacture a PR.
  if (e > 0 && e > previousBestE1RM + 0.01 && !kinds.includes('weight')) kinds.push('e1rm');
  // Rep PR: more reps than ever at this weight or heavier (covers bodyweight work).
  if (!kinds.length && previousRepsAtWeight > 0 && set.reps > previousRepsAtWeight) kinds.push('reps');

  return kinds.length ? { kinds, previousBestWeight, previousBestE1RM, previousRepsAtWeight } : null;
}

/** One short, calm line for the toast. */
export function prMessage(set: WorkoutSet, pr: PRResult, exerciseName?: string): string {
  const what = exerciseName ? `${exerciseName}: ` : '';
  if (pr.kinds.includes('weight')) {
    return `${what}heaviest ever — ${set.weight} kg (was ${pr.previousBestWeight} kg).`;
  }
  if (pr.kinds.includes('e1rm')) {
    const e = Math.round(estimated1RM(set.weight, set.reps));
    return `${what}best estimated 1RM — ${e} kg (was ${Math.round(pr.previousBestE1RM)} kg).`;
  }
  return `${what}rep record — ${set.reps} reps at ${set.weight} kg.`;
}

/** All sets from a list of day workouts, flattened. */
export function allSets(days: { sets: WorkoutSet[] }[]): WorkoutSet[] {
  return days.flatMap(d => d.sets);
}

export interface PREvent {
  date: string;
  exerciseName: string;
  message: string;
}

/** Every personal best in a lift's history, in the order they happened. */
export function prEvents(days: DayWorkout[], exerciseName: string): PREvent[] {
  const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const history: WorkoutSet[] = [];
  const out: PREvent[] = [];
  for (const d of ordered) {
    for (const s of [...d.sets].sort((a, b) => a.createdAt - b.createdAt)) {
      const pr = checkPR(history, s);
      if (pr) out.push({ date: d.date, exerciseName, message: prMessage(s, pr, exerciseName) });
      history.push(s);
    }
  }
  return out;
}

