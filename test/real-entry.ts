// Bundled only for test/real.mjs, to reach the app's internals from a test page.
export { loadCards } from '../src/core/loader.ts';
export { read } from '../src/scan/reader.ts';
export { lookalikes } from '../src/scan/identify.ts';
export { importAny } from '../src/core/importers.ts';
export { compileQuery, searchCards } from '../src/core/query.ts';
export { nameIndex } from '../src/core/names.ts';
export { analyze, suggest } from '../src/core/suggest.ts';
export { replacements } from '../src/core/replace.ts';
export { imageUrl } from '../src/core/cards.ts';
export { goalRows } from '../src/core/goals.ts';
export { searchIn } from '../src/core/query.ts';
export { dropPart, NEW_RULE, openRule } from '../src/core/rule.ts';
export { suggestCards } from '../src/core/complete.ts';
export { purpose, PURPOSES } from '../src/core/purposes.ts';
export { loadExtra } from '../src/core/extras.ts';
export { ComboDB } from '../src/core/combos.ts';
export { blindSpots, LISTED, powerOf } from '../src/core/power.ts';
export { hoursOld, Prices } from '../src/core/prices.ts';
