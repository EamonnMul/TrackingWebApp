import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Dumbbell, Flame, Beef, Scale, Trophy, Snowflake, ArrowUp, ArrowDown,
} from 'lucide-react';
import { ScreenLoader, SectionLabel, EmptyState } from '../components/ui';
import { getTodayString } from '../utils/storage';
import { getNutritionTarget } from '../utils/nutrition';
import { loadRecentActivity, streakFor, getLifetimeStats, RecentActivity, LifetimeStats } from '../utils/activity';
import { weekNumbers, pctChange, WeekNumbers } from '../utils/engagement';
import { weeklyRecommendation, sumFoodLogs } from '../utils/nutritionCalc';
import { addDaysLocal } from '../utils/habitStreak';
import { weekStart } from '../components/planner/ScheduleView';
import { NutritionTarget } from '../types';

function fmtRange(start: string): string {
  const fmt = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day, 12).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  return `${fmt(start)} – ${fmt(addDaysLocal(start, 6))}`;
}

/**
 * The weekly recap: what you did, how it compares with the week before, and
 * one calm line on what to do next.
 */
export default function RecapScreen() {
  const navigate = useNavigate();
  const today = getTodayString();
  const thisWeek = weekStart(today);
  // Early in the week, last week is the more useful default.
  const dow = new Date().getDay(); // 0 = Sun, 1 = Mon
  const [week, setWeek] = useState(dow === 1 ? addDaysLocal(thisWeek, -7) : thisWeek);
  const [activity, setActivity] = useState<RecentActivity | null>(null);
  const [lifetime, setLifetime] = useState<LifetimeStats | null>(null);
  const [target, setTarget] = useState<NutritionTarget | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      loadRecentActivity(today, 70),
      getLifetimeStats(today).catch(() => null),
      getNutritionTarget().catch(() => null),
    ]).then(([a, lt, t]) => { setActivity(a); setLifetime(lt); setTarget(t); })
      .catch(() => setFailed(true));
  }, [today]);

  if (failed) return <EmptyState icon={Flame} title="Couldn't load your week" hint="Check your connection and try again." />;
  if (!activity) return <ScreenLoader />;

  const input = {
    sets: activity.sets,
    // Today's food isn't finished, so it would drag this week's averages down.
    nutrition: activity.nutrition.filter(n => n.date !== today || week !== thisWeek).map(n => {
      const t = sumFoodLogs(n.items);
      return { date: n.date, calories: t.calories, protein: t.protein };
    }),
    weights: activity.weights,
    prs: lifetime?.recentPRs ?? [],
  };
  const isCurrent = week === thisWeek;
  // A week in progress is measured against the same point last week.
  const daysIn = isCurrent ? (dow === 0 ? 7 : dow) : 7;
  const now = weekNumbers(input, week);
  const before = weekNumbers(input, addDaysLocal(week, -7), daysIn);
  const vs = daysIn < 7 ? 'vs this point last week' : 'vs last week';
  const canGoBack = addDaysLocal(week, -7) >= activity.since;
  const weekPRs = (lifetime?.recentPRs ?? []).filter(p => p.date >= week && p.date <= addDaysLocal(week, 6));
  const streak = streakFor(activity, lifetime, today);

  const nothing = now.sets === 0 && now.daysTracked === 0;
  const line = now.daysTracked > 0 && target
    ? weeklyRecommendation({
        avgCalories: now.avgCalories ?? 0, avgProtein: now.avgProtein ?? 0,
        calorieTarget: target.calories, proteinTarget: target.protein,
        weightDeltaKg: now.weightChangeKg, daysLogged: now.daysTracked,
      })
    : trainingLine(now);

  return (
    <div className="space-y-5">
      <div>
        <button onClick={() => navigate('/today')} className="text-xs font-semibold text-cobalt-500 mb-2">← Home</button>
        <p className="screen-eyebrow text-cobalt-500">{isCurrent ? 'This week so far' : 'Weekly recap'}</p>
        <h1 className="screen-title">{fmtRange(week)}</h1>
        <div className="flex items-center gap-2 mt-2">
          <button
            onClick={() => setWeek(w => addDaysLocal(w, -7))}
            disabled={!canGoBack}
            className="btn-icon disabled:opacity-30" aria-label="Previous week"
          ><ChevronLeft size={15} /></button>
          <button
            onClick={() => setWeek(w => addDaysLocal(w, 7))}
            disabled={isCurrent}
            className="btn-icon disabled:opacity-30" aria-label="Next week"
          ><ChevronRight size={15} /></button>
          {streak.streak > 0 && (
            <span className="chip-fire ml-auto"><Flame size={10} strokeWidth={2.5} /> {streak.streak}-day streak</span>
          )}
          {streak.freezes > 0 && <span className="chip-muted"><Snowflake size={10} /> {streak.freezes}</span>}
        </div>
      </div>

      {nothing ? (
        <EmptyState icon={Dumbbell} title="Nothing logged this week" hint="Log a set or a meal and it shows up here." />
      ) : (
        <>
          <div className="card-elevated p-4">
            <p className="text-sm leading-relaxed text-slate-900 dark:text-white">{line}</p>
          </div>

          <section>
            <SectionLabel>Training</SectionLabel>
            <div className="grid grid-cols-2 gap-2">
              <Tile vs={vs} icon={Dumbbell} label="Sessions" value={now.sessions} prev={before.sessions} />
              <Tile vs={vs} icon={Dumbbell} label="Volume" value={now.volumeKg} prev={before.volumeKg} unit="kg" />
              <Tile vs={vs} icon={Dumbbell} label="Sets" value={now.sets} prev={before.sets} />
              <Tile vs={vs} icon={Trophy} label="Personal bests" value={now.prs} prev={before.prs} />
            </div>
          </section>

          {(now.daysTracked > 0 || now.weightChangeKg != null) && (
            <section>
              <SectionLabel>Body</SectionLabel>
              <div className="grid grid-cols-2 gap-2">
                {now.avgCalories != null && (
                  <Tile vs={vs} icon={Flame} label="Avg calories" value={now.avgCalories} prev={before.avgCalories ?? 0} unit="kcal" neutral />
                )}
                {now.avgProtein != null && (
                  <Tile vs={vs} icon={Beef} label="Avg protein" value={now.avgProtein} prev={before.avgProtein ?? 0} unit="g" />
                )}
                {now.weightChangeKg != null && (
                  <div className="stat-tile">
                    <span className="eyebrow flex items-center gap-1.5"><Scale size={11} /> Weight change</span>
                    <span className="tabular text-xl font-extrabold text-slate-900 dark:text-white">
                      {now.weightChangeKg > 0 ? '+' : ''}{now.weightChangeKg} <span className="text-xs text-slate-500">kg</span>
                    </span>
                  </div>
                )}
              </div>
              {now.daysTracked > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 px-1">
                  Averages over the {now.daysTracked} day{now.daysTracked !== 1 ? 's' : ''} you logged food{isCurrent ? ', not counting today' : ''}.
                </p>
              )}
            </section>
          )}

          {weekPRs.length > 0 && (
            <section>
              <SectionLabel>Personal bests</SectionLabel>
              <div className="card p-4 space-y-2">
                {weekPRs.map(p => (
                  <div key={p.date + p.message} className="flex items-start gap-2.5">
                    <Trophy size={14} className="text-fire-500 shrink-0 mt-0.5" />
                    <span className="text-sm text-slate-900 dark:text-white">{p.message}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function trainingLine(w: WeekNumbers): string {
  const parts: string[] = [];
  if (w.sessions) parts.push(`${w.sessions} lifting session${w.sessions !== 1 ? 's' : ''}`);
  if (!parts.length) return 'A quiet week. Log a session to get it moving.';
  const pr = w.prs ? ` ${w.prs} personal best${w.prs !== 1 ? 's' : ''}.` : '';
  return `${parts.join(' and ')}.${pr}`;
}

function Tile({
  icon: Icon, label, value, prev, unit, neutral, vs,
}: {
  icon: typeof Flame; label: string; value: number; prev: number; unit?: string; vs: string;
  /** calories: up isn't better or worse, so no colour */
  neutral?: boolean;
}) {
  const change = pctChange(value, prev);
  const up = change != null && change > 0;
  const tone = neutral || change == null || change === 0
    ? 'text-slate-500 dark:text-slate-400'
    : up ? 'text-success-500' : 'text-slate-500 dark:text-slate-400';
  return (
    <div className="stat-tile">
      <span className="eyebrow flex items-center gap-1.5"><Icon size={11} /> {label}</span>
      <span className="tabular text-xl font-extrabold text-slate-900 dark:text-white">
        {value.toLocaleString()} {unit && <span className="text-xs text-slate-500">{unit}</span>}
      </span>
      {change != null && change !== 0 && (
        <span className={`text-[11px] font-semibold flex items-center gap-0.5 ${tone}`}>
          {up ? <ArrowUp size={10} /> : <ArrowDown size={10} />}{Math.abs(change)}% {vs}
        </span>
      )}
    </div>
  );
}
