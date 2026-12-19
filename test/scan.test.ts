import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readName, readPrinting } from '../src/scan/identify.ts';
import { cleanText, fingerprint, liftText, PRINT_H, PRINT_W, similarity } from '../src/scan/image.ts';
import { sampleDB } from './sample.ts';

const db = sampleDB();

test('a clear name is accepted and noise is not', () => {
  assert.equal(readName(db, '~ .\nLightning Bolt @\n— ')?.card.name, 'Lightning Bolt');
  assert.equal(readName(db, 'Lightning Bolt')?.sure, true);
  assert.equal(readName(db, 'wm ee oS |\n~~ a'), null);
  assert.notEqual(readName(db, 'Elvish')?.sure, true, 'half a name shared by several cards is not enough');
});
test('a long name read well beats a short word read perfectly', () => {
  assert.equal(readName(db, "Elvish Visionaty 2\nForest")?.card.name, 'Elvish Visionary');
});
test('the small print picks the printing', () => {
  const bolt = db.byName('Lightning Bolt')!;
  const modern = readPrinting(db, bolt, '129/332 C\n2XM • EN  Christopher Moeller');
  assert.deepEqual([modern.prints.map((p) => p.set.code), modern.certain], [['2xm'], true]);
  assert.equal(readPrinting(db, bolt, '2XM').certain, false, 'a set code alone needs the artwork to agree');
  const locked = readPrinting(db, bolt, '', 'm10');
  assert.deepEqual([locked.prints.map((p) => p.set.code), locked.certain], [['m10'], true], 'the user said which set this is');
  const outside = readPrinting(db, bolt, '', 'isd');
  assert.deepEqual([outside.prints.length, outside.outside], [0, true], 'it was never in that set');
  const smudged = readPrinting(db, bolt, 'C 0I29\nZXM * EN');
  assert.equal(smudged.prints[0].set.code, '2xm');
  const numberOnly = readPrinting(db, bolt, '129/332 C');
  assert.equal(numberOnly.certain, false, 'a number alone could be from any set');
  const nothing = readPrinting(db, bolt, '');
  assert.deepEqual([nothing.prints.length, nothing.certain], [4, false]);
  assert.equal(readPrinting(db, db.byName('Damnation')!, '').certain, true, 'a card printed once needs no small print');
});
test('a card wins over another card that only borrows its name', () => {
  const r = readName(db, 'Lightning Bolt ®');
  assert.deepEqual([r?.card.name, r?.sure], ['Lightning Bolt', true]);
  assert.equal(readName(db, 'Insectile Aberration')?.card.layout, 'transform', 'the back of a two-sided card still counts');
});
test('a short name surrounded by noise is still found', () => {
  assert.equal(readName(db, 'ee SE TE - Forest =f a v5 ®')?.card.name, 'Forest');
});
test('light text on dark is flipped for reading', () => {
  const data = new Uint8ClampedArray(100).fill(20); data.fill(230, 0, 12);
  const out = cleanText({ data, width: 10, height: 10 });
  assert.equal(out.data[50], 255); assert.equal(out.data[0], 0);
});
test('white writing is lifted off a patterned background', () => {
  const w = 60, h = 30, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ink = x >= 28 && x < 32; const i = (y * w + x) * 4; d[i] = ink ? 240 : 90 + 60 * ((x >> 3) % 2); d[i + 1] = ink ? 240 : 60; d[i + 2] = ink ? 240 : 40; }
  const o = liftText(d, w, h, true);
  assert.ok(o.data[15 * w + 30] < 60 && o.data[15 * w + 10] > 200);
});
test('picture comparison survives brightness changes and tells art apart', () => {
  const make = (seed: number, gain = 1, lift = 0) => { const d = new Uint8ClampedArray(PRINT_W * PRINT_H * 4); for (let i = 0; i < d.length; i++) d[i] = (128 + 90 * Math.sin((i >> 2) * 0.13 * seed + (i % 4))) * gain + lift; return fingerprint(d); };
  assert.ok(similarity(make(1), make(1, 0.6, 30)) > 0.97);
  assert.ok(similarity(make(1), make(2.7)) < 0.4);
});
