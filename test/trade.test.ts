import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile, dayOf, partsOf, startsAt, usualNight, whoSaid } from '../src/core/nights.ts';
import { pickFor, setLine, stacks, summary, type Line } from '../src/core/trade.ts';

const L = (print: string, qty: number, more: Partial<Line> = {}): Line => ({ oid: `o-${print}`, print, name: print, finish: 'nonfoil', condition: 'NM', lang: 'en', qty, ...more });
const E = (id: string, print: string, qty: number, more = {}): any => ({ ...L(print, qty), id, kind: 'entry', binder: null, added: 1, ...more });
const isTrade = (e: any) => e.binder === 'trade';

test('cards are handed over from the trade binder first, then loose ones, and pockets last', () => {
  const all = [E('a', 'Bolt', 1, { binder: 'set' }), E('b', 'Bolt', 1), E('c', 'Bolt', 2, { binder: 'trade' }), E('d', 'Bolt', 1, { binder: 'trade', place: { page: 1 } }), E('e', 'Bolt', 9, { finish: 'foil' }), E('f', 'Bolt', 0)];
  assert.deepEqual(pickFor([L('Bolt', 4)], all, isTrade), { picks: [{ id: 'c', qty: 2 }, { id: 'd', qty: 1 }, { id: 'b', qty: 1 }], short: [] });
  assert.deepEqual(pickFor([L('Bolt', 7)], all, isTrade).short.map((l) => l.qty), [2], 'a foil is not the same card');
  assert.deepEqual(pickFor([], all, isTrade), { picks: [], short: [] });
});
test('the same copies in two places are one line, and a side of a trade never says where', () => {
  const db: any = { printById: () => undefined, printBySetNumber: () => undefined };
  const got = stacks(db, [E('a', 'Ring', 1), E('b', 'Bolt', 1, { note: 'secret' }), E('c', 'Bolt', 2, { binder: 'trade' })], isTrade);
  assert.deepEqual(got.map((s) => [s.name, s.qty, s.trade]), [['Bolt', 3, true], ['Ring', 1, false]]);
  let side = setLine([], { ...got[0], note: 'secret', binder: 'trade' } as any, 2); assert.ok(!JSON.stringify(side).match(/secret|binder|"trade"/)); side = setLine(side, got[0], 3); assert.deepEqual([side.length, side[0].qty], [1, 3]); assert.deepEqual(setLine(side, got[0], 0), []);
  assert.equal(summary([L('Bolt', 2), L('Fire // Ice', 1)]), '2 Bolt and Fire'); assert.equal(summary([L('A', 1), L('B', 1), L('C', 1), L('D', 4)]), 'A, B, C and 4 more'); assert.equal(summary([]), 'nothing');
});
test('a game night is typed, said and put in a calendar in the right place and time', () => {
  assert.deepEqual(usualNight(new Date(2026, 11, 30, 9)), { date: '2027-01-01', time: '19:00' }); assert.deepEqual(usualNight(new Date(2027, 0, 1, 20)), { date: '2027-01-08', time: '19:00' }); assert.equal(startsAt('', '19:00'), undefined);
  const iso = startsAt('2027-01-01', '19:30')!; assert.deepEqual(partsOf(iso), { date: '2027-01-01', time: '19:30' }); assert.equal(dayOf(iso, new Date(2026, 11, 31, 23, 59)), 'Tomorrow'); assert.equal(dayOf(iso, new Date(2027, 0, 1, 1)), 'Today');
  assert.deepEqual(whoSaid(['A', 'B', 'C'], { A: 'yes', B: 'no', Gone: 'yes' }), { yes: ['A'], maybe: [], no: ['B'], quiet: ['C'] });
  const file = calendarFile({ id: 'x', starts: '2027-01-02T00:30:00.000Z', place: 'Rae’s, 2nd floor; back door', note: `Line one\nBEGIN:VEVENT ${'é'.repeat(80)}` }, 'Friday', new Date('2026-12-30T12:00:00Z'));
  assert.match(file, /DTSTART:20270102T003000Z\r\nDTEND:20270102T043000Z/); assert.ok(file.includes('LOCATION:Rae’s\\, 2nd floor\\; back door')); assert.equal(file.match(/^BEGIN:VEVENT/gm)!.length, 1, 'a note can’t add an event'); assert.ok(file.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
});
