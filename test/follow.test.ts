import test from 'node:test';
import assert from 'node:assert/strict';
import { canon, changes, mark, settle, type Known, type Row, type Sort, type Thing } from '../src/core/follow.ts';

const all = new Set<Sort>(['scan', 'pick', 'version', 'pref']), none = new Set<string>();
const scan = (id: string, qty: number): Thing => ({ kind: 'scan', id, data: { print: 'p', qty } }), knows = (r: number, x: Thing): Known => ({ r, h: mark(x.data), q: (x.data as { qty: number }).qty });
const row = (x: Thing, rev: number, more: Partial<Row> = {}): Row => ({ ...x, gone: false, rev, ...more });

test('the same thing reads the same whatever order its parts come back in', () => {
  assert.equal(canon({ b: 1, a: [{ y: undefined, x: null }] }), canon({ a: [{ x: null }], b: 1 })); assert.notEqual(mark({ a: 1 }), mark({ a: 2 })); assert.notEqual(mark([1, 2]), mark([2, 1]));
});
test('only what changed here is sent', () => {
  const a = scan('a', 1), b = scan('b', 2);
  assert.deepEqual(changes([a, b], { 'scan:a': knows(4, a) }, all, none), [{ ...b, rev: 0 }]);
  assert.deepEqual(changes([scan('a', 3)], { 'scan:a': knows(4, a) }, all, none), [{ ...scan('a', 3), rev: 4 }]);
  assert.deepEqual(changes([], { 'scan:a': knows(4, a), 'scan:b': knows(5, b), 'scan:c': { r: 6 } }, all, new Set(['a'])), [{ kind: 'scan', id: 'a', gone: true, how: 'added', rev: 4 }, { kind: 'scan', id: 'b', gone: true, rev: 5 }]);
});
test('something that couldn’t be read isn’t taken for deleted', () => { assert.deepEqual(changes([], { 'version:d:1': { r: 1, h: 'x' } }, new Set<Sort>(['scan']), none), []); });
test('what another device did arrives, and what changed here meanwhile is left alone', () => {
  const a = scan('a', 1), s = settle([row(a, 7), row(scan('b', 5), 8)], [], [scan('b', 1)], [scan('b', 2)], {});
  assert.deepEqual(s.put, [a]); assert.equal(s.known['scan:b'].r, 8, 'the next change is made to the newest version');
});
test('scans added elsewhere leave, but copies read here since stay', () => {
  const was = { 'scan:a': knows(1, scan('a', 2)) }, s = settle([row(scan('a', 0), 9, { gone: true, data: null, how: 'added', here: false })], [{ ...scan('a', 3), rev: 1 }], [scan('a', 3)], [scan('a', 3)], was);
  assert.equal(s.drop.length, 1); assert.deepEqual(s.more.map((m) => m.qty), [1]); assert.equal(s.twice, 0);
});
test('the same scans added on two devices are noticed', () => {
  const was = { 'scan:a': knows(1, scan('a', 2)) }, sent = [{ kind: 'scan' as const, id: 'a', gone: true, how: 'added' as const, rev: 1 }], gone = (here: boolean, how: string | null) => [row(scan('a', 0), 9, { gone: true, data: null, how, here })];
  assert.equal(settle(gone(false, 'added'), sent, [], [], was).twice, 2); assert.equal(settle(gone(true, 'added'), sent, [], [], was).twice, 0); assert.equal(settle(gone(false, null), sent, [], [], was).twice, 0, 'thrown away over there');
});
