import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import {
  unitOptions, multiplier, totalAmount, describePick, defaultPick, convertPick,
  stepPick, parseQty, pieceLabel, legacySpec, legacyPick, resolveLogPortion,
  logAmountText, gramsInLabel, BASE, HUNDRED, SERVINGS,
} from './portion';
import { STARTER_FOODS, starterPortion, libraryFoodForLegacy } from '../data/starterFoods';
import { PortionSpec } from '../types';

const chicken: PortionSpec = {
  baseUnit: 'g', servingAmount: 150, servingLabel: '1 breast (150g)',
  portions: [{ id: 'serving', label: '1 breast', amount: 150 }], defaultUnit: BASE,
};
const milk: PortionSpec = {
  baseUnit: 'ml', servingAmount: 250, servingLabel: 'Glass (250 ml)',
  portions: [{ id: 'glass', label: 'Glass', amount: 250 }], defaultUnit: BASE,
};
const egg: PortionSpec = {
  baseUnit: 'g', servingAmount: 50, servingLabel: '1 medium egg', portionsOnly: true,
  defaultUnit: 'medium',
  portions: [
    { id: 'small', label: 'Small', amount: 42 },
    { id: 'medium', label: 'Medium', amount: 50 },
    { id: 'large', label: 'Large', amount: 60 },
  ],
};
const byId = (id: string) => STARTER_FOODS.find(f => f.id === id)!;

describe('unitOptions', () => {
  test('solids: g, 100 g, then named portions', () => {
    assert.deepEqual(unitOptions(chicken).map(o => o.label), ['g', '100 g', '1 breast']);
  });
  test('liquids: ml and 100 ml', () => {
    assert.deepEqual(unitOptions(milk).map(o => o.label), ['ml', '100 ml', 'Glass']);
  });
  test('eggs: sizes only, counted in whole units', () => {
    const opts = unitOptions(egg);
    assert.deepEqual(opts.map(o => o.label), ['Small', 'Medium', 'Large']);
    assert.ok(opts.every(o => o.step === 1 && o.min === 1));
  });
  test('no known weight: a single servings multiplier', () => {
    assert.deepEqual(unitOptions(undefined).map(o => o.id), [SERVINGS]);
    assert.deepEqual(unitOptions({ baseUnit: 'g', servingAmount: 0 }).map(o => o.id), [SERVINGS]);
  });
});

describe('multiplier / totalAmount', () => {
  test('grams', () => {
    assert.equal(multiplier(chicken, { unit: BASE, qty: 300 }), 2);
    assert.equal(totalAmount(chicken, { unit: BASE, qty: 173 }), 173);
  });
  test('100 g units', () => {
    assert.equal(multiplier(chicken, { unit: HUNDRED, qty: 1.5 }), 1);
    assert.equal(totalAmount(chicken, { unit: HUNDRED, qty: 1.73 }), 173);
  });
  test('named portion', () => {
    assert.equal(multiplier(chicken, { unit: 'serving', qty: 2 }), 2);
  });
  test('ml', () => {
    assert.equal(multiplier(milk, { unit: BASE, qty: 125 }), 0.5);
    assert.equal(multiplier(milk, { unit: HUNDRED, qty: 5 }), 2);
  });
  test('egg sizes scale from the medium serving', () => {
    assert.equal(multiplier(egg, { unit: 'medium', qty: 2 }), 2);
    assert.equal(multiplier(egg, { unit: 'large', qty: 1 }), 60 / 50);
    assert.equal(multiplier(egg, { unit: 'small', qty: 3 }), (3 * 42) / 50);
  });
  test('no spec: qty is the multiplier, no total', () => {
    assert.equal(multiplier(undefined, { unit: SERVINGS, qty: 1.5 }), 1.5);
    assert.equal(totalAmount(undefined, { unit: SERVINGS, qty: 1.5 }), null);
  });
  test('unknown unit id falls back to the first option rather than throwing', () => {
    assert.equal(multiplier(chicken, { unit: 'nonsense', qty: 150 }), 1);
  });
});

describe('describePick', () => {
  test('weight and volume collapse to a total', () => {
    assert.equal(describePick(chicken, { unit: BASE, qty: 173 }), '173 g');
    assert.equal(describePick(chicken, { unit: HUNDRED, qty: 1.5 }), '150 g');
    assert.equal(describePick(milk, { unit: BASE, qty: 330 }), '330 ml');
  });
  test('named portions and counts', () => {
    assert.equal(describePick(chicken, { unit: 'serving', qty: 1 }), '1 breast');
    assert.equal(describePick(egg, { unit: 'medium', qty: 2 }), '2 × Medium');
  });
  test('no float noise', () => {
    assert.equal(describePick(chicken, { unit: HUNDRED, qty: 1.73 }), '173 g');
  });
  test('no spec uses the serving label', () => {
    assert.equal(describePick(undefined, { unit: SERVINGS, qty: 1 }, '1 pot'), '1 pot');
    assert.equal(describePick(undefined, { unit: SERVINGS, qty: 2 }, '1 pot'), '2 × 1 pot');
    assert.equal(describePick(undefined, { unit: SERVINGS, qty: 2 }), '2 servings');
    assert.equal(describePick(undefined, { unit: SERVINGS, qty: 1 }), '');
  });
});

describe('defaultPick', () => {
  test('weighed foods start at one serving in base units', () => {
    assert.deepEqual(defaultPick(chicken), { unit: BASE, qty: 150 });
    assert.deepEqual(defaultPick(milk), { unit: BASE, qty: 250 });
  });
  test('preferred named portion starts at 1', () => {
    assert.deepEqual(defaultPick({ ...chicken, defaultUnit: 'serving' }), { unit: 'serving', qty: 1 });
    assert.deepEqual(defaultPick(egg), { unit: 'medium', qty: 1 });
  });
  test('hundred default is expressed in hundreds', () => {
    assert.deepEqual(defaultPick({ ...chicken, defaultUnit: HUNDRED }), { unit: HUNDRED, qty: 1.5 });
  });
  test('no spec', () => {
    assert.deepEqual(defaultPick(undefined), { unit: SERVINGS, qty: 1 });
  });
  test('default always yields exactly one serving', () => {
    for (const spec of [chicken, milk, egg]) {
      assert.equal(multiplier(spec, defaultPick(spec)), 1);
    }
  });
});

describe('convertPick keeps the amount eaten', () => {
  test('g → 100 g → portion → g', () => {
    const a = convertPick(chicken, { unit: BASE, qty: 150 }, HUNDRED);
    assert.deepEqual(a, { unit: HUNDRED, qty: 1.5 });
    const b = convertPick(chicken, a, 'serving');
    assert.deepEqual(b, { unit: 'serving', qty: 1 });
    assert.deepEqual(convertPick(chicken, b, BASE), { unit: BASE, qty: 150 });
  });
  test('round trip preserves the multiplier', () => {
    const start = { unit: BASE, qty: 173 };
    const via = convertPick(chicken, convertPick(chicken, start, HUNDRED), BASE);
    assert.equal(multiplier(chicken, via), multiplier(chicken, start));
  });
  test('egg sizes keep the count', () => {
    assert.deepEqual(convertPick(egg, { unit: 'medium', qty: 2 }, 'large'), { unit: 'large', qty: 2 });
  });
  test('unknown target is a no-op', () => {
    const p = { unit: BASE, qty: 150 };
    assert.deepEqual(convertPick(chicken, p, 'nope'), p);
  });
});

describe('stepPick — + adds one of the chosen unit', () => {
  test('g unit steps 1 g', () => {
    assert.deepEqual(stepPick(chicken, { unit: BASE, qty: 173 }, 1), { unit: BASE, qty: 174 });
    assert.deepEqual(stepPick(chicken, { unit: BASE, qty: 173 }, -1), { unit: BASE, qty: 172 });
  });
  test('100 g unit steps a full 100 g', () => {
    assert.deepEqual(stepPick(chicken, { unit: HUNDRED, qty: 1 }, 1), { unit: HUNDRED, qty: 2 });
    assert.deepEqual(stepPick(chicken, { unit: HUNDRED, qty: 2.5 }, -1), { unit: HUNDRED, qty: 2 });
    // snaps a typed fraction to the next whole hundred
    assert.deepEqual(stepPick(chicken, { unit: HUNDRED, qty: 1.73 }, 1), { unit: HUNDRED, qty: 2 });
    assert.equal(multiplier(chicken, stepPick(chicken, { unit: HUNDRED, qty: 1 }, 1)) * 150, 200);
  });
  test('ml and 100 ml behave the same way', () => {
    assert.deepEqual(stepPick(milk, { unit: HUNDRED, qty: 2 }, 1), { unit: HUNDRED, qty: 3 });
    assert.deepEqual(stepPick(milk, { unit: BASE, qty: 250 }, 1), { unit: BASE, qty: 251 });
  });
  test('stepping down never collapses to zero or a token amount', () => {
    assert.deepEqual(stepPick(chicken, { unit: HUNDRED, qty: 1 }, -1), { unit: HUNDRED, qty: 1 });
    assert.deepEqual(stepPick(chicken, { unit: HUNDRED, qty: 0.5 }, -1), { unit: HUNDRED, qty: 0.5 });
    assert.deepEqual(stepPick(chicken, { unit: BASE, qty: 1 }, -1), { unit: BASE, qty: 1 });
    assert.deepEqual(stepPick(egg, { unit: 'medium', qty: 1 }, -1), { unit: 'medium', qty: 1 });
  });
  test('eggs count in whole eggs', () => {
    assert.deepEqual(stepPick(egg, { unit: 'medium', qty: 2 }, 1), { unit: 'medium', qty: 3 });
    assert.deepEqual(stepPick(egg, { unit: 'large', qty: 3 }, -1), { unit: 'large', qty: 2 });
  });
});

describe('gramsInLabel', () => {
  test('reads the stated weight', () => {
    assert.equal(gramsInLabel('1 breast (150g)'), 150);
    assert.equal(gramsInLabel('250ml (258g)'), 258);
    assert.equal(gramsInLabel('1 tbsp (13.5g)'), 13.5);
    assert.equal(gramsInLabel('100g'), 100);
    assert.equal(gramsInLabel('75g dry'), 75);
    assert.equal(gramsInLabel('1 pot'), undefined);
    assert.equal(gramsInLabel(undefined), undefined);
  });
});

describe('libraryFoodForLegacy — old recents adopt current units', () => {
  test('an old "1 large (50g)" egg recent becomes sized eggs', () => {
    const f = libraryFoodForLegacy('Egg, whole', 50, '1 large (50g)');
    assert.ok(f);
    assert.deepEqual(unitOptions(starterPortion(f!)).map(o => o.label), ['Small', 'Medium', 'Large']);
  });
  test('an old milk recent in grams becomes ml', () => {
    const f = libraryFoodForLegacy('Milk, semi-skimmed', undefined, '250ml (258g)');
    assert.equal(starterPortion(f!).baseUnit, 'ml');
  });
  test('no match when the serving weight differs (values would not line up)', () => {
    assert.equal(libraryFoodForLegacy('Egg, whole', 60, undefined), undefined);
    assert.equal(libraryFoodForLegacy('Mystery food', 50, undefined), undefined);
    assert.equal(libraryFoodForLegacy('Egg, whole', undefined, '1 pot'), undefined);
  });
});

describe('parseQty', () => {
  test('accepts dot and comma decimals', () => {
    assert.equal(parseQty('173'), 173);
    assert.equal(parseQty('1.5'), 1.5);
    assert.equal(parseQty('1,5'), 1.5);
  });
  test('rejects empty, zero, negative, junk', () => {
    for (const bad of ['', '0', '-3', 'abc', '  ']) assert.ok(Number.isNaN(parseQty(bad)), bad);
  });
});

describe('legacy data', () => {
  test('pieceLabel', () => {
    assert.equal(pieceLabel('1 breast (150g)'), '1 breast');
    assert.equal(pieceLabel('1/2 tin (210g)'), '1/2 tin');
    assert.equal(pieceLabel('1 tbsp (13.5g)'), '1 tbsp');
    assert.equal(pieceLabel('100g'), null);
    assert.equal(pieceLabel('75g dry'), null);
    assert.equal(pieceLabel('250ml (258g)'), null);
    assert.equal(pieceLabel(undefined), null);
  });
  test('legacySpec / legacyPick for a weighed log', () => {
    const spec = legacySpec(150, '173g');
    assert.equal(spec?.servingAmount, 150);
    assert.deepEqual(legacyPick(spec, 173 / 150, 173), { unit: BASE, qty: 173 });
  });
  test('legacy serving log keeps its portion', () => {
    const spec = legacySpec(150, '1 breast (150g)');
    assert.deepEqual(legacyPick(spec, 2), { unit: 'serving', qty: 2 });
  });
  test('legacy log with no weight stays a multiplier', () => {
    assert.equal(legacySpec(undefined, '1 pot'), undefined);
    assert.deepEqual(legacyPick(undefined, 1.5), { unit: SERVINGS, qty: 1.5 });
  });
  test('resolveLogPortion prefers stored portion + pick', () => {
    const r = resolveLogPortion({ portion: milk, pick: { unit: BASE, qty: 330 }, quantity: 1.32 });
    assert.equal(r.spec, milk);
    assert.deepEqual(r.pick, { unit: BASE, qty: 330 });
  });
});

describe('logAmountText — the list row', () => {
  test('never shows a raw float multiplier', () => {
    // The bug this replaces rendered "1.1533333333333333× Chicken breast".
    const legacyWeighed = { servingGrams: 150, grams: 173, servingSize: '173g', quantity: 173 / 150 };
    assert.equal(logAmountText(legacyWeighed), '173 g');
  });
  test('new logs describe the pick', () => {
    assert.equal(logAmountText({ portion: egg, pick: { unit: 'large', qty: 2 }, quantity: 2.4 }), '2 × Large');
  });
  test('quick-adds show nothing extra', () => {
    assert.equal(logAmountText({ quantity: 1 }), '');
  });
});

describe('starterPortion — library units', () => {
  test('milk is measured in ml', () => {
    const spec = starterPortion(byId('cofid-12-313-27'));
    assert.equal(spec.baseUnit, 'ml');
    assert.equal(spec.servingAmount, 250);
  });
  test('eggs offer small / medium / large only, default medium', () => {
    for (const id of ['cofid-12-937-23', 'cofid-12-938-24']) {
      const spec = starterPortion(byId(id));
      assert.equal(spec.portionsOnly, true);
      assert.deepEqual(unitOptions(spec).map(o => o.label), ['Small', 'Medium', 'Large']);
      assert.deepEqual(defaultPick(spec), { unit: 'medium', qty: 1 });
      // the stored nutrition is for a medium egg
      assert.equal(spec.portions!.find(p => p.id === 'medium')!.amount, byId(id).servingGrams);
    }
  });
  test('egg sizes are ordered and plausible', () => {
    const p = starterPortion(byId('cofid-12-937-23')).portions!;
    assert.ok(p[0].amount < p[1].amount && p[1].amount < p[2].amount);
  });
  test('olive oil in ml, defaulting to a tablespoon', () => {
    const spec = starterPortion(byId('cofid-17-038-106'));
    assert.equal(spec.baseUnit, 'ml');
    assert.deepEqual(defaultPick(spec), { unit: 'tbsp', qty: 1 });
  });
  test('meat is weighed by default, but keeps its portion', () => {
    const spec = starterPortion(STARTER_FOODS.find(f => f.name === 'Chicken breast, raw')!);
    assert.equal(spec.baseUnit, 'g');
    assert.deepEqual(defaultPick(spec), { unit: BASE, qty: 150 });
    assert.ok(unitOptions(spec).some(o => o.label === '1 breast'));
  });
  test('rashers and slices open on their portion, not grams', () => {
    for (const name of ['Bacon, streaky, grilled', 'Ham, sliced']) {
      const spec = starterPortion(STARTER_FOODS.find(f => f.name === name)!);
      assert.deepEqual(defaultPick(spec), { unit: 'serving', qty: 1 }, name);
    }
  });
  test('counted foods default to their portion', () => {
    const spec = starterPortion(STARTER_FOODS.find(f => f.name === 'White bread')!);
    assert.deepEqual(defaultPick(spec), { unit: 'serving', qty: 1 });
  });
  test('plain-weight servings have no redundant portion', () => {
    const spec = starterPortion(STARTER_FOODS.find(f => f.name === 'Broccoli')!);
    assert.deepEqual(unitOptions(spec).map(o => o.label), ['g', '100 g']);
  });
  test('every library food yields a valid spec whose default is exactly one serving', () => {
    for (const f of STARTER_FOODS) {
      const spec = starterPortion(f);
      assert.ok(spec.servingAmount > 0, f.name);
      assert.ok(Math.abs(multiplier(spec, defaultPick(spec)) - 1) < 1e-9, f.name);
    }
  });
});
