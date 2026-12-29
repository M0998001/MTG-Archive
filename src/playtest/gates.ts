// Cards whose lines only count some of the time: levelers, stations, cases, rooms and "max speed".
// Each group of lines is read like a card of its own, and then waits for its condition.
import { nearly, tidier8 } from './refrains.ts';
import type { Card } from '../core/cards.ts';
import { conditionOf, costOf, plain, read, effectsOf, type Condition, type Effect, type Script } from './reader.ts';

const both = (a: Condition | undefined, b: Condition): Condition => (a ? { is: 'and', of: [a, b] } : b);
const has = (min: number): Condition => ({ is: 'tally', min });
const HANDLED = new Set(['triggers', 'actives', 'statics', 'spell', 'loyalty', 'keywords', 'x', 'unread', 'mana', 'yields', 'ward', 'immune', 'regen']);
/** Add what these lines say to a script, for as long as `cond` holds. */
function join(out: Script, c: Card, text: string, cond: Condition) {
  const s = read({ ...c, text }); out.unread.push(...s.unread);
  if (s.mana?.chosen || Object.keys(s).some((k) => !HANDLED.has(k) && s[k as 'x'] !== undefined)) { out.unread.push(text); return; }
  out.triggers.push(...s.triggers.map((t) => ({ ...t, cond: both(t.cond, cond) }))); out.actives.push(...s.actives.map((a) => ({ ...a, cond: both(a.cond, cond) })));
  out.statics.push(...s.statics.map((x) => ({ ...x, cond: both(x.cond, cond) })));
  if (s.keywords.length) out.statics.push({ self: true, keys: s.keywords, cond }); if (s.ward) out.statics.push({ self: true, ward: s.ward, cond }); if (s.immune) out.statics.push({ self: true, shelter: s.immune, cond });
  if (s.regen) out.actives.push({ cost: s.regen, effects: [{ do: 'brace', on: 'self' } as Effect], cond }); for (const y of s.yields ?? []) (out.yields ??= []).push({ ...y, cond: y.cond ? both(y.cond, cond) : cond });
  if (s.mana) (out.yields ??= []).push({ colors: s.mana.colors, amount: s.mana.amount, tap: true, cost: 0, cond });
}
/** The whole card, if it's one of these. */
export function gates(c: Card): Script | undefined {
  const lines = plain(c).split('\n');
  if (lines.some((l) => /^LEVEL \d/.test(l))) {
    const parts: { lo: number; hi: number; lines: string[] }[] = [], top: string[] = []; let up: string | undefined;
    for (const l of lines) { const m = /^LEVEL (\d+)(?:-(\d+)|\+)$/.exec(l), u = /^Level up (.+)$/.exec(l); if (u) up = u[1]; else if (m) parts.push({ lo: +m[1], hi: +(m[2] ?? 0), lines: [] }); else (parts[parts.length - 1]?.lines ?? top).push(l); }
    const out = read({ ...c, text: top.join('\n') }), cost = up && costOf(up), max = Math.max(...parts.map((p) => p.lo)); if (!cost || cost.x) { out.unread.push('Level up'); return out; }
    out.actives.push({ cost, effects: [{ do: 'build', how: 'level' }], cond: { is: 'not', of: has(max) } });
    for (const p of parts) {
      const cond: Condition = p.hi ? { is: 'and', of: [has(p.lo), { is: 'not', of: has(p.hi + 1) }] } : has(p.lo), size = /^(\d+)\/(\d+)$/.exec(p.lines[0] ?? '');
      if (size) { p.lines.shift(); out.statics.push({ self: true, base: +size[1], baseT: +size[2], cond }); } for (const l of p.lines) { const n = out.unread.length; join(out, c, l, cond); if (out.unread.length > n) { out.unread.length = n; nearly.add(c.name); } }
    }
    return out;
  }
  if (lines.includes('Station')) {
    const at = lines.indexOf('Station'), out = read({ ...c, text: lines.slice(0, at).join('\n') }), living = /creature at (\d+)\+/.exec(c.text); let min = living ? +living[1] : 0, now = 0;
    for (const l of lines.slice(at + 1)) { const m = /^(\d+)\+ \| (.+)$/.exec(l); if (m) now = +m[1]; min = Math.max(min, now); if (now) join(out, c, m ? m[2] : l, has(now)); else out.unread.push(l); }
    if (living) out.sleeps = { cond: has(+living[1]) };
    out.actives.push({ cost: { needs: [], mana: 0 }, effects: [{ do: 'build', how: 'station' }], cond: { is: 'not', of: has(min) } });
    return out;
  }
  if (/\bCase\b/.test(c.type)) {
    const asked = lines.find((l) => l.startsWith('To solve — ')), solve = asked && tidier8(asked, c).trim(), out = read({ ...c, type: 'Enchantment', text: lines.filter((l) => !/^(?:To solve|Solved) — /.test(l)).join('\n') }), said = solve?.slice(11).replace(/\.$/, ''), cond = said ? conditionOf(said[0].toLowerCase() + said.slice(1)) : undefined;
    if (!cond) out.unread.push(solve ?? 'To solve'); else out.triggers.push({ on: 'end', who: 'you', cond: { is: 'and', of: [{ is: 'not', of: has(1) }, cond] }, effects: [{ do: 'build', how: 'solve' }] });
    for (const l of lines) if (l.startsWith('Solved — ')) join(out, { ...c, type: 'Enchantment' }, l.slice(9), has(1));
    return out;
  }
  if (lines.some((l) => l.startsWith('∞ — '))) {
    const out = read({ ...c, text: lines.filter((l) => !l.startsWith('∞ — ')).join('\n') }); for (const l of lines) if (l.startsWith('∞ — ')) join(out, c, l.slice(4), has(1));
    out.actives = out.actives.map((a) => (a.effects[0]?.do === 'build' ? { ...a, cond: { is: 'not', of: has(1) } } : a)); return out;
  }
  if (lines.some((l) => l.startsWith('Max speed — '))) {
    const out = read({ ...c, text: lines.filter((l) => !l.startsWith('Max speed — ')).join('\n') });
    for (const l of lines) if (l.startsWith('Max speed — ')) { if (/^Max speed — You may cast this card from your graveyard/.test(l)) { nearly.add(c.name); continue; } join(out, c, l.slice(12), { is: 'speed', min: 4 }); }
    return out;
  }
  return;
}
/** A Room: the half that's cast first is open, and the other one opens later for its cost. */
export function rooms(c: Card, first: number): Script {
  const [a, b] = [c.faces![first], c.faces![1 - first]], cost = costOf(b.mana), card = { ...c, type: 'Enchantment', layout: 'normal', faces: undefined } as Card;
  const open = (text: string) => { const gain: Effect[] = [], lost: string[] = [], rest = text.split('\n').filter((l) => { const m = /^When (?:you unlock this door|~ enters), (.+)$/.exec(tidier8(l.replace(/\s?\([^()]*\)/g, '').replace(/\bthis Room\b/g, '~'), c)); if (!m) return true; const e = effectsOf(m[1][0].toUpperCase() + m[1].slice(1)); if (e) gain.push(...e); else lost.push(l); return false; }); return { gain, lost, rest: rest.join('\n') }; };
  const x = open(a.text), y = open(b.text), one = read({ ...card, name: a.name, mana: a.mana, text: x.rest }), two = read({ ...card, name: b.name, mana: b.mana, text: y.rest });
  one.unread.push(...x.lost, ...two.unread, ...y.lost); if (!cost || cost.x) { one.unread.push(`${b.name}, its other door`); return one; }
  if (Object.keys(two).some((k) => !['triggers', 'actives', 'statics', 'spell', 'loyalty', 'keywords', 'x', 'unread'].includes(k) && two[k as 'x'] !== undefined) || two.keywords.length) one.unread.push(b.name);
  if (x.gain.length) one.triggers.push({ on: 'enters', self: true, effects: x.gain });
  const next = { ...one, triggers: [...one.triggers, ...two.triggers], actives: [...one.actives, ...two.actives], statics: [...one.statics, ...two.statics] };
  return { ...one, next: { cost, prog: next, gain: y.gain, door: b.name } };
}
