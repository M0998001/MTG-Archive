// Reads collections and deck lists from other apps.
import { FINISH_BIT, plain, type CardDB, type Finish, type Printing } from './cards.ts';
import { nameIndex } from './names.ts';
import { LANGS, type Board, type Condition } from '../store/types.ts';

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
  note?: string;
  /** exact: the very printing was named. guess: the card was found but the printing is our pick. */
  match: 'exact' | 'guess' | 'none';
  /** A close name, offered when nothing matched. */
  hint?: string;
  /** Anything read differently from what the file said. */
  changed?: string;
}
export interface ImportResult { format: string; rows: ImportRow[]; deckName?: string;
  /** Lines with a card but no usable quantity. They are left out. */
  badQty: { line: number; raw: string; qty: string }[] }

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
  finish: ['foil', 'finish', 'printing', 'is foil', 'foil/etched', 'variant'],
  condition: ['condition', 'cond'],
  lang: ['language', 'lang'],
  binder: ['binder name', 'folder name', 'binder', 'folder', 'list name', 'tags'],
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
function readFinish(v: string): Finish {
  const s = v.toLowerCase();
  if (s.includes('etched')) return 'etched';
  if (!s || /^(no|false|0|normal|non-?foil|regular|nonfoil)$/.test(s)) return 'nonfoil';
  return /foil|yes|true|1/.test(s) ? 'foil' : 'nonfoil';
}
const LANG_BY_NAME = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [v.toLowerCase(), k]));
function readLang(v: string, fallback: string): string {
  const s = v.trim().toLowerCase();
  if (!s) return fallback;
  if (s in LANGS) return s;
  return LANG_BY_NAME[s] ?? ({ jp: 'ja', kr: 'ko', cn: 'zhs', tw: 'zht', 'chinese simplified': 'zhs', 'chinese traditional': 'zht', chinese: 'zhs', 'portuguese (brazil)': 'pt', sp: 'es', 'zh-cn': 'zhs', 'zh-tw': 'zht' } as Record<string, string>)[s] ?? fallback;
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

export interface Found { print?: Printing; match: ImportRow['match']; hint?: string;
  /** What in the row didn't agree with the printing we picked. */
  conflict?: string }
const norm = (n: string) => n.trim().toLowerCase().replace(/^0+(?=\d)/, '');

/** Find the printing a row describes, checking everything it says about the card. Anything that doesn't agree is reported. */
export function findPrinting(db: CardDB, o: { id?: string; set?: string; number?: string; name?: string; finish?: Finish; foreign?: boolean }): Found {
  const card = o.name ? db.byName(o.name) : undefined;
  const is = (p: Printing) => `${p.card.name.split(' // ')[0]} (${p.set.code.toUpperCase()} ${p.number})`;
  const byId = o.id && db.printById(o.id);
  if (byId) return { print: byId, match: 'exact', ...(card && card !== byId.card ? { conflict: `the name says ${o.name}, but its Scryfall ID is ${is(byId)}` } : {}) };
  const code = o.set ? setCode(db, o.set) : undefined;
  if (code && o.number) {
    const p = db.printBySetNumber(code, o.number);
    if (p && (!o.name || card === p.card)) return { print: p, match: 'exact' };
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
  const badQty: ImportResult['badQty'] = [];
  const european = format === 'ManaBox' || format === 'Dragon Shield';
  table.slice(1).forEach((r, i) => {
    // Our own exports put ' before text that a spreadsheet might run as a formula. Take it off again.
    const get = (f: string) => (col[f] === undefined ? '' : (r[col[f]] ?? '').trim().replace(/^'(?=[=+@-])/, ''));
    const name = get('name');
    if (!name && !get('scryfall')) return;
    const finish = readFinish(get('finish'));
    const found = findPrinting(db, { id: get('scryfall'), set: get('set') || get('setName'), number: get('number'), name: name.replace(/\s+\((?:Borderless|Showcase|Extended Art|Foil Etched|Retro Frame|Full Art)\)$/i, ''), finish, foreign: !['en', ''].includes(readLang(get('lang'), '')) });
    const condition = readCondition(get('condition'), european);
    const real = realFinish(found.print, finish);
    const notes = [found.conflict, condition === null && `condition “${get('condition')}” read as near mint`, found.print && real !== finish && `this printing has no ${finish === 'nonfoil' ? 'nonfoil' : finish} version, so it’s logged as ${real}`].filter(Boolean);
    const base = {
      line: i + 2, raw: name || get('scryfall'), print: found.print, match: found.match, hint: found.hint,
      condition: condition ?? 'NM', lang: readLang(get('lang'), found.print?.lang ?? 'en'),
      binder: get('binder') || undefined, note: get('note') || undefined, ...(notes.length ? { changed: notes.join('; ') } : {}),
    };
    // Each quantity column is checked on its own. A file that only counts foils has no regular copies.
    const count = (field: 'qty' | 'foilQty', alone: number): number => {
      const text = get(field);
      if (col[field] === undefined) return alone;
      const n = readQty(text);
      if (n !== null) return n;
      const other = get(field === 'qty' ? 'foilQty' : 'qty');
      if (text !== '' || !other) badQty.push({ line: i + 2, raw: `${base.raw}${field === 'foilQty' ? ' (foil)' : ''}`, qty: text });
      return 0;
    };
    const qty = count('qty', col.foilQty === undefined ? 1 : 0);
    const foilQty = col.foilQty === undefined ? 0 : count('foilQty', 0);
    if (qty > 0) rows.push({ ...base, qty, finish: real });
    if (foilQty > 0) rows.push({ ...base, qty: foilQty, finish: realFinish(found.print, 'foil') });
  });
  return { format, rows, badQty };
}

const SECTION: [RegExp, Board][] = [
  [/^(commanders?|command zone|oathbreaker|signature spell)$/i, 'command'],
  [/^(deck|main|main ?deck|mainboard|creatures?|instants?|sorcer(y|ies)|artifacts?|enchantments?|planeswalkers?|lands?|battles?|spells)$/i, 'main'],
  [/^(side ?board|side|companion)$/i, 'side'],
  [/^(maybe ?board|considering|maybe)$/i, 'maybe'],
];

export function importText(db: CardDB, text: string): ImportResult {
  const rows: ImportRow[] = [];
  const badQty: ImportResult['badQty'] = [];
  let board: Board = 'main';
  let deckName: string | undefined;
  let explicit = false;
  let blankAfterCards = false;
  text.split(/\r?\n/).forEach((lineRaw, i) => {
    let line = lineRaw.trim();
    if (!line) { if (rows.length) blankAfterCards = true; return; }
    if (/^name\s+/i.test(line) && !rows.length) { deckName = line.replace(/^name\s+/i, ''); return; }
    if (/^(about|\/\/|#)/i.test(line)) {
      line = line.replace(/^(\/\/|#+)\s*/, '');
      if (!SECTION.some(([re]) => re.test(line.replace(/\s*\(\d+\)$/, '').replace(/:$/, '')))) return;
    }
    const heading = line.replace(/\s*\(\d+\)$/, '').replace(/:$/, '');
    const sec = SECTION.find(([re]) => re.test(heading));
    if (sec) { board = sec[1]; explicit = true; blankAfterCards = false; return; }
    // "SB: 2 Duress" marks one sideboard card.
    let rowBoard = board;
    const sb = /^SB:\s*/i.exec(line);
    if (sb) { rowBoard = 'side'; line = line.slice(sb[0].length); }
    // MTGO exports separate the sideboard with just a blank line.
    else if (!explicit && blankAfterCards && board === 'main' && rows.length >= 15) { board = rowBoard = 'side'; }

    const m = /^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+[([]([A-Za-z0-9_]{2,6})[)\]](?:\s+([A-Za-z0-9★†-]+))?)?((?:\s+(?:\*[FE]\*|\^[^^]*\^|\[[^\]]*\]|#\S+|F))*)$/.exec(line);
    if (!m) return;
    const tail = m[5] ?? '';
    const finish: Finish = /\*E\*/.test(tail) ? 'etched' : /\*F\*|\sF\b/.test(tail) ? 'foil' : 'nonfoil';
    if (/\[[^\]]*commander/i.test(tail)) rowBoard = 'command';
    else if (/\[[^\]]*sideboard/i.test(tail)) rowBoard = 'side';
    else if (/\[[^\]]*maybeboard/i.test(tail)) rowBoard = 'maybe';
    const qty = m[1] === undefined ? 1 : readQty(m[1]);
    if (qty === null) { badQty.push({ line: i + 1, raw: line, qty: m[1] }); return; }
    let found = findPrinting(db, { name: m[2], set: m[3], number: m[4], finish });
    // "Name (SET)" might really be part of the name.
    if (!found.print && m[3]) { const again = findPrinting(db, { name: line.replace(/^\d+\s*x?\s+/, ''), finish }); if (again.print) found = again; }
    rows.push({
      line: i + 1, raw: line, qty, print: found.print, match: found.match, hint: found.hint,
      finish: realFinish(found.print, finish), condition: 'NM', lang: found.print?.lang ?? 'en', board: rowBoard, ...(found.conflict ? { changed: found.conflict } : {}),
    });
  });
  return { format: 'card list', rows: rows.filter((r) => r.qty > 0), deckName, badQty };
}

export function importAny(db: CardDB, text: string): ImportResult {
  text = text.replace(/^\ufeff/, '').replace(/^"?sep=.(?:")?\r?\n/i, '');
  const table = parseCsv(text);
  const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const known = (f: string) => COLUMNS[f].some((n) => head.includes(n));
  if (table.length > 1 && head.length > 1 && (known('name') || known('scryfall'))) return importCsv(db, table);
  return importText(db, text);
}
