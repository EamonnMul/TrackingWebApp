/**
 * Bounded reads for the daily loop. Home used to download every workout, run
 * and weigh-in on each open, which grows forever; these read only a recent
 * window. All-time numbers (total sets, heaviest lift, past PBs) are computed
 * by one full scan at most once a day and cached in users/{uid}/config/lifetimeStats.
 */
import {
  collection, doc, getDoc, getDocs, setDoc, query, where, documentId,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import {
  DayWorkout, Exercise, Habit, HabitEntry, NutritionEntry, PlannedRun,
  RestDay, RunEntry, WeightEntry, WorkoutPlan, WorkoutSet,
} from '../types';
import { DEFAULT_EXERCISE_ID, DEFAULT_EXERCISE_NAME } from './storage';
import { addDaysLocal } from './habitStreak';
import { prEvents, PREvent } from './records';
export type { PREvent } from './records';
import { bestMonthKm } from './engagement';

function uid() { return auth.currentUser!.uid; }
const col = (...path: string[]) => collection(db, 'users', uid(), ...path);
const ref = (...path: string[]) => doc(db, 'users', uid(), ...path);

function workoutCol(exerciseId: string) {
  return exerciseId === DEFAULT_EXERCISE_ID ? col('workouts') : col('exercises', exerciseId, 'workouts');
}

/** Docs keyed by YYYY-MM-DD from `since` onwards. */
async function datedSince<T>(c: ReturnType<typeof col>, since: string): Promise<T[]> {
  const snap = await getDocs(query(c, where(documentId(), '>=', since)));
  return snap.docs.map(d => d.data() as T);
}

/** Never let one failed read take the whole screen down. */
const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

export interface DatedSet extends WorkoutSet { date: string; exerciseId: string; exerciseName: string; }

export interface RecentActivity {
  since: string;
  exercises: Exercise[];
  sets: DatedSet[];
  runs: RunEntry[];
  weights: WeightEntry[];
  nutrition: NutritionEntry[];
  habits: Habit[];
  /** completed habit entries in the window */
  habitDates: string[];
  restDates: string[];
  plans: WorkoutPlan[];
  plannedRuns: PlannedRun[];
}

function habitEntryDone(e: HabitEntry): boolean {
  if (e.completion === 'full' || e.completion === 'micro') return true;
  if (e.done === true) return true;
  if (e.checkpoints) return Object.values(e.checkpoints).some(Boolean);
  if (typeof e.value === 'number') return e.value > 0;
  return false;
}

export async function loadRecentActivity(today: string, days = 120): Promise<RecentActivity> {
  const since = addDaysLocal(today, -days);
  const [exercises, runs, weights, nutrition, habits, rest, plans, plannedRuns] = await Promise.all([
    safe(getDocs(col('exercises')).then(s => s.docs.map(d => d.data() as Exercise)), [] as Exercise[]),
    safe(getDocs(query(col('runs'), where('date', '>=', since))).then(s => s.docs.map(d => d.data() as RunEntry)), [] as RunEntry[]),
    safe(datedSince<WeightEntry>(col('weightEntries'), since), []),
    safe(datedSince<NutritionEntry>(col('nutritionEntries'), since), []),
    safe(getDocs(col('habits')).then(s => s.docs.map(d => d.data() as Habit)), [] as Habit[]),
    safe(datedSince<RestDay>(col('restDays'), since), []),
    safe(getDocs(query(col('workoutPlans'), where('date', '>=', since))).then(s => s.docs.map(d => d.data() as WorkoutPlan)), [] as WorkoutPlan[]),
    safe(getDocs(query(col('plannedRuns'), where('date', '>=', since))).then(s => s.docs.map(d => d.data() as PlannedRun)), [] as PlannedRun[]),
  ]);

  const exList: Exercise[] = [
    { id: DEFAULT_EXERCISE_ID, name: DEFAULT_EXERCISE_NAME, createdAt: 0 },
    ...exercises.filter(e => e.id !== DEFAULT_EXERCISE_ID),
  ];
  const workoutLists = await Promise.all(
    exList.map(e => safe(datedSince<DayWorkout>(workoutCol(e.id), since), [] as DayWorkout[])),
  );
  const sets: DatedSet[] = [];
  exList.forEach((e, i) => {
    for (const w of workoutLists[i]) for (const s of w.sets) {
      sets.push({ ...s, date: w.date, exerciseId: e.id, exerciseName: e.name });
    }
  });

  const activeHabits = habits.filter(h => !h.archived);
  const entryLists = await Promise.all(
    activeHabits.map(h => safe(datedSince<HabitEntry>(col('habits', h.id, 'entries'), since), [] as HabitEntry[])),
  );
  const habitDates = entryLists.flat().filter(habitEntryDone).map(e => e.date);

  return {
    since, exercises: exList, sets, runs, weights, nutrition,
    habits: activeHabits, habitDates, restDates: rest.map(r => r.date), plans, plannedRuns,
  };
}

/** Days you did something: lifted, ran, ate (logged), weighed in or ticked a habit. */
export function activeDates(a: RecentActivity): Set<string> {
  const s = new Set<string>();
  a.sets.forEach(x => s.add(x.date));
  a.runs.forEach(x => s.add(x.date));
  a.weights.forEach(x => s.add(x.date));
  a.nutrition.filter(n => n.items.length > 0).forEach(x => s.add(x.date));
  a.habitDates.forEach(d => s.add(d));
  return s;
}

// ─── Lifetime stats (cached daily) ───────────────────────────────────────────

export interface LifetimeStats {
  computedOn: string;
  totalSets: number;
  heaviestKg: number;
  bestMonthKm: number;
  daysLogged: number;
  /** most recent personal bests, newest first */
  recentPRs: PREvent[];
}

async function computeLifetime(today: string): Promise<LifetimeStats> {
  const exercises = await safe(getDocs(col('exercises')).then(s => s.docs.map(d => d.data() as Exercise)), [] as Exercise[]);
  const exList: Exercise[] = [
    { id: DEFAULT_EXERCISE_ID, name: DEFAULT_EXERCISE_NAME, createdAt: 0 },
    ...exercises.filter(e => e.id !== DEFAULT_EXERCISE_ID),
  ];
  const [workoutLists, runs, weights, nutrition] = await Promise.all([
    Promise.all(exList.map(e => safe(getDocs(workoutCol(e.id)).then(s => s.docs.map(d => d.data() as DayWorkout)), [] as DayWorkout[]))),
    safe(getDocs(col('runs')).then(s => s.docs.map(d => d.data() as RunEntry)), [] as RunEntry[]),
    safe(getDocs(col('weightEntries')).then(s => s.docs.map(d => d.data() as WeightEntry)), [] as WeightEntry[]),
    safe(getDocs(col('nutritionEntries')).then(s => s.docs.map(d => d.data() as NutritionEntry)), [] as NutritionEntry[]),
  ]);

  const allSets = workoutLists.flat().flatMap(w => w.sets);
  const days = new Set<string>();
  workoutLists.flat().filter(w => w.sets.length).forEach(w => days.add(w.date));
  runs.forEach(r => days.add(r.date));
  weights.forEach(w => days.add(w.date));
  nutrition.filter(n => n.items.length).forEach(n => days.add(n.date));

  const prs = exList.flatMap((e, i) => prEvents(workoutLists[i], e.name))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 50);

  return {
    computedOn: today,
    totalSets: allSets.length,
    heaviestKg: allSets.reduce((m, s) => Math.max(m, s.weight), 0),
    bestMonthKm: Math.round(bestMonthKm(runs) * 10) / 10,
    daysLogged: days.size,
    recentPRs: prs,
  };
}

/** Cached all-time stats; rescans at most once a day (or when forced). */
export async function getLifetimeStats(today: string, force = false): Promise<LifetimeStats> {
  if (!force) {
    const snap = await safe(getDoc(ref('config', 'lifetimeStats')), null);
    if (snap?.exists()) {
      const cached = snap.data() as LifetimeStats;
      if (cached.computedOn === today) return cached;
    }
  }
  const fresh = await computeLifetime(today);
  setDoc(ref('config', 'lifetimeStats'), JSON.parse(JSON.stringify(fresh))).catch(() => {});
  return fresh;
}

/** Record a PB as it happens so it shows up today without waiting for the rescan. */
export async function notePR(today: string, event: PREvent): Promise<void> {
  const snap = await safe(getDoc(ref('config', 'lifetimeStats')), null);
  if (!snap?.exists()) return;
  const s = snap.data() as LifetimeStats;
  s.recentPRs = [event, ...(s.recentPRs ?? [])].slice(0, 50);
  await setDoc(ref('config', 'lifetimeStats'), JSON.parse(JSON.stringify(s)));
}

// ─── Milestones already celebrated ───────────────────────────────────────────

/** null = never recorded (first run: seed silently rather than celebrate everything). */
export async function getSeenMilestones(): Promise<Set<string> | null> {
  const snap = await safe(getDoc(ref('config', 'milestones')), null);
  if (!snap?.exists()) return null;
  return new Set((snap.data() as { seen: string[] }).seen ?? []);
}

export async function saveSeenMilestones(seen: Set<string>): Promise<void> {
  await setDoc(ref('config', 'milestones'), { seen: [...seen] });
}
