// Reads collections and deck lists from other apps.
import { canBeCommander } from './formats.ts';
import { FINISH_BIT, plain, type Card, type CardDB, type Finish, type Printing } from './cards.ts';
import { nameIndex } from './names.ts';
import { cleanPlace, readPlace } from './places.ts';
import { LANGS, type Board, type Condition, type Place } from '../store/types.ts';

export interface ImportRow {
  line: number;
  raw: string;
  qty: number;
  print?: Printing;
  finish: Finish;
  condition: Condition;
  lang: string;
  binder?: string;
  board?: Board;
  /** Where in its binder, and what kind of binder the file says that is. */
  place?: Place;
  layout?: string;
  /** Which binder it was, for telling apart two with one name. */
  binderId?: string;
  note?: string;
  /** exact: the very printing was named. guess: the card was found but the printing is our pick. */
  match: 'exact' | 'guess' | 'none';
  /** A close name, offered when nothing matched. */
  hint?: string;
  /** Anything read differently from what the file said. */
  changed?: string;
  /** Which details the file itself gave. The others are only what's usual, so they can't tell two copies apart. */
  given?: ('finish' | 'condition' | 'lang')[];
  /** Set when it's the printing itself that's in doubt, not only the finish, language or condition. */
  otherPrint?: boolean;
  /** What the file said about the card, for comparing. */
  said?: string;
}
export interface ImportResult { format: string; rows: ImportRow[]; deckName?: string;
  /** Lines with a card but no usable quantity. They are left out. */
  badQty: { line: number; raw: string; qty: string }[];
  /** Lines that aren't cards and aren't headings, such as comments. They are left out. */
  aside: { line: number; raw: string; why: string }[];
  /** The commander, when the list didn't say but its place and the colors of everything else do. */
  lead?: string;
  /** A blank line that could be where the sideboard starts. */
  split?: { /** The first line after it. */ line: number; copies: number; /** Whether those cards were put in the sideboard. */ taken: boolean } }

/** Whole copies only. "4x" is fine, "2.5" and "?" are not. */
const readQty = (v: string): number | null => { const m = /^(\d{1,5})(?:\.0+)?\s*x?$/i.exec(v.trim()); return m ? +m[1] : null; };

export function parseCsv(text: string): string[][] {
  const first = text.slice(0, text.search(/\r?\n|$/));
  const count = (c: string) => first.split(c).length;
  const sep = count('\t') > count(',') ? '\t' : count(';') > count(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += ch;
    } else if (ch === '"' && cell === '') inQ = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const COLUMNS: Record<string, string[]> = {
  qty: ['quantity', 'count', 'qty', 'amount', 'regquantity', 'totalqty', 'quantityx', 'number of copies'],
  foilQty: ['foilquantity', 'foil quantity', 'foil count', 'foilcount'],
  name: ['name', 'card name', 'cardname', 'card', 'simple name', 'title'],
  set: ['set code', 'setcode', 'edition code', 'editioncode', 'set id', 'edition', 'set', 'expansion'],
  setName: ['set name', 'edition name', 'setname', 'edition', 'set', 'expansion'],
  number: ['collector number', 'card number', 'collectornumber', 'number', 'collector #', 'cardnumber', 'cn', 'collector no'],
  scryfall: ['scryfall id', 'scryfallid', 'scryfall_id', 'scryfall uuid'],
  board: ['board', 'section', 'zone', 'deck section', 'category', 'categories'], lead: ['commander', 'is commander'],
  finish: ['foil', 'finish', 'printing', 'is foil', 'foil/etched', 'variant'],
  condition: ['condition', 'cond'],
  lang: ['language', 'lang'],
  binder: ['binder name', 'folder name', 'binder', 'folder', 'list name', 'tags'],
  layout: ['binder layout'], binderId: ['binder id'], page: ['page'], side: ['side'], pocket: ['pocket'], divider: ['divider'], location: ['location'],
  note: ['note', 'notes', 'comment', 'comments'],
};

function readCondition(v: string, europeanScale = false): Condition | null {
  const s = v.toLowerCase().replace(/[^a-z]/g, '');
  // ManaBox and Dragon Shield grade as mint, near mint, excellent, good, light played, played, poor.
  if (europeanScale && s === 'played') return 'HP';
  if (/^(nm|m|mint|nearmint|nmm|nearmintmint|nearmintormint|)$/.test(s)) return 'NM';
  if (/^(lp|ex|sp|excellent|lightlyplayed|lightplayed|slightlyplayed|goodlightlyplayed|lightplay)$/.test(s)) return 'LP';
  if (/^(mp|gd|good|vg|moderatelyplayed|moderateplay|played|pl)$/.test(s)) return 'MP';
  if (/^(hp|heavilyplayed|heavyplay)$/.test(s)) return 'HP';
  if (/^(dmg|d|po|poor|damaged)$/.test(s)) return 'DMG';
  return null;
}
/** @returns null if it isn't a finish this app knows. */
function readFinish(v: string): Finish | null {
  const s = v.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^(|no|n|not|none|false|0|normal|regular|standard|(non|no|not|un)foils?(ed)?|traditionalnonfoil|nonholo)$/.test(s)) return 'nonfoil';
  if (/^(non|no|not)/.test(s)) return null;
  if (s.includes('etched')) return 'etched';
  return /^(yes|y|true|1|x|holo)$/.test(s) || s.includes('foil') ? 'foil' : null;
}
const LANG_BY_NAME = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [v.toLowerCase(), k]));
const LANG_ALIAS: Record<string, string> = {
  eng: 'en', english: 'en', jp: 'ja', jpn: 'ja', jap: 'ja', 日本語: 'ja', kr: 'ko', kor: 'ko', 한국어: 'ko', ger: 'de', deu: 'de', deutsch: 'de', fre: 'fr', fra: 'fr', français: 'fr', francais: 'fr',
  ita: 'it', italiano: 'it', sp: 'es', spa: 'es', esp: 'es', español: 'es', espanol: 'es', por: 'pt', ptbr: 'pt', portuguesebrazil: 'pt', português: 'pt', portugues: 'pt', rus: 'ru', русский: 'ru',
  cn: 'zhs', cs: 'zhs', chs: 'zhs', zh: 'zhs', zhcn: 'zhs', zhhans: 'zhs', chinese: 'zhs', chinesesimplified: 'zhs', tw: 'zht', ct: 'zht', cht: 'zht', zhtw: 'zht', zhhant: 'zht', chinesetraditional: 'zht',
  heb: 'he', lat: 'la', ara: 'ar', san: 'sa', phyrexian: 'ph',
};
/** @returns '' if none is given, or null if it isn't a language this app knows. */
function readLang(v: string): string | null {
  const t = v.trim().toLowerCase(), s = t.replace(/[^\p{L}]/gu, '');
  if (!s) return t ? null : '';
  return s in LANGS ? s : LANG_BY_NAME[t] ?? LANG_ALIAS[s] ?? null;
}

const setNames = new WeakMap<CardDB, Map<string, string>>();
function setCode(db: CardDB, v: string): string | undefined {
  if (!v) return undefined;
  const direct = db.set(v.trim());
  if (direct) return direct.code;
  let m = setNames.get(db);
  if (!m) setNames.set(db, (m = new Map(db.sets.map((s) => [plain(s.name).replace(/[^a-z0-9]/g, ''), s.code]))));
  const key = plain(v).replace(/[^a-z0-9]/g, '');
  // Some apps write "Extras: Dominaria" or "Magic 2010" for names Scryfall spells differently.
  return m.get(key) ?? m.get(key.replace(/^extras/, '')) ?? m.get(key.replace(/^commander(\d{4})$/, 'commander$1'));
}

/** Halves of a split card come as "Wear/Tear" or "Wear // Tear", and Arena writes A- before a card it has changed. */
const cardNamed = (db: CardDB, name: string): Card | undefined => {
  const two = name.split(/\s*\/+\s*/);
  return db.byName(name) ?? (two.length > 1 ? db.byName(two.join(' // ')) ?? db.byName(two[0]) : undefined) ?? (/^A-/.test(name) ? db.byName(name.slice(2)) : undefined);
};
export interface Found { print?: Printing; match: ImportRow['match']; hint?: string;
  /** What in the row didn't agree with the printing we picked. */
  conflict?: string }
const norm = (n: string) => n.trim().toLowerCase().replace(/^0+(?=\d)/, '');

/** Find the printing a row describes, checking everything it says about the card. Anything that doesn't agree is reported. */
export function findPrinting(db: CardDB, o: { id?: string; set?: string; number?: string; name?: string; finish?: Finish; foreign?: boolean }): Found {
  const card = o.name ? cardNamed(db, o.name) : undefined;
  const is = (p: Printing) => `${p.card.name.split(' // ')[0]} (${p.set.code.toUpperCase()} ${p.number})`;
  const byId = o.id && db.printById(o.id);
  if (byId) return { print: byId, match: 'exact', ...(card && card !== byId.card ? { conflict: `the name says ${o.name}, but its Scryfall ID is ${is(byId)}` } : {}) };
  const code = o.set ? setCode(db, o.set) : undefined;
  if (code && o.number) {
    const p = db.printBySetNumber(code, o.number);
    // Some cards share a name or a front name, and the set and number say which.
    if (p && (!o.name || card === p.card || [p.card.name, p.card.faces?.[0].name ?? ''].some((n) => plain(n) === plain(o.name!).trim()))) return { print: p, match: 'exact' };
    if (p && !card) {
      // A misspelled name is fine if it's close. A translated one can't be checked, so the set and number decide.
      if (o.foreign || (nameIndex(db).match(o.name!, 5).find((m) => m.card === p.card)?.score ?? 0) > 0.75) return { print: p, match: 'exact' };
      return { match: 'none', hint: p.card.name };
    }
  }
  if (!card) {
    const near = o.name ? nameIndex(db).match(o.name, 1)[0] : undefined;
    return { match: 'none', hint: near && near.score > 0.72 ? near.card.name : undefined };
  }
  const fits = (p: Printing) => !o.finish || !!(p.finishes & FINISH_BIT[o.finish]);
  const all = card.prints.map((i) => db.printing(i));
  const inSet = code ? all.filter((p) => p.set.code === code) : [];
  if (inSet.length) {
    const print = inSet.find(fits) ?? inSet[0];
    if (o.number && norm(print.number) !== norm(o.number)) return { print, match: 'guess', conflict: `there is no ${card.name.split(' // ')[0]} numbered ${o.number} in ${print.set.name}, so it’s read as ${print.number}` };
    return { print, match: inSet.length === 1 ? 'exact' : 'guess' };
  }
  const d = db.defaultPrinting(card);
  const print = fits(d) ? d : all.find(fits) ?? d;
  if (o.set) return { print, match: 'guess', conflict: `${code ? `${card.name.split(' // ')[0]} isn’t in ${db.set(code)!.name} (${code.toUpperCase()})` : `“${o.set}” isn’t a set this app knows`}, so it’s read as ${print.set.name} ${print.number}` };
  return { print, match: all.length === 1 ? 'exact' : 'guess' };
}

/** A finish the printing doesn't come in is corrected to one that it does. */
export function realFinish(p: Printing | undefined, f: Finish): Finish {
  if (!p || p.finishes & FINISH_BIT[f]) return f;
  if (f !== 'nonfoil') { if (p.finishes & FINISH_BIT.foil) return 'foil'; if (p.finishes & FINISH_BIT.etched) return 'etched'; }
  return p.finishes & FINISH_BIT.nonfoil ? 'nonfoil' : p.finishes & FINISH_BIT.foil ? 'foil' : 'etched';
}

const finishWord = (f: Finish) => (f === 'nonfoil' ? 'regular' : f);
const noSuchFinish = (asked: Finish, real: Finish) => `this printing doesn’t come in ${finishWord(asked)}, so it’s logged as ${finishWord(real)}`;

function importCsv(db: CardDB, table: string[][]): ImportResult {
  const head = table[0].map((h) => h.trim().toLowerCase().replace(/^\ufeff/, ''));
  const used = new Set<number>();
  const col: Record<string, number> = {};
  for (const [field, names] of Object.entries(COLUMNS)) {
    for (const n of names) {
      const i = head.findIndex((h, k) => h === n && !used.has(k));
      if (i >= 0) { col[field] = i; used.add(i); break; }
    }
  }
  const has = (h: string) => head.includes(h);
  const format = has('manabox id') || (has('binder type') && has('misprint')) ? 'ManaBox' : has('tradelist count') && has('edition') ? (has('collector number') ? 'Moxfield' : 'Deckbox')
    : has('folder name') ? 'Dragon Shield' : has('simple name') ? 'TCGplayer' : has('scryfall oracle id') ? 'Archidekt' : 'spreadsheet';
  const rows: ImportRow[] = [];
  const badQty: ImportResult['badQty'] = [], aside: ImportResult['aside'] = [];
  const european = format === 'ManaBox' || format === 'Dragon Shield';
  table.slice(1).forEach((r, i) => {
    // Our own exports put ' before text that a spreadsheet might run as a formula. Take it off again.
    const get = (f: string) => (col[f] === undefined ? '' : (r[col[f]] ?? '').trim().replace(/^'(?=[=+@-])/, ''));
    const name = get('name');
    const before = rows.length + badQty.length, nothing = (why: string) => { if (rows.length + badQty.length === before && r.some((x) => x.trim())) aside.push({ line: i + 2, raw: r.filter((x) => x.trim()).join(', '), why }); };
    if (!name && !get('scryfall')) { nothing('no card name'); return; }
    const read = readFinish(get('finish')), lang = readLang(get('lang')), condition = readCondition(get('condition'), european);
    // A column called Printing or Variant may hold all sorts of things, so only a foil column is expected to make sense.
    const oddFinish = read === null && !['printing', 'variant'].includes(head[col.finish]);
    const raw = name || get('scryfall');
    const said = [name, get('set') || get('setName'), get('number') && `#${get('number')}`, get('finish'), get('lang'), get('condition')].filter(Boolean).join(', ');
    const spot = { page: +get('page') || undefined, side: get('side').toLowerCase(), pocket: +get('pocket') || undefined, divider: get('divider') };
    const place = cleanPlace(spot) ?? readPlace(get('location')), noPlace = !place && (get('page') || get('pocket')) ? `page “${get('page')}”, pocket “${get('pocket')}” can’t be used, so it has no location` : '';
    /** One line to log. Foils and regular copies on the same line are checked separately, because a printing may only come in one of them. */
    const add = (qty: number, finish: Finish, foils: boolean) => {
      const found = findPrinting(db, { id: get('scryfall'), set: get('set') || get('setName'), number: get('number'), name: name.replace(/\s+\((?:Borderless|Showcase|Extended Art|Foil Etched|Retro Frame|Full Art)\)$/i, ''), finish, foreign: !!lang && lang !== 'en' });
      const real = realFinish(found.print, finish);
      const notes = [found.conflict, !foils && oddFinish && `finish “${get('finish')}” read as regular`, lang === null && `language “${get('lang')}” read as ${LANGS[found.print?.lang ?? 'en']}`,
        condition === null && `condition “${get('condition')}” read as near mint`, found.print && real !== finish && noSuchFinish(finish, real), noPlace].filter(Boolean);
      rows.push({
        line: i + 2, raw, qty, print: found.print, match: found.match, hint: found.hint, finish: real,
        condition: condition ?? 'NM', lang: lang || (found.print?.lang ?? 'en'),
        given: [...(foils || get('finish') ? ['finish' as const] : []), ...(get('condition') ? ['condition' as const] : []), ...(get('lang') ? ['lang' as const] : [])],
        binder: get('binder') || undefined, ...(boardOf(get('board'), get('lead')) ? { board: boardOf(get('board'), get('lead')) } : {}), note: get('note') || undefined, ...(place && get('binder') ? { place } : {}), ...(get('layout') ? { layout: get('layout') } : {}), ...(get('binder') && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(get('binderId')) ? { binderId: get('binderId').toLowerCase() } : {}), said: `${said}${foils ? ', foil' : ''}`,
        ...(notes.length ? { changed: notes.join('; ') } : {}), ...(found.conflict ? { otherPrint: true } : {}),
      });
    };
    // Each quantity column is checked on its own. A file that only counts foils has no regular copies.
    const count = (field: 'qty' | 'foilQty', alone: number): number => {
      const text = get(field);
      if (col[field] === undefined) return alone;
      const n = readQty(text);
      if (n !== null) return n;
      const other = get(field === 'qty' ? 'foilQty' : 'qty');
      if (text !== '' || !other) badQty.push({ line: i + 2, raw: `${raw}${field === 'foilQty' ? ' (foil)' : ''}`, qty: text });
      return 0;
    };
    const qty = count('qty', col.foilQty === undefined ? 1 : 0);
    const foilQty = col.foilQty === undefined ? 0 : count('foilQty', 0);
    if (qty > 0) add(qty, read ?? 'nonfoil', false);
    if (foilQty > 0) add(foilQty, read === 'etched' ? 'etched' : 'foil', true);
    nothing('a quantity of 0');
  });
  return { format, rows, badQty, aside };
}

/** Where a spreadsheet says a card goes. A list of categories counts if any of them says. */
const boardOf = (v: string, lead: string): Board | undefined => {
  if (/^(true|yes|1|x)$/i.test(lead)) return 'command';
  const all = v.split(/[,;]/).flatMap((x) => headingOf(x.trim()) ?? []).filter((b) => b !== 'token') as Board[];
  return all.find((b) => b !== 'main') ?? all[0];
};
/** Copies a deck needs in play but that aren't part of it. */
type Heading = Board | 'token';
const SECTION: [RegExp, Heading][] = [
  [/^(commanders?|command zone|oathbreaker|signature spell)$/i, 'command'],
  [/^(deck|main|main ?deck|mainboard|creatures?|instants?|sorcer(y|ies)|artifacts?|enchantments?|planeswalkers?|lands?|battles?|spells|other|others)$/i, 'main'],
  [/^(side ?board|side|companion)$/i, 'side'],
  [/^(maybe ?board|considering|maybe|wish ?list)$/i, 'maybe'],
  [/^(tokens?|emblems?|tokens? (and|&) (emblems?|extras?))$/i, 'token'],
];

/** "// Lands", "Lands (36)", "Lands:" and ManaBox's "[LANDS]" are all the same heading. */
const BRACKETED = /^\[\s*([^\]]+?)\s*\]\s*:?\s*(?:\(?\d+\)?)?$/;
const headingOf = (line: string): Heading | undefined => { const h = (BRACKETED.exec(line)?.[1] ?? line).replace(/^[=~*_-]+\s*|\s*[=~*_-]+$/g, '').replace(/\s*(?:\(\d+\)|[:-]\s*\d+)$/, '').replace(/:$/, ''); return SECTION.find(([re]) => re.test(h))?.[1]; };

/** Puts the ways other apps write one line into the one this reads: "4 Lightning Bolt (M10) 146 *F*". */
function tidy(db: CardDB, line: string): { line: string; board?: Board } {
  let board: Board | undefined, foil = '', s = line;
  const known = (c: string) => !!db.set(c);
  // XMage and Deckstats put the printing first: "1 [CMR:472] Sol Ring", "1 [CMR#472] Sol Ring".
  s = s.replace(/^(\d+\s*x?\s+)?\[([A-Za-z0-9]{2,6})(?:[:#]([^\]\s]+))?\]\s*(.+)$/, (all, n = '', set, num, rest) => {
    const at = rest.search(/\s+(?:#|\*|\[|\^)/), name = at < 0 ? rest : rest.slice(0, at);
    return known(set) || num ? `${n}${name} (${set})${num ? ` ${num}` : ''}${at < 0 ? '' : rest.slice(at)}` : all;
  });
  // MTGGoldfish puts it last: "1 Sol Ring <472> [CMR] (F)". MythicHub's is "1 Sol Ring [CMR] #472 foil".
  s = s.replace(/^(.*?)\s*(?:<([^>]*)>)?\s*\[([A-Za-z0-9]{2,6})\](?:\s*#(\S+))?(\s+\(?(?:F|E|foil|etched)\)?)?$/i, (all, head, mark, set, num, end = '') => (known(set) && !/\([A-Za-z0-9_]{2,6}\)/.test(head) ? `${head} (${set})${num ?? (/^\d+\w?$/.test(mark ?? '') ? mark : '') ? ` ${num ?? mark}` : ''}${end}` : all));
  // Deckstats marks the commander in a comment, and Moxfield's tags may have spaces in them. Nothing after a # is part of the card.
  s = s.replace(/\s+#\s*(.*)$/, (_, rest) => { if (/^!\s*commander\b/i.test(rest)) board = 'command'; return /\*[FE]\*/i.test(rest) ? ` ${/\*[FE]\*/i.exec(rest)![0]}` : ''; });
  // TappedOut's marks: *CMDR*, *F*, *f-etch*, *f-pre*, and others for condition and language.
  s = s.replace(/\s*\*([A-Za-z-]{1,8})\*/g, (_, m) => { const k = m.toLowerCase(); if (/^(cmdr|commander)$/.test(k)) board = 'command'; else if (/etch|^e$/.test(k)) foil = ' *E*'; else if (/^f/.test(k)) foil ||= ' *F*'; return ''; });
  s = s.replace(/\s+\(?(foil|etched)\)?$/i, (_, k) => { foil = /etched/i.test(k) ? ' *E*' : ' *F*'; return ''; }).replace(/\s+\((F|E)\)$/, (_, k) => { foil = ` *${k}*`; return ''; });
  // "(C21:234)"
  s = s.replace(/\(([A-Za-z0-9]{2,6}):([^)\s]+)\)/, '($1) $2');
  // The name itself may have ended in one of these words. If what's left isn't a card and the line as it was is, leave it alone.
  return { line: s + foil, ...(board ? { board } : {}) };
}

/** Deck files from Magic Online (.dek) and Cockatrice (.cod), as lines of text. */
function fromXml(text: string): string | undefined {
  if (!/<(?:cockatrice_deck|Deck)\b/i.test(text.slice(0, 2000))) return undefined;
  const of = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, h, n) => (d || h ? String.fromCodePoint(Math.min(0x10ffff, parseInt(d ?? h, d ? 10 : 16))) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: '’' } as Record<string, string>)[n] ?? all));
  const attr = (tag: string, k: string) => { const m = new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? of(m[1] ?? m[2]) : ''; };
  const out: string[] = [], name = /<deckname>([^<]+)<\/deckname>/i.exec(text)?.[1];
  if (name?.trim()) out.push(`Name ${of(name).trim()}`);
  let zone = 'main';
  for (const [tag] of text.matchAll(/<(?:zone|cards?)\b[^>]*>/gi)) {
    if (/^<zone/i.test(tag)) { zone = attr(tag, 'name').toLowerCase(); continue; }
    if (zone.startsWith('token')) continue;
    const set = attr(tag, 'setShortName'), num = attr(tag, 'collectorNumber'), n = attr(tag, 'Quantity') || attr(tag, 'number') || '1';
    if (attr(tag, 'Name')) out.push(`${/true/i.test(attr(tag, 'Sideboard')) || zone === 'side' ? 'SB: ' : ''}${n} ${attr(tag, 'Name')}${set ? ` (${set})${num ? ` ${num}` : ''}` : ''}`);
  }
  return out.join('\n');
}

/**
 * Read a list typed or exported as plain text. Every line that isn't blank ends up as a card, a heading, or something the user is shown.
 * @param split whether cards after the last blank line are the sideboard, when the user has said
 */
export function importText(db: CardDB, text: string, split?: boolean): ImportResult {
  const rows: ImportRow[] = [];
  const badQty: ImportResult['badQty'] = [], aside: ImportResult['aside'] = [];
  let board: Board = 'main', tokens = false;
  let deckName: string | undefined;
  let explicit = false, underHeading = 0;
  /** A blank line since the last card, and the cards that had one before them. */
  let blank = false;
  const gaps: number[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()), mainAt = lines.findLastIndex((l) => headingOf(l.replace(/^(\/\/|#+)\s*/, '')) === 'main');
  lines.forEach((lineRaw, i) => {
    let line = lineRaw;
    if (!line) { blank ||= rows.length > 0; return; }
    if (/^about:?$/i.test(line)) return;
    if (/^(?:LAYOUT (?:MAIN|SIDEBOARD):|AUTHOR:)/.test(line)) return;
    if (/^NAME:/.test(line) && deckName === undefined) { deckName = line.slice(5).trim() || undefined; return; }
    if (/^name\s+/i.test(line) && !rows.length && deckName === undefined && !db.byName(line)) { deckName = line.replace(/^name\s+/i, ''); return; }
    const note = /^(\/\/|#+)\s*/.exec(line), sec = headingOf(note ? line.slice(note[0].length) : line);
    if (sec === 'token') { tokens = true; aside.push({ line: i + 1, raw: line, why: 'a heading for tokens' }); blank = false; return; }
    if (sec) { tokens = false; board = sec; explicit = true; blank = false; underHeading = rows.length; return; }
    // Anything else alone in square brackets is the writer's own heading, such as [Ramp]. It ends the command zone, and otherwise changes nothing.
    if (BRACKETED.test(line) && !db.byName(line)) { aside.push({ line: i + 1, raw: line, why: 'a heading' }); if (board === 'command') board = 'main'; tokens = false; explicit = true; blank = false; return; }
    if (note) { aside.push({ line: i + 1, raw: line, why: 'a comment' }); return; }
    if (tokens) { aside.push({ line: i + 1, raw: line, why: 'a token' }); return; }
    // "Mana Rocks (5)" and "Removal:" are headings of someone's own too, as long as no card is called that.
    if (/^\D.*(?:\(\d+\)|:)$/.test(line) && !/^SB:/i.test(line) && !db.byName(line.replace(/\s*(?:\(\d+\)|:)$/, ''))) { aside.push({ line: i + 1, raw: line, why: 'a heading' }); if (board === 'command') board = 'main'; explicit = true; blank = false; return; }
    if (blank) {
      // A command zone is only ever a card or two, so what follows it is the deck, unless the list says where that starts.
      if (board === 'command' && rows.length > underHeading && mainAt < i) board = 'main';
      gaps.push(rows.length); blank = false;
    }
    // "SB: 2 Duress" marks one sideboard card.
    let rowBoard = board;
    const sb = /^SB:\s*/i.exec(line);
    if (sb) { rowBoard = 'side'; explicit = true; line = line.slice(sb[0].length); }
    const neat = tidy(db, line); line = neat.line; if (neat.board) { rowBoard = neat.board; explicit = true; }

    const m = /^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+[([]([A-Za-z0-9_]{2,6})[)\]](?:\s+([A-Za-z0-9★†Φ_-]+))?)?((?:\s+(?:\*[FE]\*|\^[^^]*\^|\[[^\]]*\]|#\S+|F))*)$/.exec(line);
    if (!m) { rows.push({ line: i + 1, raw: lineRaw, said: lineRaw, qty: 1, print: undefined, match: 'none', finish: 'nonfoil', condition: 'NM', lang: 'en', board: rowBoard }); return; }
    const tail = m[5] ?? '';
    const finish: Finish = /\*E\*/.test(tail) ? 'etched' : /\*F\*|\sF\b/.test(tail) ? 'foil' : 'nonfoil';
    if (/\[[^\]]*commander/i.test(tail)) rowBoard = 'command';
    else if (/\[[^\]]*sideboard/i.test(tail)) rowBoard = 'side';
    else if (/\[[^\]]*maybeboard/i.test(tail)) rowBoard = 'maybe';
    let qty = m[1] === undefined ? 1 : readQty(m[1]);
    if (!qty) { badQty.push({ line: i + 1, raw: line, qty: m[1] }); return; }
    // A few names start with a number, such as 1996 World Champion.
    const name = m[1] && db.byName(`${m[1]} ${m[2]}`) ? `${m[1]} ${m[2]}` : m[2];
    if (name !== m[2]) qty = 1;
    let found = findPrinting(db, { name, set: m[3], number: m[4], finish });
    // "Name (SET)" might really be part of the name.
    if (!found.print && m[3]) { const again = findPrinting(db, { name: line.replace(/^\d+\s*x?\s+/, ''), finish }); if (again.print) found = again; }
    const real = realFinish(found.print, finish);
    const notes = [found.conflict, found.print && real !== finish && noSuchFinish(finish, real)].filter(Boolean);
    rows.push({
      line: i + 1, raw: line, said: line, qty, print: found.print, match: found.match, hint: found.hint,
      finish: real, condition: 'NM', lang: found.print?.lang ?? 'en', board: rowBoard, given: /\*[FE]\*|\sF\b/.test(tail) ? ['finish'] : [], ...(notes.length ? { changed: notes.join('; ') } : {}), ...(found.conflict ? { otherPrint: true } : {}),
    });
  });
  // Magic Online writes a whole deck, a blank line, then the sideboard. A blank line anywhere else may only be there to make the list easier to read.
  const at = explicit ? undefined : gaps.at(-1), sum = (l: ImportRow[]) => l.reduce((n, r) => n + r.qty, 0);
  let option: ImportResult['split'];
  if (at !== undefined) {
    const before = sum(rows.slice(0, at)), after = sum(rows.slice(at));
    if (before >= 40 && before + after !== 100 && (after <= 15 || gaps.length === 1)) {
      const taken = split ?? (before >= 60 && after <= 15);
      option = { line: rows[at].line, copies: after, taken };
      if (taken) for (const r of rows.slice(at)) if (r.board === 'main') r.board = 'side';
    }
  }
  const lead = explicit || option?.taken ? undefined : leadOf(rows, gaps);
  return { format: 'card list', rows, deckName, badQty, aside, ...(lead ? { lead } : {}), ...(option ? { split: option } : {}) };
}

/**
 * Some apps write a Commander deck with nothing to say who leads it: the commander is just first, or last after a blank line. It's taken for that
 * only if the deck has 100 cards and every one of them fits its colors. A list in alphabetical order says nothing by its order.
 */
function leadOf(rows: ImportRow[], gaps: number[]): string | undefined {
  if (rows.some((r) => !r.print || r.board !== 'main') || rows.reduce((n, r) => n + r.qty, 0) !== 100) return undefined;
  const fits = (l: ImportRow[]) => { const colors = l.reduce((n, r) => n | r.print!.card.identity, 0); return l.length > 0 && l.length < 3 && l.every((r) => r.qty === 1 && canBeCommander(r.print!.card, 'commander')) && rows.every((r) => !(r.print!.card.identity & ~colors)); };
  const names = rows.map((r) => r.print!.card.index), sorted = names.every((n, i) => !i || names[i - 1] <= n);
  const end = gaps.length ? rows.slice(gaps.at(-1)) : [], start = gaps.length ? rows.slice(0, gaps[0]) : [], got = fits(end) ? end : fits(start) ? start : !sorted && fits(rows.slice(0, 1)) ? rows.slice(0, 1) : undefined;
  if (!got) return undefined;
  for (const r of got) r.board = 'command';
  return got.map((r) => r.print!.card.name.split(' // ')[0]).join(' and ');
}

export function importAny(db: CardDB, text: string, split?: boolean): ImportResult {
  text = text.replace(/^\ufeff/, '').replace(/^"?sep=.(?:")?\r?\n/i, '');
  const xml = fromXml(text);
  if (xml !== undefined) return { ...importText(db, xml, split), format: 'deck file' };
  const table = parseCsv(text);
  const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const known = (f: string) => COLUMNS[f].some((n) => head.includes(n));
  if (table.length > 1 && head.length > 1 && (known('name') || known('scryfall'))) return importCsv(db, table);
  return importText(db, text, split);
}
