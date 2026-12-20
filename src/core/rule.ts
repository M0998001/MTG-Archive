// One search, however it was made: typed, built from filters, or saved and opened again. It always becomes the same query text.
import { COLOR_NAME } from './cards.ts';
import { formatName, RULES } from './formats.ts';
import { interpret, simple, without, type Reading } from './phrase.ts';
import { purpose, purposeName } from './purposes.ts';
import { compileQuery, filterParts, NO_FILTERS, SORTS, TRAITS, type Compiled, type Filters, type QueryEnv, type Scope, type SortKey } from './query.ts';
import { cleanTags, tagLabel, tagsCalled } from './tags.ts';
import { same } from '../store/merge.ts';
import type { Rule } from '../store/types.ts';

export type { Rule };
export const RULE_VERSION = 2;
export const NEW_RULE: Rule = { v: 1, text: '', filters: NO_FILTERS, any: [], not: [], scope: { in: 'all' }, sort: 'name', desc: false, printings: false };

/** Read a rule from storage or a file. @returns null if it isn't one, or comes from a newer version of the app */
export function readRule(x: unknown): Rule | null {
  const r = x as Partial<Rule> | null;
  if (!r || typeof r !== 'object' || typeof r.v !== 'number' || r.v > RULE_VERSION || typeof r.text !== 'string') return null;
  const list = (l: unknown) => (Array.isArray(l) ? l.filter((s): s is string => typeof s === 'string' && s.length < 400).slice(0, 60) : []);
  const filters = { ...NO_FILTERS } as Record<string, unknown>;
  for (const [k, v] of Object.entries(r.filters ?? {})) {
    const want = (NO_FILTERS as unknown as Record<string, unknown>)[k];
    if (want === undefined) continue;
    if (Array.isArray(want) ? Array.isArray(v) : typeof v === typeof want) filters[k] = Array.isArray(want) ? list(v) : v;
  }
  const scope: Scope = r.scope?.in === 'mine' || r.scope?.in === 'decks' ? { in: r.scope.in, ...(r.scope.in === 'decks' && typeof r.scope.deck === 'string' ? { deck: r.scope.deck } : {}) } : { in: 'all' };
  return stamped({ v: 1, text: r.text.slice(0, 1000), ...(r.as === 'name' || r.as === 'phrase' ? { as: r.as } : {}), filters: filters as unknown as Filters, any: list(r.any), not: list(r.not), scope, sort: r.sort && r.sort in SORTS ? r.sort : 'name', desc: !!r.desc, printings: !!r.printings });
}
const stamped = (r: Rule): Rule => ({ ...r, v: r.filters.tags.length || [r.text, ...r.any, ...r.not].some((q) => /\btag[:=]|\bis:tagged\b/i.test(q)) ? 2 : 1 });
/** Whether two rules look for the same thing. One saved before a filter existed is the same as one that leaves that filter empty. */
export const sameRule = (a: Rule, b: Rule) => same(readRule(a) ?? a, readRule(b) ?? b);

/** Take a piece out of the text. What's left is still a description, even if a card happens to have those words in its name. */
export function dropPart(r: Rule, p: { from: number; to: number }, read: 'phrase' | undefined = 'phrase'): Rule {
  const text = without(r.text, p), { as: _, ...rest } = r;
  return { ...rest, text, ...(text && read ? { as: read } : {}) };
}

const DECK_TERM = /(^|[\s(-])(deck|fits|commander)([:=])("([^"]*)"|[^\s()"]+)/gi;
/**
 * Point a rule that looks in one deck, or at what fits it, to another deck. Names are only followed when they're the whole name.
 * @param env the decks the rule was written for, to find one named in plain words
 */
export function moveDeck(r: Rule, from: { id: string; name: string }, to: { id: string; name: string }, env?: Pick<QueryEnv, 'db' | 'decks' | 'binders'>): Rule {
  const named = (s: string) => simple(s) === simple(from.name), name = to.name.replace(/"/g, '');
  const term = (q: string) => q.replace(DECK_TERM, (all, lead, key, op, v, quoted) => { const s: string = quoted ?? v; return s.toLowerCase() === from.id ? `${lead}${key}${op}${to.id}` : named(s) ? `${lead}${key}${op}"${name}"` : all; });
  let text = term(r.text);
  const read = env && text === r.text ? interpret(text, env, r.as) : undefined;
  if (read?.kind === 'phrase') for (const p of [...read.parts].sort((a, b) => b.from - a.from)) {
    const word = p.query === `deck:${from.id}` ? 'in' : p.query === `fits:${from.id}` ? 'for' : undefined;
    // Brackets would make it a search term.
    if (word) text = `${text.slice(0, p.from)}${word} ${to.name.replace(/[^\p{L}\p{N}\p{M}'’]+/gu, ' ').trim()}${text.slice(p.to)}`;
  }
  const at = (v: string) => (v === from.id ? to.id : v), f = r.filters, scope = r.scope.deck === from.id ? { ...r.scope, deck: to.id } : r.scope;
  return { ...r, text, any: r.any.map(term), not: r.not.map(term), filters: { ...f, deck: at(f.deck), fits: at(f.fits) }, scope };
}

const TAG_TERM = /(^|[\s(-])tag[:=]("([^"]*)"|[^\s()"]+)/gi;
/** A rule as it should be saved: with tags by id, so that renaming one changes nothing. A name nothing answers to is left as it was typed. */
export function pinTags(r: Rule, env: QueryEnv): Rule {
  const tags = env.tags ?? [], ids = (q: string) => q.replace(TAG_TERM, (all, lead, v, quoted) => {
    const l = /^any$/i.test(quoted ?? v) ? [] : tagsCalled(quoted ?? v, tags);
    return !l.length ? all : `${lead}${l.length === 1 ? `tag:${l[0].id}` : `(${l.map((t) => `tag:${t.id}`).join(' or ')})`}`;
  });
  let next: Rule = { ...r, any: r.any.map(ids), not: r.not.map(ids) };
  const wear: string[] = [], without: string[] = [], alone = (q: string) => { const m = /^(-?)tag:([0-9a-f-]{36})$/.exec(q); if (m) (m[1] ? without : wear).push(m[1] ? `tag:${m[2]}` : m[2]); return !!m; };
  const read = interpret(r.text, env, r.as);
  if (read.kind === 'phrase' && read.parts.some((p) => p.query.includes('tag:'))) {
    for (const p of [...read.parts].sort((a, b) => b.from - a.from)) if (alone(p.query)) next = dropPart(next, p);
    const left = interpret(next.text, env, next.as);
    if (left.kind === 'phrase' && left.parts.some((p) => p.query.includes('tag:'))) { const { as: _, ...rest } = next; next = { ...rest, text: left.query }; }
  } else if (read.kind === 'syntax') next = { ...next, text: splitQuery(r.text).map((p) => ids(p.q)).filter((q) => !alone(q)).join(' ') };
  return stamped({ ...next, filters: { ...next.filters, tags: cleanTags([...next.filters.tags, ...wear]) }, not: [...new Set([...next.not, ...without])] });
}

export const isBlank = (r: Rule) => !r.text.trim() && !filterParts(r.filters).length && !r.any.length && !r.not.length;

interface Piece { q: string; from: number; to: number }
/** The separate conditions in a typed query, or the whole of it as one if it says "or" at the top. */
export function splitQuery(text: string): Piece[] {
  const out: Piece[] = [];
  let i = 0, depth = 0, start = -1, inQuotes = false, either = false;
  const end = () => { if (start >= 0) { const q = text.slice(start, i); if (/^or$/i.test(q)) either = true; out.push({ q, from: start, to: i }); start = -1; } };
  for (; i < text.length; i++) {
    const ch = text[i];
    if (/["“”]/.test(ch)) inQuotes = !inQuotes;
    else if (!inQuotes && ch === '(') depth++;
    else if (!inQuotes && ch === ')') depth--;
    if (/\s/.test(ch) && !inQuotes && depth <= 0) end();
    else if (start < 0) start = i;
  }
  end();
  return either ? [{ q: text.trim(), from: 0, to: text.length }] : out;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const OP: Record<string, string> = { '>=': 'or more', '<=': 'or less' };
const IS: Record<string, string> = { ...TRAITS, owned: 'Owned', ownedany: 'Owned in any printing', spare: 'Not in a deck', indeck: 'In a deck', foil: 'Foil', nonfoil: 'Nonfoil', etched: 'Etched foil', multicolor: 'Multicolor', unsorted: 'Not in a binder', placed: 'Has a place', tagged: 'Tagged', permanent: 'Permanent', spell: 'Not a land' };

/** Plain words for one condition, or the condition itself if it's too involved to sum up. */
export function describe(q: string, env: Pick<QueryEnv, 'db' | 'decks' | 'binders' | 'tags'>): string {
  const not = q.startsWith('-');
  const body = not ? q.slice(1) : q;
  const m = /^([a-z]+)(>=|<=|!=|[:=<>])("([^"]*)"|[^\s()"]+)$/i.exec(body);
  const exact = /^!"?([^"]+)"?$/.exec(body)?.[1];
  if (exact) return `${not ? 'Not named' : 'Named'} ${exact}`;
  const label = m && one(m[1].toLowerCase(), m[2], m[4] ?? m[3], env);
  if (label) return not ? `Not ${/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label}` : label;
  return q;
}
function one(k: string, op: string, v: string, { db, decks, binders, tags }: Pick<QueryEnv, 'db' | 'decks' | 'binders' | 'tags'>): string | undefined {
  const eq = op === ':' || op === '=';
  const number = (word: string) => (/^\d+$/.test(v) ? (eq ? `${word} ${v}` : OP[op] ? `${word} ${v} ${OP[op]}` : op === '<' ? `${word} under ${v}` : op === '>' ? `${word} over ${v}` : undefined) : undefined);
  const colors = () => (/^[wubrg]+$/i.test(v) ? [...v.toUpperCase()].map((c) => COLOR_NAME[c].toLowerCase()).join(' and ') : /^c$/i.test(v) ? 'colorless' : v.toLowerCase());
  switch (k) {
    case 'role': case 'for': case 'purpose': return purpose(v) && purposeName(v);
    case 'c': case 'color': return op === '=' || /^c$/i.test(v) ? (/^c$/i.test(v) ? 'Colorless' : `Only ${colors()}`) : op === '<=' ? `Within ${colors()}` : op === ':' || op === '>=' ? cap(colors()) : undefined;
    case 'id': case 'identity': return op === ':' || op === '<=' ? `Fits ${colors()} identity` : op === '>=' ? `${cap(colors())} in identity` : op === '=' ? `Exactly ${colors()} identity` : undefined;
    case 't': case 'type': case 'sub': case 'kind': return eq ? cap(v) : undefined;
    case 'mv': case 'cmc': return number('Mana value');
    case 'pow': case 'power': return number('Power');
    case 'tou': case 'toughness': return number('Toughness');
    case 'copies': return number('Copies');
    case 'own': return number('Own');
    case 'kw': return cap(v);
    case 'r': return eq ? cap(v) : undefined;
    case 'o': return eq ? `“${v}”` : undefined;
    case 'a': return `Art by ${v}`;
    case 's': return db.set(v)?.name;
    case 'f': return RULES[v] ? `Legal in ${formatName(v)}` : undefined;
    case 'is': return IS[v];
    case 'produces': return `Makes ${colors()} mana`;
    case 'deck': return v === 'any' ? 'In a deck' : `In ${decks?.find((d) => d.id === v)?.name ?? (v.length === 36 ? 'a deleted deck' : v)}`;
    case 'binder': return `In ${binders?.find((b) => b.id === v)?.name ?? (v.length === 36 ? 'a deleted binder' : v)}`;
    case 'tag': { const l = tagsCalled(v, tags ?? []); return /^any$/i.test(v) ? 'Tagged' : `Tagged ${l.length ? l.map((t) => tagLabel(t, tags!)).join(' or ') : v.length === 36 ? 'with a deleted tag' : v}`; }
    case 'fits': return `Fits ${decks?.find((d) => d.id === v)?.name ?? (v.length === 36 ? 'a deleted deck' : v)}`;
    default: return undefined;
  }
}

export interface ReadRule { reading: Reading; query: string; compiled: Compiled; /** The search can't run as it stands, because a word in it isn't understood or something it uses is gone. */ stopped: boolean }

/** Turn a rule into a search that can run. */
export function openRule(r: Rule, env: QueryEnv): ReadRule {
  const reading = interpret(r.text, env, r.as);
  const query = [
    reading.query && `(${reading.query})`,
    ...filterParts(r.filters).map((p) => p.query),
    r.any.length > 1 ? `(${r.any.join(' or ')})` : r.any[0],
    ...r.not.map((q) => (/^-/.test(q) ? q.slice(1) : / /.test(q) && q[0] !== '(' ? `-(${q})` : `-${q}`)),
  ].filter(Boolean).join(' ');
  const compiled = compileQuery(query, env);
  if (r.scope.deck && !env.decks?.some((d) => d.id === r.scope.deck)) { compiled.missing.push('deck'); compiled.problems.push('This search looks in a deck that was deleted.'); }
  return { reading, query, compiled, stopped: reading.unknown.length > 0 || compiled.missing.length > 0 };
}

/** A short name for a search, from its own conditions. */
export function ruleName(r: Rule, env: QueryEnv): string {
  const name = { format: formatName, set: (c: string) => env.db.set(c)?.name ?? c, deck: (d: string) => env.decks?.find((x) => x.id === d)?.name ?? 'a deck', tag: (t: string) => env.tags?.find((x) => x.id === t)?.name ?? 'a tag' };
  return [r.text.trim(), ...filterParts(r.filters, name).map((p) => p.label), ...(r.any.length ? [r.any.map((q) => describe(q, env)).join(' or ')] : []), ...r.not.map((q) => `not ${describe(q, env).toLowerCase()}`)].filter(Boolean).join(', ');
}
