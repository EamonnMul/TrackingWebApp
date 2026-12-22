/**
 * Bounded reads for the daily loop. Home used to download every workout and
 * weigh-in on each open, which grows forever; these read only a recent
 * window. All-time numbers (total sets, heaviest lift, past PBs) are computed
 * by one full scan at most once a day and cached in users/{uid}/config/lifetimeStats.
 */
import {
  collection, doc, getDoc, getDocs, setDoc, query, where, documentId,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import {
  DayWorkout, Exercise, Habit, HabitEntry, NutritionEntry,
  RestDay, WeightEntry, WorkoutPlan, WorkoutSet,
} from '../types';
import { DEFAULT_EXERCISE_ID, DEFAULT_EXERCISE_NAME } from './storage';
import { addDaysLocal } from './habitStreak';
import { prEvents, PREvent } from './records';
import { computeStreak, closedDates, DayHistory, StreakState } from './engagement';
import { sumFoodLogs } from './nutritionCalc';
export type { PREvent } from './records';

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
  weights: WeightEntry[];
  nutrition: NutritionEntry[];
  habits: Habit[];
  /** completed habit entries in the window */
  habitDates: string[];
  /** the same, as `${habitId}|${date}` */
  habitsDone: string[];
  restDates: string[];
  plans: WorkoutPlan[];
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
  const [exercises, weights, nutrition, habits, rest, plans] = await Promise.all([
    safe(getDocs(col('exercises')).then(s => s.docs.map(d => d.data() as Exercise)), [] as Exercise[]),
    safe(datedSince<WeightEntry>(col('weightEntries'), since), []),
    safe(datedSince<NutritionEntry>(col('nutritionEntries'), since), []),
    safe(getDocs(col('habits')).then(s => s.docs.map(d => d.data() as Habit)), [] as Habit[]),
    safe(datedSince<RestDay>(col('restDays'), since), []),
    safe(getDocs(query(col('workoutPlans'), where('date', '>=', since))).then(s => s.docs.map(d => d.data() as WorkoutPlan)), [] as WorkoutPlan[]),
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
  const habitsDone = activeHabits.flatMap((h, i) =>
    entryLists[i].filter(habitEntryDone).map(e => `${h.id}|${e.date}`));

  return {
    since, exercises: exList, sets, weights, nutrition,
    habits: activeHabits, habitDates, habitsDone, restDates: rest.map(r => r.date), plans,
  };
}

/** Days you did something: lifted, ate (logged), weighed in or ticked a habit. */
export function activeDates(a: RecentActivity): Set<string> {
  const s = new Set<string>();
  a.sets.forEach(x => s.add(x.date));
  a.weights.forEach(x => s.add(x.date));
  a.nutrition.filter(n => n.items.length > 0).forEach(x => s.add(x.date));
  a.habitDates.forEach(d => s.add(d));
  return s;
}

/**
 * The one streak number, used everywhere it's shown. Recent days come from
 * `activity`; anything older comes from the daily all-time scan, so the streak
 * isn't capped by how much history a screen happens to load.
 */
export function streakFor(
  activity: RecentActivity, lifetime: LifetimeStats | null, today: string, activeToday = false,
): StreakState {
  const older = (dates?: string[]) => (dates ?? []).filter(d => d < activity.since);
  const active = activeDates(activity);
  if (lifetime) older(Object.keys(lifetime.dayScore ?? {})).forEach(d => active.add(d));
  if (activeToday) active.add(today);
  return computeStreak(active, new Set([...activity.restDates, ...older(lifetime?.restDays)]), today);
}

/** How full each day was, 1–4: trained, ate (logged), ticked a habit, weighed in. */
export function dayScores(a: RecentActivity, lifetime: LifetimeStats | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [d, n] of Object.entries(lifetime?.dayScore ?? {})) if (d < a.since) out[d] = n;
  scoreDays(out, a.sets.map(s => s.date), a.nutrition.filter(n => n.items.length > 0).map(n => n.date),
    a.habitDates, a.weights.map(w => w.date));
  return out;
}

function scoreDays(out: Record<string, number>, ...lists: string[][]) {
  for (const list of lists) for (const d of new Set(list)) out[d] = (out[d] ?? 0) + 1;
}

// ─── Closed days ─────────────────────────────────────────────────────────────

/**
 * Days when everything was done. Kept for good once earned, so changing a
 * target later never takes one away. Recent days are re-checked on load, which
 * catches a day finished on another screen; the first run fills in history.
 */
export async function syncClosedDays(
  a: RecentActivity, proteinTarget: number | null, today: string,
): Promise<Set<string>> {
  const snap = await getDoc(ref('config', 'closedDays'));
  const saved = snap.exists() ? (snap.data() as { dates: string[] }).dates ?? [] : null;
  const history: DayHistory = {
    habits: a.habits, habitsDone: new Set(a.habitsDone),
    proteinByDate: Object.fromEntries(a.nutrition.map(n => [n.date, sumFoodLogs(n.items).protein])),
    proteinTarget, plans: a.plans, weighDates: a.weights.map(w => w.date),
  };
  const check: string[] = [];
  for (let d = saved ? addDaysLocal(today, -14) : a.since; d < today; d = addDaysLocal(d, 1)) check.push(d);
  const closed = new Set([...(saved ?? []), ...closedDates(history, check)]);
  if (!saved || closed.size !== saved.length) saveClosedDays(closed).catch(() => {});
  return closed;
}

export async function saveClosedDays(closed: ReadonlySet<string>): Promise<void> {
  await setDoc(ref('config', 'closedDays'), { dates: [...closed].sort() });
}

// ─── Lifetime stats (cached daily) ───────────────────────────────────────────

export interface LifetimeStats {
  computedOn: string;
  totalSets: number;
  heaviestKg: number;
  daysLogged: number;
  /** date → 1–4, see dayScores. Its keys are every day with anything logged. */
  dayScore: Record<string, number>;
  restDays: string[];
  /** most recent personal bests, newest first */
  recentPRs: PREvent[];
}

/** Every date a habit was ticked, archived habits included: it still happened. */
async function allHabitDates(): Promise<string[]> {
  const habits = await safe(getDocs(col('habits')).then(s => s.docs.map(d => d.id)), [] as string[]);
  const lists = await Promise.all(habits.map(id =>
    safe(getDocs(col('habits', id, 'entries')).then(s => s.docs.map(d => d.data() as HabitEntry)), [] as HabitEntry[])));
  return lists.flat().filter(habitEntryDone).map(e => e.date);
}

async function computeLifetime(today: string): Promise<LifetimeStats> {
  const exercises = await safe(getDocs(col('exercises')).then(s => s.docs.map(d => d.data() as Exercise)), [] as Exercise[]);
  const exList: Exercise[] = [
    { id: DEFAULT_EXERCISE_ID, name: DEFAULT_EXERCISE_NAME, createdAt: 0 },
    ...exercises.filter(e => e.id !== DEFAULT_EXERCISE_ID),
  ];
  const [workoutLists, weights, nutrition, habitDates, rest] = await Promise.all([
    Promise.all(exList.map(e => safe(getDocs(workoutCol(e.id)).then(s => s.docs.map(d => d.data() as DayWorkout)), [] as DayWorkout[]))),
    safe(getDocs(col('weightEntries')).then(s => s.docs.map(d => d.data() as WeightEntry)), [] as WeightEntry[]),
    safe(getDocs(col('nutritionEntries')).then(s => s.docs.map(d => d.data() as NutritionEntry)), [] as NutritionEntry[]),
    allHabitDates(),
    safe(getDocs(col('restDays')).then(s => s.docs.map(d => d.data() as RestDay)), [] as RestDay[]),
  ]);

  const allSets = workoutLists.flat().flatMap(w => w.sets);
  const dayScore: Record<string, number> = {};
  scoreDays(dayScore, workoutLists.flat().filter(w => w.sets.length).map(w => w.date),
    nutrition.filter(n => n.items.length).map(n => n.date), habitDates, weights.map(w => w.date));

  const prs = exList.flatMap((e, i) => prEvents(workoutLists[i], e.name))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 50);

  return {
    computedOn: today,
    totalSets: allSets.length,
    heaviestKg: allSets.reduce((m, s) => Math.max(m, s.weight), 0),
    daysLogged: Object.keys(dayScore).length,
    dayScore, restDays: rest.map(r => r.date),
    recentPRs: prs,
  };
}

/** Cached all-time stats; rescans at most once a day (or when forced). */
export async function getLifetimeStats(today: string, force = false): Promise<LifetimeStats> {
  if (!force) {
    const snap = await safe(getDoc(ref('config', 'lifetimeStats')), null);
    if (snap?.exists()) {
      const cached = snap.data() as LifetimeStats;
      // dayScore is newer than some saved copies; those need one rescan.
      if (cached.computedOn === today && cached.dayScore) return cached;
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
