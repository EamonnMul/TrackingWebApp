/**
 * Starter food library — sourced from UK CoFID 2021
 * (McCance & Widdowson's Composition of Foods Integrated Dataset, Public Health England).
 * https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid
 *
 * CONVENTIONS — read before editing:
 *  • `carbs` is AVAILABLE carbohydrate (monosaccharide equivalents). Fibre is NOT
 *    inside it; it has its own field. This is the UK convention, not the US
 *    "total carbohydrate" one.
 *  • `fibre` is AOAC fibre. `null` means CoFID did not measure it for that food —
 *    deliberately null rather than 0, so we never claim a food is fibre-free when
 *    we simply don't know.
 *  • `calories` is CoFID's PUBLISHED energy value, scaled to the serving. CoFID
 *    computes energy as 4·protein + 3.75·carb + 9·fat with NO fibre credit
 *    (verified across 1425 rows, median deviation 0.14%). A UK product LABEL uses
 *    a different formula — 4·protein + 4·carb + 9·fat + 2·fibre — so a scanned
 *    barcode may read slightly higher than the library entry for fibrous foods.
 *    We cite CoFID's figure rather than deriving our own, to keep provenance intact.
 *  • Values are per the stated serving, already scaled from per-100g.
 *  • Meat/fish are RAW weight unless the name says otherwise (matches how you weigh
 *    them from the packet). Rice/oats/pasta are DRY weight. Bone-in foods use the
 *    EDIBLE portion, never "weighed with bone".
 *
 * These are typical composition values, not a specific product. For branded goods
 * the packet label is more accurate — scan it, correct the entry, and your saved
 * version takes priority.
 *
 * Generated file. To regenerate, see the CoFID extraction script in the scratchpad.
 */

import { PortionSpec, NamedPortion } from '../types';
import { pieceLabel, gramsInLabel, BASE } from '../utils/portion';

export interface StarterFood {
  id: string;
  name: string;
  category: StarterCategory;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  /** null = not measured in the source dataset */
  fibre: number | null;
  /** CoFID food code, e.g. "18-339" — provenance for every number above */
  cofidCode: string;
  /** exact CoFID food name */
  cofidName: string;
  /** prep / edible-portion state */
  note: string;
}

export type StarterCategory =
  | 'protein' | 'carb' | 'dairy' | 'veg' | 'fruit' | 'legume' | 'fat';

export const STARTER_CATEGORY_LABELS: Record<StarterCategory, string> = {
  protein: 'Meat, fish & eggs',
  carb: 'Carbs & grains',
  dairy: 'Dairy',
  veg: 'Vegetables',
  fruit: 'Fruit',
  legume: 'Beans & pulses',
  fat: 'Fats & extras',
};

export const STARTER_FOODS: StarterFood[] = [
  // ── protein ───────────────────────────────────────────────────
  { id: "cofid-18-290-1", name: "Chicken breast, raw", category: "protein",
    servingLabel: "1 breast (150g)", servingGrams: 150,
    calories: 159, protein: 36, carbs: 0, fat: 1.7, fibre: 0,
    cofidCode: "18-290", cofidName: "Chicken, light meat, raw",
    note: "meat only, no skin, edible portion (not weighed with bone); CoFID 'light meat' = breast meat, 31 samples fresh and frozen" },
  { id: "cofid-18-323-2", name: "Chicken breast, grilled", category: "protein",
    servingLabel: "120g cooked", servingGrams: 120,
    calories: 178, protein: 38.4, carbs: 0, fat: 2.6, fibre: 0,
    cofidCode: "18-323", cofidName: "Chicken, breast, grilled without skin, meat only",
    note: "meat only, grilled without skin, edible portion (not weighed with bone)" },
  { id: "cofid-18-289-3", name: "Chicken thigh, raw", category: "protein",
    servingLabel: "100g", servingGrams: 100,
    calories: 109, protein: 20.9, carbs: 0, fat: 2.8, fibre: 0,
    cofidCode: "18-289", cofidName: "Chicken, dark meat, raw",
    note: "meat only, no skin, edible portion (not weighed with bone); CoFID 'dark meat' = thigh/drumstick meat, 31 samples fresh and frozen" },
  { id: "cofid-18-339-4", name: "Chicken wings, roasted", category: "protein",
    servingLabel: "100g meat + skin", servingGrams: 100,
    calories: 226, protein: 24.8, carbs: 0, fat: 14.1, fibre: null,
    cofidCode: "18-339", cofidName: "Chicken, wing quarter, roasted, meat and skin",
    note: "meat and skin, edible portion (NOT weighed with bone), roasted, 20 samples; fibre is N (not measured) in CoFID, reported as -1" },
  { id: "cofid-18-349-5", name: "Turkey breast mince, raw", category: "protein",
    servingLabel: "125g", servingGrams: 125,
    calories: 131, protein: 30.5, carbs: 0, fat: 1, fibre: 0,
    cofidCode: "18-349", cofidName: "Turkey, light meat, raw",
    note: "meat only, no skin, edible portion; CoFID 'light meat' = breast meat, 20 samples. Mincing does not change composition, so this is the correct raw brea" },
  { id: "cofid-18-348-6", name: "Turkey thigh mince, raw", category: "protein",
    servingLabel: "125g", servingGrams: 125,
    calories: 130, protein: 25.5, carbs: 0, fat: 3.1, fibre: 0,
    cofidCode: "18-348", cofidName: "Turkey, dark meat, raw",
    note: "meat only, no skin, edible portion; CoFID 'dark meat' = thigh/leg meat, 20 samples" },
  { id: "cofid-18-508-7", name: "Beef mince, extra lean, raw", category: "protein",
    servingLabel: "125g", servingGrams: 125,
    calories: 162, protein: 27.4, carbs: 0, fat: 5.3, fibre: null,
    cofidCode: "18-508", cofidName: "Beef, mince, raw, extra lean",
    note: "raw, edible portion, no bone; extra lean, 10 samples; fibre is N (not measured) in CoFID, reported as -1" },
  { id: "cofid-18-469-9", name: "Beef mince, standard, raw", category: "protein",
    servingLabel: "125g", servingGrams: 125,
    calories: 281, protein: 24.6, carbs: 0, fat: 20.3, fibre: 0,
    cofidCode: "18-469", cofidName: "Beef, mince, raw",
    note: "raw, edible portion, no bone; CoFID's unqualified/standard raw mince, 10 samples" },
  { id: "cofid-18-029-10", name: "Ribeye steak, raw", category: "protein",
    servingLabel: "1 steak (200g)", servingGrams: 200,
    calories: 506, protein: 37.6, carbs: 0, fat: 39.6, fibre: null,
    cofidCode: "18-029", cofidName: "Beef, fore-rib/rib-roast, raw, lean and fat",
    note: "lean and fat, edible portion (not weighed with bone); CoFID note: calculated from 75% lean and 25% fat; fibre is N (not measured), reported as -1" },
  { id: "cofid-18-064-11", name: "Sirloin steak, raw, lean", category: "protein",
    servingLabel: "1 steak (200g)", servingGrams: 200,
    calories: 270, protein: 47, carbs: 0, fat: 9, fibre: null,
    cofidCode: "18-064", cofidName: "Beef, sirloin steak, raw, lean",
    note: "lean only, visible fat trimmed off, edible portion (not weighed with bone), 10 samples; fibre is N (not measured), reported as -1" },
  { id: "cofid-18-016-12", name: "Fillet steak, raw, lean", category: "protein",
    servingLabel: "1 steak (200g)", servingGrams: 200,
    calories: 280, protein: 42.4, carbs: 0, fat: 12.2, fibre: null,
    cofidCode: "18-016", cofidName: "Beef, fillet steak, raw, lean",
    note: "lean only, raw, edible portion (boneless cut, not weighed with bone)" },
  { id: "cofid-18-043-13", name: "Rump steak, raw, lean", category: "protein",
    servingLabel: "1 steak (200g)", servingGrams: 200,
    calories: 250, protein: 44, carbs: 0, fat: 8.2, fibre: null,
    cofidCode: "18-043", cofidName: "Beef, rump steak, raw, lean",
    note: "lean only, raw, edible portion (boneless cut, not weighed with bone)" },
  { id: "cofid-18-521-14", name: "Pork loin steak, raw, lean", category: "protein",
    servingLabel: "1 steak (150g)", servingGrams: 150,
    calories: 165, protein: 34.8, carbs: 0, fat: 2.9, fibre: 0,
    cofidCode: "18-521", cofidName: "Pork, loin steaks, raw, lean",
    note: "lean only, raw, edible portion (boneless loin steak, not weighed with bone)" },
  { id: "cofid-18-510-15", name: "Pork fillet medallions, raw", category: "protein",
    servingLabel: "150g", servingGrams: 150,
    calories: 144, protein: 34.2, carbs: 0, fat: 0.8, fibre: 0,
    cofidCode: "18-510", cofidName: "Pork, fillet medallions, raw, lean",
    note: "lean only, raw, edible portion (boneless fillet/tenderloin, not weighed with bone)" },
  { id: "cofid-19-646-16", name: "Bacon, back, trimmed, raw", category: "protein",
    servingLabel: "2 rashers (50g)", servingGrams: 50,
    calories: 68, protein: 9.4, carbs: 0, fat: 3.4, fibre: 0,
    cofidCode: "19-646", cofidName: "Bacon rashers, back, fat trimmed, raw",
    note: "back bacon with the fat rind removed (this is what retail 'medallions' are), raw, edible portion" },
  { id: "cofid-19-018-17", name: "Bacon, streaky, grilled", category: "protein",
    servingLabel: "2 rashers (20g)", servingGrams: 20,
    calories: 67, protein: 4.8, carbs: 0, fat: 5.4, fibre: 0,
    cofidCode: "19-018", cofidName: "Bacon rashers, streaky, grilled",
    note: "grilled rashers, lean and fat as eaten, edible portion (no added cooking fat)" },
  { id: "cofid-19-496-18", name: "Ham, sliced", category: "protein",
    servingLabel: "2 slices (50g)", servingGrams: 50,
    calories: 54, protein: 9.2, carbs: 0.5, fat: 1.7, fibre: 0.1,
    cofidCode: "19-496", cofidName: "Ham",
    note: "ready-to-eat sliced ham, edible portion; CoFID sample is 10 samples/9 brands of loose and prepacked ham (incl. honey roast and smoked) with 10-15% add" },
  { id: "cofid-18-475-19", name: "Lamb, lean, raw", category: "protein",
    servingLabel: "150g", servingGrams: 150,
    calories: 230, protein: 30.3, carbs: 0, fat: 12, fibre: 0,
    cofidCode: "18-475", cofidName: "Lamb, lean only, raw, average",
    note: "lean only (all separable fat removed), raw, edible portion; average of 8 different cuts" },
  { id: "cofid-18-390-20", name: "Venison, raw", category: "protein",
    servingLabel: "150g", servingGrams: 150,
    calories: 154, protein: 33.3, carbs: 0, fat: 2.4, fibre: null,
    cofidCode: "18-390", cofidName: "Venison, meat only, raw",
    note: "meat only, raw, edible portion" },
  { id: "cofid-12-937-23", name: "Egg, whole", category: "protein",
    servingLabel: "1 medium (50g)", servingGrams: 50,
    calories: 66, protein: 6.3, carbs: 0, fat: 4.5, fibre: 0,
    cofidCode: "12-937", cofidName: "Eggs, chicken, whole, raw",
    note: "whole egg, edible portion (not weighed with shell); CoFID egg rows have no 'weighed with shell' variant" },
  { id: "cofid-12-938-24", name: "Egg white", category: "protein",
    servingLabel: "1 medium (33g)", servingGrams: 33,
    calories: 14, protein: 3.6, carbs: 0, fat: 0, fibre: 0,
    cofidCode: "12-938", cofidName: "Eggs, chicken, white, raw",
    note: "egg white only, edible portion (not weighed with shell)" },
  { id: "cofid-12-938-25", name: "Liquid egg white", category: "protein",
    servingLabel: "100ml (103g)", servingGrams: 103,
    calories: 44, protein: 11.1, carbs: 0, fat: 0, fibre: 0,
    cofidCode: "12-938", cofidName: "Eggs, chicken, white, raw",
    note: "egg white only, edible portion; pasteurisation does not materially change macros" },
  { id: "cofid-16-356-43", name: "Salmon fillet, raw", category: "protein",
    servingLabel: "1 fillet (130g)", servingGrams: 130,
    calories: 282, protein: 26.5, carbs: 0, fat: 19.5, fibre: 0.3,
    cofidCode: "16-356", cofidName: "Salmon, farmed, flesh only, raw",
    note: "flesh only, edible portion (not weighed with bone or skin)" },
  { id: "cofid-16-412-44", name: "Smoked salmon", category: "protein",
    servingLabel: "100g", servingGrams: 100,
    calories: 184, protein: 22.8, carbs: 0.5, fat: 10.1, fibre: 0,
    cofidCode: "16-412", cofidName: "Salmon, smoked (cold-smoked)",
    note: "flesh only, edible portion (no bone or skin)" },
  { id: "cofid-16-416-45", name: "Tuna, canned in brine, drained", category: "protein",
    servingLabel: "100g", servingGrams: 100,
    calories: 109, protein: 24.9, carbs: 0, fat: 1, fibre: 0,
    cofidCode: "16-416", cofidName: "Tuna, canned in brine, drained",
    note: "drained solids, edible portion" },
  { id: "cofid-16-399-46", name: "Tuna steak, raw", category: "protein",
    servingLabel: "150g", servingGrams: 150,
    calories: 160, protein: 37.8, carbs: 0, fat: 1.1, fibre: 0,
    cofidCode: "16-399", cofidName: "Tuna, flesh only, raw",
    note: "flesh only, edible portion (no bone or skin)" },
  { id: "cofid-16-372-47", name: "Cod fillet, raw", category: "protein",
    servingLabel: "1 fillet (150g)", servingGrams: 150,
    calories: 112, protein: 26.3, carbs: 0, fat: 0.9, fibre: 0,
    cofidCode: "16-372", cofidName: "Cod, flesh only, raw",
    note: "flesh only, edible portion (no bone or skin)" },
  { id: "cofid-16-385-48", name: "Sea bass fillet, raw", category: "protein",
    servingLabel: "1 fillet (130g)", servingGrams: 130,
    calories: 218, protein: 26, carbs: 0, fat: 12.7, fibre: 0,
    cofidCode: "16-385", cofidName: "Bass, sea, flesh only, raw",
    note: "flesh only, edible portion (explicitly NOT weighed with bones and skin)" },
  { id: "cofid-16-393-49", name: "Mackerel fillet, raw", category: "protein",
    servingLabel: "100g", servingGrams: 100,
    calories: 233, protein: 18, carbs: 0, fat: 17.9, fibre: 0,
    cofidCode: "16-393", cofidName: "Mackerel, flesh only, raw",
    note: "flesh only, edible portion (no bone or skin)" },
  { id: "cofid-16-440-50", name: "Sardines, canned in oil, drained", category: "protein",
    servingLabel: "1 tin (90g)", servingGrams: 90,
    calories: 198, protein: 21, carbs: 0, fat: 12.7, fibre: 0,
    cofidCode: "16-440", cofidName: "Sardines, canned in olive oil, drained",
    note: "drained solids, edible portion (soft bones included as normally eaten)" },
  { id: "cofid-16-384-51", name: "Prawns, cooked", category: "protein",
    servingLabel: "100g", servingGrams: 100,
    calories: 70, protein: 15.4, carbs: 0, fat: 0.9, fibre: 0,
    cofidCode: "16-384", cofidName: "Prawns, standard, purchased cooked",
    note: "shelled, edible portion (explicitly NOT weighed with shells)" },
  // ── carb ──────────────────────────────────────────────────────
  { id: "cofid-11-861-52", name: "White rice, dry", category: "carb",
    servingLabel: "75g dry", servingGrams: 75,
    calories: 266, protein: 5, carbs: 63.8, fat: 0.8, fibre: 0.8,
    cofidCode: "11-861", cofidName: "Rice, white, long grain, raw",
    note: "dry grain as purchased, edible portion" },
  { id: "cofid-11-862-53", name: "White rice, boiled", category: "carb",
    servingLabel: "200g cooked", servingGrams: 200,
    calories: 262, protein: 5.6, carbs: 62.2, fat: 0.8, fibre: 1,
    cofidCode: "11-862", cofidName: "Rice, white, long grain, boiled in unsalted water",
    note: "boiled and drained, edible portion; boiled in UNSALTED water for consistency" },
  { id: "cofid-11-868-55", name: "Brown rice, dry", category: "carb",
    servingLabel: "75g dry", servingGrams: 75,
    calories: 250, protein: 5.8, carbs: 57.8, fat: 1.1, fibre: 2.3,
    cofidCode: "11-868", cofidName: "Rice, brown, wholegrain, raw",
    note: "dry grain as purchased, edible portion" },
  { id: "cofid-11-788-56", name: "Porridge oats", category: "carb",
    servingLabel: "50g dry", servingGrams: 50,
    calories: 190, protein: 5.5, carbs: 35.4, fat: 4.1, fibre: 3.9,
    cofidCode: "11-788", cofidName: "Porridge oats, unfortified",
    note: "dry oats as purchased, edible portion" },
  { id: "cofid-11-021-57", name: "Rice flour / cream of rice", category: "carb",
    servingLabel: "50g dry", servingGrams: 50,
    calories: 183, protein: 3.2, carbs: 40.1, fat: 0.4, fibre: null,
    cofidCode: "11-021", cofidName: "Flour, rice",
    note: "dry milled rice as purchased, edible portion; fibre is N (not measured) in CoFID" },
  { id: "cofid-13-489-58", name: "Potato, raw", category: "carb",
    servingLabel: "200g", servingGrams: 200,
    calories: 164, protein: 3.8, carbs: 39.2, fat: 0.2, fibre: 4,
    cofidCode: "13-489", cofidName: "Potatoes, old, raw, flesh only",
    note: "flesh only, edible portion (peeled, skin excluded)" },
  { id: "cofid-13-463-59", name: "Sweet potato, raw", category: "carb",
    servingLabel: "200g", servingGrams: 200,
    calories: 174, protein: 2.4, carbs: 42.6, fat: 0.6, fibre: null,
    cofidCode: "13-463", cofidName: "Sweet potato, raw, flesh only",
    note: "flesh only, edible portion (peeled, skin not weighed)" },
  { id: "cofid-11-716-60", name: "Pasta, white, dry", category: "carb",
    servingLabel: "75g dry", servingGrams: 75,
    calories: 257, protein: 8.5, carbs: 56.7, fat: 1.2, fibre: null,
    cofidCode: "11-716", cofidName: "Pasta, white, dried, raw",
    note: "dry weight as purchased, edible portion (no waste)" },
  { id: "cofid-11-718-61", name: "Pasta, wholewheat, dry", category: "carb",
    servingLabel: "75g dry", servingGrams: 75,
    calories: 247, protein: 9.5, carbs: 51.2, fat: 1.9, fibre: 8.8,
    cofidCode: "11-718", cofidName: "Pasta, wholewheat, spaghetti, dried, raw",
    note: "dry weight as purchased, edible portion (no waste)" },
  { id: "cofid-11-901-62", name: "Couscous, dry", category: "carb",
    servingLabel: "60g dry", servingGrams: 60,
    calories: 218, protein: 7.2, carbs: 47.5, fat: 1.3, fibre: 2.2,
    cofidCode: "11-901", cofidName: "Couscous, plain, raw",
    note: "dry weight as purchased, edible portion (no waste)" },
  { id: "cofid-14-843-63", name: "Quinoa, dry", category: "carb",
    servingLabel: "60g dry", servingGrams: 60,
    calories: 185, protein: 8.3, carbs: 33.4, fat: 3, fibre: 4.2,
    cofidCode: "14-843", cofidName: "Quinoa, raw",
    note: "dry seed as purchased, edible portion (no waste)" },
  { id: "cofid-11-980-64", name: "White bread", category: "carb",
    servingLabel: "1 slice (36g)", servingGrams: 36,
    calories: 79, protein: 2.8, carbs: 16.6, fat: 0.6, fibre: 0.9,
    cofidCode: "11-980", cofidName: "Bread, white, sliced",
    note: "whole slice as eaten, edible portion (crust included); store the actual slice weight, typically 36-44g" },
  { id: "cofid-11-981-65", name: "Wholemeal bread", category: "carb",
    servingLabel: "1 slice (38g)", servingGrams: 38,
    calories: 82, protein: 3.6, carbs: 16, fat: 1, fibre: 2.7,
    cofidCode: "11-981", cofidName: "Bread, wholemeal, average",
    note: "whole slice as eaten, edible portion (crust included); store the actual slice weight, typically 36-44g" },
  { id: "cofid-11-970-66", name: "Bagel, plain", category: "carb",
    servingLabel: "1 bagel (85g)", servingGrams: 85,
    calories: 232, protein: 8.5, carbs: 49.1, fat: 1.5, fibre: 2.6,
    cofidCode: "11-970", cofidName: "Bagels, plain",
    note: "whole bagel, edible portion (no waste); store the actual bagel weight, typically 70-90g" },
  { id: "cofid-11-925-67", name: "Tortilla wrap", category: "carb",
    servingLabel: "1 large (64g)", servingGrams: 64,
    calories: 182, protein: 5, carbs: 34.5, fat: 3.6, fibre: 2.3,
    cofidCode: "11-925", cofidName: "Tortilla, wheat, soft",
    note: "whole wrap, edible portion (no waste); store the actual wrap weight \u2014 a 'large wrap' ranges roughly 45-70g" },
  { id: "cofid-11-773-69", name: "Wheat biscuits (Weetabix type)", category: "carb",
    servingLabel: "2 biscuits (38g)", servingGrams: 38,
    calories: 126, protein: 4, carbs: 27.6, fat: 0.7, fibre: 3.7,
    cofidCode: "11-773", cofidName: "Breakfast cereal, wheat biscuits, Weetabix type, fortified",
    note: "dry biscuit as purchased, edible portion; store the per-biscuit weight (a standard Weetabix biscuit is about 19-20g)" },
  { id: "cofid-17-692-70", name: "Popcorn, salted, retail", category: "carb",
    servingLabel: "25g", servingGrams: 25,
    calories: 118, protein: 2.3, carbs: 14.8, fat: 5.9, fibre: 2.3,
    cofidCode: "17-692", cofidName: "Popcorn, salted, retail",
    note: "retail ready-salted popcorn (NOT plain air-popped)" },
  // ── dairy ─────────────────────────────────────────────────────
  { id: "cofid-12-596-26", name: "Milk, whole", category: "dairy",
    servingLabel: "250ml (258g)", servingGrams: 258,
    calories: 163, protein: 8.8, carbs: 11.9, fat: 9.3, fibre: 0,
    cofidCode: "12-596", cofidName: "Milk, whole, pasteurised, average",
    note: "liquid, as consumed; per 100g (\u2248100ml, milk density ~1.03 g/ml)" },
  { id: "cofid-12-313-27", name: "Milk, semi-skimmed", category: "dairy",
    servingLabel: "250ml (258g)", servingGrams: 258,
    calories: 119, protein: 9, carbs: 12.1, fat: 4.4, fibre: 0,
    cofidCode: "12-313", cofidName: "Milk, semi-skimmed, pasteurised, average",
    note: "liquid, as consumed; per 100g (\u2248100ml)" },
  { id: "cofid-12-307-28", name: "Milk, skimmed", category: "dairy",
    servingLabel: "250ml (258g)", servingGrams: 258,
    calories: 88, protein: 9, carbs: 12.4, fat: 0.8, fibre: 0,
    cofidCode: "12-307", cofidName: "Milk, skimmed, pasteurised, average",
    note: "liquid, as consumed; per 100g (\u2248100ml). Confirms fat is 0.3g/100ml, i.e. \u22480.75g per 250ml serving \u2014 not zero." },
  { id: "cofid-12-555-31", name: "Greek yogurt, full fat", category: "dairy",
    servingLabel: "170g pot", servingGrams: 170,
    calories: 226, protein: 9.7, carbs: 8.2, fat: 17.3, fibre: 0,
    cofidCode: "12-555", cofidName: "Yogurt, Greek style, plain",
    note: "as sold, ready to eat" },
  { id: "cofid-12-174-33", name: "Quark", category: "dairy",
    servingLabel: "100g", servingGrams: 100,
    calories: 74, protein: 14.6, carbs: 4, fat: 0, fibre: null,
    cofidCode: "12-174", cofidName: "Cheese, Quark",
    note: "as sold, ready to eat; fat-free quark" },
  { id: "cofid-12-539-34", name: "Cottage cheese", category: "dairy",
    servingLabel: "150g", servingGrams: 150,
    calories: 154, protein: 14.1, carbs: 4.7, fat: 9, fibre: 0,
    cofidCode: "12-539", cofidName: "Cheese, cottage, plain",
    note: "as sold, ready to eat; standard (not reduced-fat) plain cottage cheese" },
  { id: "cofid-12-346-36", name: "Cheddar", category: "dairy",
    servingLabel: "30g", servingGrams: 30,
    calories: 125, protein: 7.6, carbs: 0, fat: 10.5, fibre: 0,
    cofidCode: "12-346", cofidName: "Cheese, Cheddar, English",
    note: "as sold, ready to eat; full-fat Cheddar" },
  { id: "cofid-12-360-37", name: "Mozzarella", category: "dairy",
    servingLabel: "30g", servingGrams: 30,
    calories: 77, protein: 5.6, carbs: 0, fat: 6.1, fibre: 0,
    cofidCode: "12-360", cofidName: "Cheese, Mozzarella, fresh",
    note: "fresh ball, drained of brine, ready to eat" },
  { id: "cofid-12-526-38", name: "Parmesan", category: "dairy",
    servingLabel: "20g", servingGrams: 20,
    calories: 83, protein: 7.2, carbs: 0.2, fat: 5.9, fibre: 0,
    cofidCode: "12-526", cofidName: "Cheese, Parmesan, fresh",
    note: "as sold, ready to eat; fresh block (not the dried shaker product)" },
  { id: "cofid-12-496-39", name: "Halloumi", category: "dairy",
    servingLabel: "50g", servingGrams: 50,
    calories: 156, protein: 12, carbs: 0.9, fat: 11.8, fibre: 0,
    cofidCode: "12-496", cofidName: "Cheese, Halloumi",
    note: "as sold, uncooked, drained of brine" },
  // ── veg ───────────────────────────────────────────────────────
  { id: "cofid-13-502-92", name: "Broccoli", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 34, protein: 4.3, carbs: 3.2, fat: 0.6, fibre: 4,
    cofidCode: "13-502", cofidName: "Broccoli, green, raw",
    note: "raw florets/stalk, edible portion; carb is available carbohydrate excluding the 4g AOAC fibre" },
  { id: "cofid-13-521-93", name: "Spinach, baby", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 16, protein: 2.6, carbs: 0.2, fat: 0.6, fibre: 1,
    cofidCode: "13-521", cofidName: "Spinach, baby, raw",
    note: "raw leaf, edible portion; baby-leaf type (the usual UK salad/smoothie form)" },
  { id: "cofid-13-157-94", name: "Asparagus", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 25, protein: 2.9, carbs: 2, fat: 0.6, fibre: null,
    cofidCode: "13-157", cofidName: "Asparagus, raw",
    note: "raw spears, edible portion (tough ends trimmed); fibre is N (not measured) in CoFID" },
  { id: "cofid-13-514-95", name: "Green beans", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 24, protein: 2.1, carbs: 3.1, fat: 0.4, fibre: 3.4,
    cofidCode: "13-514", cofidName: "Beans, green, raw",
    note: "raw pods, edible portion (topped and tailed); available carbohydrate excludes the 3.4g fibre" },
  { id: "cofid-13-536-96", name: "Peas, frozen, boiled", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 70, protein: 5.5, carbs: 11.2, fat: 0.7, fibre: 5.5,
    cofidCode: "13-536", cofidName: "Peas, frozen, boiled in unsalted water",
    note: "boiled and drained, edible portion; available carbohydrate excludes the 5.5g fibre" },
  { id: "cofid-13-529-97", name: "Sweetcorn, canned, drained", category: "veg",
    servingLabel: "80g", servingGrams: 80,
    calories: 62, protein: 2.1, carbs: 11.1, fat: 1.4, fibre: 2.5,
    cofidCode: "13-529", cofidName: "Sweetcorn kernels, canned in water, drained",
    note: "canned in water then drained, edible kernels only (drained weight, not including can liquid)" },
  { id: "cofid-13-524-98", name: "Red pepper", category: "veg",
    servingLabel: "1 medium (160g)", servingGrams: 160,
    calories: 34, protein: 1.3, carbs: 6.9, fat: 0.3, fibre: 3.5,
    cofidCode: "13-524", cofidName: "Pepper, capsicum, red, raw",
    note: "raw flesh, edible portion (stalk, core and seeds removed); available carbohydrate excludes the 2.2g fibre" },
  { id: "cofid-13-499-99", name: "Onion", category: "veg",
    servingLabel: "1 medium (125g)", servingGrams: 125,
    calories: 44, protein: 1.3, carbs: 10, fat: 0.1, fibre: 2.8,
    cofidCode: "13-499", cofidName: "Onions, raw",
    note: "raw bulb, edible portion (skin and root removed, not weighed with skin)" },
  { id: "cofid-13-505-100", name: "Mushrooms, white", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 7, protein: 1, carbs: 0.3, fat: 0.2, fibre: 0.7,
    cofidCode: "13-505", cofidName: "Mushrooms, white, raw",
    note: "raw, edible portion (whole mushroom, trimmed stalk base)" },
  { id: "cofid-13-496-101", name: "Carrots", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 34, protein: 0.5, carbs: 7.7, fat: 0.4, fibre: 3.9,
    cofidCode: "13-496", cofidName: "Carrots, old, raw",
    note: "raw, edible portion (peeled/topped, not weighed with peelings)" },
  { id: "cofid-13-517-102", name: "Tomatoes", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 14, protein: 0.5, carbs: 3, fat: 0.1, fibre: 1,
    cofidCode: "13-517", cofidName: "Tomatoes, standard, raw",
    note: "raw whole tomato, edible portion (flesh, skin and seeds)" },
  { id: "cofid-13-627-103", name: "Courgette", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 16, protein: 1.3, carbs: 2.3, fat: 0.2, fibre: 0.5,
    cofidCode: "13-627", cofidName: "Courgette, raw",
    note: "raw, edible portion (ends trimmed, skin on, not peeled)" },
  { id: "cofid-13-523-104", name: "Cucumber", category: "veg",
    servingLabel: "100g", servingGrams: 100,
    calories: 14, protein: 1, carbs: 1.2, fat: 0.6, fibre: 0.7,
    cofidCode: "13-523", cofidName: "Cucumber, raw, flesh and skin",
    note: "raw, flesh and skin (unpeeled), edible portion" },
  { id: "cofid-14-386-105", name: "Avocado", category: "veg",
    servingLabel: "1/2 (70g)", servingGrams: 70,
    calories: 120, protein: 1.3, carbs: 1.3, fat: 12.2, fibre: 2.2,
    cofidCode: "14-386", cofidName: "Avocado, Hass, flesh only",
    note: "flesh only, edible portion - NOT weighed with skin and stone" },
  // ── fruit ─────────────────────────────────────────────────────
  { id: "cofid-14-318-79", name: "Banana", category: "fruit",
    servingLabel: "1 medium (100g)", servingGrams: 100,
    calories: 81, protein: 1.2, carbs: 20.3, fat: 0.1, fibre: 1.4,
    cofidCode: "14-318", cofidName: "Bananas, flesh only",
    note: "flesh only, edible portion (not weighed with skin)" },
  { id: "cofid-14-319-80", name: "Apple", category: "fruit",
    servingLabel: "1 medium (112g)", servingGrams: 112,
    calories: 57, protein: 0.7, carbs: 13, fat: 0.6, fibre: 1.3,
    cofidCode: "14-319", cofidName: "Apples, eating, raw, flesh and skin",
    note: "flesh and skin, edible portion (not weighed with core)" },
  { id: "cofid-14-327-81", name: "Orange", category: "fruit",
    servingLabel: "1 medium (160g)", servingGrams: 160,
    calories: 58, protein: 1.3, carbs: 13.1, fat: 0.3, fibre: 1.9,
    cofidCode: "14-327", cofidName: "Oranges, flesh only",
    note: "flesh only, edible portion (not weighed with peel and pips)" },
  { id: "cofid-14-325-82", name: "Blueberries", category: "fruit",
    servingLabel: "100g", servingGrams: 100,
    calories: 40, protein: 0.9, carbs: 9.1, fat: 0.2, fibre: 1.5,
    cofidCode: "14-325", cofidName: "Blueberries",
    note: "whole berry, wholly edible - no bone/skin/stone deduction applies" },
  { id: "cofid-14-324-83", name: "Strawberries", category: "fruit",
    servingLabel: "100g", servingGrams: 100,
    calories: 30, protein: 0.6, carbs: 6.1, fat: 0.5, fibre: 3.8,
    cofidCode: "14-324", cofidName: "Strawberries, raw",
    note: "raw, whole berry, wholly edible (hulled) - no inedible-portion deduction" },
  { id: "cofid-14-375-84", name: "Raspberries", category: "fruit",
    servingLabel: "100g", servingGrams: 100,
    calories: 25, protein: 0.8, carbs: 5.1, fat: 0.3, fibre: 3.7,
    cofidCode: "14-375", cofidName: "Raspberries, raw",
    note: "raw, whole berry, wholly edible - no inedible-portion deduction" },
  { id: "cofid-14-350-85", name: "Grapes", category: "fruit",
    servingLabel: "100g", servingGrams: 100,
    calories: 65, protein: 0.7, carbs: 16.1, fat: 0.2, fibre: 1.3,
    cofidCode: "14-350", cofidName: "Grapes, average",
    note: "flesh and skin, edible portion (not weighed with pips)" },
  { id: "cofid-14-376-86", name: "Pineapple", category: "fruit",
    servingLabel: "100g", servingGrams: 100,
    calories: 45, protein: 0.5, carbs: 11.4, fat: 0.1, fibre: 1.2,
    cofidCode: "14-376", cofidName: "Pineapple, flesh only, raw",
    note: "flesh only, edible portion (not weighed with skin and top)" },
  { id: "cofid-14-296-87", name: "Watermelon", category: "fruit",
    servingLabel: "200g", servingGrams: 200,
    calories: 62, protein: 1, carbs: 14.2, fat: 0.6, fibre: null,
    cofidCode: "14-296", cofidName: "Melon, watermelon, flesh only",
    note: "flesh only, edible portion (not weighed whole with rind)" },
  { id: "cofid-14-378-88", name: "Mango", category: "fruit",
    servingLabel: "100g", servingGrams: 100,
    calories: 48, protein: 0.7, carbs: 10.7, fat: 0.6, fibre: 1.1,
    cofidCode: "14-378", cofidName: "Mangoes, ripe, flesh only, raw",
    note: "flesh only, edible portion (not weighed with skin and stone)" },
  { id: "cofid-14-371-89", name: "Kiwi", category: "fruit",
    servingLabel: "1 fruit (75g)", servingGrams: 75,
    calories: 33, protein: 0.6, carbs: 6.5, fat: 0.7, fibre: 2,
    cofidCode: "14-371", cofidName: "Kiwi fruit, flesh only, raw",
    note: "flesh only, edible portion (not weighed with skin)" },
  { id: "cofid-14-394-90", name: "Dates, dried", category: "fruit",
    servingLabel: "2 dates (40g)", servingGrams: 40,
    calories: 94, protein: 1, carbs: 23.5, fat: 0.2, fibre: 3,
    cofidCode: "14-394", cofidName: "Dates, dried, flesh and skin",
    note: "flesh and skin, edible portion, stones removed (not weighed with stones)" },
  { id: "cofid-14-393-91", name: "Raisins", category: "fruit",
    servingLabel: "30g", servingGrams: 30,
    calories: 77, protein: 0.9, carbs: 18.8, fat: 0.3, fibre: 0.8,
    cofidCode: "14-393", cofidName: "Raisins, dried",
    note: "dried fruit, wholly edible - no inedible-portion deduction" },
  // ── legume ────────────────────────────────────────────────────
  { id: "cofid-13-670-72", name: "Chickpeas, canned, drained", category: "legume",
    servingLabel: "120g", servingGrams: 120,
    calories: 155, protein: 10.1, carbs: 22, fat: 3.6, fibre: 8.5,
    cofidCode: "13-670", cofidName: "Beans, chick peas, canned, re-heated, drained",
    note: "canned, re-heated and drained - log drained weight, not the can's total contents" },
  { id: "cofid-13-660-73", name: "Kidney beans, canned, drained", category: "legume",
    servingLabel: "120g", servingGrams: 120,
    calories: 120, protein: 10.3, carbs: 18.1, fat: 1.2, fibre: 8.2,
    cofidCode: "13-660", cofidName: "Beans, red kidney, canned in water, re-heated, drained",
    note: "canned in water, re-heated and drained - log drained weight, not the can's total contents" },
  { id: "cofid-13-661-74", name: "Lentils, boiled", category: "legume",
    servingLabel: "150g", servingGrams: 150,
    calories: 138, protein: 11.7, carbs: 21.8, fat: 1.1, fibre: 11.1,
    cofidCode: "13-661", cofidName: "Lentils, green and brown, whole, dried, boiled in unsalted water",
    note: "boiled in unsalted water, drained, edible portion; log cooked drained weight" },
  { id: "cofid-13-532-75", name: "Baked beans", category: "legume",
    servingLabel: "1/2 tin (210g)", servingGrams: 210,
    calories: 170, protein: 10.5, carbs: 31.5, fat: 1.1, fibre: 10.3,
    cofidCode: "13-532", cofidName: "Baked beans, canned in tomato sauce",
    note: "canned, beans plus sauce as eaten (not drained) - log the full served weight including sauce" },
  { id: "cofid-13-667-76", name: "Edamame, boiled", category: "legume",
    servingLabel: "100g", servingGrams: 100,
    calories: 142, protein: 12.2, carbs: 6.5, fat: 7.6, fibre: 5.9,
    cofidCode: "13-667", cofidName: "Beans, edamame, frozen, boiled in unsalted water",
    note: "beans only, edible portion (shelled - pods are inedible and must not be weighed in)" },
  { id: "cofid-13-570-77", name: "Tofu, firm, steamed", category: "legume",
    servingLabel: "100g", servingGrams: 100,
    calories: 73, protein: 8.1, carbs: 0.7, fat: 4.2, fibre: null,
    cofidCode: "13-570", cofidName: "Tofu, soya bean, steamed",
    note: "plain steamed soya bean curd, edible portion (no waste); drain before weighing" },
  { id: "cofid-13-556-78", name: "Houmous", category: "legume",
    servingLabel: "30g", servingGrams: 30,
    calories: 92, protein: 2, carbs: 3.2, fat: 8, fibre: 1.5,
    cofidCode: "13-556", cofidName: "Houmous",
    note: "ready-to-eat spread, edible portion (no waste); store the gram weight per serving rather than 'a scoop'" },
  // ── fat ───────────────────────────────────────────────────────
  { id: "cofid-17-685-40", name: "Butter, salted", category: "fat",
    servingLabel: "10g", servingGrams: 10,
    calories: 74, protein: 0.1, carbs: 0.1, fat: 8.2, fibre: 0,
    cofidCode: "17-685", cofidName: "Butter, salted",
    note: "as sold" },
  { id: "cofid-17-038-106", name: "Olive oil", category: "fat",
    servingLabel: "1 tbsp (13.5g)", servingGrams: 13.5,
    calories: 121, protein: 0, carbs: 0, fat: 13.5, fibre: 0,
    cofidCode: "17-038", cofidName: "Oil, olive",
    note: "pure oil, no preparation or drainage state applicable" },
  { id: "cofid-17-031-107", name: "Coconut oil", category: "fat",
    servingLabel: "1 tbsp (13.6g)", servingGrams: 13.6,
    calories: 122, protein: 0, carbs: 0, fat: 13.6, fibre: 0,
    cofidCode: "17-031", cofidName: "Oil, coconut",
    note: "pure oil, no preparation or drainage state applicable" },
  { id: "cofid-14-892-108", name: "Peanut butter, smooth", category: "fat",
    servingLabel: "2 tbsp (32g)", servingGrams: 32,
    calories: 194, protein: 7.3, carbs: 4.2, fat: 16.6, fibre: 2.1,
    cofidCode: "14-892", cofidName: "Peanut butter, smooth",
    note: "spread as sold; no bone/drain state applicable" },
  { id: "cofid-14-896-110", name: "Almonds", category: "fat",
    servingLabel: "30g", servingGrams: 30,
    calories: 166, protein: 6.4, carbs: 1.6, fat: 15, fibre: 3.8,
    cofidCode: "14-896", cofidName: "Almonds, whole kernels",
    note: "kernels only, edible portion - NOT weighed with shells; plain/untoasted and unsalted" },
  { id: "cofid-14-879-111", name: "Walnuts", category: "fat",
    servingLabel: "30g", servingGrams: 30,
    calories: 206, protein: 4.4, carbs: 1, fat: 20.6, fibre: null,
    cofidCode: "14-879", cofidName: "Walnuts, kernel only",
    note: "kernel only, edible portion - NOT weighed with shells; fibre is N (not measured) in CoFID" },
  { id: "cofid-14-811-112", name: "Cashews", category: "fat",
    servingLabel: "30g", servingGrams: 30,
    calories: 172, protein: 5.3, carbs: 5.4, fat: 14.5, fibre: null,
    cofidCode: "14-811", cofidName: "Cashew nuts, kernel only, plain",
    note: "kernel only, edible portion; plain - unroasted and unsalted; fibre is N (not measured)" },
  { id: "cofid-17-050-114", name: "Honey", category: "fat",
    servingLabel: "1 tbsp (21g)", servingGrams: 21,
    calories: 60, protein: 0.1, carbs: 16, fat: 0, fibre: 0,
    cofidCode: "17-050", cofidName: "Honey",
    note: "honey as sold, edible portion; no comb included" },
  { id: "cofid-17-654-115", name: "Mayonnaise", category: "fat",
    servingLabel: "1 tbsp (14g)", servingGrams: 14,
    calories: 96, protein: 0.2, carbs: 0.3, fat: 10.5, fibre: 0,
    cofidCode: "17-654", cofidName: "Mayonnaise, standard, retail",
    note: "full-fat retail mayonnaise as sold; no preparation or drainage state applicable" },
];

/** Case-insensitive substring search over the library. */
export function searchStarterFoods(query: string, limit = 25): StarterFood[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits = STARTER_FOODS.filter(f =>
    f.name.toLowerCase().includes(q) || f.cofidName.toLowerCase().includes(q));
  // Prefer names that start with the query, then shorter names.
  hits.sort((a, b) => {
    const as = a.name.toLowerCase().startsWith(q) ? 0 : 1;
    const bs = b.name.toLowerCase().startsWith(q) ? 0 : 1;
    return as - bs || a.name.length - b.name.length;
  });
  return hits.slice(0, limit);
}

// ─── Portion units ───────────────────────────────────────────────────────────
//
// Every entry above stores nutrition for ONE serving of `servingGrams`. These
// specs say what units to offer when logging it. Liquids are measured in ml:
// their serving was weighed as e.g. 258 g for 250 ml, so the per-serving
// nutrition already accounts for density and no runtime conversion is needed.

/**
 * UK egg sizes, edible portion (shell removed). Size bands are by weight in
 * shell — small <53 g, medium 53–63 g, large 63–73 g — and roughly 89% of an
 * egg is edible; the white is about 65% of the edible part. Medium (50 g) is
 * the serving the CoFID-derived numbers above describe.
 */
const EGG_SIZES: NamedPortion[] = [
  { id: 'small', label: 'Small', amount: 42 },
  { id: 'medium', label: 'Medium', amount: 50 },
  { id: 'large', label: 'Large', amount: 60 },
];
const EGG_WHITE_SIZES: NamedPortion[] = [
  { id: 'small', label: 'Small', amount: 27 },
  { id: 'medium', label: 'Medium', amount: 33 },
  { id: 'large', label: 'Large', amount: 39 },
];

const MILK: PortionSpec = {
  baseUnit: 'ml', servingAmount: 250, servingLabel: 'Glass (250 ml)',
  portions: [{ id: 'glass', label: 'Glass', amount: 250 }],
  defaultUnit: BASE,
};

const PORTION_OVERRIDES: Record<string, PortionSpec> = {
  'cofid-12-937-23': {
    baseUnit: 'g', servingAmount: 50, servingLabel: '1 medium egg',
    portions: EGG_SIZES, portionsOnly: true, defaultUnit: 'medium',
  },
  'cofid-12-938-24': {
    baseUnit: 'g', servingAmount: 33, servingLabel: '1 medium egg white',
    portions: EGG_WHITE_SIZES, portionsOnly: true, defaultUnit: 'medium',
  },
  'cofid-12-938-25': {
    baseUnit: 'ml', servingAmount: 100, servingLabel: '100 ml', defaultUnit: BASE,
  },
  'cofid-12-596-26': MILK,
  'cofid-12-313-27': MILK,
  'cofid-12-307-28': MILK,
  // Olive oil is poured, so ml; 1 tbsp = 15 ml ≈ 13.7 g, matching the 13.5 g serving.
  'cofid-17-038-106': {
    baseUnit: 'ml', servingAmount: 15, servingLabel: '1 tbsp (15 ml)',
    portions: [{ id: 'tbsp', label: '1 tbsp', amount: 15 }, { id: 'tsp', label: '1 tsp', amount: 5 }],
    defaultUnit: 'tbsp',
  },
};

/** How to measure a library food when logging it. */
export function starterPortion(f: StarterFood): PortionSpec {
  const override = PORTION_OVERRIDES[f.id];
  if (override) return override;
  const piece = pieceLabel(f.servingLabel);
  return {
    baseUnit: 'g',
    servingAmount: f.servingGrams,
    servingLabel: f.servingLabel,
    portions: piece ? [{ id: 'serving', label: piece, amount: f.servingGrams }] : [],
    // Meat and fish get weighed; bread, fruit, spoonfuls, rashers and tins
    // get counted.
    defaultUnit: piece && (f.category !== 'protein' || /rasher|slice|tin/i.test(piece))
      ? 'serving' : BASE,
  };
}

/**
 * The library food an old, unit-less recent was logged from — same name and
 * same serving weight, so its per-serving values still describe this serving
 * and it can safely adopt the library's current units.
 */
export function libraryFoodForLegacy(
  name: string, servingGrams?: number, servingSize?: string,
): StarterFood | undefined {
  const g = servingGrams ?? gramsInLabel(servingSize);
  if (g == null) return undefined;
  return STARTER_FOODS.find(f => f.name === name && Math.abs(f.servingGrams - g) < 0.01);
}
