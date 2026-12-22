import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lastSession, nextTarget, topSet, compareTopSet, sessionPRs, strengthLine, volumeOf,
} from './progression';
import { WorkoutSet } from '../types';

let n = 0;
const s = (weight: number, reps: number): WorkoutSet => ({ id: `s${++n}`, weight, reps, createdAt: n });

describe('lastSession', () => {
  test('newest day before the date, in any input order', () => {
    const days = [
      { date: '2026-06-10', sets: [s(95, 5)] },
      { date: '2026-06-01', sets: [s(90, 5)] },
      { date: '2026-06-15', sets: [s(97.5, 5)] },
    ];
    assert.equal(lastSession(days, '2026-06-15')?.date, '2026-06-10');
    assert.equal(lastSession(days, '2026-06-01'), null);
  });
  test('ignores days with no sets left', () => {
    assert.equal(lastSession([{ date: '2026-06-10', sets: [] }], '2026-06-15'), null);
  });
});

describe('nextTarget', () => {
  test('all planned reps hit → more weight', () => {
    assert.deepEqual(nextTarget([s(95, 5), s(95, 5), s(95, 6)], 5), { weight: 97.5, reps: 5 });
  });
  test('missed a set → same weight again', () => {
    assert.deepEqual(nextTarget([s(95, 5), s(95, 4)], 5), { weight: 95, reps: 5 });
  });
  test('warm-ups do not count as misses', () => {
    assert.deepEqual(nextTarget([s(60, 3), s(95, 5), s(95, 5)], 5), { weight: 97.5, reps: 5 });
  });
  test('no plan: even sets add weight, uneven sets repeat', () => {
    assert.deepEqual(nextTarget([s(95, 5), s(95, 5)]), { weight: 97.5, reps: 5 });
    assert.deepEqual(nextTarget([s(95, 5), s(95, 3)]), { weight: 95, reps: 5 });
  });
  test('one top set: add a rep, then weight at 12', () => {
    assert.deepEqual(nextTarget([s(40, 8)]), { weight: 40, reps: 9 });
    assert.deepEqual(nextTarget([s(40, 12)]), { weight: 42.5, reps: 12 });
  });
  test('light weights move in small steps; bodyweight adds reps', () => {
    assert.deepEqual(nextTarget([s(10, 10), s(10, 10)]), { weight: 11, reps: 10 });
    assert.deepEqual(nextTarget([s(0, 10), s(0, 8)]), { weight: 0, reps: 11 });
  });
  test('nothing to go on', () => assert.equal(nextTarget([]), null));
});

describe('comparison and summary', () => {
  test('top set is heaviest, then most reps', () => {
    assert.equal(topSet([s(90, 8), s(95, 4), s(95, 5)])?.reps, 5);
    assert.equal(topSet([]), null);
  });
  test('compareTopSet wording', () => {
    assert.deepEqual(compareTopSet([s(97.5, 5)], [s(95, 5)]), { text: '+2.5 kg', better: true });
    assert.deepEqual(compareTopSet([s(95, 6)], [s(95, 5)]), { text: '+1 rep', better: true });
    assert.deepEqual(compareTopSet([s(95, 5)], [s(95, 5)]), { text: 'Matched last time', better: false });
    assert.deepEqual(compareTopSet([s(90, 5)], [s(95, 5)]), { text: 'Last time 95 × 5', better: false });
    assert.deepEqual(compareTopSet([s(90, 5)], []), { text: 'First time', better: false });
    assert.equal(compareTopSet([], [s(95, 5)]), null);
  });
  test('volume', () => assert.equal(volumeOf([s(100, 5), s(50, 10)]), 1000));
});

describe('sessionPRs', () => {
  test('marks only the sets that beat what came before', () => {
    const a = s(97.5, 5), b = s(97.5, 5), c = s(100, 5);
    const prs = sessionPRs([s(95, 5)], [a, b, c], 'Bench');
    assert.deepEqual([...prs.keys()], [a.id, c.id]);
  });
  test('first time doing a lift is not a PB on set one', () => {
    assert.equal(sessionPRs([], [s(60, 5)], 'Bench').size, 0);
  });
});

describe('strengthLine', () => {
  test('change across the window', () => {
    const line = strengthLine([
      { date: '2026-01-01', sets: [s(50, 1)] },   // outside
      { date: '2026-05-01', sets: [s(100, 1)] },
      { date: '2026-06-01', sets: [s(80, 1), s(110, 1)] },
    ], '2026-06-10');
    assert.deepEqual(line, { points: [100, 110], current: 110, changeKg: 10, changePct: 10 });
  });
  test('needs two sessions', () => {
    assert.equal(strengthLine([{ date: '2026-06-01', sets: [s(100, 1)] }], '2026-06-10'), null);
  });
});
