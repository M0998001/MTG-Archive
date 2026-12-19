// Bundled only for test/real.mjs, to reach the app's internals from a test page.
export { loadCards } from '../src/core/loader.ts';
export { read } from '../src/scan/reader.ts';
export { lookalikes } from '../src/scan/identify.ts';
export { compileQuery, searchCards } from '../src/core/query.ts';
export { nameIndex } from '../src/core/names.ts';
export { analyze, suggest } from '../src/core/suggest.ts';
export { imageUrl } from '../src/core/cards.ts';
export { goalRows } from '../src/core/goals.ts';
