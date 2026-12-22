import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Check, Zap, Trash2, ChevronDown, Sun, Repeat2, Lightbulb,
  Flame, Scale, Dumbbell, Beef, ChevronRight, CalendarCheck,
  Snowflake, Trophy, CalendarDays, BarChart3, Heart, Play, Target, Link2,
} from 'lucide-react';
import {
  getAllTodos, saveTodo, deleteTodo, getTodayString, formatDate,
  getAllHabits, saveHabit, saveHabitEntry,
  getAllHabitEntriesForHabit,
  getWeightGoal, getWeightUnit, kgToUnit, unitToKg,
  logWeightEntry, saveGratitudeEntry,
} from '../utils/storage';
import { getNutritionTarget } from '../utils/nutrition';
import {
  loadRecentActivity, streakFor, dayScores, syncClosedDays, saveClosedDays, getLifetimeStats, getSeenMilestones, saveSeenMilestones,
  RecentActivity, LifetimeStats,
} from '../utils/activity';
import {
  dailyItems, weighInDue, closedRun, milestonesReached, newMilestones, nextMilestones, StreakState,
} from '../utils/engagement';
import { sumFoodLogs, pctOfTarget, remaining } from '../utils/nutritionCalc';
import {
  Todo, Habit, HabitEntry, HabitCompletion, RecurrenceRule,
  WeightEntry, WeightGoal, WeightUnit, NutritionEntry, NutritionTarget,
  WorkoutPlan,
} from '../types';
import { readDraft } from '../utils/workoutDraft';
import YearGrid from '../components/YearGrid';
import DayClosed from '../components/DayClosed';
import {
  addDaysLocal,
  deriveStreakState,
  streakStateNeedsWrite,
} from '../utils/habitStreak';
import {
  ProgressRing, Sparkline, StatTile, SkeletonTile, SectionLabel, EmptyState, ScreenLoader,
} from '../components/ui';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function fmtDateLong(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

function nextOccurrence(rule: RecurrenceRule, fromDate: string): string {
  const d = new Date(fromDate + 'T12:00:00');
  if (rule.type === 'daily') {
    d.setDate(d.getDate() + 1);
  } else if (rule.type === 'weekly') {
    const days = rule.daysOfWeek ?? [];
    if (days.length === 0) {
      d.setDate(d.getDate() + 7);
    } else {
      const current = d.getDay();
      const sorted = [...days].sort((a, b) => a - b);
      const next = sorted.find(day => day > current) ?? sorted[0];
      const diff = next > current ? next - current : 7 - current + next;
      d.setDate(d.getDate() + diff);
    }
  } else if (rule.type === 'monthly') {
    const day = rule.dayOfMonth ?? d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
  }
  return d.toISOString().split('T')[0];
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Monday of the current week, local time, as YYYY-MM-DD. */
function getWeekStartLocal(todayStr: string): string {
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  const dow = dt.getDay(); // 0=Sun
  const diff = dow === 0 ? 6 : dow - 1;
  dt.setDate(dt.getDate() - diff);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

interface Snapshot {
  weights: WeightEntry[];     // sorted ascending by date
  weightGoal: WeightGoal | null;
  weightUnit: WeightUnit;
  sessionsWeek: number;
  setsWeek: number;
  nutritionEntry: NutritionEntry | null;
  nutritionTarget: NutritionTarget | null;
  /** all of today's planned sessions, done or not */
  todayPlans: WorkoutPlan[];
  /** last ~120 days, for the streak */
  activity: RecentActivity | null;
  /** true once weight tracking is in use, so a missing weigh-in is worth a nudge */
  tracksWeight: boolean;
}

const PRIORITY_COLORS: Record<string, string> = {
  high: 'text-red-400',
  medium: 'text-fire-400',
  low: 'text-slate-500',
};

function isHabitForToday(habit: Habit): boolean {
  if (habit.archived) return false;
  if (habit.frequency === 'specific_days' && habit.specificDays) {
    return habit.specificDays.includes(new Date().getDay());
  }
  return true;
}

function isHabitDone(habit: Habit, entry: HabitEntry | undefined): boolean {
  if (!entry) return false;
  if (habit.type !== undefined) return entry.done ?? false;
  return entry.completion === 'full' || entry.completion === 'micro';
}

// ─── Screen ───────────────────────────────────────────────────────────────────

type TaskView = 'today' | 'all';

export default function TodayScreen() {
  const navigate = useNavigate();
  const today = getTodayString();
  const [todos, setTodos] = useState<Todo[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitEntries, setHabitEntries] = useState<Record<string, HabitEntry>>({});
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newPriority, setNewPriority] = useState<Todo['priority']>(undefined);
  const [newRecurrence, setNewRecurrence] = useState<RecurrenceRule | undefined>(undefined);
  const [newRecDays, setNewRecDays] = useState<number[]>([]);
  const [newRecDayOfMonth, setNewRecDayOfMonth] = useState(1);
  const [showAddOptions, setShowAddOptions] = useState(false);
  const [taskView, setTaskView] = useState<TaskView>('today');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState('');
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [suggestionDismissed, setSuggestionDismissed] = useState(false);
  const [convertedHabitName, setConvertedHabitName] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLInputElement>(null);
  // Full entry history per habit, kept in a ref so streak recomputation
  // on toggle doesn't require another Firestore round-trip.
  const entryHistoryRef = useRef<Record<string, HabitEntry[]>>({});
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [bumpedHabit, setBumpedHabit] = useState<string | null>(null);
  const [lifetime, setLifetime] = useState<LifetimeStats | null>(null);
  const [closedDays, setClosedDays] = useState<Set<string> | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: 'milestone' | 'info' } | null>(null);
  const [weighInput, setWeighInput] = useState('');
  const [gratitudeText, setGratitudeText] = useState('');
  const [gratitudeSaved, setGratitudeSaved] = useState(0);

  function showToast(text: string, kind: 'milestone' | 'info' = 'info') {
    setToast({ text, kind });
    setTimeout(() => setToast(t => (t?.text === text ? null : t)), 3500);
  }

  // All-time numbers (cached daily) power PBs and milestones. Loaded after the
  // snapshot so they never hold up first paint.
  useEffect(() => {
    if (!snapshot?.activity) return;
    let cancelled = false;
    getLifetimeStats(today).then(async lt => {
      if (cancelled) return;
      setLifetime(lt);
      const st = streakFor(snapshot.activity!, lt, today);
      const reached = milestonesReached({
        totalSets: lt.totalSets, heaviestKg: lt.heaviestKg,
        daysLogged: lt.daysLogged, streak: st.streak,
      });
      const seen = await getSeenMilestones();
      // First run: everything already achieved is history, not news.
      if (seen === null) { saveSeenMilestones(new Set(reached.map(m => m.id))).catch(() => {}); return; }
      const fresh = newMilestones(reached, seen);
      if (fresh.length && !cancelled) {
        showToast(fresh[fresh.length - 1].label, 'milestone');
        fresh.forEach(m => seen.add(m.id));
        saveSeenMilestones(seen).catch(() => {});
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [snapshot?.activity]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every past day that was fully done, for the year grid.
  useEffect(() => {
    if (!snapshot?.activity || closedDays) return;
    let cancelled = false;
    syncClosedDays(snapshot.activity, snapshot.nutritionTarget?.protein ?? null, today)
      .then(c => { if (!cancelled) setClosedDays(c); }).catch(() => {});
    return () => { cancelled = true; };
  }, [snapshot?.activity]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleWeighIn() {
    if (!snapshot) return;
    const v = parseFloat(weighInput.replace(',', '.'));
    if (!isFinite(v) || v <= 0) return;
    const entry: WeightEntry = { date: today, kg: unitToKg(v, snapshot.weightUnit), createdAt: Date.now() };
    await logWeightEntry(entry);
    setWeighInput('');
    setSnapshot(prev => prev && ({
      ...prev,
      weights: [...prev.weights.filter(w => w.date !== today), entry],
      activity: prev.activity && { ...prev.activity, weights: [...prev.activity.weights.filter(w => w.date !== today), entry] },
    }));
    showToast('Weigh-in saved.');
  }

  async function handleGratitude() {
    const text = gratitudeText.trim();
    if (!text) return;
    await saveGratitudeEntry({ id: crypto.randomUUID(), date: today, text, createdAt: Date.now() });
    setGratitudeText('');
    setGratitudeSaved(n => n + 1);
    showToast('Saved.');
  }

  useEffect(() => { load(); }, []);

  // Snapshot data loads after the core UI so first paint stays fast.
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    (async () => {
      try {
        const weekStart = getWeekStartLocal(today);
        // Bounded: only recent history, not every workout ever logged.
        const [activity, weightGoal, weightUnit, nutritionTarget] = await Promise.all([
          loadRecentActivity(today),
          getWeightGoal().catch(() => null),
          getWeightUnit().catch(() => 'kg' as WeightUnit),
          getNutritionTarget().catch(() => null),
        ]);
        const thisWeek = (d: string) => d >= weekStart && d <= today;
        const weights = [...activity.weights].sort((a, b) => a.date.localeCompare(b.date));
        if (!cancelled) {
          setSnapshot({
            weights, weightGoal, weightUnit,
            sessionsWeek: new Set(activity.sets.filter(x => thisWeek(x.date)).map(x => x.date)).size,
            setsWeek: activity.sets.filter(x => thisWeek(x.date)).length,
            nutritionEntry: activity.nutrition.find(n => n.date === today) ?? null,
            nutritionTarget,
            todayPlans: activity.plans.filter(p => p.date === today),
            activity,
            tracksWeight: weights.length > 0 || !!weightGoal,
          });
        }
      } catch {
        if (!cancelled) setSnapshot({ weights: [], weightGoal: null, weightUnit: 'kg', sessionsWeek: 0, setsWeek: 0, nutritionEntry: null, nutritionTarget: null, todayPlans: [], activity: null, tracksWeight: false });
      }
    })();
    return () => { cancelled = true; };
  }, [loading]);
  useEffect(() => {
    if (editingTitle) setTimeout(() => editRef.current?.focus(), 50);
  }, [editingTitle]);

  async function load() {
    const [allTodos, allHabits] = await Promise.all([getAllTodos(), getAllHabits()]);
    setTodos(allTodos.sort((a, b) => a.order - b.order));

    const relevantHabits = allHabits.filter(isHabitForToday);

    // For each habit, pull its full entry history so we can derive an
    // up-to-date streak (the cached habit.streakCount can be stale if
    // the user missed a day without opening the app — that was the bug).
    const allEntriesByHabit = await Promise.all(
      relevantHabits.map(h => getAllHabitEntriesForHabit(h.id))
    );

    // Recompute streak/lastCompletedDate per habit; write back to Firestore
    // if it changed. Fire-and-forget so we don't block the UI.
    const habitsWithFreshStreak = relevantHabits.map((h, i) => {
      // Skip non-standard habit shapes (typed habits manage their own state)
      if (h.type !== undefined) return h;
      const derived = deriveStreakState(h, allEntriesByHabit[i], today);
      if (streakStateNeedsWrite(h, derived)) {
        const next: Habit = { ...h, streakCount: derived.streakCount };
        if (derived.lastCompletedDate !== undefined) {
          next.lastCompletedDate = derived.lastCompletedDate;
        } else {
          delete next.lastCompletedDate;
        }
        saveHabit(next).catch(() => {});
        return next;
      }
      return h;
    });
    setHabits(habitsWithFreshStreak);

    // Keep the existing "today's entry" map for the UI's quick lookup.
    const entries: Record<string, HabitEntry> = {};
    relevantHabits.forEach((h, i) => {
      const todayEntry = allEntriesByHabit[i].find(e => e.date === today);
      if (todayEntry) entries[h.id] = todayEntry;
    });
    setHabitEntries(entries);

    // Stash full entry history so toggleHabit can recompute without re-reading.
    entryHistoryRef.current = Object.fromEntries(
      relevantHabits.map((h, i) => [h.id, allEntriesByHabit[i]])
    );

    // Smart suggestion: tasks completed 3+ times → offer to create habit
    const habitNames = new Set(allHabits.map(h => (h.name ?? h.action ?? '').toLowerCase().trim()));
    const counts: Record<string, number> = {};
    for (const t of allTodos.filter(t => t.done)) {
      const k = t.title.toLowerCase().trim();
      counts[k] = (counts[k] ?? 0) + 1;
    }
    const match = Object.entries(counts).find(([name, cnt]) => cnt >= 3 && !habitNames.has(name));
    if (match) setSuggestion(match[0]);

    setLoading(false);
  }

  // ── Derived ───────────────────────────────────────────────────────────────

  function sortedTodos(list: Todo[]) {
    return [...list].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.order - b.order;
    });
  }

  const todayTodos = todos.filter(t => {
    if (t.done) return t.completedDate === today;
    // Exclude tasks with a future due date regardless of myDay flag
    if (t.dueDate && t.dueDate > today) return false;
    return t.myDay || t.dueDate === today;
  });
  const displayTodos = sortedTodos(taskView === 'today' ? todayTodos : todos);
  const incompleteTodos = displayTodos.filter(t => !t.done);
  const completedTodos = displayTodos.filter(t => t.done);
  const todayPendingCount = todayTodos.filter(t => !t.done).length;
  const habitsDone = habits.filter(h => isHabitDone(h, habitEntries[h.id])).length;

  // ── Task handlers ─────────────────────────────────────────────────────────

  async function handleAdd() {
    const title = newTitle.trim();
    if (!title) return;
    const dueDate = newDueDate || today;
    const isToday = dueDate === today;
    let recurrence = newRecurrence;
    if (recurrence?.type === 'weekly') recurrence = { ...recurrence, daysOfWeek: newRecDays.length ? newRecDays : [new Date().getDay()] };
    if (recurrence?.type === 'monthly') recurrence = { ...recurrence, dayOfMonth: newRecDayOfMonth };
    const todo: Todo = {
      id: crypto.randomUUID(),
      title,
      done: false,
      myDay: isToday,
      dueDate,
      priority: newPriority,
      recurrence,
      recurringGroupId: recurrence ? crypto.randomUUID() : undefined,
      createdAt: Date.now(),
      order: Date.now(),
    };
    setTodos(prev => [...prev, todo]);
    setNewTitle('');
    setNewDueDate('');
    setNewPriority(undefined);
    setNewRecurrence(undefined);
    setNewRecDays([]);
    setNewRecDayOfMonth(1);
    setShowAddOptions(false);
    await saveTodo(todo);
  }

  async function handleToggle(id: string) {
    const original = todos.find(t => t.id === id)!;
    const nowDone = !original.done;
    const updated = todos.map(t =>
      t.id === id ? { ...t, done: nowDone, completedDate: nowDone ? today : undefined } : t
    );
    setTodos(updated);
    await saveTodo(updated.find(t => t.id === id)!);

    if (nowDone && original.recurrence) {
      const base = original.dueDate ?? today;
      const nextDate = nextOccurrence(original.recurrence, base);
      const next: Todo = {
        id: crypto.randomUUID(),
        title: original.title,
        done: false,
        dueDate: nextDate,
        myDay: false,
        priority: original.priority,
        notes: original.notes,
        sourceHabitId: original.sourceHabitId,
        recurrence: original.recurrence,
        recurringGroupId: original.recurringGroupId ?? original.id,
        createdAt: Date.now(),
        order: Date.now(),
      };
      await saveTodo(next);
      setTodos(prev => [...prev, next]);
    }
  }

  async function handleDelete(id: string) {
    setTodos(prev => prev.filter(t => t.id !== id));
    setExpandedId(null);
    await deleteTodo(id);
  }

  async function handleUpdate(id: string, patch: Partial<Todo>) {
    const updated = todos.map(t => t.id === id ? { ...t, ...patch } : t);
    setTodos(updated);
    await saveTodo(updated.find(t => t.id === id)!);
  }

  async function handleMoveUp(id: string) {
    const sorted = sortedTodos(taskView === 'today' ? todayTodos : todos);
    const idx = sorted.findIndex(t => t.id === id);
    if (idx <= 0) return;
    const a = sorted[idx - 1], b = sorted[idx];
    const updated = todos.map(t => {
      if (t.id === a.id) return { ...t, order: b.order };
      if (t.id === b.id) return { ...t, order: a.order };
      return t;
    });
    setTodos(updated);
    await Promise.all([saveTodo(updated.find(t => t.id === a.id)!), saveTodo(updated.find(t => t.id === b.id)!)]);
  }

  async function handleMoveDown(id: string) {
    const sorted = sortedTodos(taskView === 'today' ? todayTodos : todos);
    const idx = sorted.findIndex(t => t.id === id);
    if (idx >= sorted.length - 1) return;
    const a = sorted[idx], b = sorted[idx + 1];
    const updated = todos.map(t => {
      if (t.id === a.id) return { ...t, order: b.order };
      if (t.id === b.id) return { ...t, order: a.order };
      return t;
    });
    setTodos(updated);
    await Promise.all([saveTodo(updated.find(t => t.id === a.id)!), saveTodo(updated.find(t => t.id === b.id)!)]);
  }

  async function handleConvertToHabit(todo: Todo) {
    const habit: Habit = {
      id: crypto.randomUUID(),
      name: todo.title,
      frequency: 'daily',
      createdAt: Date.now(),
      archived: false,
    };
    await saveHabit(habit);
    setHabits(prev => [...prev, habit]);
    const updated = { ...todo, done: true, completedDate: today };
    setTodos(prev => prev.map(t => t.id === todo.id ? updated : t));
    await saveTodo(updated);
    setConvertedHabitName(habit.name ?? '');
    setTimeout(() => setConvertedHabitName(null), 3000);
  }

  function startEditTitle(todo: Todo) {
    setEditingTitle(todo.id);
    setEditTitleValue(todo.title);
    setExpandedId(todo.id);
  }

  async function commitEditTitle(id: string) {
    const title = editTitleValue.trim();
    if (title) await handleUpdate(id, { title });
    setEditingTitle(null);
  }

  // ── Habit handlers ────────────────────────────────────────────────────────

  async function toggleHabit(habitId: string) {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;
    const entry = habitEntries[habitId];
    const current = entry?.completion ?? 'none';
    const next: HabitCompletion = current === 'full' ? 'none' : 'full';
    if (next === 'full') {
      setBumpedHabit(habitId);
      setTimeout(() => setBumpedHabit(b => (b === habitId ? null : b)), 400);
    }
    const newEntry: HabitEntry = {
      ...(entry ?? {}),
      id: `${habitId}_${today}`,
      habitId,
      date: today,
      completion: next,
      createdAt: entry?.createdAt ?? Date.now(),
    };
    setHabitEntries(prev => ({ ...prev, [habitId]: newEntry }));
    await saveHabitEntry(newEntry);

    if (habit.type !== undefined) return;

    // Recompute streak from the full entry history. Source of truth is the
    // entry list — never trust the cached habit.streakCount.
    const history = entryHistoryRef.current[habitId] ?? [];
    const otherEntries = history.filter(e => e.date !== today);
    const updatedHistory = [...otherEntries, newEntry];
    entryHistoryRef.current[habitId] = updatedHistory;

    const derived = deriveStreakState(habit, updatedHistory, today);
    const updated: Habit = { ...habit, streakCount: derived.streakCount };
    if (derived.lastCompletedDate !== undefined) {
      updated.lastCompletedDate = derived.lastCompletedDate;
    } else {
      delete updated.lastCompletedDate;
    }
    setHabits(prev => prev.map(h => h.id === habitId ? updated : h));
    saveHabit(updated).catch(() => {});
  }

  async function handleCreateHabitFromSuggestion() {
    if (!suggestion) return;
    const habit: Habit = {
      id: crypto.randomUUID(),
      name: suggestion.charAt(0).toUpperCase() + suggestion.slice(1),
      frequency: 'daily',
      createdAt: Date.now(),
      archived: false,
    };
    await saveHabit(habit);
    setConvertedHabitName(habit.name ?? '');
    setSuggestionDismissed(true);
    setTimeout(() => setConvertedHabitName(null), 3000);
  }

  const allHabitsDone = habits.length > 0 && habitsDone === habits.length;

  // The one ring for the whole day.
  const weighedToday = !!snapshot?.weights.some(w => w.date === today);
  const proteinToday = snapshot?.nutritionEntry ? sumFoodLogs(snapshot.nutritionEntry.items).protein : 0;
  const planned = snapshot?.todayPlans ?? [];
  const items = dailyItems({
    habitsDone, habitsTotal: habits.length,
    protein: snapshot?.nutritionTarget ? { eaten: proteinToday, target: snapshot.nutritionTarget.protein } : null,
    plannedTotal: planned.length,
    plannedDone: planned.filter(p => p.status === 'done').length,
    weighedIn: weighedToday ? true
      : snapshot?.tracksWeight && weighInDue(snapshot.weights.map(w => w.date), today) ? false : null,
  });
  const itemsDone = items.filter(i => i.done).length;
  // Not until everything has loaded, and a weigh-in alone isn't a day's work.
  const dayClosed = !loading && !!snapshot?.activity
    && items.some(i => i.key !== 'weighin') && itemsDone === items.length;

  // One clear next action: training, then a habit, then food, then the scales, then tasks.
  const nextPlan = planned.find(p => p.status === 'planned');
  const nextHabit = !nextPlan ? habits.find(h => !isHabitDone(h, habitEntries[h.id])) : undefined;
  const nextItem = !nextPlan && !nextHabit ? items.find(i => !i.done) : undefined;
  const nextTask = !nextPlan && !nextHabit && !nextItem ? todayTodos.find(t => !t.done) : undefined;
  const resuming = nextPlan ? (readDraft(nextPlan.id)?.done ?? 0) : 0;
  const tomorrow = addDaysLocal(today, 1);
  const tomorrowPlan = snapshot?.activity?.plans.find(p => p.date === tomorrow && p.status === 'planned')?.name
    ?? (snapshot?.activity?.restDates.includes(tomorrow) ? 'rest day' : null);

  // The day closes the moment the last thing is done, and reopens if it's undone.
  const closedReady = closedDays !== null;
  useEffect(() => {
    if (!closedDays || !snapshot?.activity || loading || closedDays.has(today) === dayClosed) return;
    const next = new Set(closedDays);
    if (dayClosed) next.add(today); else next.delete(today);
    setClosedDays(next);
    saveClosedDays(next).catch(() => {});
    if (dayClosed && localStorage.getItem('dayClosedSeen') !== today) {
      localStorage.setItem('dayClosedSeen', today);
      setShowClosed(true);
    }
  }, [dayClosed, closedReady, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return <ScreenLoader />;
  }

  // Streak: anything done today counts straight away.
  const activeToday = habitsDone > 0 || weighedToday || (snapshot?.nutritionEntry?.items.length ?? 0) > 0;
  let streak: StreakState = { streak: 0, freezes: 0, frozenDates: [] };
  if (snapshot?.activity) {
    streak = streakFor(snapshot.activity, lifetime, today, activeToday);
  }
  const weekPRs = lifetime?.recentPRs.filter(p => p.date >= getWeekStartLocal(today)) ?? [];
  const nextUp = lifetime ? nextMilestones({
    totalSets: lifetime.totalSets, heaviestKg: lifetime.heaviestKg,
    daysLogged: lifetime.daysLogged, streak: streak.streak,
  }).slice(0, 2) : [];

  // Weight snapshot derivations
  const latestWeight = snapshot && snapshot.weights.length > 0
    ? snapshot.weights[snapshot.weights.length - 1] : null;
  const weightDelta = latestWeight && snapshot?.weightGoal
    ? latestWeight.kg - snapshot.weightGoal.targetKg : null;

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="screen-eyebrow text-cobalt-500">{greeting()}</p>
          <h1 className="screen-title">{fmtDateLong(today)}</h1>
          {streak.streak > 0 && (
            <div className="flex items-center gap-1.5 mt-2">
              <span className="chip-fire">
                <Flame size={10} strokeWidth={2.5} /> <span className="tabular">{streak.streak}-day streak</span>
              </span>
              {streak.freezes > 0 && (
                <span className="chip-muted" title="A freeze covers a missed day without breaking the streak">
                  <Snowflake size={10} /> <span className="tabular">{streak.freezes}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Hero: the whole day in one ring ───────────────────────────────── */}
      {(items.length > 0 || todayPendingCount > 0) && (
        <div className={`card-elevated p-4 space-y-3 ${dayClosed ? 'border-success-500/40' : ''}`}>
          <div className="flex items-center gap-4">
            <ProgressRing pct={items.length ? (itemsDone / items.length) * 100 : 0} size={64} stroke={5}>
              {dayClosed
                ? <Check size={22} strokeWidth={3} className="text-success-500" />
                : <span className="tabular text-sm font-extrabold text-slate-900 dark:text-white">{itemsDone}/{items.length}</span>}
            </ProgressRing>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-0.5">
                {dayClosed ? 'Day closed' : 'Up next'}
              </p>
              {nextPlan ? (
                <>
                  <p className="text-[15px] font-bold text-slate-900 dark:text-white truncate">{nextPlan.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {resuming
                      ? `In progress · ${resuming} set${resuming !== 1 ? 's' : ''} done`
                      : `Tap to start · ${nextPlan.exercises.length} exercise${nextPlan.exercises.length !== 1 ? 's' : ''}`}
                  </p>
                </>
              ) : nextHabit ? (
                <>
                  <p className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                    {nextHabit.name ?? nextHabit.action ?? 'Habit'}
                  </p>
                  {(nextHabit.microHabit || nextHabit.nextAction) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate flex items-center gap-1">
                      <Zap size={10} className="text-fire-500 shrink-0" />
                      {nextHabit.microHabit ?? nextHabit.nextAction}
                    </p>
                  )}
                </>
              ) : dayClosed ? (
                <>
                  <p className="text-[15px] font-bold text-success-500">Everything's done</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {todayPendingCount > 0
                      ? `${todayPendingCount} task${todayPendingCount !== 1 ? 's' : ''} still on your list`
                      : tomorrowPlan ? `Tomorrow: ${tomorrowPlan}` : 'See you tomorrow.'}
                  </p>
                </>
              ) : nextItem ? (
                <>
                  <p className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                    {nextItem.key === 'protein'
                      ? `${Math.ceil(remaining(snapshot!.nutritionTarget!.protein, proteinToday))} g protein to go`
                      : 'Step on the scales'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {itemsDone === items.length - 1 ? 'Last thing, then the day is closed' : nextItem.label}
                  </p>
                </>
              ) : nextTask ? (
                <>
                  <p className="text-[15px] font-bold text-slate-900 dark:text-white truncate">{nextTask.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {todayPendingCount} task{todayPendingCount !== 1 ? 's' : ''} left today
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[15px] font-bold text-success-500">All done.</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Everything's logged for today.</p>
                </>
              )}
            </div>
            {nextPlan ? (
              <button
                onClick={() => navigate(`/workout/${nextPlan.id}`)}
                aria-label={`${resuming ? 'Resume' : 'Start'} ${nextPlan.name}`}
                className="shrink-0 w-11 h-11 rounded-full bg-cobalt-500 hover:bg-cobalt-600 active:scale-90 text-white flex items-center justify-center transition-all shadow-glow-cobalt"
              >
                <Play size={17} />
              </button>
            ) : nextHabit ? (
              <button
                onClick={() => toggleHabit(nextHabit.id)}
                aria-label={`Complete ${nextHabit.name ?? 'habit'}`}
                className="shrink-0 w-11 h-11 rounded-full bg-cobalt-500 hover:bg-cobalt-600 active:scale-90 text-white flex items-center justify-center transition-all shadow-glow-cobalt"
              >
                <Check size={18} strokeWidth={3} />
              </button>
            ) : nextItem?.key === 'protein' ? (
              <button
                onClick={() => navigate('/fuel')}
                aria-label="Log food"
                className="shrink-0 w-11 h-11 rounded-full bg-cobalt-500 hover:bg-cobalt-600 active:scale-90 text-white flex items-center justify-center transition-all shadow-glow-cobalt"
              >
                <Plus size={19} strokeWidth={2.5} />
              </button>
            ) : null}
          </div>

          {items.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100 dark:border-line">
              {items.map(i => (
                <span key={i.key} className={i.done ? 'chip-success' : 'chip-muted'}>
                  {i.done ? <Check size={10} strokeWidth={3} /> : <Target size={10} />}
                  {i.label}{i.detail ? <span className="tabular opacity-80">{i.detail}</span> : null}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Quick weigh-in ──────────────────────────────────────────────────── */}
      {snapshot?.tracksWeight && !weighedToday && (
        <div className="card p-3 flex items-center gap-2.5">
          <Scale size={16} className="text-cobalt-500 shrink-0 ml-1" />
          <span className="text-sm font-semibold text-slate-900 dark:text-white shrink-0">Weigh-in</span>
          <input
            inputMode="decimal"
            value={weighInput}
            onChange={e => setWeighInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleWeighIn(); }}
            placeholder={snapshot.weights.length
              ? kgToUnit(snapshot.weights[snapshot.weights.length - 1].kg, snapshot.weightUnit).toFixed(1)
              : '0.0'}
            aria-label={`Today's weight in ${snapshot.weightUnit}`}
            className="input flex-1 min-w-0 text-right tabular"
          />
          <span className="text-xs font-bold text-slate-500 shrink-0">{snapshot.weightUnit}</span>
          <button onClick={handleWeighIn} disabled={!weighInput.trim()} className="btn-primary px-3 py-2 shrink-0">
            Save
          </button>
        </div>
      )}

      {/* ── Habits ──────────────────────────────────────────────────────────── */}
      {habits.length > 0 && (
        <section>
          <SectionLabel
            right={
              allHabitsDone ? (
                <span className="chip-success">
                  <Check size={10} strokeWidth={3} /> Clean sweep
                </span>
              ) : undefined
            }
          >
            Habits
          </SectionLabel>
          <div className="card overflow-hidden">
            {habits.map(habit => {
              const entry = habitEntries[habit.id];
              const done = isHabitDone(habit, entry);
              const streak = habit.streakCount ?? 0;
              const linkedPendingTasks = todos.filter(t => !t.done && t.sourceHabitId === habit.id);
              return (
                <div
                  key={habit.id}
                  className={`border-b border-slate-100 dark:border-line last:border-0 ${
                    bumpedHabit === habit.id ? 'animate-habit-bump' : ''
                  }`}
                >
                  <div className={`flex items-center px-4 py-3.5 gap-3 transition-colors ${done ? 'bg-success-500/[0.04]' : ''}`}>
                    <button
                      onClick={() => toggleHabit(habit.id)}
                      aria-label={`${done ? 'Uncheck' : 'Complete'} ${habit.name ?? 'habit'}`}
                      className="flex-shrink-0 transition-all active:scale-90"
                    >
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                        done
                          ? 'bg-success-500 shadow-glow-success'
                          : 'border-2 border-slate-300 dark:border-slate-600 hover:border-cobalt-400'
                      }`}>
                        {done && <Check size={13} strokeWidth={3} className="text-white" />}
                      </div>
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold transition-colors ${done ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-900 dark:text-white'}`}>
                        {habit.name ?? habit.action ?? 'Habit'}
                      </p>
                      {habit.nextAction && !done && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                          <Zap size={10} className="text-fire-500 shrink-0" />
                          {habit.nextAction}
                        </p>
                      )}
                      {linkedPendingTasks.length > 0 && (
                        <p className="text-[10px] text-cobalt-400 mt-0.5">
                          {linkedPendingTasks.length} linked task{linkedPendingTasks.length !== 1 ? 's' : ''}
                        </p>
                      )}
                    </div>
                    {streak > 0 && (
                      <span className="chip-fire flex-shrink-0">
                        <Flame size={10} strokeWidth={2.5} />
                        <span className="tabular">{streak}d</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── A second session today (the first is in Up next) ─────────────────────────────────── */}
      {planned.filter(p => p.status === 'planned').length > 1 && (
        <section>
          <SectionLabel right={<ChevronRight size={14} className="text-slate-300 dark:text-slate-600" />}>
            Planned today
          </SectionLabel>
          <button
            onClick={() => navigate('/plan')}
            className="card w-full p-4 text-left hover:border-cobalt-500/40 active:scale-[0.995] transition-all space-y-2"
          >
            {planned.filter(p => p.status === 'planned').map(p => (
              <div key={p.id} className="flex items-center gap-2.5">
                <Dumbbell size={13} className="text-cobalt-500 shrink-0" />
                <span className="flex-1 min-w-0 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {p.name}
                </span>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {p.exercises.length} exercise{p.exercises.length !== 1 ? 's' : ''}
                </span>
              </div>
            ))}
          </button>
        </section>
      )}

      {/* ── Nutrition summary → Fuel ───────────────────────────────────────── */}
      {snapshot?.nutritionTarget && (
        <NutritionSummaryCard
          entry={snapshot.nutritionEntry}
          target={snapshot.nutritionTarget}
          onClick={() => navigate('/fuel')}
        />
      )}

      {/* ── This week: weight and training ───────────────────────────── */}
      {snapshot === null ? (
        <div className="flex gap-2">
          <SkeletonTile /><SkeletonTile /><SkeletonTile />
        </div>
      ) : (snapshot.weights.length > 0 || snapshot.setsWeek > 0) && (
        <div className="flex gap-2">
          {latestWeight && (
            <StatTile
              icon={Scale}
              label="Weight"
              value={kgToUnit(latestWeight.kg, snapshot.weightUnit).toFixed(1)}
              unit={snapshot.weightUnit}
              sub={
                weightDelta !== null && (
                  <span className={Math.abs(weightDelta) < 0.05 ? 'text-success-500' : 'text-slate-500 dark:text-slate-400'}>
                    {Math.abs(weightDelta) < 0.05
                      ? 'At goal'
                      : `${Math.abs(kgToUnit(Math.abs(weightDelta), snapshot.weightUnit)).toFixed(1)} ${snapshot.weightUnit} to goal`}
                  </span>
                )
              }
            >
              {snapshot.weights.length >= 2 && (
                <div className="mt-1.5">
                  <Sparkline values={snapshot.weights.slice(-14).map(w => w.kg)} />
                </div>
              )}
            </StatTile>
          )}
          <StatTile
            icon={CalendarCheck}
            label="Trained"
            value={String(snapshot.sessionsWeek)}
            unit={snapshot.sessionsWeek === 1 ? 'day' : 'days'}
            sub="this week"
          />
          <StatTile
            icon={Dumbbell}
            label="Sets"
            value={String(snapshot.setsWeek)}
            sub="this week"
          />
        </div>
      )}

      {/* ── The year: closed days ──────────────────────────────────────────── */}
      {closedDays && snapshot?.activity && (
        <section>
          <SectionLabel>Your year</SectionLabel>
          <YearGrid
            scores={dayScores(snapshot.activity, lifetime)}
            closed={closedDays}
            today={today}
          />
        </section>
      )}

      {/* ── Personal bests + next milestones ────────────────────────────────── */}
      {(weekPRs.length > 0 || nextUp.length > 0) && (
        <section>
          <SectionLabel>Records</SectionLabel>
          <div className="card p-4 space-y-2.5">
            {weekPRs.slice(0, 3).map(p => (
              <div key={p.date + p.message} className="flex items-start gap-2.5">
                <Trophy size={14} className="text-fire-500 shrink-0 mt-0.5" />
                <span className="text-sm text-slate-900 dark:text-white">{p.message}</span>
              </div>
            ))}
            {weekPRs.length > 0 && nextUp.length > 0 && <div className="border-t border-slate-100 dark:border-line" />}
            {nextUp.map(m => (
              <div key={m.id} className="flex items-center gap-2.5">
                <Target size={14} className="text-cobalt-500 shrink-0" />
                <span className="text-xs text-slate-600 dark:text-slate-300">Next: {m.label}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick links: plan the week, see the week */}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => navigate('/plan')} className="btn-secondary justify-start gap-2 min-h-[44px]">
          <CalendarDays size={15} className="text-cobalt-500" /> Plan week
        </button>
        <button onClick={() => navigate('/recap')} className="btn-secondary justify-start gap-2 min-h-[44px]">
          <BarChart3 size={15} className="text-cobalt-500" /> Weekly recap
        </button>
      </div>

      {/* ── Gratitude, one line ─────────────────────────────────────────────── */}
      <div className="card p-3 flex items-center gap-2.5">
        <Heart size={16} className={`shrink-0 ml-1 ${gratitudeSaved ? 'text-success-500' : 'text-cobalt-500'}`} />
        <input
          value={gratitudeText}
          onChange={e => setGratitudeText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleGratitude(); }}
          placeholder={gratitudeSaved ? 'Another thing you\'re grateful for…' : 'Grateful for…'}
          aria-label="Something you're grateful for"
          className="input flex-1 min-w-0"
        />
        <button onClick={handleGratitude} disabled={!gratitudeText.trim()} className="btn-primary px-3 py-2 shrink-0">
          Save
        </button>
      </div>

      {/* ── Tasks ─────────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.1em]">Tasks</p>
          <div className="flex bg-slate-100 dark:bg-ink-elevated rounded-xl p-0.5 gap-0.5">
            {(['today', 'all'] as TaskView[]).map(v => (
              <button key={v} onClick={() => setTaskView(v)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  taskView === v ? 'bg-white dark:bg-ink-elevated text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'
                }`}>
                {v === 'today' ? 'Today' : 'All'}
                {v === 'all' && taskView !== 'all' && todos.filter(t => !t.done).length > todayPendingCount && (
                  <span className="ml-1 text-[9px] text-slate-400">+{todos.filter(t => !t.done).length - todayPendingCount}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Add task */}
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2">
            <input
              ref={inputRef}
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }}
              placeholder="Add a task…"
              className="flex-1 bg-transparent text-slate-900 dark:text-white text-sm focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 py-1"
            />
            <button
              onClick={() => setShowAddOptions(s => !s)}
              className={`p-1.5 rounded-lg transition-colors ${showAddOptions ? 'text-cobalt-500 bg-cobalt-500/10 dark:bg-cobalt-500/15' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
              title="More options"
            >
              <ChevronDown size={14} className={`transition-transform duration-200 ${showAddOptions ? 'rotate-180' : ''}`} />
            </button>
            <button onClick={handleAdd} disabled={!newTitle.trim()}
              aria-label="Add task"
              className="btn-primary w-10 h-10 p-0 shrink-0">
              <Plus size={17} />
            </button>
          </div>

          {showAddOptions && (
            <div className="border-t border-slate-100 dark:border-line px-3 py-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">Due date</label>
                  <input type="date" value={newDueDate}
                    onChange={e => setNewDueDate(e.target.value)}
                    className="input text-xs" />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">Priority</label>
                  <select value={newPriority ?? ''}
                    onChange={e => setNewPriority((e.target.value as Todo['priority']) || undefined)}
                    className="input text-xs">
                    <option value="">None</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1 flex items-center gap-1">
                  <Repeat2 size={10} /> Repeat
                </label>
                <select value={newRecurrence?.type ?? ''}
                  onChange={e => {
                    const type = e.target.value as RecurrenceRule['type'] | '';
                    setNewRecurrence(type ? { type } : undefined);
                    if (!type) { setNewRecDays([]); setNewRecDayOfMonth(1); }
                  }}
                  className="input text-xs">
                  <option value="">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>

                {newRecurrence?.type === 'weekly' && (
                  <div className="flex gap-1 mt-2">
                    {DAY_LABELS.map((d, i) => (
                      <button key={i} type="button"
                        onClick={() => setNewRecDays(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i])}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          newRecDays.includes(i) ? 'bg-cobalt-500 text-white' : 'bg-slate-100 dark:bg-ink-elevated text-slate-400'
                        }`}>{d}</button>
                    ))}
                  </div>
                )}

                {newRecurrence?.type === 'monthly' && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-slate-400">Day</span>
                    <input type="number" min={1} max={28} value={newRecDayOfMonth}
                      onChange={e => setNewRecDayOfMonth(Math.min(28, Math.max(1, +e.target.value)))}
                      className="input w-14 px-2 py-1.5 text-xs"
                    />
                    <span className="text-xs text-slate-400">of each month</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Incomplete tasks */}
        {incompleteTodos.length > 0 && (
          <div className="card overflow-hidden">
            {incompleteTodos.map((todo, idx) => (
              <TaskItem
                key={todo.id}
                todo={todo}
                isExpanded={expandedId === todo.id}
                isEditingTitle={editingTitle === todo.id}
                editTitleValue={editTitleValue}
                editRef={editRef}
                today={today}
                isFirst={idx === 0}
                isLast={idx === incompleteTodos.length - 1}
                onToggle={() => handleToggle(todo.id)}
                onExpand={() => setExpandedId(expandedId === todo.id ? null : todo.id)}
                onStartEdit={() => startEditTitle(todo)}
                onEditChange={setEditTitleValue}
                onEditCommit={() => commitEditTitle(todo.id)}
                onUpdate={patch => handleUpdate(todo.id, patch)}
                onDelete={() => handleDelete(todo.id)}
                onMoveUp={() => handleMoveUp(todo.id)}
                onMoveDown={() => handleMoveDown(todo.id)}
                onConvertToHabit={() => handleConvertToHabit(todo)}
                habitName={todo.sourceHabitId ? (habits.find(h => h.id === todo.sourceHabitId)?.name ?? undefined) : undefined}
              />
            ))}
          </div>
        )}

        {/* Completed tasks */}
        {completedTodos.length > 0 && (
          <div className="card overflow-hidden">
            <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-line">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Completed ({completedTodos.length})
              </span>
            </div>
            {completedTodos.map((todo, idx) => (
              <TaskItem
                key={todo.id}
                todo={todo}
                isExpanded={expandedId === todo.id}
                isEditingTitle={editingTitle === todo.id}
                editTitleValue={editTitleValue}
                editRef={editRef}
                today={today}
                isFirst={idx === 0}
                isLast={idx === completedTodos.length - 1}
                onToggle={() => handleToggle(todo.id)}
                onExpand={() => setExpandedId(expandedId === todo.id ? null : todo.id)}
                onStartEdit={() => startEditTitle(todo)}
                onEditChange={setEditTitleValue}
                onEditCommit={() => commitEditTitle(todo.id)}
                onUpdate={patch => handleUpdate(todo.id, patch)}
                onDelete={() => handleDelete(todo.id)}
                onMoveUp={() => handleMoveUp(todo.id)}
                onMoveDown={() => handleMoveDown(todo.id)}
                onConvertToHabit={() => handleConvertToHabit(todo)}
                habitName={todo.sourceHabitId ? (habits.find(h => h.id === todo.sourceHabitId)?.name ?? undefined) : undefined}
              />
            ))}
          </div>
        )}

        {displayTodos.length === 0 && (
          <p className="text-center text-slate-500 text-sm py-4">
            {taskView === 'today' ? 'Nothing due today. Add a task above.' : 'No tasks yet.'}
          </p>
        )}
      </section>

      {/* ── Smart suggestion ──────────────────────────────────────────────── */}
      {suggestion && !suggestionDismissed && (
        <div className="card p-4 border-cobalt-500/30 dark:border-cobalt-500/30">
          <div className="flex items-start gap-3">
            <Lightbulb size={16} className="text-cobalt-400 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Turn "{suggestion}" into a habit?</p>
              <p className="text-xs text-slate-400 mt-0.5">You've completed this task 3+ times.</p>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={() => setSuggestionDismissed(true)}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors px-2">
              Dismiss
            </button>
            <button onClick={handleCreateHabitFromSuggestion}
              className="flex-1 py-2 rounded-xl text-xs font-bold bg-cobalt-600 hover:bg-cobalt-700 active:scale-95 text-white transition-all">
              Create habit →
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {displayTodos.length === 0 && habits.length === 0 && (
        <EmptyState
          icon={Sun}
          title="Your day is clear"
          hint="Add a task above, or set up habits in the Log tab."
        />
      )}

      {showClosed && closedDays && (
        <DayClosed
          inARow={closedRun(closedDays, today)}
          total={[...closedDays].filter(d => d > addDaysLocal(today, -365)).length}
          streak={streak.streak}
          tomorrow={tomorrowPlan}
          onClose={() => setShowClosed(false)}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-24 inset-x-4 mx-auto w-fit z-50 flex items-center gap-2
                      bg-ink-elevated text-white text-xs font-semibold px-4 py-3 rounded-2xl animate-pop-in border ${
                        toast.kind === 'milestone' ? 'border-fire-600/40 shadow-glow-fire' : 'border-line shadow-deep'}`}
        >
          {toast.kind === 'milestone' && <Trophy size={14} className="text-fire-500 shrink-0" />}
          <span>{toast.kind === 'milestone' ? `Milestone: ${toast.text}` : toast.text}</span>
        </div>
      )}

      {/* Toast */}
      {convertedHabitName && (
        <div className="fixed bottom-24 inset-x-4 mx-auto w-fit z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-xl animate-pop-in">
          Habit created: {convertedHabitName}
        </div>
      )}
    </div>
  );
}

// ─── TaskItem ─────────────────────────────────────────────────────────────────

function TaskItem({
  todo, isExpanded, isEditingTitle, editTitleValue, editRef, today,
  isFirst, isLast,
  onToggle, onExpand, onStartEdit, onEditChange, onEditCommit,
  onUpdate, onDelete, onMoveUp, onMoveDown, onConvertToHabit, habitName,
}: {
  todo: Todo;
  isExpanded: boolean;
  isEditingTitle: boolean;
  editTitleValue: string;
  editRef: React.RefObject<HTMLInputElement>;
  today: string;
  isFirst: boolean;
  isLast: boolean;
  onToggle: () => void;
  onExpand: () => void;
  onStartEdit: () => void;
  onEditChange: (v: string) => void;
  onEditCommit: () => void;
  onUpdate: (patch: Partial<Todo>) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onConvertToHabit: () => void;
  habitName?: string;
}) {
  const [notesValue, setNotesValue] = useState(todo.notes ?? '');
  const isOverdue = todo.dueDate && todo.dueDate < today && !todo.done;

  return (
    <div className="border-b border-slate-100 dark:border-line last:border-0">
      <div className="flex items-center px-4 py-3 gap-3">
        <button onClick={onToggle}
          className={`w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${
            todo.done ? 'bg-cobalt-500 border-cobalt-500' : 'border-slate-600 hover:border-cobalt-500'
          }`}>
          {todo.done && <div className="w-2 h-2 rounded-full bg-white" />}
        </button>

        {isEditingTitle ? (
          <input
            ref={editRef}
            value={editTitleValue}
            onChange={e => onEditChange(e.target.value)}
            onBlur={onEditCommit}
            onKeyDown={e => { if (e.key === 'Enter') onEditCommit(); }}
            className="flex-1 bg-transparent text-slate-900 dark:text-white text-sm focus:outline-none"
          />
        ) : (
          <button className="flex-1 text-left" onDoubleClick={onStartEdit}>
            <span className={`text-sm font-medium ${todo.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
              {todo.title}
            </span>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              {todo.priority && (
                <span className={`text-xs font-semibold ${PRIORITY_COLORS[todo.priority]}`}>
                  {todo.priority === 'high' ? '●' : todo.priority === 'medium' ? '◐' : '○'} {todo.priority}
                </span>
              )}
              {todo.dueDate && (
                <span className={`text-xs ${isOverdue ? 'text-red-400' : 'text-slate-500'}`}>
                  {isOverdue ? 'Overdue · ' : ''}{formatDate(todo.dueDate)}
                </span>
              )}
              {todo.recurrence && (
                <span className="text-[10px] text-cobalt-400 flex items-center gap-0.5">
                  <Repeat2 size={9} /> {todo.recurrence.type}
                </span>
              )}
              {todo.sourceHabitId && (
                <span className="text-[10px] text-cobalt-400">from habit</span>
              )}
            </div>
          </button>
        )}

        <button onClick={onExpand} className="text-slate-600 hover:text-slate-400 transition-colors">
          <ChevronDown size={15} className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isExpanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-slate-100 dark:border-line pt-3">
          <textarea
            value={notesValue}
            onChange={e => setNotesValue(e.target.value)}
            onBlur={() => onUpdate({ notes: notesValue.trim() || undefined })}
            placeholder="Add notes…"
            rows={2}
            className="input resize-none placeholder:text-slate-600"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Due date</label>
              <input type="date" value={todo.dueDate ?? ''}
                onChange={e => onUpdate({ dueDate: e.target.value || undefined })}
                className="input text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Priority</label>
              <select value={todo.priority ?? ''}
                onChange={e => onUpdate({ priority: (e.target.value as Todo['priority']) || undefined })}
                className="input text-xs">
                <option value="">None</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sun size={14} className="text-slate-500" />
              <span className="text-slate-400 text-sm">Add to Today</span>
            </div>
            <button onClick={() => onUpdate({ myDay: !todo.myDay })}
              className={`w-10 h-5 rounded-full transition-colors relative flex-shrink-0 ${todo.myDay ? 'bg-cobalt-500' : 'bg-slate-700'}`}>
              <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${todo.myDay ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5 flex items-center gap-1.5">
              <Repeat2 size={11} /> Repeat
            </label>
            <select
              value={todo.recurrence?.type ?? ''}
              onChange={e => {
                const type = e.target.value as RecurrenceRule['type'] | '';
                if (!type) {
                  onUpdate({ recurrence: undefined, recurringGroupId: undefined });
                } else {
                  const defaultDays = todo.dueDate
                    ? [new Date(todo.dueDate + 'T12:00:00').getDay()]
                    : [new Date().getDay()];
                  onUpdate({
                    recurrence: {
                      type,
                      ...(type === 'weekly' ? { daysOfWeek: defaultDays } : {}),
                      ...(type === 'monthly' ? { dayOfMonth: todo.dueDate ? new Date(todo.dueDate + 'T12:00:00').getDate() : new Date().getDate() } : {}),
                    },
                    recurringGroupId: todo.recurringGroupId ?? todo.id,
                  });
                }
              }}
              className="input text-xs"
            >
              <option value="">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>

            {todo.recurrence?.type === 'weekly' && (
              <div className="flex gap-1 mt-2">
                {DAY_LABELS.map((d, i) => (
                  <button key={i}
                    onClick={() => {
                      const days = todo.recurrence?.daysOfWeek ?? [];
                      const next = days.includes(i) ? days.filter(x => x !== i) : [...days, i];
                      if (next.length > 0) onUpdate({ recurrence: { ...todo.recurrence!, daysOfWeek: next } });
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      (todo.recurrence?.daysOfWeek ?? []).includes(i)
                        ? 'bg-cobalt-500 text-white'
                        : 'bg-slate-100 dark:bg-ink-elevated text-slate-400'
                    }`}
                  >{d}</button>
                ))}
              </div>
            )}

            {todo.recurrence?.type === 'monthly' && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs text-slate-400">Day</span>
                <input type="number" min={1} max={28}
                  value={todo.recurrence.dayOfMonth ?? 1}
                  onChange={e => onUpdate({ recurrence: { ...todo.recurrence!, dayOfMonth: Math.min(28, Math.max(1, +e.target.value)) } })}
                  className="input w-14 px-2 py-1.5 text-xs"
                />
                <span className="text-xs text-slate-400">of each month</span>
              </div>
            )}
          </div>

          {habitName && (
            <div className="flex items-center gap-1.5 text-xs text-cobalt-400">
              <Link2 size={11} className="inline -mt-0.5" /> From habit: <span className="font-semibold">{habitName}</span>
            </div>
          )}

          {!todo.sourceHabitId && !todo.done && (
            <button onClick={onConvertToHabit}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-400 hover:border-cobalt-400 hover:text-cobalt-400 transition-colors">
              ↻ Convert to habit
            </button>
          )}

          <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-line">
            <button onClick={onMoveUp} disabled={isFirst}
              className="text-slate-600 hover:text-slate-300 disabled:opacity-30 transition-colors text-lg px-2">↑</button>
            <button onClick={onMoveDown} disabled={isLast}
              className="text-slate-600 hover:text-slate-300 disabled:opacity-30 transition-colors text-lg px-2">↓</button>
            <div className="flex-1" />
            <button onClick={onDelete}
              className="flex items-center gap-1.5 text-red-400 hover:text-red-300 text-xs font-semibold transition-colors">
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Nutrition summary card (links to Fuel) ─────────────────────────────────

function NutritionSummaryCard({
  entry, target, onClick,
}: {
  entry: NutritionEntry | null;
  target: NutritionTarget;
  onClick: () => void;
}) {
  const totals = sumFoodLogs(entry?.items ?? []);
  const calPct = pctOfTarget(target.calories, totals.calories);
  const proPct = pctOfTarget(target.protein, totals.protein);
  const calLeft = remaining(target.calories, totals.calories);
  const proLeft = remaining(target.protein, totals.protein);

  return (
    <section>
      <SectionLabel right={<ChevronRight size={14} className="text-slate-300 dark:text-slate-600" />}>
        Fuel
      </SectionLabel>
      <button
        onClick={onClick}
        className="card w-full p-4 flex items-center gap-4 text-left hover:border-cobalt-500/40 active:scale-[0.995] transition-all"
      >
        <ProgressRing pct={calPct} size={56} stroke={5}>
          <Flame size={16} className="text-fire-500" />
        </ProgressRing>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="tabular text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {Math.round(totals.calories).toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-slate-400">/ {target.calories.toLocaleString()} kcal</span>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <Beef size={11} className="text-cobalt-500 shrink-0" />
            <div className="progress-track h-1.5 flex-1">
              <div className="progress-fill" style={{ width: `${Math.min(100, proPct)}%` }} />
            </div>
            <span className="tabular text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
              {Math.round(totals.protein)}/{target.protein}g
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            {entry && entry.items.length > 0
              ? `${calLeft.toLocaleString()} kcal · ${Math.round(proLeft)}g protein left`
              : 'Nothing logged yet — tap to start'}
          </p>
        </div>
      </button>
    </section>
  );
}
