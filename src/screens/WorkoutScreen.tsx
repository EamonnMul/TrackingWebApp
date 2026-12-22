import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, Clock, Dumbbell, Flame, Plus, Trophy } from 'lucide-react';
import {
  DEFAULT_EXERCISE_ID, DEFAULT_EXERCISE_NAME, getAllExercises, getAllWorkoutsForExercise, getTodayString,
  getWorkoutPlan, removeSavedSet, saveExercise, saveSetForExercise, saveWorkoutPlan,
} from '../utils/storage';
import { getLifetimeStats, loadRecentActivity, notePR, streakFor } from '../utils/activity';
import { compareTopSet, lastSession, nextTarget, NextTarget, sessionPRs, topSet, volumeOf } from '../utils/progression';
import { DayWorkout, WorkoutPlan, WorkoutSet } from '../types';
import { ConfirmDeleteButton, EmptyState, ScreenLoader, SectionLabel } from '../components/ui';
import { clearDraft, readDraft, writeDraft } from '../utils/workoutDraft';
import RestTimer, { Rest, startRest } from '../components/RestTimer';

/** What we know about a planned lift: where it's stored and what came before. */
interface Lift {
  exerciseId: string;
  isNew: boolean;
  /** everything logged for this lift outside this workout */
  history: DayWorkout[];
  last: DayWorkout | null;
  next: NextTarget | null;
}

interface Row {
  key: string;          // `${exercise}-${set}`
  weight: string;
  reps: string;
  saved: WorkoutSet | null;
}

const DEFAULT_REST = 90;
const num = (s: string) => parseFloat(s.replace(',', '.')) || 0;
const fmtSet = (s: { weight: number; reps: number }) => (s.weight > 0 ? `${s.weight} × ${s.reps}` : `${s.reps} reps`);

export default function WorkoutScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<WorkoutPlan | null | 'missing'>(null);
  const [lifts, setLifts] = useState<Lift[]>([]);
  const [rows, setRows] = useState<Row[][]>([]);
  const [date, setDate] = useState(getTodayString());
  const [startedAt, setStartedAt] = useState(Date.now());
  const [rest, setRest] = useState<Rest | null>(null);
  const [open, setOpen] = useState(0);
  const [toast, setToast] = useState<{ text: string; pb: boolean } | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const created = useRef(new Set<string>());

  function say(text: string, pb = false) {
    setToast({ text, pb });
    setTimeout(() => setToast(t => (t?.text === text ? null : t)), 3500);
  }

  // ── Load the plan, each lift's history, and anything already ticked ───────
  useEffect(() => {
    window.scrollTo(0, 0);
    let cancelled = false;
    (async () => {
      const p = await getWorkoutPlan(id);
      if (!p) { if (!cancelled) setPlan('missing'); return; }
      const byName = new Map((await getAllExercises()).map(e => [e.name.trim().toLowerCase(), e.id]));
      byName.set(DEFAULT_EXERCISE_NAME.toLowerCase(), DEFAULT_EXERCISE_ID);
      const draft = readDraft(id);
      const today = getTodayString();
      const done = new Map<string, WorkoutSet>();
      let day = today;
      const newIds = new Set<string>();
      let firstSet = Infinity;

      const loaded: Lift[] = [];
      for (const [ei, ex] of p.exercises.entries()) {
        const name = ex.name.trim().toLowerCase();
        const known = byName.get(name);
        const exerciseId = known ?? crypto.randomUUID();
        if (!known) newIds.add(exerciseId);
        const isNew = newIds.has(exerciseId);
        byName.set(name, exerciseId); // the same new lift twice in a plan shares one id
        const days = known ? await getAllWorkoutsForExercise(exerciseId) : [];
        for (const d of days) for (const s of d.sets) {
          if (s.planId === p.id && s.planRow?.startsWith(`${ei}-`)) { done.set(s.planRow, s); day = d.date; firstSet = Math.min(firstSet, s.createdAt); }
        }
        const history = days
          .map(d => ({ ...d, sets: d.sets.filter(s => s.planId !== p.id) }))
          .filter(d => d.sets.length > 0);
        const last = lastSession(history, day);
        loaded.push({ exerciseId, isNew, history, last, next: last && nextTarget(last.sets, ex.reps) });
      }
      if (cancelled) return;
      // Half-typed numbers from another day are stale unless sets were ticked with them.
      const live = draft && (done.size > 0 || draft.date === today) ? draft : null;

      setRows(p.exercises.map((ex, ei) => {
        const extra = [...done.keys(), ...Object.keys(live?.rows ?? {})].filter(k => k.startsWith(`${ei}-`)).map(k => Number(k.split('-')[1]) + 1);
        const count = Math.max(ex.sets, ...extra, 0);
        return Array.from({ length: count }, (_, si) => {
          const key = `${ei}-${si}`;
          const saved = done.get(key) ?? null;
          const typed = live?.rows[key];
          const weight = ex.weight ?? loaded[ei].next?.weight;
          return saved
            ? { key, weight: String(saved.weight), reps: String(saved.reps), saved }
            : { key, weight: typed?.weight ?? (weight ? String(weight) : ''), reps: typed?.reps ?? String(ex.reps), saved };
        });
      }));
      setLifts(loaded);
      setDate(day);
      setStartedAt(done.size > 0 ? Math.min(live?.startedAt ?? firstSet, firstSet) : Date.now());
      setRest(live?.rest && live.rest.endsAt > Date.now() ? live.rest : null);
      const firstOpen = p.exercises.findIndex((ex, ei) => Array.from({ length: ex.sets }).some((_, si) => !done.has(`${ei}-${si}`)));
      setOpen(firstOpen);
      setPlan(p);
    })().catch(() => { if (!cancelled) setPlan('missing'); });
    return () => { cancelled = true; };
  }, [id]);

  const ready = plan !== null && plan !== 'missing';

  useEffect(() => {
    if (!ready || finishedAt) return;
    const typed: Record<string, { weight: string; reps: string }> = {};
    rows.flat().forEach(r => { if (!r.saved) typed[r.key] = { weight: r.weight, reps: r.reps }; });
    writeDraft(id, { date, startedAt, rows: typed, rest, done: rows.flat().filter(r => r.saved).length });
  }, [ready, rows, rest, date, startedAt, finishedAt, id]);

  // Keep the screen on between sets, where the browser allows it.
  useEffect(() => {
    if (!ready || finishedAt) return;
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock?.request('screen').then(l => { if (gone) l.release().catch(() => {}); else lock = l; }).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}); };
  }, [ready, finishedAt]);

  // Personal bests in this session, by set id. Two entries of the same lift share history.
  const prs = useMemo(() => {
    const out = new Map<string, string>();
    if (!ready) return out;
    new Set(lifts.map(l => l.exerciseId)).forEach(exId => {
      const idx = lifts.findIndex(l => l.exerciseId === exId);
      const session = rows.flatMap((rs, ei) => (lifts[ei].exerciseId === exId ? rs : [])).flatMap(r => r.saved ?? []);
      sessionPRs(lifts[idx].history.flatMap(d => d.sets), session, plan.exercises[idx].name).forEach((m, k) => out.set(k, m));
    });
    return out;
  }, [ready, plan, lifts, rows]);

  if (plan === null) return <ScreenLoader />;
  if (plan === 'missing') {
    return (
      <EmptyState icon={Dumbbell} title="Couldn't open this workout" hint="It may have been deleted, or there's no connection.">
        <button onClick={() => navigate('/plan')} className="btn-primary mt-4">Back to plan</button>
      </EmptyState>
    );
  }

  const all = rows.flat();
  const doneSets = all.flatMap(r => r.saved ?? []);

  function patch(ei: number, si: number, change: Partial<Row>) {
    setRows(prev => prev.map((rs, i) => (i !== ei ? rs : rs.map((r, j) => {
      if (j === si) return { ...r, ...change };
      // A new weight carries down to the sets below that had the same number.
      if (change.weight !== undefined && j > si && !r.saved && r.weight === rs[si].weight) return { ...r, weight: change.weight };
      return r;
    }))));
  }
  const setSaved = (ei: number, si: number, saved: WorkoutSet | null) =>
    setRows(prev => prev.map((rs, i) => (i !== ei ? rs : rs.map((r, j) => (j === si ? { ...r, saved } : r)))));

  function toggle(ei: number, si: number) {
    if (plan === null || plan === 'missing') return;
    const row = rows[ei][si];
    const lift = lifts[ei];
    const ex = plan.exercises[ei];

    if (row.saved) {
      const was = row.saved;
      setSaved(ei, si, null);
      removeSavedSet(lift.exerciseId, date, was).catch(() => { setSaved(ei, si, was); say("Couldn't undo that set. Try again."); });
      return;
    }

    const reps = Math.round(num(row.reps));
    if (reps <= 0) { say('Add your reps first.'); return; }
    const set: WorkoutSet = {
      id: crypto.randomUUID(), weight: num(row.weight), reps, createdAt: Date.now(),
      exerciseName: ex.name, planId: plan.id, planRow: row.key,
    };
    if (lift.isNew && !created.current.has(lift.exerciseId)) {
      created.current.add(lift.exerciseId);
      saveExercise({ id: lift.exerciseId, name: ex.name.trim(), createdAt: Date.now() }).catch(() => created.current.delete(lift.exerciseId));
    }
    setSaved(ei, si, set);
    // Not awaited: with no signal it's stored on the phone and syncs later.
    saveSetForExercise(lift.exerciseId, date, set).catch(() => {
      setSaved(ei, si, null);
      say("That set didn't save. Tap it again.");
    });

    const session = rows.flatMap((rs, i) => (lifts[i].exerciseId === lift.exerciseId ? rs : [])).flatMap(r => r.saved ?? []);
    const pb = sessionPRs(lift.history.flatMap(d => d.sets), [...session, set], ex.name).get(set.id);
    if (pb) { say(pb, true); navigator.vibrate?.(60); }

    const liftDone = rows[ei].every((r, j) => j === si || r.saved);
    const more = rows.some((rs, i) => rs.some((r, j) => !(i === ei && j === si) && !r.saved));
    if (liftDone) {
      const nextOpen = rows.findIndex((rs, i) => i !== ei && rs.some(r => !r.saved));
      if (nextOpen >= 0) setOpen(nextOpen);
    }
    setRest(more ? startRest(ex.restSeconds ?? DEFAULT_REST) : null);
  }

  function addSet(ei: number) {
    setRows(prev => prev.map((rs, i) => {
      if (i !== ei) return rs;
      const prevRow = rs[rs.length - 1];
      return [...rs, { key: `${ei}-${rs.length}`, weight: prevRow?.weight ?? '', reps: prevRow?.reps ?? '8', saved: null }];
    }));
  }

  function finish() {
    if (plan === null || plan === 'missing') return;
    const now = Date.now();
    setRest(null);
    // Forgetting to press Finish shouldn't make it a five-hour workout.
    setFinishedAt(Math.min(now, Math.max(...doneSets.map(s => s.createdAt)) + 5 * 60_000));
    clearDraft(plan.id);
    saveWorkoutPlan({ ...plan, status: 'done', completedAt: now }).catch(() => say("Your sets are saved, but the plan didn't update."));
    (async () => {
      // One after another: they update the same document.
      for (const m of topPRs(rows, lifts, prs)) {
        await notePR(getTodayString(), { date, exerciseName: m.name, message: m.message }).catch(() => {});
      }
    })();
    window.scrollTo(0, 0);
  }

  function discard() {
    if (plan === null || plan === 'missing') return;
    rows.forEach((rs, ei) => rs.forEach(r => { if (r.saved) removeSavedSet(lifts[ei].exerciseId, date, r.saved).catch(() => {}); }));
    clearDraft(plan.id);
    navigate('/plan', { replace: true });
  }

  if (finishedAt) {
    return <Summary plan={plan} rows={rows} lifts={lifts} prs={prs} seconds={Math.max(0, Math.round((finishedAt - startedAt) / 1000))} onDone={() => navigate('/today', { replace: true })} />;
  }

  const allDone = doneSets.length === all.length;

  return (
    <div className="space-y-4 pb-24">
      <div>
        <button onClick={() => navigate(-1)} className="flex items-center gap-0.5 text-xs font-semibold text-cobalt-500 min-h-[36px] -ml-1">
          <ChevronLeft size={15} /> Back
        </button>
        <div className="flex items-end justify-between gap-3">
          <h1 className="screen-title truncate">{plan.name}</h1>
          <Elapsed since={startedAt} />
        </div>
        <div className="progress-track mt-3">
          <div className={allDone ? 'progress-fill-success' : 'progress-fill'} style={{ width: `${all.length ? (doneSets.length / all.length) * 100 : 0}%` }} />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular">
          {doneSets.length} of {all.length} sets{doneSets.length > 0 && <> · {volumeOf(doneSets).toLocaleString()} kg lifted</>} · every set saves as you tick it
        </p>
      </div>

      {plan.exercises.map((ex, ei) => {
        const rs = rows[ei];
        const lift = lifts[ei];
        const n = rs.filter(r => r.saved).length;
        const complete = n === rs.length;
        const isOpen = open === ei;
        const undone = rs.filter(r => !r.saved);
        const useful = lift.next && undone.length > 0
          && undone.some(r => num(r.weight) !== lift.next!.weight || num(r.reps) !== lift.next!.reps);
        return (
          <div key={ex.id} className={`card overflow-hidden ${complete ? 'border-success-500/30' : ''}`}>
            <button className="w-full flex items-center gap-3 px-4 py-3.5 text-left" onClick={() => setOpen(isOpen ? -1 : ei)} aria-expanded={isOpen}>
              {complete
                ? <Check size={16} strokeWidth={3} className="text-success-500 shrink-0" />
                : <Dumbbell size={16} className="text-cobalt-500 shrink-0" />}
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-bold text-slate-900 dark:text-white truncate">{ex.name || 'Exercise'}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 tabular">
                  {lift.last ? <>Last time {fmtSet(topSet(lift.last.sets)!)}{lift.next && <> · try {fmtSet(lift.next)}</>}</> : 'First time: find a weight that feels solid'}
                </span>
              </span>
              <span className="tabular text-xs font-bold text-slate-500 dark:text-slate-400">{n}/{rs.length}</span>
              <ChevronDown size={15} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {isOpen && (
              <div className="px-3 pb-3 space-y-1.5">
                {useful && (
                  <button
                    onClick={() => setRows(prev => prev.map((r, i) => (i !== ei ? r : r.map(x => (x.saved ? x : { ...x, weight: String(lift.next!.weight || ''), reps: String(lift.next!.reps) })))))}
                    className="chip-accent min-h-[36px] px-3 mb-1"
                  >
                    <ArrowUp size={12} /> Use {fmtSet(lift.next!)}
                  </button>
                )}
                <div className="grid grid-cols-[64px_1fr_1fr_44px] gap-2 px-2 eyebrow">
                  <span>Last</span><span className="text-center">kg</span><span className="text-center">Reps</span><span />
                </div>
                {rs.map((r, si) => {
                  const prev = lift.last?.sets[si];
                  const pb = r.saved && prs.has(r.saved.id);
                  return (
                    <div key={r.key} className={`grid grid-cols-[64px_1fr_1fr_44px] gap-2 items-center rounded-xl px-2 py-1 transition-colors ${r.saved ? 'bg-success-500/10' : ''}`}>
                      <span className="tabular text-xs text-slate-500 dark:text-slate-400">
                        {pb ? <span className="chip-fire px-2"><Trophy size={10} /> PB</span> : prev ? fmtSet(prev) : `Set ${si + 1}`}
                      </span>
                      {(['weight', 'reps'] as const).map(f => (
                        <input
                          key={f}
                          inputMode={f === 'weight' ? 'decimal' : 'numeric'}
                          value={r[f]}
                          disabled={!!r.saved}
                          onChange={e => patch(ei, si, { [f]: e.target.value })}
                          onFocus={e => e.target.select()}
                          placeholder="0"
                          aria-label={`${ex.name} set ${si + 1} ${f === 'weight' ? 'weight in kg' : 'reps'}`}
                          className="tabular w-full h-11 text-center text-lg font-bold rounded-lg bg-slate-100 dark:bg-ink-inset text-slate-900 dark:text-white
                                     border border-slate-200 dark:border-line focus:outline-none focus:ring-2 focus:ring-cobalt-500/50
                                     disabled:bg-transparent dark:disabled:bg-transparent disabled:border-transparent disabled:opacity-100"
                        />
                      ))}
                      <button
                        onClick={() => toggle(ei, si)}
                        aria-label={`${r.saved ? 'Undo' : 'Complete'} ${ex.name} set ${si + 1}`}
                        aria-pressed={!!r.saved}
                        className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all active:scale-90 ${
                          r.saved ? 'bg-success-500 text-white animate-btn-success' : 'border-2 border-slate-300 dark:border-slate-600 text-slate-400 hover:border-cobalt-400'}`}
                      >
                        <Check size={18} strokeWidth={3} />
                      </button>
                    </div>
                  );
                })}
                <button onClick={() => addSet(ei)} className="btn-ghost w-full min-h-[40px] text-xs"><Plus size={13} /> Add a set</button>
                {ex.notes && <p className="text-xs text-slate-500 dark:text-slate-400 px-2">{ex.notes}</p>}
              </div>
            )}
          </div>
        );
      })}

      <button onClick={finish} disabled={doneSets.length === 0} className="btn-primary w-full min-h-[52px]">
        {allDone ? 'Finish workout' : `Finish with ${doneSets.length} of ${all.length} sets`}
      </button>
      <ConfirmDeleteButton onConfirm={discard} label="Discard workout" armedLabel="Tap again to discard its sets" className="w-full" />

      {toast && (
        <div
          role="status"
          className={`fixed top-4 inset-x-4 mx-auto w-fit z-50 flex items-center gap-2 bg-ink-elevated text-white text-sm font-semibold px-4 py-3 rounded-2xl animate-fade-in border ${
            toast.pb ? 'border-fire-600/50 shadow-glow-fire' : 'border-line shadow-deep'}`}
        >
          {toast.pb && <Trophy size={16} className="text-fire-500 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}
      {rest && <RestTimer rest={rest} onChange={setRest} />}
    </div>
  );
}

/** One PB per lift: the last one is the biggest, and five for one lift is noise. */
function topPRs(rows: Row[][], lifts: Lift[], prs: Map<string, string>): { name: string; message: string }[] {
  const byLift = new Map<string, { name: string; message: string; at: number }>();
  rows.forEach((rs, ei) => rs.forEach(r => {
    const message = r.saved && prs.get(r.saved.id);
    if (!message || !r.saved) return;
    const had = byLift.get(lifts[ei].exerciseId);
    if (!had || r.saved.createdAt > had.at) byLift.set(lifts[ei].exerciseId, { name: r.saved.exerciseName ?? '', message, at: r.saved.createdAt });
  }));
  return [...byLift.values()];
}

function fmtDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function Elapsed({ since }: { since: number }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 10_000); return () => clearInterval(t); }, []);
  return (
    <span className="chip-muted tabular shrink-0 mb-1"><Clock size={11} /> {fmtDuration(Math.floor((Date.now() - since) / 1000))}</span>
  );
}

// ─── The finish ──────────────────────────────────────────────────────────────

function Summary({ plan, rows, lifts, prs, seconds, onDone }: {
  plan: WorkoutPlan; rows: Row[][]; lifts: Lift[]; prs: Map<string, string>; seconds: number; onDone: () => void;
}) {
  const [streak, setStreak] = useState<number | null>(null);
  useEffect(() => {
    const today = getTodayString();
    Promise.all([loadRecentActivity(today), getLifetimeStats(today).catch(() => null)])
      .then(([a, lt]) => setStreak(streakFor(a, lt, today, true).streak)).catch(() => {});
  }, []);

  const lines = plan.exercises.map((ex, ei) => {
    const sets = rows[ei].flatMap(r => r.saved ?? []);
    const last = lifts[ei].last?.sets ?? [];
    return { name: ex.name, sets, last, top: topSet(sets), vs: compareTopSet(sets, last) };
  }).filter(l => l.sets.length > 0);
  const sets = lines.flatMap(l => l.sets);
  const volume = volumeOf(sets);
  // Only lifts with a last time, on both sides, so the comparison is like for like.
  const seen = lines.filter(l => l.last.length > 0);
  const before = volumeOf(seen.flatMap(l => l.last));
  const delta = before ? Math.round(((volumeOf(seen.flatMap(l => l.sets)) - before) / before) * 100) : null;
  const best = topPRs(rows, lifts, prs);

  return (
    <div className="space-y-5">
      <div className="text-center pt-4">
        <div className="burst relative inline-flex w-20 h-20 rounded-full bg-success-500 shadow-glow-success items-center justify-center animate-pop-in">
          <Check size={38} strokeWidth={3} className="text-white" />
        </div>
        <p className="screen-eyebrow text-success-500 mt-5">Workout done</p>
        <h1 className="screen-title">{plan.name}</h1>
        {streak !== null && streak > 0 && (
          <span className="chip-fire mt-3"><Flame size={11} strokeWidth={2.5} /> <span className="tabular">{streak}-day streak</span></span>
        )}
      </div>

      <div className="card-elevated grid grid-cols-3 divide-x divide-slate-200 dark:divide-line py-4 text-center">
        {[['Lifted', `${volume.toLocaleString()} kg`], ['Sets', String(sets.length)], ['Time', fmtDuration(seconds)]].map(([l, v]) => (
          <div key={l}>
            <p className="tabular text-lg font-extrabold text-slate-900 dark:text-white">{v}</p>
            <p className="eyebrow mt-0.5">{l}</p>
          </div>
        ))}
      </div>
      {delta !== null && delta !== 0 && (
        <p className={`flex items-center justify-center gap-1 text-sm font-semibold ${delta > 0 ? 'text-success-500' : 'text-slate-500 dark:text-slate-400'}`}>
          {delta > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />} {Math.abs(delta)}% volume vs last time on these lifts
        </p>
      )}

      {best.length > 0 && (
        <div className="card p-4 border-fire-600/40 shadow-glow-fire space-y-2">
          <p className="eyebrow-fire">{best.length === 1 ? 'Personal best' : `${best.length} personal bests`}</p>
          {best.map(b => (
            <div key={b.message} className="flex items-start gap-2.5">
              <Trophy size={15} className="text-fire-500 shrink-0 mt-0.5" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{b.message}</span>
            </div>
          ))}
        </div>
      )}

      <section>
        <SectionLabel>Against last time</SectionLabel>
        <div className="card divide-y divide-slate-100 dark:divide-line">
          {lines.map((l, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{l.name}</p>
                <p className="tabular text-xs text-slate-500 dark:text-slate-400">Top set {fmtSet(l.top!)} · {l.sets.length} set{l.sets.length !== 1 ? 's' : ''}</p>
              </div>
              {l.vs && <span className={l.vs.better ? 'chip-success' : 'chip-muted'}>{l.vs.text}</span>}
            </div>
          ))}
        </div>
      </section>

      <button onClick={onDone} className="btn-primary w-full min-h-[52px]">Done</button>
    </div>
  );
}
