import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Play, Check, ChevronDown, ChevronUp, Copy, Calendar, Dumbbell } from 'lucide-react';
import {
  getAllWorkoutPlans, saveWorkoutPlan, deleteWorkoutPlan,
  BUILT_IN_TEMPLATES,
  saveSetForExercise, getAllExercises, saveExercise,
  getTodayString,
  DEFAULT_EXERCISE_ID,
  getAllRestDays, saveRestDay, deleteRestDay,
} from '../utils/storage';
import { WorkoutPlan, PlannedExercise, WorkoutSet, Exercise } from '../types';
import ScheduleView, { weekStart } from './planner/ScheduleView';
import { addDaysLocal } from '../utils/habitStreak';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function newExercise(): PlannedExercise {
  return { id: crypto.randomUUID(), name: '', sets: 3, reps: 10 };
}

// ─── Builder ──────────────────────────────────────────────────────────────────

function WorkoutBuilder({ initial, initialDate, onSave, onCancel }: {
  initial?: WorkoutPlan;
  /** Pre-fill the date when planning from a specific day in the schedule. */
  initialDate?: string;
  onSave: (plan: WorkoutPlan) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  // initialDate is for NEW plans only; an existing plan keeps its own date
  // (or stays undated) rather than inheriting the last-tapped schedule day.
  const [date, setDate] = useState(initial ? (initial.date ?? '') : (initialDate ?? ''));
  const [exercises, setExercises] = useState<PlannedExercise[]>(
    initial?.exercises.length ? initial.exercises : [newExercise()]
  );
  const [saving, setSaving] = useState(false);
  const [showTemplates, setShowTemplates] = useState(!initial);

  function updateEx(id: string, patch: Partial<PlannedExercise>) {
    setExercises(prev => prev.map(e => e.id === id ? { ...e, ...patch } : e));
  }

  function addEx() {
    setExercises(prev => [...prev, newExercise()]);
  }

  function removeEx(id: string) {
    setExercises(prev => prev.filter(e => e.id !== id));
  }

  function loadTemplate(tplId: string) {
    const tpl = BUILT_IN_TEMPLATES.find(t => t.id === tplId);
    if (!tpl) return;
    setName(tpl.name);
    setExercises(tpl.exercises.map(e => ({ ...e, id: crypto.randomUUID() })));
    setShowTemplates(false);
  }

  async function handleSave() {
    if (!name.trim() || exercises.every(e => !e.name.trim())) return;
    setSaving(true);
    try {
      const plan: WorkoutPlan = initial
        ? { ...initial, name: name.trim(), date: date || undefined, exercises }
        : {
          id: crypto.randomUUID(),
          name: name.trim(),
          date: date || undefined,
          exercises,
          status: 'planned',
          createdAt: Date.now(),
        };
      await saveWorkoutPlan(plan);
      onSave(plan);
    } finally {
      setSaving(false);
    }
  }

  const canSave = name.trim().length > 0 && exercises.some(e => e.name.trim().length > 0);

  return (
    <div className="space-y-5">
      {/* Template picker */}
      {showTemplates && (
        <div>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.1em] mb-2">Start from a template</p>
          <div className="grid grid-cols-3 gap-2">
            {BUILT_IN_TEMPLATES.map(tpl => (
              <button
                key={tpl.id}
                onClick={() => loadTemplate(tpl.id)}
                className="card flex flex-col items-center gap-1 p-3 hover:border-cobalt-400 dark:hover:border-cobalt-500 transition-colors"
              >
                <span className="text-sm font-bold text-slate-900 dark:text-white">{tpl.name}</span>
                <span className="text-[10px] text-slate-400 text-center leading-tight">{tpl.description}</span>
              </button>
            ))}
          </div>
          <button onClick={() => setShowTemplates(false)} className="mt-2 text-xs text-slate-400 underline">
            Build from scratch
          </button>
        </div>
      )}

      {/* Workout name */}
      <div>
        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.1em] block mb-1.5">Workout name</label>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. Pull Day A"
          className="w-full bg-slate-50 dark:bg-ink-elevated text-slate-900 dark:text-white placeholder-slate-400 rounded-xl px-3.5 py-2.5 text-sm outline-none border-2 border-transparent focus:border-cobalt-400 transition-colors"
        />
      </div>

      {/* Scheduled date */}
      <div>
        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.1em] block mb-1.5">Scheduled date (optional)</label>
        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          className="w-full bg-slate-50 dark:bg-ink-elevated text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none border-2 border-transparent focus:border-cobalt-400 transition-colors"
        />
      </div>

      {/* Exercises */}
      <div>
        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.1em] block mb-2">Exercises</label>
        <div className="space-y-3">
          {exercises.map((ex, idx) => (
            <div key={ex.id} className="card p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[10px] font-bold text-slate-400 w-5 text-center">{idx + 1}</span>
                <input
                  value={ex.name}
                  onChange={e => updateEx(ex.id, { name: e.target.value })}
                  placeholder="Exercise name"
                  className="flex-1 bg-slate-50 dark:bg-ink-elevated text-slate-900 dark:text-white placeholder-slate-400 rounded-xl px-3 py-2 text-sm outline-none border-2 border-transparent focus:border-cobalt-400 transition-colors"
                />
                <button onClick={() => removeEx(ex.id)} className="text-slate-400 hover:text-red-400 transition-colors">
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { key: 'sets', label: 'Sets', min: 1 },
                  { key: 'reps', label: 'Reps', min: 1 },
                  { key: 'weight', label: 'kg (opt)', min: 0 },
                ] as const).map(f => (
                  <div key={f.key}>
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">{f.label}</label>
                    <input
                      type="number"
                      min={f.min}
                      value={f.key === 'weight' ? (ex.weight ?? '') : ex[f.key]}
                      onChange={e => {
                        const v = e.target.value === '' ? undefined : Number(e.target.value);
                        updateEx(ex.id, { [f.key]: v });
                      }}
                      placeholder={f.key === 'weight' ? '—' : ''}
                      className="w-full bg-slate-50 dark:bg-ink-elevated text-slate-900 dark:text-white rounded-lg px-2.5 py-1.5 text-sm outline-none border-2 border-transparent focus:border-cobalt-400 transition-colors"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button
          onClick={addEx}
          className="mt-3 w-full py-2.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 text-sm text-slate-400 hover:border-cobalt-400 hover:text-cobalt-400 transition-colors flex items-center justify-center gap-1.5"
        >
          <Plus size={13} /> Add exercise
        </button>
      </div>

      <div className="flex gap-3 items-center">
        <button onClick={onCancel} className="px-4 py-3 text-sm font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !canSave}
          className="flex-1 py-3 rounded-2xl text-sm font-bold bg-cobalt-500 hover:bg-cobalt-600 active:scale-95 text-white transition-all disabled:opacity-40 shadow-lg shadow-glow-cobalt"
        >
          {saving ? 'Saving…' : initial ? 'Update →' : 'Save Workout →'}
        </button>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

type View = 'schedule' | 'list' | 'builder';

export default function PlannerTab() {
  const navigate = useNavigate();
  const start = (p: WorkoutPlan) => navigate(`/workout/${p.id}`);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  // Planning mode is the default: what's coming up matters more than a
  // flat backlog of everything ever planned.
  const [view, setView] = useState<View>('schedule');
  const [restDates, setRestDates] = useState<Set<string>>(new Set());
  const [anchorDate, setAnchorDate] = useState(getTodayString());
  const [builderDate, setBuilderDate] = useState<string | undefined>(undefined);
  // Where to return after the builder finishes, so planning
  // mode isn't exited every time you successfully add something.
  const [returnTo, setReturnTo] = useState<View>('schedule');
  const [editing, setEditing] = useState<WorkoutPlan | undefined>(undefined);
  const [listTab, setListTab] = useState<'planned' | 'done'>('planned');

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const all = await getAllWorkoutPlans();
      setPlans(all.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || b.createdAt - a.createdAt));
      const rest = await getAllRestDays().catch(() => []);
      setRestDates(new Set(rest.map(r => r.date)));
    } catch (e) {
      console.error('planner load failed', e);
    }
  }

  /** A planned rest day keeps the streak alive — rest is part of training. */
  async function toggleRest(date: string) {
    const isRest = restDates.has(date);
    setRestDates(prev => {
      const next = new Set(prev);
      if (isRest) next.delete(date); else next.add(date);
      return next;
    });
    try {
      if (isRest) await deleteRestDay(date); else await saveRestDay(date);
    } catch {
      // put it back if the write failed
      setRestDates(prev => {
        const next = new Set(prev);
        if (isRest) next.add(date); else next.delete(date);
        return next;
      });
    }
  }

  async function handleSave(plan: WorkoutPlan) {
    setPlans(prev => {
      const exists = prev.find(p => p.id === plan.id);
      const next = exists ? prev.map(p => p.id === plan.id ? plan : p) : [...prev, plan];
      return next.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || b.createdAt - a.createdAt);
    });
    setEditing(undefined);
    setBuilderDate(undefined);
    setView(returnTo);
  }

  async function handleDelete(id: string) {
    await deleteWorkoutPlan(id);
    setPlans(prev => prev.filter(p => p.id !== id));
  }

  async function handleDuplicate(plan: WorkoutPlan) {
    const copy: WorkoutPlan = {
      ...plan,
      id: crypto.randomUUID(),
      name: `${plan.name} (copy)`,
      status: 'planned',
      createdAt: Date.now(),
      completedAt: undefined,
      date: undefined,
    };
    await saveWorkoutPlan(copy);
    setPlans(prev => [copy, ...prev]);
  }

  const today = getTodayString();
  const pending = plans.filter(p => p.status === 'planned');
  const done = plans.filter(p => p.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const todayPlans = pending.filter(p => p.date === today);

  if (view === 'builder') {
    return (
      <WorkoutBuilder
        initial={editing}
        initialDate={builderDate}
        onSave={handleSave}
        onCancel={() => { setEditing(undefined); setBuilderDate(undefined); setView(returnTo); }}
      />
    );
  }

  if (view === 'schedule') {
    return (
      <div className="pt-1 space-y-4">
        <div className="flex items-center justify-between px-1">
          <span className="eyebrow">
            Training Plan
          </span>
          <button
            onClick={() => setView('list')}
            className="text-cobalt-500 text-xs font-semibold hover:text-cobalt-400 transition-colors"
          >
            All workouts
          </button>
        </div>

        <ScheduleView
          anchorDate={anchorDate}
          today={today}
          plans={plans}
          restDates={restDates}
          onToggleRest={toggleRest}
          onPrevWeek={() => setAnchorDate(d => addDaysLocal(weekStart(d), -7))}
          onNextWeek={() => setAnchorDate(d => addDaysLocal(weekStart(d), 7))}
          onThisWeek={() => setAnchorDate(today)}
          onAddWorkout={(d) => { setEditing(undefined); setBuilderDate(d); setReturnTo('schedule'); setView('builder'); }}
          onStartWorkout={start}
        />

      </div>
    );
  }

  // ── List view ──
  return (
    <div className="pt-1 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <button
          onClick={() => setView('schedule')}
          className="text-xs font-semibold text-cobalt-500 uppercase tracking-wider hover:text-cobalt-400 transition-colors"
        >
          ← Plan
        </button>
        <button
          onClick={() => { setEditing(undefined); setBuilderDate(undefined); setReturnTo('list'); setView('builder'); }}
          className="text-cobalt-500 text-xs font-semibold flex items-center gap-1 hover:text-cobalt-400 transition-colors"
        >
          <Plus size={12} /> Plan Workout
        </button>
      </div>

      {/* Today's workouts */}
      {todayPlans.length > 0 && (
        <div className="bg-cobalt-500/10 dark:bg-cobalt-500/15 rounded-2xl p-4 border border-cobalt-500/30 dark:border-cobalt-500/40">
          <p className="text-[11px] font-bold text-cobalt-500 uppercase tracking-wider mb-2">Today</p>
          <div className="space-y-2">
            {todayPlans.map(p => (
              <div key={p.id} className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{p.name}</p>
                  <p className="text-xs text-slate-400">{p.exercises.length} exercises</p>
                </div>
                <button
                  onClick={() => start(p)}
                  className="btn-primary flex items-center gap-1.5 text-xs px-3 py-2"
                >
                  <Play size={11} /> Start
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab toggle */}
      <div className="flex gap-1 bg-slate-100 dark:bg-ink-elevated rounded-xl p-1">
        {(['planned', 'done'] as const).map(t => (
          <button
            key={t}
            onClick={() => setListTab(t)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              listTab === t
                ? 'bg-white dark:bg-ink text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {t === 'planned' ? `Planned${pending.length > 0 ? ` (${pending.length})` : ''}` : `Done${done.length > 0 ? ` (${done.length})` : ''}`}
          </button>
        ))}
      </div>

      {/* Planned list */}
      {listTab === 'planned' && (
        <div className="space-y-2">
          {pending.length === 0 ? (
            <div className="text-center py-8">
              <Dumbbell size={28} className="text-slate-400 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No planned workouts. Hit + to create one.</p>
            </div>
          ) : pending.map(p => (
            <PlanCard
              key={p.id}
              plan={p}
              onStart={() => start(p)}
              onEdit={() => { setEditing(p); setBuilderDate(undefined); setReturnTo('list'); setView('builder'); }}
              onDuplicate={() => handleDuplicate(p)}
              onDelete={() => handleDelete(p.id)}
            />
          ))}
        </div>
      )}

      {/* Done list */}
      {listTab === 'done' && (
        <div className="space-y-2">
          {done.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-slate-400">No completed workouts yet.</p>
            </div>
          ) : done.map(p => (
            <PlanCard
              key={p.id}
              plan={p}
              onDuplicate={() => handleDuplicate(p)}
              onDelete={() => handleDelete(p.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Plan Card ────────────────────────────────────────────────────────────────

function PlanCard({ plan, onStart, onEdit, onDuplicate, onDelete }: {
  plan: WorkoutPlan;
  onStart?: () => void;
  onEdit?: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const isDone = plan.status === 'done';

  return (
    <div className={`bg-white dark:bg-ink-surface rounded-2xl border shadow-sm overflow-hidden ${isDone ? 'border-success-500/30 dark:border-success-500/30' : 'border-slate-200 dark:border-transparent'}`}>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              {isDone && <Check size={12} className="text-success-500 shrink-0" />}
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{plan.name}</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
              {plan.date && (
                <span className="flex items-center gap-0.5">
                  <Calendar size={10} />
                  {fmtDate(plan.date)}
                </span>
              )}
              <span>{plan.exercises.length} exercises</span>
              {isDone && plan.completedAt && (
                <span className="text-success-600 dark:text-success-400">
                  Completed {new Date(plan.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onStart && (
              <button
                onClick={onStart}
                className="btn-primary flex items-center gap-1 text-xs px-3 py-1.5"
              >
                <Play size={10} /> Start
              </button>
            )}
            <button onClick={() => setExpanded(e => !e)} className="text-slate-400 hover:text-slate-600 transition-colors">
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-3 space-y-1">
            {plan.exercises.map((ex, i) => (
              <div key={ex.id} className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-slate-300 dark:text-slate-600 w-4 text-center">{i + 1}</span>
                <span className="flex-1">{ex.name}</span>
                <span>{ex.sets}×{ex.reps}{ex.weight ? ` @ ${ex.weight}kg` : ''}</span>
              </div>
            ))}

            <div className="flex items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-700/50">
              {onEdit && (
                <button onClick={onEdit} className="text-xs text-cobalt-400 hover:text-cobalt-300 font-semibold transition-colors">
                  Edit
                </button>
              )}
              <button onClick={onDuplicate} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-300 transition-colors">
                <Copy size={11} /> Duplicate
              </button>
              <button onClick={onDelete} className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 ml-auto transition-colors">
                <Trash2 size={11} /> Delete
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
