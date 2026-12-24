// Looking through a library in the more elaborate ways: conditions that depend on what was sacrificed, cards that go to different
// places, piles an opponent splits, cards cast on the spot, and other players' libraries.
import { amountOf, conditionOf, effectsOf, filterOf, num, quantity, type Amount, type Condition, type Ctx, type Effect, type Filter, type Who } from './reader.ts';

export type Place = 'hand' | 'field' | 'grave' | 'top' | 'cast' | 'play';
export interface Take { filter: Filter; /** Or one of these. */ alt?: Filter; n: Amount; to: Place; tapped?: boolean; attacking?: boolean; /** +1/+1 counters it comes with. */ plus?: number; /** Playable for as long as it's exiled, or this turn. */ long?: boolean; /** Until the end of the next turn. */ next?: boolean; /** Shares a creature type with this. */ kin?: 'gone' | 'that' | 'mine' | 'self' }
export interface Quest {
  do: 'quest'; /** The whole library, some cards off the top, or until enough turn up. */ by: 'search' | 'top' | 'until' | /** Not a library at all. */ 'grave'; n?: Amount; who?: Who; take: Take[];
  /** Only if nothing was taken. */ or?: Take; rest: 'shuffle' | 'bottom' | 'grave' | 'top' | 'exile'; /** Cast only up to this mana value, and taken in hand if it isn't cast. */ under?: number; keep?: boolean;
  /** All together no more than this. */ total?: number; /** No two with one name. */ apart?: boolean; /** The first `keep` go there, the others somewhere else. */ split?: { keep: number; to: Place; tapped?: boolean };
  /** An opponent picks this many to go to the graveyard. */ foe?: number;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const DEST = '(into (?:your|their) hand|onto the battlefield|into (?:your|their) graveyard|on top(?: of your library)?)( tapped)?( and attacking)?(?: under your control)?(?: with (an|two|three) additional \\+1/\\+1 counters? on (?:it|them))?';
const PLACE = (s: string): Place => (/hand/.test(s) ? 'hand' : /battlefield/.test(s) ? 'field' : /graveyard/.test(s) ? 'grave' : 'top');
const WHOSE = "(your|target opponent's|target player's|that player's|defending player's|its controller's)";
const whose = (s: string): Who | undefined => ({ your: 'you', "target opponent's": 'opp', "target player's": 'opp', "that player's": 'that', "defending player's": 'that', "its controller's": 'controller' } as Record<string, Who>)[s];
const REST = /[,.]?(?: and| then|,)*\s*(?:[Pp]ut )?(?:the rest|all other cards revealed this way|the other cards|the rest of (?:the|those) (?:revealed )?cards) (on the bottom of (?:your|that|their) library|into (?:your|their) graveyard|on top of your library|into your library)(?: in (?:a random|any) order)?\.?$/;
const pile = (s: string): Quest['rest'] => (/bottom/.test(s) ? 'bottom' : /graveyard/.test(s) ? 'grave' : /into your library/.test(s) ? 'shuffle' : 'top');

/** "a creature card with mana value equal to 1 plus the sacrificed creature's mana value": what to look for, and how many. */
function goal(s: string): { filter: Filter; alt?: Filter; n: Amount; kin?: Take['kin']; total?: number; apart?: boolean } | undefined {
  let t = s.trim(), m, n: Amount = 1, kin: Take['kin'], total: number | undefined, apart = false, x: Amount | undefined, bound: { maxX: Amount; exact?: boolean } | undefined, min: number | undefined, max: number | undefined;
  if ((m = /^(.+?), where X is (.+)$/.exec(t))) { x = amountOf(m[2]); if (x === undefined) return; t = m[1]; }
  t = t.replace(/ not named ~/, '').replace(/,? (?:that each have|with) different names$/, () => { apart = true; return ''; });
  if ((m = /^(.+?) with total mana value (\d+) or less$/.exec(t))) { total = +m[2]; t = m[1]; }
  if ((m = /^(.+?) that shares? a creature type with (the sacrificed creature|it|that creature|a creature you control|~|equipped creature)(.*)$/.exec(t))) { kin = m[2].startsWith('the sac') ? 'gone' : m[2] === '~' ? 'self' : m[2] === 'a creature you control' ? 'mine' : 'that'; t = m[1] + m[3].replace(/^ and has /, ' with '); }
  if ((m = /^(.+?) with (?:mana value )?(?:equal to |mana value equal to )(.+)$/.exec(t))) { let e = m[2].replace(/^(\d+) plus /, (_, k: string) => `${['zero', 'one', 'two', 'three'][+k]} plus `).replace(/that creature's mana value$/, kin === 'gone' ? "the sacrificed creature's mana value" : "that creature's mana value").replace(/the sacrificed (?:artifact|permanent|enchantment)'s/, "the sacrificed creature's"); const a = amountOf(e); e = ''; if (a === undefined || typeof a === 'number') return; bound = { maxX: a, exact: true }; t = m[1]; }
  else if ((m = /^(.+?) with (?:lesser mana value|mana value less than (?!or )(.+))$/.exec(t)) && m[2]) { const a = amountOf(m[2]); if (a === undefined || typeof a === 'number') return; bound = { maxX: { ...a, plus: -1 } }; t = m[1]; }
  else if ((m = /^(.+?) with (?:mana value less than or equal to|mana value) (.+?)$/.exec(t)) && !/^\d/.test(m[2])) { let k; if ((k = /^X or less$/.exec(m[2]))) { if (x === undefined) x = { of: 'x', times: 1 }; bound = { maxX: x }; } else { const a = amountOf(m[2]); if (a === undefined || typeof a === 'number' || !/less than or equal to/.test(t)) return; bound = { maxX: a }; } t = m[1]; }
  else if ((m = /^(.+?) with mana value (\d+)(?: or (\d+))?$/.exec(t))) { min = +m[2]; max = +(m[3] ?? m[2]); t = m[1]; }
  if ((m = /^(?:up to |exactly )?(an?|one|two|three|four|five|six|seven|X|that many) (.+)$/.exec(t))) { const k = m[1] === 'X' ? x ?? (bound ? undefined : { of: 'x' as const, times: 1 }) : quantity(m[1]); if (k === undefined) return; n = k; t = m[2]; } else if ((m = /^any number of (.+)$/.exec(t))) { n = 99; t = m[1]; } else if ((m = /^all (.+)$/.exec(t))) { n = 99; t = m[1]; } else return;
  t = t.replace(/ and\/or /g, ' or ').replace(/^cards? of the chosen type$/, 'card of the chosen type'); let f: Filter | undefined;
  let alt: Filter | undefined; const two = /^(.+? cards?) (?:and\/or|or) (?:an? )?(.+? cards?)$/.exec(t.replace(/^(basic land|[A-Z][a-z]+) or /, '$1 card or '));
  if (/^cards?$/.test(t)) f = { types: ['card'] }; else if (two) { f = filterOf(two[1].replace(/ cards?$/, '')); alt = filterOf(two[2].replace(/ cards?$/, '')); if (!f || !alt || bound || min !== undefined) return; } else { f = filterOf(t.replace(/,? cards?$/, '')); if (!f && / or /.test(t)) { const parts = t.replace(/ cards?$/, '').split(/ (?:cards? )?or /).map((p) => filterOf(p)); if (parts.length === 2 && parts.every((p) => p && p.types.length === 1 && !p.subs && Object.keys(p).filter((k) => p[k as 'types'] !== undefined).length === 1)) f = { types: parts.flatMap((p) => p!.types) }; } }
  if (!f || (f.chosen && false)) return; if (min !== undefined) { f.minMv = min; f.maxMv = max; } if (bound) Object.assign(f, bound);
  if (/, (?:and )?an? .+ card/.test(t)) return;
  return { filter: f, n, ...(alt ? { alt } : {}), ...(kin ? { kin } : {}), ...(total ? { total } : {}), ...(apart ? { apart } : {}) };
}

/** A whole ability that goes through a library, when it's one of these. */
export function quests(text: string, ctx: Ctx): Effect[] | undefined {
  let s = text.trim().replace(/^[Yy]ou may (?=search|reveal|look)/, ''), m; s = cap(s); let after = '', q: Quest | undefined;
  // "It" is whatever was just put onto the battlefield. Of anything else, there's nothing to follow.
  const then = (e: Effect[]): Effect[] | undefined => {
    if (!after.trim()) return e; const more = effectsOf(cap(after.trim()), ctx), q = e[0] as Quest, out = q.take.some((t) => t.to === 'field'); if (!more) return; let lost = false;
    const made = (x: Effect): Effect => { if ('then' in x && Array.isArray(x.then)) return { ...x, then: x.then.map(made) } as Effect; if ('on' in x && x.on === 'that') { if (!out) lost = true; return { ...x, on: 'made' } as Effect; } return x; };
    const next = more.map(made); return lost ? undefined : [...e, ...next];
  };
  if ((m = new RegExp(`^Search ${WHOSE} library for (.+?)(?:,? (?:and )?(?:reveal|reveals) (?:it|them|that card|those cards)| and exile (?:it|that card|them)(?: face down)?|, exile (?:it|that card|them)(?: face down)?)?(?:,|\\.| and)? (?:then shuffle\\. )?(?:(?:[Pp]ut|[Tt]hen put) .+|[Tt]hen (?:that player )?shuffles?.*|[Tt]arget opponent chooses .+|[Aa]n opponent chooses .+|cast .+|shuffle.+)$`, 's').exec(s))) {
    const who = whose(m[1]), g = goal(m[2]); if (!who || !g) return; const exiled = / exile (?:it|that card|them)(?: face down)?/.test(s.slice(m[2].length)), tail = s.slice(s.indexOf(m[2]) + m[2].length).replace(/^,? (?:and )?reveal (?:it|them|that card|those cards)/, '').replace(/^,? (?:and )?exile (?:it|that card|them)(?: face down)?/, '').replace(/^[,.]? ?(?:and )?/, '').trim();
    const base: Omit<Quest, 'take'> = { do: 'quest', by: 'search', rest: 'shuffle', ...(who !== 'you' ? { who } : {}), ...(g.total ? { total: g.total } : {}), ...(g.apart ? { apart: true } : {}) }, one: Omit<Take, 'to'> = { filter: g.filter, n: g.n, ...(g.alt ? { alt: g.alt } : {}), ...(g.kin ? { kin: g.kin } : {}) }; let k; const T = cap(tail);
    const SH = '(?:,? (?:and )?then shuffle|, shuffle|\\. (?:Then )?(?:that player )?shuffles?|\\. Then shuffle)(?: (?:the rest|your library))?\\.?';
    if (exiled) {
      if ((k = /^Then (?:that player )?shuffles?(?: (?:the|that) library)?\. (?:You may|Until end of turn, you may) (cast|play) (?:that|the exiled) card( for as long as it remains exiled| this turn| without paying its mana cost)?(?:,? and (?:you may spend mana as though it were mana of any (?:color|type) to cast (?:it|that spell)|mana of any type can be spent to cast (?:it|that spell)))?\.( .+)?$/s.exec(T))) { after = k[3] ?? ''; q = { ...base, take: [{ ...one, to: /without/.test(k[2] ?? '') ? 'cast' : 'play', ...(/as long as/.test(k[2] ?? '') ? { long: true } : {}) }] }; return then([q]); }
      return;
    }
    if ((k = new RegExp(`^Put (?:it|that card|them|those cards|(?:that|the) (?:creature|artifact|land|permanent) card) ${DEST}${SH}( .+)?$`, 's').exec(T)) || (k = new RegExp(`^(?:Then )?shuffle(?: and|,? then) put (?:it|that card|them|those cards|that card) ${DEST}(?: in any order)?\\.()( .+)?$`, 's').exec(T.replace(/^Then shuffle/, 'Then shuffle')))) { after = k[k.length - 1] ?? ''; if (/^\s*$/.test(after)) after = ''; q = { ...base, take: [{ ...one, to: PLACE(k[1]), ...(k[2] ? { tapped: true } : {}), ...(k[3] ? { attacking: true } : {}), ...(k[4] ? { plus: num(k[4]) } : {}) }] }; return then([q]); }
    if ((k = new RegExp(`^Put (one|two) (?:of them )?${DEST} and the others? (?:one )?${DEST}${SH}( .+)?$`, 's').exec(T))) { after = k[10] ?? ''; q = { ...base, take: [{ ...one, to: PLACE(k[6]), ...(k[7] ? { tapped: true } : {}) }], split: { keep: num(k[1]), to: PLACE(k[2]), ...(k[3] ? { tapped: true } : {}) } }; return then([q]); }
    if ((k = /^(?:Target opponent|An opponent) chooses (one|two) (?:of (?:those cards|them))?\.? ?Put (?:the chosen cards?|that card) (into your graveyard|into your hand) and the (?:rest|other) (into your hand|into your graveyard|onto the battlefield tapped)(?:\. Then|, then) shuffle\.( .+)?$/s.exec(T)) && typeof g.n === 'number') { after = k[4] ?? ''; const bin = /graveyard/.test(k[2]) ? num(k[1]) : g.n - num(k[1]); q = { ...base, take: [{ ...one, to: PLACE(/graveyard/.test(k[2]) ? k[3] : k[2]), ...(/tapped/.test(k[3]) ? { tapped: true } : {}) }], foe: bin }; return then([q]); }
    if ((k = /^cast (?:that card|it) without paying its mana cost\. Then shuffle\.( .+)?$/s.exec(tail))) { after = k[1] ?? ''; q = { ...base, take: [{ ...one, to: 'cast' }] }; return then([q]); }
    return;
  }
  s = s.replace(/^(Look at|Reveal) that many cards from the top of your library/, '$1 the top that_many cards of your library');
  if ((m = new RegExp(`^(?:Look at|Reveal) the top (\\w+)(?: plus one)? cards? of ${WHOSE} library(, where X is [^.]+?)?(?:\\.|,(?: then)?) (.+)$`, 's').exec(s)) || (m = new RegExp(`^(?:Look at|Reveal) the top ()card of ${WHOSE} library(, where X is [^.]+?)?(?:\\.|,(?: then)?| and) (.+)$`, 's').exec(s))) {
    const who = whose(m[2]), n = m[1] === '' ? 1 : m[1] === 'X' ? (m[3] ? amountOf(m[3].slice(13)) : { of: 'x' as const, times: 1 }) : m[1] === 'that_many' ? { of: 'that' as const, times: 1 } : num(m[1]); if (!who || n === undefined || (typeof n === 'number' && n < 1)) return;
    const parts = cap(m[4]).split(/(?<=\.)\s+(?=[A-Z])/); let rest: Quest['rest'] = n === 1 ? 'top' : 'top', or: Take | undefined, seen = n === 1; const take: Take[] = [];
    let i = 0; for (; i < parts.length; i++) {
      let t = parts[i], r = REST.exec(t); if (r) { rest = pile(r[1]); seen = true; t = t.slice(0, r.index); if (!t.trim() || /^Put$/.test(t.trim())) continue; }
      t = t.replace(/\.$/, '').replace(/^Then /, '').replace(/^You may /, '').replace(/^you may /, ''); let k; t = cap(t);
      const last = take[take.length - 1];
      if (/^If (?:you don't|you didn't)(?: put a card onto the battlefield this way)?, put a card from among them into your hand$/.test(t)) { or = { filter: { types: ['card'] }, n: 1, to: 'hand' }; continue; }
      if ((k = new RegExp(`^(?:Put|Reveal|Choose|Exile) (.+?) (?:from among (?:them|those cards|the revealed cards|cards revealed this way)|of (?:them|those cards))(?: face down)?(?:,? (?:and )?put (?:it|them|that card|those cards) )?(?: ?${DEST})?$`).exec(t))) {
        const g = /^(one|two|three|four)$/.test(k[1]) ? { filter: { types: ['card'] }, n: num(k[1]) } as ReturnType<typeof goal> : goal(k[1]); if (!g || g.total || g.apart) return; const ex = /^Exile/.test(t); if (!k[2] && !ex) return;
        take.push({ filter: g.filter, n: g.n, ...(g.alt ? { alt: g.alt } : {}), to: ex ? 'play' : PLACE(k[2]), ...(g.kin ? { kin: g.kin } : {}), ...(k[3] ? { tapped: true } : {}), ...(k[4] ? { attacking: true } : {}), ...(k[5] ? { plus: num(k[5]) } : {}) }); continue;
      }
      if ((k = /^Put (one|two) of (?:them|those cards) into your hand, one (on top of your library|into your graveyard)?,? ?and one on the bottom of your library$/.exec(t))) { take.push({ filter: { types: ['card'] }, n: num(k[1]), to: 'hand' }); if (k[2]) take.push({ filter: { types: ['card'] }, n: 1, to: PLACE(k[2]) }); rest = 'bottom'; seen = true; continue; }
      if ((k = /^Cast (an? .+?|a spell(?: with mana value .+?)?|(?:up to one|any number of) spells?(?: with mana value .+?)?) from among (?:them|those cards|cards revealed this way)(?: with (.+?))? without paying (?:its|their) mana costs?$/.exec(t))) { const w = `${k[1]}${k[2] ? ` with ${k[2]}` : ''}`.replace(/\bspells?\b/, 'card').replace('up to one', 'a'), g = goal(w); if (!g) return; take.push({ filter: g.filter, n: g.n, to: 'cast' }); continue; }
      if (last?.to === 'play' && (k = /^(?:You may )?(?:Until end of turn, |Until the end of your next turn, )?(?:you may )?(?:Cast|Play|cast|play) (?:it|that card|the exiled card)( for as long as it remains exiled| this turn)?(?:,? and (?:you may spend mana as though it were mana of any (?:color|type) to cast (?:it|that spell)|mana of any type can be spent to cast (?:it|that spell)))?$/.exec(t))) { if (/as long as/.test(k[1] ?? '')) last.long = true; else if (!/turn/.test(t)) return; continue; }
      if (last?.to === 'play' && (k = /^Until end of turn, you may cast the exiled card without paying its mana cost$/.exec(t))) { last.to = 'cast'; continue; }
      if (n === 1 && !take.length && (k = /^If it's an? (.+?)(?: card)?(?: that shares a creature type with (a creature you control|~))?, (?:you may )?(put it onto the battlefield|put it into your hand|cast it without paying its mana cost|reveal it and put it into your hand)( tapped)?$/.exec(t))) { const f = filterOf(k[1]); if (!f) return; take.push({ filter: f, n: 1, to: /cast/.test(k[3]) ? 'cast' : PLACE(k[3]), ...(k[4] ? { tapped: true } : {}), ...(k[2] ? { kin: k[2] === '~' ? 'self' : 'mine' } : {}) }); continue; }
      if (n === 1 && /^(?:Otherwise|If you don't(?: cast it| put (?:it|the card) (?:onto the battlefield|into your hand))?), (?:you may )?put it (into your hand|on the bottom of your library|into your graveyard)$/.test(t)) { if (/hand/.test(t.slice(9))) or = { filter: { types: ['card'] }, n: 1, to: 'hand' }; else rest = pile(t.replace(/^.*put it/, 'x')); continue; }
      break;
    }
    if (!take.length || !seen) return; after = parts.slice(i).join(' '); if (/^(?:If|It|That|When you|Then if|Those|You (?:gain|lose) life equal)/.test(after)) return; if (take.some((t) => t.to === 'play') && !/(?:[Cc]ast|[Pp]lay)/.test(m[4])) return;
    return then([{ do: 'quest', by: 'top', n, take, rest, ...(or ? { or } : {}), ...(who !== 'you' ? { who } : {}) }]);
  }
  if ((m = /^(?:Shuffle your library, then r|R)eveal cards from the top of (your library|it) until you reveal (.+?)\. (?:You may p|P|You may c|C)(ut|ast) (?:that card|those cards|it|those creature cards) (.+)$/s.exec(s))) {
    const g = goal(m[2]); if (!g) return; let body = m[4], k; const one = { filter: g.filter, n: g.n, ...(g.alt ? { alt: g.alt } : {}), ...(g.kin ? { kin: g.kin } : {}) };
    if (m[3] === 'ast') { if (!(k = /^without paying its mana cost\. (?:Then p|P)ut (?:the rest|all cards revealed this way that weren't cast this way|the exiled cards not cast this way) on the bottom of your library in a random order\.( .+)?$/s.exec(body))) return; after = k[1] ?? ''; return then([{ do: 'quest', by: 'until', take: [{ ...one, to: 'cast' }], rest: 'bottom' }]); }
    body = body.replace(/^(.+?), then shuffle the rest(?: of the revealed cards)? into your library\./, '$1 and the rest into your library.').replace(/ and put all other/, ' and all other');
    if ((k = new RegExp(`^${DEST}(?:,? and|, then put| and put|\\. Put) (?:the rest|all other cards revealed this way) (on the bottom of your library|into your graveyard|into your library)(?: in (?:a random|any) order)?\\.( .+)?$`, 's').exec(body))) { after = k[6] ?? ''; return then([{ do: 'quest', by: 'until', take: [{ ...one, to: PLACE(k[1]), ...(k[2] ? { tapped: true } : {}), ...(k[3] ? { attacking: true } : {}), ...(k[4] ? { plus: num(k[4]) } : {}) }], rest: pile(k[5]) }]); }
  }
  return;
}
export type Need = Condition; export const condition = conditionOf;
