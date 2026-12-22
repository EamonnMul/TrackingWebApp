import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import {
  dailyItems, computeStreak, milestonesReached, newMilestones, nextMilestones,
  weekNumbers, pctChange, MAX_FREEZES, weighInDue, closedDates, closedRun, DayHistory,
} from './engagement';
import { estimated1RM, checkPR, prMessage, prEvents } from './records';
import { addDaysLocal } from './habitStreak';
import { WorkoutSet } from '../types';

const T = '2026-06-30';
const back = (n: number) => addDaysLocal(T, -n);
const range = (from: number, to: number) => {
  const s = new Set<string>();
  for (let i = from; i >= to; i--) s.add(back(i));
  return s;
};
const none = new Set<string>();
const set = (weight: number, reps: number): WorkoutSet => ({ id: `${weight}x${reps}`, weight, reps, createdAt: 0 });

describe('personal bests', () => {
  test('e1RM: Epley, 1 rep = the weight, high reps ignored', () => {
    assert.equal(estimated1RM(100, 1), 100);
    assert.ok(Math.abs(estimated1RM(100, 5) - 116.67) < 0.01);
    assert.equal(estimated1RM(60, 20), 0);
    assert.equal(estimated1RM(0, 10), 0);
  });
  test('first ever set is not a PR', () => {
    assert.equal(checkPR([], set(100, 5)), null);
  });
  test('heaviest weight', () => {
    const pr = checkPR([set(100, 5), set(90, 8)], set(105, 2));
    assert.deepEqual(pr?.kinds, ['weight']);
    assert.equal(pr?.previousBestWeight, 100);
  });
  test('e1RM PR at a lighter weight', () => {
    // 100x3 → 110; 95x8 → 120.3
    assert.deepEqual(checkPR([set(100, 3)], set(95, 8))?.kinds, ['e1rm']);
  });
  test('rep PR at the same weight (bodyweight work too)', () => {
    assert.deepEqual(checkPR([set(0, 10), set(0, 12)], set(0, 13))?.kinds, ['reps']);
  });
  test('matching a previous best is not a PR', () => {
    assert.equal(checkPR([set(100, 5)], set(100, 5)), null);
    assert.equal(checkPR([set(100, 5)], set(80, 5)), null);
  });
  test('message is calm and specific', () => {
    const pr = checkPR([set(100, 5)], set(105, 1))!;
    assert.equal(prMessage(set(105, 1), pr, 'Bench'), 'Bench: heaviest ever — 105 kg (was 100 kg).');
  });
});

describe('dailyItems — one ring for the day', () => {
  test('only includes what applies', () => {
    const items = dailyItems({ habitsDone: 0, habitsTotal: 0, protein: null, plannedTotal: 0, plannedDone: 0, weighedIn: null });
    assert.equal(items.length, 0);
  });
  test('full day', () => {
    const items = dailyItems({
      habitsDone: 3, habitsTotal: 5, protein: { eaten: 150, target: 180 },
      plannedTotal: 1, plannedDone: 1, weighedIn: true,
    });
    assert.deepEqual(items.map(i => [i.key, i.done]), [
      ['habits', false], ['protein', false], ['training', true], ['weighin', true],
    ]);
    assert.equal(items[0].detail, '3/5');
    assert.equal(items[1].detail, '150/180 g');
  });
});

describe('computeStreak — forgiving', () => {
  test('consecutive active days, today included', () => {
    assert.equal(computeStreak(range(4, 0), none, T).streak, 5);
  });
  test('today not done yet costs nothing', () => {
    assert.equal(computeStreak(range(4, 1), none, T).streak, 4);
  });
  test('a planned rest day keeps the chain', () => {
    const active = new Set([back(3), back(2), back(0)]);
    assert.equal(computeStreak(active, new Set([back(1)]), T).streak, 4);
  });
  test('a missed day with no freezes resets', () => {
    const active = new Set([back(5), back(4), back(3), back(1), back(0)]);
    assert.equal(computeStreak(active, none, T).streak, 2);
  });
  test('7 kept days earn a freeze that covers one miss', () => {
    const active = range(10, 3);               // 8 days kept, earns 1 freeze
    active.add(back(1)); active.add(back(0));  // back(2) missed
    const s = computeStreak(active, none, T);
    assert.equal(s.streak, 10);                // frozen day doesn't add
    assert.deepEqual(s.frozenDates, [back(2)]);
    assert.equal(s.freezes, 0);
  });
  test('freezes bank up to the cap', () => {
    const s = computeStreak(range(40, 0), none, T);
    assert.equal(s.freezes, MAX_FREEZES);
    assert.equal(s.streak, 41);
  });
  test('two misses with one freeze breaks it', () => {
    const active = range(10, 4);               // 7 kept → 1 freeze
    active.add(back(1));                       // back(3), back(2) missed
    assert.equal(computeStreak(active, none, T).streak, 1);
  });
  test('nothing at all', () => {
    assert.deepEqual(computeStreak(none, none, T), { streak: 0, freezes: 0, frozenDates: [] });
  });
});

describe('long streaks', () => {
  test('are not capped by a lookback window', () => {
    assert.equal(computeStreak(range(399, 0), none, T).streak, 400);
  });
});

describe('weighInDue — follows your own rhythm', () => {
  test('daily weigher is due every day', () => {
    assert.equal(weighInDue([back(4), back(3), back(2), back(1)], T), true);
  });
  test('weekly weigher is not nagged mid-week', () => {
    const weekly = [back(24), back(17), back(10), back(3)];
    assert.equal(weighInDue(weekly, T), false);
    assert.equal(weighInDue(weekly, addDaysLocal(T, 4)), true);
  });
  test('too little history: assume daily', () => {
    assert.equal(weighInDue([], T), true);
    assert.equal(weighInDue([back(1)], T), true);
  });
});

describe('closed days', () => {
  const day = back(1);
  const base: DayHistory = {
    habits: [{ id: 'read', createdAt: 0 }],
    habitsDone: new Set([`read|${day}`]),
    proteinByDate: { [day]: 185 }, proteinTarget: 180,
    plans: [{ date: day, status: 'done' }], weighDates: [],
  };
  test('everything done closes the day', () => {
    assert.deepEqual(closedDates(base, [back(2), day]), [day]);
  });
  test('one thing missing leaves it open', () => {
    assert.deepEqual(closedDates({ ...base, proteinByDate: { [day]: 150 } }, [day]), []);
    assert.deepEqual(closedDates({ ...base, plans: [{ date: day, status: 'planned' }] }, [day]), []);
    assert.deepEqual(closedDates({ ...base, weighDates: [back(3), back(2)] }, [day]), []);
  });
  test('habits only count from when they were created, on their days', () => {
    const later = { id: 'new', createdAt: new Date(2026, 5, 30, 12).getTime() };
    assert.deepEqual(closedDates({ ...base, habits: [...base.habits, later] }, [day]), [day]);
    // back(1) is Monday 29 June; a Tuesday-only habit isn't due
    const tue = { id: 'tue', createdAt: 0, frequency: 'specific_days', specificDays: [2] };
    assert.deepEqual(closedDates({ ...base, habits: [...base.habits, tue] }, [day]), [day]);
  });
  test('a weigh-in alone does not close a day', () => {
    const only: DayHistory = { habits: [], habitsDone: none, proteinByDate: {}, proteinTarget: null, plans: [], weighDates: [day] };
    assert.deepEqual(closedDates(only, [day]), []);
  });
  test('run of closed days, with today still in progress', () => {
    assert.equal(closedRun(range(3, 1), T), 3);
    assert.equal(closedRun(range(3, 0), T), 4);
    assert.equal(closedRun(range(5, 3), T), 0);
  });
});

describe('milestones', () => {
  const stats = { totalSets: 260, heaviestKg: 102.5, daysLogged: 31, streak: 8 };
  test('reached', () => {
    const ids = milestonesReached(stats).map(m => m.id);
    assert.ok(ids.includes('sets-250') && !ids.includes('sets-500'));
    assert.ok(ids.includes('kg-100') && !ids.includes('kg-120'));
    assert.ok(ids.includes('days-30') && ids.includes('streak-7'));
  });
  test('only unseen ones are new', () => {
    const fresh = newMilestones(milestonesReached(stats), new Set(['sets-100', 'sets-250', 'kg-60', 'kg-80']));
    assert.ok(fresh.some(m => m.id === 'kg-100'));
    assert.ok(!fresh.some(m => m.id === 'sets-250'));
  });
  test('next targets', () => {
    const next = nextMilestones(stats).map(m => m.label);
    assert.ok(next.includes('120 kg lift — 18 kg to go'));
    assert.ok(next.includes('500 sets — 240 to go'));
  });
});

describe('weekNumbers', () => {
  const ws = '2026-06-22'; // Monday
  const input = {
    sets: [
      { date: '2026-06-22', weight: 100, reps: 5 }, { date: '2026-06-22', weight: 100, reps: 5 },
      { date: '2026-06-24', weight: 60, reps: 10 }, { date: '2026-06-15', weight: 100, reps: 5 },
    ],
    nutrition: [
      { date: '2026-06-22', calories: 2400, protein: 180 },
      { date: '2026-06-23', calories: 2200, protein: 160 },
      { date: '2026-06-24', calories: 0, protein: 0 }, // nothing logged — excluded
    ],
    weights: [{ date: '2026-06-20', kg: 85 }, { date: '2026-06-27', kg: 84.6 }],
    prs: [{ date: '2026-06-24' }, { date: '2026-06-10' }],
  };
  test('totals for the week only', () => {
    const w = weekNumbers(input, ws);
    assert.equal(w.sessions, 2);
    assert.equal(w.sets, 3);
    assert.equal(w.volumeKg, 1600);
    assert.equal(w.avgCalories, 2300);
    assert.equal(w.avgProtein, 170);
    assert.equal(w.daysTracked, 2);
    assert.equal(w.weightChangeKg, -0.4);
    assert.equal(w.prs, 1);
  });
  test('first few days only, for a fair mid-week comparison', () => {
    const w = weekNumbers(input, ws, 2);
    assert.equal(w.sessions, 1);
    assert.equal(w.sets, 2);
    assert.equal(w.daysTracked, 2);
  });
  test('empty week', () => {
    const w = weekNumbers({ sets: [], nutrition: [], weights: [], prs: [] }, ws);
    assert.equal(w.avgCalories, null);
    assert.equal(w.weightChangeKg, null);
  });
  test('pctChange', () => {
    assert.equal(pctChange(120, 100), 20);
    assert.equal(pctChange(5, 0), null);
  });
});

describe('prEvents — PB history for the recap', () => {
  test('replays a lift chronologically', async () => {
    const days = [
      { date: '2026-06-03', sets: [{ id: 'c', weight: 105, reps: 1, createdAt: 3 }] },
      { date: '2026-06-01', sets: [{ id: 'a', weight: 100, reps: 5, createdAt: 1 }] },
      { date: '2026-06-02', sets: [{ id: 'b', weight: 100, reps: 5, createdAt: 2 }] },
    ];
    const ev = prEvents(days, 'Bench');
    assert.deepEqual(ev.map(e => e.date), ['2026-06-03']);
  });
});
