// Reads everyday wording, such as "black removal I own", as a search. It works offline from a fixed vocabulary,
// and says which words it didn't know rather than leaving them out.
import { CARD, COLOR_NAME, plain, subtypes, TYPES, type CardDB } from './cards.ts';
import { formatName } from './formats.ts';
import { KIND_WORDS, parentOf, purposeName, PURPOSES } from './purposes.ts';
import { commandersOf, nameOf, parseColors, TRAITS, type QueryEnv } from './query.ts';

export interface Part { query: string; label: string; from: number; to: number }
export interface Offer { label: string; /** Read the same words another way. */ as?: 'name' | 'phrase'; /** Search for this instead. */ text?: string }
export interface Reading {
  kind: 'empty' | 'name' | 'phrase' | 'print' | 'syntax';
  /** The search in the app's own terms. */
  query: string;
  /** Each condition it stands for, and which part of the text it came from. */
  parts: Part[];
  /** Words nothing is known about. The search doesn't run until they're dealt with. */
  unknown: { word: string; from: number; to: number; near?: string }[];
  offers: Offer[];
}

type Tag = 'color' | 'type' | 'own' | 'purpose' | 'format' | 'foil' | 'other';
interface Cond { query: string; label: string; tag: Tag; colors?: string; /** Several words, or a plural, which can't be mistaken for part of a name. */ sure?: boolean }
interface Vocabulary { phrases: Map<string, Cond>; longest: number; names: string[]; whole: Set<string>; words: string[] }

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const quote = (s: string) => (/[^\w/*+-]/.test(s) ? `"${s.replace(/"/g, '')}"` : s);
/** Letters, digits and spaces only, so punctuation and accents never get in the way. */
export const simple = (s: string) => plain(s).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const ODD_PLURAL: Record<string, string> = { elf: 'elves', dwarf: 'dwarves', wolf: 'wolves', werewolf: 'werewolves', merfolk: 'merfolk', mouse: 'mice', ox: 'oxen', sphinx: 'sphinxes', fungus: 'fungi', octopus: 'octopuses', sorcery: 'sorceries', pegasus: 'pegasi', homunculus: 'homunculi', cyclops: 'cyclopes', plains: 'plains', locus: 'loci', hero: 'heroes' };
export function pluralOf(s: string): string {
  return ODD_PLURAL[s] ?? (/[^aeiou]y$/.test(s) ? `${s.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(s) ? `${s}es` : `${s}s`);
}
const NUMBER: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const N = '(\\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten)';
const num = (s: string) => NUMBER[s] ?? +s;
const OLD_SETS: Record<string, string> = { alpha: 'lea', beta: 'leb', unlimited: '2ed', revised: '3ed' };

const OWNED: [string[], string, string][] = [
  [['i own', 'i have', 'owned', 'ive got', 'i already own', 'i already have', 'my', 'that i own', 'that i have', 'in my collection', 'from my collection', 'my own'], 'is:owned', 'Owned'],
  [['i dont own', 'i do not own', 'i dont have', 'i do not have', 'not owned', 'unowned', 'im missing', 'i am missing', 'missing', 'not in my collection', 'i need'], '-is:owned', 'Not owned'],
  [['i have duplicates of', 'duplicates', 'duplicate', 'i own duplicates of', 'duplicates of', 'i have doubles of', 'doubles', 'i have more than one of', 'i own more than one of', 'multiples'], 'copies>=2', 'Two or more copies'],
  [['playsets', 'playset', 'i have playsets of', 'i have a playset of'], 'copies>=4', 'Four or more copies'],
  [['in a deck', 'in my decks', 'in decks', 'in any deck', 'used in a deck', 'used in decks'], 'deck:any', 'In a deck'],
  [['not in a deck', 'not in any deck', 'unused', 'spare', 'spares', 'not used in a deck', 'spare copies', 'not in my decks'], 'is:spare', 'Not in a deck'],
  [['not in a binder', 'unsorted', 'loose', 'without a binder'], 'is:unsorted', 'Not in a binder'],
];
const RARITY = ['common', 'uncommon', 'rare', 'mythic'];
const EXTRA: [string[], string, string, Tag?][] = [
  [['foil', 'foils', 'in foil', 'foil copies'], 'is:foil', 'Foil', 'foil'], [['nonfoil', 'non foil', 'regular', 'regular copies'], 'is:nonfoil', 'Nonfoil', 'foil'], [['etched', 'etched foil', 'etched foils'], 'is:etched', 'Etched foil', 'foil'],
  [['full art'], 'is:fullart', 'Full art'], [['extended art'], 'is:extended', 'Extended art'], [['old frame', 'old border', 'retro frame'], 'is:oldframe', 'Old frame'], [['borderless'], 'is:borderless', 'Borderless'], [['showcase'], 'is:showcase', 'Showcase'], [['promo', 'promos'], 'is:promo', 'Promo'],
  [['reserved list', 'on the reserved list'], 'is:reserved', 'Reserved List'], [['game changer', 'game changers'], 'is:gamechanger', 'Game changer'], [['double faced', 'double sided', 'two sided', 'two faced'], 'is:dfc', 'Double-faced'],
  [['commanders', 'can be a commander', 'can be my commander'], 'is:commander', 'Can be a commander'], [['token cards'], 'is:token', 'Token'],
  [['multicolor', 'multicolored', 'multi color', 'multicolour', 'gold cards', 'multi colored'], 'is:multicolor', 'Multicolor', 'color'], [['permanent', 'permanents'], 'is:permanent', 'Permanent', 'type'], [['vanilla'], 'is:vanilla', 'No rules text'],
  [['historic'], 'is:historic', 'Historic'], [['spell', 'spells', 'nonland'], 'is:spell', 'Not a land', 'type'],
];
/** Small words that carry no condition of their own. */
const FILLER = new Set('a an the all any of with that are is which who card cards me show find search for to in on some please color colored colour coloured'.split(' '));
const NOT = new Set(['not', 'no', 'non', 'without', 'except', 'excluding', 'exclude', 'arent', 'isnt']);

const vocab = new WeakMap<CardDB, Vocabulary>();
function vocabulary(db: CardDB): Vocabulary {
  let v = vocab.get(db);
  if (v) return v;
  const phrases = new Map<string, Cond>();
  const add = (words: string[], c: Cond, over = true) => { for (const w of words) { const k = simple(w); if (k && (over || !phrases.has(k))) phrases.set(k, { ...c, sure: c.sure ?? k.includes(' ') }); } };
  // Least particular first, so a word with two meanings gets the one people use most.
  const subs = new Set<string>();
  // Tokens and joke cards have names like "Elves" and "Removal", which would get in the way of what people mean.
  const real = db.cards.filter((c) => !(c.flags & (CARD.extra | CARD.funny)));
  for (const c of real) for (const s of subtypes(c.type)) if (/^[A-Z]/.test(s) && s.length > 2) subs.add(s);
  for (const s of subs) {
    const c: Cond = { query: `sub:${quote(s.toLowerCase())}`, label: s, tag: 'type' };
    add([s], c); add([pluralOf(s.toLowerCase())], { ...c, sure: true });
  }
  for (const k of db.keywords) if (!subs.has(k)) add([k, `with ${k}`], { query: `kw:${quote(k.toLowerCase())}`, label: k, tag: 'other' }, false);
  for (const f of db.formats) { const c: Cond = { query: `f:${f}`, label: `Legal in ${formatName(f)}`, tag: 'format' }, n = formatName(f); add([n, `${n} legal`, `legal in ${n}`, `in ${n}`, `legal for ${n}`, `playable in ${n}`], c); }
  // "Commander" alone means the card. The format needs the fuller wording.
  add(['commander'], { query: 'is:commander', label: 'Can be a commander', tag: 'other' });
  for (const t of [...TYPES, 'Legendary', 'Basic', 'Snow', 'Kindred']) { const w = t.toLowerCase(); const c: Cond = { query: `t:${w}`, label: t, tag: 'type' }; add([w, ...(TYPES.includes(t as never) ? [] : [])], c); if (TYPES.includes(t as never)) add([pluralOf(w), `${w} cards`], { ...c, sure: true }); }
  add(['basic lands', 'basic land'], { query: 't:"basic land"', label: 'Basic land', tag: 'type' });
  for (const r of RARITY) { const c: Cond = { query: `r:${r}`, label: cap(r), tag: 'other' }; add([r], c); add([`${r}s`, `${r} cards`], { ...c, sure: true }); }
  add(['legendary creature', 'legendary creatures', 'legends'], { query: 't:"legendary creature"', label: 'Legendary creature', tag: 'type' });
  add(['mythic rare', 'mythic rares'], { query: 'r:mythic', label: 'Mythic', tag: 'other' });
  for (const [l, name] of Object.entries(COLOR_NAME)) if (l !== 'C') {
    const n = name.toLowerCase(), c: Cond = { query: `c>=${l.toLowerCase()}`, label: name, tag: 'color', colors: l.toLowerCase() };
    add([n, `${n} cards`], c);
    add([`mono ${n}`, `only ${n}`, `just ${n}`], { query: `c=${l.toLowerCase()}`, label: `Only ${n}`, tag: 'color' });
    add([`${n} identity`, `${n} color identity`, `in ${n} identity`, `within ${n} identity`, `${n} commander identity`], { query: `id<=${l.toLowerCase()}`, label: `Fits ${n} identity`, tag: 'color' });
  }
  add(['colorless', 'colourless'], { query: 'c=c', label: 'Colorless', tag: 'color' });
  for (const g of ['azorius', 'dimir', 'rakdos', 'gruul', 'selesnya', 'orzhov', 'izzet', 'golgari', 'boros', 'simic', 'bant', 'esper', 'grixis', 'jund', 'naya', 'abzan', 'jeskai', 'sultai', 'mardu', 'temur']) {
    add([g], { query: `c=${g}`, label: cap(g), tag: 'color' });
    add([`${g} identity`, `for ${g}`, `${g} commander`, `${g} color identity`], { query: `id<=${g}`, label: `Fits ${cap(g)} identity`, tag: 'color' });
  }
  for (const [words, query, label, tag] of EXTRA) add(words, { query, label, tag: tag ?? 'other' });
  for (const p of PURPOSES) { const c: Cond = { query: `role:${p.id}`, label: p.name, tag: 'purpose' }; add(p.words, c); for (const w of p.words) if (!w.includes(' ') && w.endsWith('s')) add([w], { ...c, sure: true }); }
  for (const [id, words] of Object.entries(KIND_WORDS)) for (const w of words) add([w], { query: `role:${id}`, label: purposeName(id), tag: 'purpose', sure: w.includes(' ') || w.endsWith('s') });
  for (const [words, query, label] of OWNED) add(words, { query, label, tag: 'own', sure: true });

  const names: string[] = [], whole = new Set<string>();
  for (const c of real) {
    const n = simple(nameOf(c));
    names.push(` ${n} `);
    whole.add(n);
    for (const f of c.faces ?? []) whole.add(simple(f.name));
  }
  for (const [n] of db.flavorNames()) { names.push(` ${simple(n)} `); whole.add(simple(n)); }
  const longest = Math.max(...[...phrases.keys()].map((k) => k.split(' ').length));
  v = { phrases, names, whole, longest, words: [...phrases.keys()] };
  vocab.set(db, v);
  return v;
}

const setWords = new WeakMap<CardDB, Map<string, string>>();
function setNames(db: CardDB): Map<string, string> {
  let m = setWords.get(db);
  if (!m) {
    m = new Map();
    for (const s of db.sets) if (!m.has(simple(s.name))) m.set(simple(s.name), s.code);
    for (const [k, v] of Object.entries(OLD_SETS)) if (db.set(v)) m.set(k, v);
    setWords.set(db, m);
  }
  return m;
}

const UNIT = '(?: (?:total )?(mana value|converted mana cost|mana cost|mana|cmc|mv|power|toughness|copies|drops?))?';
const LEAD = '(?:(?:with |and )*(mana value|converted mana cost|mana cost|cmc|mv|power|toughness|costs?|costing)(?: of| is)? )?';
const COMPARE: [RegExp, string][] = [
  [new RegExp(`^${LEAD}(?:under|below|less than|fewer than|cheaper than|lower than) ${N}${UNIT}\\b`), '<'],
  [new RegExp(`^${LEAD}(?:up to|at most|no more than|max|maximum|not over) ${N}${UNIT}\\b`), '<='],
  [new RegExp(`^${LEAD}(?:over|above|more than|greater than|higher than) ${N}${UNIT}\\b`), '>'],
  [new RegExp(`^${LEAD}(?:at least|no less than|min|minimum) ${N}${UNIT}\\b`), '>='],
  [new RegExp(`^${LEAD}${N}${UNIT} or (?:less|fewer|under|lower|below)${UNIT}\\b`), '<='],
  [new RegExp(`^${LEAD}${N}${UNIT} (?:or (?:more|greater|higher|over|above)|and up|plus)${UNIT}\\b`), '>='],
  [new RegExp(`^${LEAD}(?:exactly )?${N}${UNIT}\\b`), '='],
];
const STAT: [RegExp, string, string][] = [[/^power/, 'pow', 'Power'], [/^tough/, 'tou', 'Toughness'], [/^cop/, 'copies', 'Copies'], [/./, 'mv', 'Mana value']];
const statOf = (s?: string) => STAT.find(([re]) => re.test(s ?? 'mana'))!;
const compareLabel = (word: string, op: string, n: number) => (op === '<' ? `${word} under ${n}` : op === '>' ? `${word} over ${n}` : op === '<=' ? `${word} ${n} or less` : op === '>=' ? `${word} ${n} or more` : `${word} ${n}`);

interface Found { cond: Cond; n: number }
function numbers(rest: string): Found | undefined {
  const size = (s: string) => s.trim().split(' ').length;
  const between = new RegExp(`^${LEAD}(?:between )?${N} (?:and|to) ${N}${UNIT}\\b`).exec(rest);
  if (between && (rest.startsWith('between') || between[1] || between[4])) {
    const [, k, w] = statOf(between[4] ?? between[1]), a = num(between[2]), b = num(between[3]);
    return { n: size(between[0]), cond: { query: `${k}>=${a} ${k}<=${b}`, label: `${w} ${a} to ${b}`, tag: 'other', sure: true } };
  }
  for (const [re, op] of COMPARE) {
    const m = re.exec(rest);
    if (!m) continue;
    const unit = m[3] ?? m[4] ?? m[1], n = num(m[2]);
    // A bare number could be anything.
    if (op === '=' && !unit) return undefined;
    const [, k, w] = statOf(unit);
    return { n: size(m[0]), cond: { query: `${k}${op}${n}`, label: compareLabel(w, op, n), tag: 'other', sure: true } };
  }
  return undefined;
}

const MAKES = /^(?:that )?(?:can )?(?:producing|produces?|making|makes?|tapping for|taps? for|adding|adds?) /;
const COLOR_WORD = 'white|blue|black|red|green|colorless';
function produced(rest: string): (Found & { either?: string }) | undefined {
  const lead = MAKES.exec(rest);
  if (!lead) return undefined;
  const after = rest.slice(lead[0].length);
  const anyColor = /^(?:mana of )?any colors?(?: of mana)?( mana)?\b/.exec(after);
  const size = (s: string) => s.trim().split(' ').length;
  if (anyColor) return { n: size(lead[0]) + size(anyColor[0]), cond: { query: 'produces:wubrg', label: 'Makes any color', tag: 'other', sure: true } };
  const m = new RegExp(`^(either |both )?((?:${COLOR_WORD})(?: (?:and |or )?(?:${COLOR_WORD}))*)( mana)?\\b`).exec(after);
  if (!m) return undefined;
  const names = m[2].split(' ').filter((w) => w !== 'and' && w !== 'or'), or = m[1] === 'either ' || / or /.test(m[2]);
  const letters = names.map((w) => (w === 'colorless' ? 'c' : parseColorLetter(w)));
  const n = size(lead[0]) + size(m[0]);
  if (letters.length === 1) return { n, cond: { query: `produces:${letters[0]}`, label: `Makes ${names[0]} mana`, tag: 'other', sure: true } };
  if (or) return { n, cond: { query: `(${letters.map((l) => `produces:${l}`).join(' or ')})`, label: `Makes ${names.join(' or ')} mana`, tag: 'other', sure: true } };
  return { n, either: names.join(' or '), cond: { query: letters.includes('c') ? letters.map((l) => `produces:${l}`).join(' ') : `produces:${letters.join('')}`, label: `Makes ${names.join(' and ')} mana`, tag: 'other', sure: true } };
}
const parseColorLetter = (w: string) => Object.entries(COLOR_NAME).find(([, n]) => n.toLowerCase() === w)![0].toLowerCase();

interface Word { w: string; from: number; to: number }
function words(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{N}\p{M}'’$]+|[,&+/]/gu)].flatMap((m): Word[] => {
    const raw = m[0], w = raw === '&' ? 'and' : raw === ',' || raw === '+' || raw === '/' ? ',' : simple(raw) || (raw.includes('$') ? raw : '');
    return w ? [{ w: raw.includes('$') ? raw : w, from: m.index, to: m.index + raw.length }] : [];
  });
}

/** Advanced terms are left exactly as they were typed. */
export const isSyntax = (text: string) => /[<>=()"“”!]|\b[a-z]+:\S|(^|\s)-\S/i.test(text);
const PRINT_NUMBER = /^([a-z0-9]{2,6})(?:\s*#\s*|\s+|\/)(\d+[a-z★†]?|[a-z]{1,3}-?\d+)$/i;
export function printTyped(db: CardDB, text: string) {
  const m = PRINT_NUMBER.exec(text.trim());
  return m && db.set(m[1]) ? db.printBySetNumber(m[1], m[2]) : undefined;
}

type Names = Pick<QueryEnv, 'db' | 'decks' | 'binders' | 'tags'>;
/** Reads the words one condition at a time, longest match first. */
function readPhrase(text: string, env: Names) {
  const { db } = env, v = vocabulary(db), sets = setNames(db), all = words(text);
  const decks = new Map((env.decks ?? []).map((d) => [simple(d.name), d])), binders = new Map((env.binders ?? []).map((b) => [simple(b.name), b]));
  const found: { cond: Cond; from: number; to: number; not: boolean; join?: 'and' | 'or' }[] = [];
  const unknown: Reading['unknown'] = [];
  let not = false, notAt = 0, join: 'and' | 'or' | undefined, either: string | undefined, eitherAt = [0, 0];
  for (let i = 0; i < all.length; ) {
    const { w, from } = all[i];
    if (w === ',') { i++; continue; }
    const rest = all.slice(i, i + 14).map((x) => x.w).join(' ');
    let best: Found | undefined;
    const take = (n: number, cond: Cond) => { if (!best || n > best.n) best = { n, cond }; };
    const n = numbers(rest);
    if (n) take(n.n, n.cond);
    const p = produced(rest);
    if (p) take(p.n, p.cond);
    for (let k = Math.min(v.longest, all.length - i); k > 0; k--) {
      const c = v.phrases.get(all.slice(i, i + k).map((x) => x.w).join(' '));
      if (c) { take(k, c); break; }
    }
    const lead = /^(from|in|set) $/.test(`${w} `) ? 1 : 0;
    for (let k = Math.min(9, all.length - i - lead); k > 0; k--) {
      const s = all.slice(i + lead, i + lead + k).map((x) => x.w).join(' ');
      const code = sets.get(s) ?? (k === 1 && db.set(s) && (lead || /\d/.test(s)) ? s : undefined);
      // A set's name on its own could be anything, unless it's long enough to be plain or "from" comes before it.
      if (code && (lead || k > 1 || /\d/.test(s))) { take(k + lead, { query: `s:${code}`, label: db.set(code)!.name, tag: 'other', sure: true }); break; }
      if (lead && w === 'in' && binders.has(s)) { const b = binders.get(s)!; take(k + 1, { query: `binder:${b.id}`, label: `In ${b.name}`, tag: 'own', sure: true }); break; }
      if (lead && w === 'in' && decks.has(s)) { const d = decks.get(s)!; take(k + 1, { query: `deck:${d.id}`, label: `In ${d.name}`, tag: 'own', sure: true }); break; }
    }
    // "tagged signed", "with the tag signed". The word has to be there, because a tag can be called anything.
    const at = /^(?:with (?:the |my )?)?(tagged|tag)(?: (?:as|with))? /.exec(`${rest} `);
    if (at && env.tags?.length) {
      const skip = at[0].trim().split(' ').length;
      for (let k = Math.min(9, all.length - i - skip); k > 0; k--) {
        const s = all.slice(i + skip, i + skip + k).map((x) => x.w).join(' '), t = env.tags.find((x) => simple(x.name) === s);
        if (t) { take(k + skip, { query: `tag:${t.id}`, label: `Tagged ${t.name}`, tag: 'own', sure: true }); break; }
      }
      if (!best && at[0] === 'tagged ') take(1, { query: 'is:tagged', label: 'Tagged', tag: 'own', sure: true });
    }
    if (w === 'for' || w === 'fits') {
      const skip = /^(my|the)$/.test(all[i + 1]?.w ?? '') ? 2 : 1;
      for (let k = Math.min(9, all.length - i - skip); k > 0; k--) {
        const d = decks.get(all.slice(i + skip, i + skip + k).map((x) => x.w).join(' '));
        if (d && commandersOf(d).length) { take(k + skip, { query: `fits:${d.id}`, label: `Fits ${d.name}`, tag: 'color', sure: true }); break; }
      }
    }
    if (best) {
      const b: Found = best;
      found.push({ cond: b.cond, from: not ? notAt : from, to: all[i + b.n - 1].to, not, join });
      if (p && b.cond === p.cond && p.either) { either = p.either; eitherAt = [from, all[i + b.n - 1].to]; }
      i += b.n; not = false; join = undefined;
    } else if (w.startsWith('non') && v.phrases.has(w.slice(3))) { found.push({ cond: v.phrases.get(w.slice(3))!, from, to: all[i].to, not: true, join }); i++; not = false; join = undefined; }
    else if (NOT.has(w)) { if (!not) notAt = from; not = true; i++; }
    else if (w === 'or' || w === 'and') { join = w; i++; }
    else if (w === 'but') i++;
    else if (FILLER.has(w)) i++;
    else { unknown.push({ word: text.slice(from, all[i].to), from, to: all[i].to }); i++; not = false; join = undefined; }
  }

  // Put conditions that belong together into one: "red and green", "instants or sorceries".
  type Group = { conds: Cond[]; or: boolean; not: boolean; from: number; to: number };
  const groups: Group[] = [];
  // "Red creatures or white elves" is two searches, not a string of conditions.
  const cuts = found.flatMap((f, i) => (i && f.join === 'or' && f.cond.tag !== found[i - 1].cond.tag ? [i] : []));
  if (cuts.length && !unknown.length) {
    const sides = [0, ...cuts].map((a, i) => found.slice(a, cuts[i]));
    const one = (f: (typeof found)[number]) => (f.not ? (f.cond.query[0] === '-' ? f.cond.query.slice(1) : `-${/ /.test(f.cond.query) && f.cond.query[0] !== '(' ? `(${f.cond.query})` : f.cond.query}`) : f.cond.query);
    const from = found[0].from, to = found[found.length - 1].to;
    return { parts: [{ query: `(${sides.map((s) => s.map(one).join(' ')).join(' or ')})`, label: text.slice(from, to), from, to }], unknown, single: undefined, conds: found.length, either: undefined, eitherOf: undefined };
  }
  found.forEach((f, i) => {
    const g = groups[groups.length - 1], last = g?.conds[g.conds.length - 1];
    if (g && last && !f.not === !g.not) {
      // Nothing is both an instant and a sorcery, so "instants and sorceries" means either one.
      const types = f.join === 'and' && last.tag === 'type' && f.cond.tag === 'type' && last.sure && f.cond.sure;
      const colors = !!last.colors && !!f.cond.colors;
      if (f.join === 'or' || types) { if (g.conds.length === 1 || g.or) { g.or = true; g.conds.push(f.cond); g.to = f.to; return; } }
      else if (colors && !g.or) {
        // "red, green or blue" only says "or" at the end.
        const next = found.slice(i + 1).find((x) => x.join), or = next?.join === 'or' && !!next.cond.colors;
        g.or = or; g.conds.push(f.cond); g.to = f.to; return;
      }
    }
    groups.push({ conds: [f.cond], or: false, not: f.not, from: f.from, to: f.to });
  });
  const parts = groups.map((g): Part => {
    const [a] = g.conds;
    let query = a.query, label = a.label;
    if (g.conds.length > 1) {
      const low = g.conds.slice(1).map((c) => (/^[A-Z][a-z]/.test(c.label) ? c.label.toLowerCase() : c.label));
      label = [a.label, ...low].join(g.or ? ' or ' : ' and ');
      query = !g.or && g.conds.every((c) => c.colors) ? `c>=${g.conds.map((c) => c.colors).join('')}` : g.or ? `(${g.conds.map((c) => c.query).join(' or ')})` : g.conds.map((c) => c.query).join(' ');
    }
    if (g.not) { query = query.startsWith('-') ? query.slice(1) : / /.test(query) && query[0] !== '(' ? `-(${query})` : `-${query}`; label = `Not ${/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label}`; }
    return { query, label, from: g.from, to: g.to };
  });
  const single = found.length === 1 ? found[0].cond : undefined;
  return { parts, unknown, single, conds: found.length, either: either && `${text.slice(0, eitherAt[0])}making ${either}${text.slice(eitherAt[1])}`, eitherOf: either };
}

/** One or two letters off from a word that is known. */
function nearWord(db: CardDB, word: string): string | undefined {
  const w = simple(word);
  if (w.length < 4) return undefined;
  let best: string | undefined, d = w.length > 6 ? 3 : 2;
  for (const k of vocabulary(db).words) {
    if (Math.abs(k.length - w.length) > 2 || k.includes(' ')) continue;
    const x = distance(w, k);
    if (x < d) { d = x; best = k; }
  }
  return best;
}
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

const NAME: Reading = { kind: 'name', query: '', parts: [], unknown: [], offers: [] };

/** Decide what was meant. An exact card name always wins, and the other reading is offered. @param as read it this way whatever it looks like */
export function interpret(text: string, env: Names, as?: 'name' | 'phrase'): Reading {
  const { db } = env, t = text.trim();
  if (!t) return { ...NAME, kind: 'empty' };
  if (isSyntax(t)) return { ...NAME, kind: 'syntax', query: t };
  const print = as === 'name' ? undefined : printTyped(db, t);
  if (print) return { ...NAME, kind: 'print', query: `s:${print.set.code} cn:${print.number} include:extras unique:prints`, parts: [{ query: '', label: `${print.set.name} #${print.number}`, from: 0, to: text.length }] };
  const v = vocabulary(db), s = simple(t), r = readPhrase(text, env);
  const asName: Reading = { ...NAME, query: t };
  if (!r.parts.length) return asName;
  const browse: Offer[] = !r.unknown.length ? [{ label: `Browse ${r.single ? (r.single.tag === 'purpose' ? r.single.label.toLowerCase() : `${r.single.label} cards`) : `“${t}” as a description`}`, as: 'phrase' }] : [];
  if (as === 'name') return { ...asName, offers: browse };
  const phrase = (): Reading => ({
    kind: 'phrase', query: r.parts.map((p) => p.query).join(' '), parts: r.parts,
    unknown: r.unknown.map((u) => ({ ...u, near: nearWord(db, u.word) })),
    offers: [...(r.either ? [{ label: `Either color: ${r.eitherOf}`, text: r.either }] : [])],
  });
  if (as === 'phrase') return phrase();
  if (v.whole.has(s)) return { ...asName, offers: browse };
  const inName = v.names.some((n) => n.includes(` ${s}`));
  if (r.unknown.length) {
    const ws = s.split(' '), any = (n: string) => n.includes(` ${s}`) || ws.every((w) => n.includes(w));
    return inName || v.names.some(any) || db.cards.some((c) => c.flags & (CARD.extra | CARD.funny) && any(` ${simple(nameOf(c))} `)) ? asName : phrase();
  }
  // "Goblins" describes cards. "Goblin" is as likely the start of a name.
  const starts = v.names.some((n) => n.startsWith(` ${s} `));
  // "Black removal" is in the name of one joke card, but it's what people type for the job.
  const job = r.parts.some((p) => /^-?role:/.test(p.query));
  const wholeWords = inName && !(job && !starts) && (r.single ? !r.single.sure : true) && v.names.some((n) => n.includes(` ${s} `) || (r.conds > 1 && n.startsWith(` ${s}`)));
  if (wholeWords) return { ...asName, offers: browse };
  return { ...phrase(), offers: [...phrase().offers, ...(inName ? [{ label: `Card names with “${t}”`, as: 'name' as const }] : [])] };
}

/** Words that could finish what's being typed, such as "removal" after "black rem". */
export function completions(text: string, env: Names, limit = 2): string[] {
  if (isSyntax(text) || /\s$/.test(text)) return [];
  const all = words(text), last = all[all.length - 1];
  if (!last || last.w.length < 2) return [];
  const before = text.slice(0, last.from), r = before.trim() ? readPhrase(before, env) : undefined;
  if (r && (r.unknown.length || !r.parts.length)) return [];
  const { words: list, phrases } = vocabulary(env.db);
  const useful = new Set<Tag>(before.trim() ? ['purpose', 'type', 'color', 'format', 'own', 'foil', 'other'] : ['purpose']);
  const order: Tag[] = ['purpose', 'type', 'color', 'own', 'format', 'foil', 'other'];
  const hits = list.filter((k) => k.startsWith(last.w) && k !== last.w && useful.has(phrases.get(k)!.tag));
  hits.sort((a, b) => a.length - b.length || order.indexOf(phrases.get(a)!.tag) - order.indexOf(phrases.get(b)!.tag));
  const seen = new Set<string>();
  return hits.filter((k) => { const q = phrases.get(k)!.query; return !seen.has(q) && seen.add(q); }).slice(0, limit).map((k) => before + k);
}

/** Take a piece out of the text, leaving the words around it as they were. */
export const without = (text: string, p: { from: number; to: number }) => `${text.slice(0, p.from)} ${text.slice(p.to)}`.replace(/\s+/g, ' ').replace(/^[\s,]*(and|or|but)\b|\b(and|or|but)[\s,]*$/gi, '').trim();
