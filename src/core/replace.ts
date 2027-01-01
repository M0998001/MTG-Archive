// Finding a card to play in place of one the user doesn't have, and saying what it gives up.
import type { Deck, DeckCard } from '../store/types.ts';
import { lineKey } from '../store/merge.ts';
import { CARD, frontType, mainType, subtypes, type Card, type CardDB } from './cards.ts';
import { checkDeck, isBasic, ruleFor } from './formats.ts';
import { analyze, mentions, ranked, rolesOf, ROLES, themesOf, themeName, type Role } from './suggest.ts';

export interface Replacement {
  card: Card;
  /** How many copies to swap: what's missing, or fewer if that's all there is. */
  n: number;
  /** Copies free to use. */
  spare: number;
  /** What it keeps, and what it gives up. Only what can be read off the two cards. */
  keeps: string[];
  loses: string[];
}
type List = Pick<Deck, 'cards' | 'format'>;

/** Whether looking makes sense: a commander decides what the deck is, and nothing stands in for a basic land. */
export const replaceable = (db: CardDB, line: DeckCard) => { const c = db.card(line.oid); return !!c && line.board !== 'command' && line.board !== 'maybe' && !isBasic(c); };

const THINGS = ['creature', 'planeswalker', 'artifact', 'enchantment', 'land', 'player'] as const;
const less = (cards: DeckCard[], line: DeckCard, n: number) => cards.flatMap((c) => (lineKey(c) !== lineKey(line) ? c : c.qty > n ? { ...c, qty: c.qty - n } : []));

const PLAIN = /^(?:creatures?|planeswalkers?|artifacts?|enchantments?|lands?|permanents?|players?|opponents?|battles?|nonland|or|and|and\/or|other|another|a|an|up|to|one|two|three)$/;
interface Reach { can: Set<string>; /** The wording, if it's choosy about which ones. */ only?: string }
/** The parts of a card's text that get rid of something. "Target creature loses flying" isn't one. */
const removing = (c: Card) => c.text.split(/[.;\n•]/).filter((s) => /\b(?:destroys?|exiles?|fights?|sacrifices?)\b|\bdeals?\b.*\bdamage\b|[-−+][\dX]+\/[-−][\dX]+|\breturn\b.*\bhand\b|\bon (?:top|the bottom) of\b.*\blibrary\b/i.test(s));
/** What a card's removal can be pointed at, read from "target …". Undefined if that can't be read. */
export function reach(c: Card): Reach | undefined {
  const can = new Set<string>(); let only: string | undefined, raw: string | undefined, open = false;
  for (const s of removing(c)) {
    for (const m of s.matchAll(/\btarget ((?:[\w’'-]+,? (?:or )?){0,6}?(?:creature|planeswalker|artifact|enchantment|land|permanent|player|opponent)s?\b(?:(?:,| or|, or) (?:creature|planeswalker|artifact|enchantment|land|player|opponent)\b)*)((?: an opponent controls| you don['’]t control)?(?: with (?:mana value|power|toughness|flying)[^.,;]*)?)/gi)) {
      const words = `${m[1]}${m[2]}`.toLowerCase(), head = m[1].toLowerCase();
      // Your own things, spells on the stack and cards in a graveyard aren't what removal is for.
      if (/^(?:,? (?:or|and) [\w-]+)* (?:you control|you own|spell|card)\b/i.test(s.slice(m.index + m[0].length)) || /\bspell\b/.test(head)) continue;
      for (const t of THINGS) if (new RegExp(`(?<!non)\\b${t}`).test(head)) can.add(t);
      if (/opponent/.test(head)) can.add('player');
      if (/permanent/.test(head)) for (const t of THINGS) if (t !== 'player' && !head.includes(`non${t}`)) can.add(t);
      // Any word that isn't a kind of card narrows it, such as "nonblack", "tapped" or "multicolored".
      const choosy = / with /.test(words) || head.split(/[\s,]+/).some((w) => w && !PLAIN.test(w));
      if (choosy) only ??= words.trim(); else open = true;
    }
    if (/\bany (?:other )?target\b/i.test(s)) { for (const t of ['creature', 'planeswalker', 'player']) can.add(t); open = true; }
    // A subtype, such as "target Equipment".
    raw ??= /\btarget ([A-Z][a-z]+)\b/.exec(s)?.[1];
  }
  return can.size || raw ? { can, ...((only && !open) || !can.size ? { only: only ?? raw } : {}) } : undefined;
}
/** What removal does to what it hits, from gone for good down to put back in hand. */
function blow(c: Card): { kind: 'gone' | 'damage' | 'shrink' | 'fight' | 'hand' | 'choice'; n?: number; as?: string } | undefined {
  const t = removing(c).join('. '), dmg = /deals (\d+) damage to/i.exec(t), less = /([-−+]\d+)\/[-−](\d+)/.exec(t);
  if (/\b(?:destroy|exile)s? (?:up to \w+ )?(?:another |other )?target/i.test(t)) return { kind: 'gone' };
  if (dmg) return { kind: 'damage', n: +dmg[1] };
  if (/\bfights?\b/i.test(t)) return { kind: 'fight' };
  if (/\b(?:each|target) (?:opponent|player)s? sacrifices?/i.test(t)) return { kind: 'choice' };
  if (less) return { kind: 'shrink', n: +less[2], as: `${less[1].replace('−', '-')}/-${less[2]}` };
  if (/\breturn (?:up to \w+ )?target [^.]*\bhand\b/i.test(t)) return { kind: 'hand' };
}
/** What a counterspell stops: every spell if it's empty. And whether paying gets around it. */
const stops = (c: Card) => { const m = /\bcounter target ((?:[\w,’'-]+ )*?)spell\b([^.]*)/i.exec(c.text); return m ? { what: m[1].trim().toLowerCase(), pay: /unless/i.test(m[2]), sometimes: /\b(?:if|that|with)\b/i.test(m[2]) } : undefined; };
/** The kind of card a tutor looks for. Empty if it can be any card. */
const seeks = (c: Card) => { const m = /search your library(?: and\/or graveyard)? for (?:up to \w+ )?(?:an? )?([^.,]*?)\bcards?\b( named)?/i.exec(c.text); return m && (m[2] ? 'particular' : m[1].trim()); };
const extraCost = (c: Card) => /As an additional cost to cast [^,]+, ([^.]+)\./i.exec(c.text)?.[1];
const KEYWORDS = ['Flying', 'Haste', 'Trample', 'Deathtouch', 'Lifelink', 'Menace', 'Vigilance', 'First strike', 'Double strike', 'Hexproof', 'Indestructible', 'Ward', 'Reach'];
const CONDITION = 'Only works under a condition, so read the card';
const BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
const onAnyTurn = (c: Card) => /\bInstant\b/.test(frontType(c)) || c.keywords.includes('Flash');
const tapped = (c: Card) => /enters(?: the battlefield)? tapped(?:\.|$)/im.test(c.text);
const and = (l: string[], w = 'and') => l.join(', ').replace(/, ([^,]*)$/, ` ${w} $1`);
const a = (w: string) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;

/** @param free copies of each card that can be used in this deck, counting the ones it has */
export function replacements(db: CardDB, deck: List, line: DeckCard, need: number, { free, from, limit = 20 }: { free: Map<string, number>; from: 'owned' | 'missing' | 'all'; limit?: number }): Replacement[] {
  const old = db.card(line.oid);
  if (!old || need < 1 || !replaceable(db, line)) return [];
  const rule = ruleFor(deck.format), without = { ...deck, cards: less(deck.cards, line, need) };
  // What's left of the deck says what it wants. Its colors are still the colors it had.
  const plan = { ...analyze(db, without), identity: analyze(db, deck).identity };
  const oldRoles = rolesOf(db, old), oldThemes = themesOf(db, old), land = mainType(old) === 'Land', was = new Set(checkDeck(db, deck.cards, deck.format).issues.map((i) => i.text)), hits = reach(old);
  const tribal = (c: Card) => !!plan.tribe && (subtypes(frontType(c)).includes(plan.tribe) || mentions(c, plan.tribe));
  const inDeck = (oid: string) => without.cards.reduce((n, c) => n + (c.oid === oid && c.board !== 'maybe' ? c.qty : 0), 0);
  const found = ranked(db, without, plan, { owned: free, ownedOnly: from === 'owned', unownedOnly: from === 'missing', ...(land ? { role: 'land' as Role } : {}) }).flatMap((s) => {
    const c = s.card;
    if (c === old || (land !== (mainType(c) === 'Land')) || c.flags & CARD.extra) return [];
    const jobs = oldRoles.filter((r) => r !== 'land' && s.roles.includes(r)), lost = oldRoles.filter((r) => r !== 'land' && !s.roles.includes(r));
    const themes = [...oldThemes].filter(([t, w]) => w >= 0.5 && (themesOf(db, c).get(t) ?? 0) >= 0.5 && plan.themes.some((x) => x.id === t)).map(([t]) => t);
    const kin = tribal(old) && tribal(c), type = mainType(c) === mainType(old), more = c.mv - old.mv;
    // It has to do one of the same things. If the old card does nothing the app can name, the same kind of card at about the same cost will do.
    if (!land && !(oldRoles.length ? jobs.length : kin || themes.length || (type && Math.abs(more) <= 1))) return [];
    let score = 0.35 * s.score + (jobs.length ? 3 + (jobs.length - 1) : 0) - 0.6 * lost.length + 0.8 * Math.min(2, themes.length) + (kin ? 1.5 : 0) + (type ? 0.8 : 0);
    if (!land) score -= more > 0 ? more * (rule.command ? 0.6 : 1.1) : -more * (rule.command ? 0.2 : 0.4);
    const spare = Math.max(0, (free.get(c.oid) ?? 0) - inDeck(c.oid));
    // A deck of four-ofs wants as many of one card as it's missing.
    if (!rule.command && from !== 'missing' && spare >= need) score += 0.8;
    const keeps: string[] = [], loses: string[] = [];
    if (jobs.length) keeps.push(`Also ${and(jobs.map((r) => ROLES[r].one))}`);
    else if (kin) keeps.push(`Also fits your ${plan.tribe} cards`);
    else if (themes.length) keeps.push(`Also fits your ${themeName(themes[0]).toLowerCase()} theme`);
    else if (type && !land) keeps.push(`Also ${a(mainType(c).toLowerCase())}`);
    if (!land && more < 0) keeps.push(`costs ${-more} less`);
    if (!land && more > 0) loses.push(`Costs ${more} more mana`);
    if (land) {
      const of = (x: Card) => [...'12345'].filter((_, i) => x.produces & plan.identity & (1 << i)).length, had = of(old), has = of(c);
      if (has >= had && has) keeps.push(has > had ? 'Makes more of your colors' : 'Makes as many of your colors');
      if (has < had) { loses.push(has ? `Makes ${has} of your colors, not ${had}` : 'Makes none of your colors'); score -= had - has; }
      const types = BASICS.filter((t) => subtypes(old.type).includes(t) && !subtypes(c.type).includes(t)).map((t) => a(t));
      if (types.length) { loses.push(`Not ${and(types, 'or')}`); score -= 0.3; }
      if (/Spend this mana only/i.test(c.text)) { loses.push('Some of its mana has limits on what it pays for'); score -= 0.8; }
      if (/\{\d\}, \{T\}: Add (?:one|two|three|X) mana (?:of any|in any)/i.test(c.text) && !/(?:^|\n)\{T\}: Add (?:one mana of any|\{[WUBRG]\})/i.test(c.text)) { loses.push('Takes mana to make colors'); score -= 0.8; }
      if (tapped(c) && !tapped(old)) { loses.push('Enters tapped'); score -= 0.5; }
    } else {
      const now = jobs.includes('removal') && hits ? reach(c) : undefined, hit = jobs.includes('removal') ? blow(old) : undefined, does = hit && blow(c);
      if (hit && does) {
        if (does.kind === 'choice' && hit.kind !== 'choice') { loses.push('They choose what to give up'); score -= 1.2; }
        else if (does.kind === 'hand' && hit.kind !== 'hand') { loses.push('Only returns it to hand'); score -= 1.2; }
        else if (does.kind === 'fight' && hit.kind !== 'fight') { loses.push('Needs a creature of yours to fight'); score -= 0.8; }
        else if (does.kind === 'shrink' && hit.kind === 'gone') { loses.push(`Gives ${does.as} instead`); score -= Math.max(0.3, 1.5 - 0.3 * does.n!); }
        else if (does.kind === 'damage' && hit.kind === 'gone') { loses.push(`Deals ${does.n} damage instead`); score -= Math.max(0.3, 1.5 - 0.25 * does.n!); }
        else if (does.kind === 'damage' && hit.kind === 'damage' && does.n! < hit.n!) { loses.push(`Deals ${does.n} damage, not ${hit.n}`); score -= 0.5 * (hit.n! - does.n!); }
      }
      // Saying nothing would look like praise.
      if (hits && !now && jobs.includes('removal') && does?.kind !== 'choice') { loses.push('The app can’t tell what it hits, so read the card'); score -= 1.5; }
      // Removal that can't touch anything the old card could isn't the same job.
      if (now?.can.size && jobs.length === 1 && ![...hits!.can].some((t) => now.can.has(t))) return [];
      if (now) {
        const cannot = [...hits!.can].filter((t) => !now.can.has(t));
        if (cannot.length && now.can.size) { loses.push(`Can’t hit ${and(cannot.map((t) => `${t}s`), 'or')}`); score -= 0.4 * cannot.length; }
        if (now.only && !hits!.only) { loses.push(`Only hits “${now.only}”`); score -= 0.6; }
      }
      if (jobs.includes('removal') && removing(c).length && removing(c).every((x) => /\bif\b|\bas long as\b/i.test(x)) && !removing(old).some((x) => /\bif\b/i.test(x))) { loses.push(CONDITION); score -= 1; }
      const stop = jobs.includes('counter') ? stops(c) : undefined, stopped = stops(old);
      if (stop && stopped) {
        if (stop.what && !stopped.what) { loses.push(`Counters only ${stop.what} spells`); score -= 0.8; }
        if (stop.sometimes && !stopped.sometimes) { loses.push(CONDITION); score -= 1; }
        if (stop.pay && !stopped.pay) { loses.push('They can pay to get around it'); score -= 0.5; }
      }
      if (c.mana.includes('{X}') && !old.mana.includes('{X}')) { loses.push('Costs more to do more, because of its X'); score -= 0.4; }
      const looks = jobs.includes('tutor') ? seeks(c) : undefined;
      if (looks && seeks(old) === '') { loses.push(looks === 'particular' ? 'Finds only one particular card' : `Finds only ${a(looks)} card`); score -= 1; }
      const cost = extraCost(c);
      if (cost && !extraCost(old)) { loses.push(`You also have to ${cost}`); score -= 0.7; }
      if (type && mainType(c) === 'Creature') {
        const gone = KEYWORDS.filter((k) => old.keywords.includes(k) && !c.keywords.includes(k)), [op, ot, p, t] = [old.power, old.toughness, c.power, c.toughness].map(Number);
        if (gone.length) { loses.push(`No ${and(gone.map((k) => k.toLowerCase()), 'or')}`); score -= 0.5 * gone.length; }
        if (p + t < op + ot) { loses.push(`${c.power}/${c.toughness}, not ${old.power}/${old.toughness}`); score -= 0.3 * (op + ot - p - t); }
      }
      if (onAnyTurn(old) && !onAnyTurn(c)) { loses.push('Only on your own turn'); score -= 0.4; }
      if (lost.length) loses.push(`No ${and(lost.map((r) => ROLES[r].one), 'or')}`);
      if (!type && jobs.length) loses.push(`${a(mainType(c).toLowerCase()).replace(/^a/, 'A')}, not ${a(mainType(old).toLowerCase())}`);
    }
    return [{ card: c, spare, keeps, loses, score }];
  }).sort((x, y) => y.score - x.score || x.card.index - y.card.index);
  const out: Replacement[] = [];
  for (const { score: _, ...r } of found) {
    if (out.length >= limit) break;
    // The list that would come out of it has the last word: no more copies than allowed, nothing banned or off-color.
    for (let n = from === 'owned' ? Math.min(need, r.spare) : need; n > 0; n--) {
      const cards = [...less(deck.cards, line, n), { oid: r.card.oid, name: r.card.name, board: line.board, qty: n }];
      if (checkDeck(db, cards, deck.format).issues.every((i) => was.has(i.text))) { out.push({ ...r, n }); break; }
    }
  }
  return out;
}
