import { VERSED, versed } from './swaps.ts';
import { nearly, standins } from './refrains.ts';
import { rewritten, type Alt } from './ways.ts';
import { rooms } from './gates.ts';
import type { ComboDB } from '../core/combos.ts';
import { linesOf, type Line } from './lines.ts';
import { atraxa, coreCounters, dualLands, fynn } from './counters.ts';
import { linden, approach, oracle, consult, altar, maniac } from './finishes.ts';
import { fox, whiteAuras } from './auras.ts';
import { balan, gear, type Gear } from './equipment.ts';
import { modalFaces } from './modalLands.ts';
import { rules } from './rules.ts';
import { requirements } from './mana.ts';
import { costOf, read, readable, type Effect, type Script } from './reader.ts';
import type { Card, CardDB } from '../core/cards.ts';
import { checkDeck, resolve } from '../core/formats.ts';
import { bracketFloor } from '../core/power.ts';
import type { DeckCard } from '../store/types.ts';

export type List = { name: string; cards: DeckCard[] };
export type Piece = { /** Other things the same card can be. */ alts?: Alt<Piece>[]; /** Bestowed: it's a creature again once what it's on is gone. */ perch?: boolean; /** A battle. */ siege?: boolean; /** It has an Adventure. */ tale?: boolean;
  /** What reader.ts made of the card's own text, for cards without handling of their own. */
  /** Its rules text, for the few cards that go by what others say. */ said?: string; /** Whether it has Phyrexian mana in its cost. */ phyrexian?: boolean; /** What it costs to suspend. */ wait?: { needs: number[]; mana: number }; /** Whose Aura this is, on another player's creature. */ hexer?: number; prog?: Script; loyalty?: number; /** The other face, once it's turned over. */ other?: Piece; /** What it had before gaining levels. */ first?: Script; /** The Aura that made it this. */ masked?: Piece; /** A copy, which stops existing anywhere but in play. */ phantom?: boolean;
  smallArtifact?:boolean; construct?:boolean; extraType?:string; immune?:number; pump?:ReturnType<typeof rules>['pump']; guardDraw?:boolean; guardScry?:boolean;
  cycle?:ReturnType<typeof rules>['cycle']; /** So many X in what cycling costs. */ cycleX?:number; select?:ReturnType<typeof rules>['select'];
  aura?:ReturnType<typeof rules>['aura']; benefit?:ReturnType<typeof rules>['benefit'];
  stored?:{plus:number;durable:boolean};
  creates?:ReturnType<typeof rules>['creates']; kit?:Gear;
  back?:{name:string;colors:number;entry:string}; front?:Piece; flash?:boolean;
  snow?:boolean; printedColors?:number; drawOnEntry?:boolean; white?:boolean; enchantment?:boolean; stamp?:number; artifact?:boolean; legendary?:boolean; name: string; needs: number[]; colors: number; typed: number; entry: string; subtypes: string[]; basic: boolean; cost: number; p: number; t: number; kind: string;
  text: string; craft: boolean; black: boolean; instant?:boolean; spell?: boolean; cmd: boolean; proxy: boolean;
};
export type Seat = { /** Cards played with some small part of them left out. */ near?: string[]; /** Cards that only do something close to what they say. */ loose?: string[]; /** Plays the way the pilots used to, so that new ones can be measured against them. */ plain?: boolean; /** Combos the pilot looks for. */ lines?: Line[]; /** The printing chosen for each card, for its picture. */ prints?: Record<string, string>; name: string; identity: number; library: Piece[]; command: Piece[]; gaps: string[] };
export type Setup = { seat?: Seat; error?: string };

export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(cards: T[], rnd: () => number) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; --i) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A burn spell for a table of three or four, where hitting a player early is a waste and a creature is often the better aim. */
export function anywhere(c: Piece): Piece {
  const prog = read({ name: c.name, text: c.said!, type: 'Instant', layout: 'normal', mana: '', mv: c.cost, identity: 0, colors: c.printedColors ?? 0, keywords: [], produces: 0, flags: 0 } as unknown as Card);
  return prog.unread.length ? { ...c } : { ...c, kind: 'text', prog, immune: undefined };
}
export function piece(c: Card, cmd = false, texts = true): Piece {
  if(VERSED[c.name] || (c.faces && c.faces.some(f=>VERSED[f.name]))) { const text=c.faces?c.text:versed(c.name,c.text), faces=c.faces?.map(f=>({...f,text:versed(f.name,f.text)})); c={...c,text:faces && c.text===c.faces!.map(f=>f.text).filter(Boolean).join('\n//\n')?faces.map(f=>f.text).filter(Boolean).join('\n//\n'):text,faces}; }
  const modal=modalFaces(c);
  if(modal) {
    const {front,land,kind,colors}=modal;
    const card=piece({...c,...front,layout:'normal',faces:undefined,produces:colors},cmd);
    return {...card,back:land,kind,colors,proxy:false,entry:'ready',
      text:front.name==='Akoum Warrior'?'trample':''};
  }
  const creature = /\bCreature\b/.test(c.type);
  const numeric = /^-?\d+$/.test(c.power ?? '') && /^\d+$/.test(c.toughness ?? '');
  const text = c.text.trim().toLowerCase();
  const {pump,immune,guardDraw,guardScry,cycle,select,aura,benefit,creates,kit,drawOnEntry,kind:known, colors, typed, entry, subtypes, abilities} = rules(c);
  const cost = Math.max(0, Math.ceil(c.mv));
  const fallback = /\bLand\b/.test(c.type) ? 'land' : creature ? 'body'
    : /destroy all creatures/.test(text) ? 'wipe' : /destroy target creature/.test(text) ? 'destroy'
    : /draw (two|three) cards/.test(text) ? 'draw2' : /add \{/.test(text) ? 'rock' : 'idle';
  const made: Piece = { pump,immune,guardDraw,guardScry,cycle,select,aura,benefit,creates,kit,flash:c.keywords.includes('Flash') || /^Flash\b/im.test(c.text), printedColors:c.colors, drawOnEntry, name: c.name, white:!!(c.colors&1), enchantment:c.type.includes('Enchantment'), artifact:c.type.includes('Artifact'), legendary:c.type.includes('Legendary'), ...(/\bSnow\b/.test(c.type)?{snow:true}:{}), ...(/\/P\}/.test(c.mana)?{phyrexian:true}:{}), said: c.text, craft: /Artifact|Enchantment/.test(c.type), black: !!(c.colors & 4), instant:/\bInstant\b/.test(c.type), spell: /Instant|Sorcery/.test(c.type), smallArtifact:c.type.includes('Artifact') && /^\{[01]\}$/.test(c.mana), extraType:c.type.match(/\b(Kindred|Battle)\b/)?.[1], needs: entry==='dismember'?[4,4]:c.mana==='{3}{U/P}' && (known==='body' || entry==='gambit')?[2]:requirements(c.mana), colors, typed, entry, subtypes, basic: /\bBasic\b/.test(c.type), cost, kind: known ?? fallback, cmd, proxy: !known,
    p: numeric ? Number(c.power) : Math.max(1, cost - 1), t: numeric ? Number(c.toughness) : Math.max(1, cost),
    text: creature ? (known ? abilities : c.keywords.join('|').toLowerCase()) : known==='land'?abilities:'' };
  return known || !texts ? made : whole(c, fromText(c, made, numeric));
}

/** Adds what else the card can be: the other half, the other face, or itself for another cost. */
function whole(c: Card, p: Piece): Piece {
  if (p.proxy) return p;
  { const w = /^Suspend [^—\n]+—((?:\{[^}]+\})+)/m.exec(c.text), cost = w && costOf(w[1]); if (cost && !cost.x) p = { ...p, wait: { needs: cost.needs, mana: cost.mana } }; }
  if (/^Whenever this creature mutates, /m.test(c.text) && !p.prog?.triggers.some((t) => t.on === 'mutates')) nearly.add(c.name);
  if (!p.cycle && p.kind !== 'land') { const l = c.text.split('\n').map((x) => /^((?:Basic land|Plains|Islands?|Swamp|Mountain|Forest|C)ycling) ((?:\{[^}]+\})+)/.exec(x.replace(/^Cycling/, 'Cycling'))).find((x) => x), cost = l && costOf(l[2]); if (cost) p = { ...p, ...(cost.x ? { cycleX: cost.x } : {}), cycle: { text: '', needs: cost.needs, cost: cost.mana, land: l![1] === 'Cycling' ? 0 : l![1] === 'Basic landcycling' ? -1 : 1 << ['Plains', 'Islan', 'Swamp', 'Mount', 'Fores'].indexOf(l![1].slice(0, 5)) } }; }
  const alts: Alt<Piece>[] = [], add = (k: Alt<Piece>['k'], mana: string, card: Card) => {
    const cost = costOf(mana); if (!cost) return; const other = piece(card); if (cost.x && (other.kind !== 'text' || other.proxy || k === 'bestow')) return;
    if (other.proxy || other.kind === 'land' || ['counter', 'swat', 'idle'].includes(other.kind) || (!!other.prog?.x !== !!cost.x) || /^(?:creatureCounter|noncreature|misstep|rift)$/.test(other.kind)) { if (other.proxy && k !== 'cleave') nearly.add(c.name); return; }
    alts.push({ k, cost, piece: other });
  };
  if (c.faces?.length === 2 && !/Room/.test(c.type) && (['adventure', 'modal_dfc'].includes(c.layout) || c.layout === 'split')) {
    const face = c.layout !== 'split' ? 1 : costOf(c.faces[0].mana) && JSON.stringify(p.needs) === JSON.stringify(requirements(c.faces[0].mana)) && p.cost === pips(c.faces[0].mana) ? 1 : 0, f = c.faces[face];
    if (f.mana) add(c.layout === 'adventure' ? 'tale' : c.layout === 'modal_dfc' ? 'back' : /^Aftermath/m.test(f.text) ? 'later' : 'half', f.mana, { ...c, ...f, mv: pips(f.mana), layout: /Saga/.test(f.type) ? 'saga' : 'normal', faces: undefined, text: f.text.replace(/^Aftermath[^\n]*\n?/m, ''), loyalty: f.loyalty });
  } else if (c.layout === 'normal') { const r = rewritten(c.text, c.mana, !/Instant|Sorcery/.test(c.type)); if (r) add(r.k, r.mana, { ...c, text: r.text, ...(r.type ? { type: r.type, power: undefined, toughness: undefined } : {}) } as Card); }
  return alts.length ? { ...p, alts } : p;
}

/** The mana value of a cost. */
const pips = (mana: string) => [...mana.matchAll(/\{([^}]+)\}/g)].reduce((n, [, x]) => n + (/^\d+$/.test(x) ? +x : x === 'X' ? 0 : 1), 0);
const FRONTS = new Set(['adventure', 'transform', 'modal_dfc', 'flip', 'prepare']);
/** A card without handling of its own, played from its text. `proxy` stays set while any of it is unread, and those lines are named. */
function fromText(c: Card, made: Piece, numeric: boolean): Piece {
  if (FRONTS.has(c.layout) && c.faces?.length === 2) {
    // The front is a complete card. The other side is another way to play it, which this pilot doesn't choose.
    const [front, back] = c.faces, face = piece({ ...c, ...front, layout: 'normal', faces: undefined, loyalty: front.loyalty }, made.cmd);
    if (c.layout === 'adventure') face.tale = true;
    if (face.prog?.prepared) {
      // Its spell can be cast once as a copy, for its usual cost.
      const spell = read({ ...c, ...back, layout: 'normal', faces: undefined }), cost = costOf(back.mana);
      const known = !spell.unread.length && !!spell.spell.length && !!cost && !!spell.x === !!cost.x && !spell.extraSac && !spell.extraDiscard;
      if (!known && !face.proxy) { nearly.add(c.name); return face; }
      return { ...face, proxy: face.proxy || !known, prog: known ? { ...face.prog, actives: [...face.prog.actives, { cost: cost!, effects: spell.spell.every((e) => e.do === 'mana') ? [{ do: 'deed', k: 'seething' } as Effect] : spell.spell, ever: true, spell: back.name }] } : { ...face.prog, unread: [...face.prog.unread, `${back.name}, the spell it prepares`] } };
    }
    if (/transform|daybound|disturb|\bconvert|^craft with/im.test(front.text) && face.prog) {
      const other = piece({ ...c, ...back, mana: '', colors: back.colors, layout: /Saga/.test(back.type) ? 'saga' : 'normal', faces: undefined, loyalty: back.loyalty ?? (/Planeswalker/.test(back.type) ? front.loyalty : undefined) }), lost = other.proxy || (/^Disturb/m.test(front.text) && other.prog?.curse) ? [`${back.name}, its other side`] : [];
      // A side that can't be read never turns up. The card stays the way it was cast.
      if (lost.length && !face.proxy) { nearly.add(c.name); return face; }
      return { ...face, other: { ...other, cost: face.cost, needs: [] }, proxy: face.proxy || !!lost.length, prog: { ...face.prog, unread: [...face.prog.unread, ...lost] } };
    }
    const land = /^Land/.test(back.type) && /\{T\}: Add ((?:\{[WUBRG]\}(?: or )?)+)\.$/.exec(back.text.trim());
    return land ? { ...face, back: { name: back.name, colors: [...land[1].matchAll(/\{(.)\}/g)].reduce((n, m) => n | (1 << 'WUBRG'.indexOf(m[1])), 0), entry: /pay 3 life/.test(back.text) ? 'payThree' : /enters tapped/.test(back.text) ? 'tapped' : 'ready' } } : face;
  }
  if (c.faces?.length === 2 && /Room/.test(c.type)) {
    // The half that costs less is cast, and the other door opens when there's mana for it.
    const first = pips(c.faces[0].mana) <= pips(c.faces[1].mana) ? 0 : 1, f = c.faces[first], prog = rooms(c, first), only = piece({ ...c, ...f, type: 'Enchantment', mv: pips(f.mana), layout: 'normal', faces: undefined, text: '' }, made.cmd, false);
    return prog.unread.length ? made : { ...only, name: c.name, kind: 'enchantment', prog, proxy: false, subtypes: ['Room'], text: '' };
  }
  if (c.layout === 'split' && c.faces?.length === 2 && !/Room/.test(c.type)) {
    // One half is a complete spell. Like the other side of an Adventure, the other half isn't used.
    const half = c.faces.map((f) => piece({ ...c, ...f, mv: pips(f.mana), layout: 'normal', faces: undefined }, made.cmd)).find((x) => !x.proxy);
    return half ? { ...half, name: c.name } : made;
  }
  if (!['normal', 'saga', 'class', 'leveler', 'case', 'prototype', 'meld', 'mutate'].includes(c.layout)) return made;
  const prog = read(c); if (prog.size) { c = { ...c, power: String(prog.size.p), toughness: String(prog.size.t) }; numeric = true; }
  const type = prog.loose ? c.type.replace(/ — .*$/, '') : c.type, unread = prog.unread, one = (n: number) => !(n & (n - 1));
  const based = prog.statics.some((s) => s.base !== undefined || (s.baseT !== undefined && /^\d+$/.test(c.power ?? ''))), body = /\bCreature\b/.test(type);
  if (body && !numeric && !(based && /^[*\d+]+$/.test(`${c.power}${c.toughness}`) && (/^\d+$/.test(c.toughness ?? '') || prog.statics.some((s) => s.baseT !== undefined)))) unread.push('Power and toughness');
  if (prog.clone) prog.counters = undefined;
  if (body && c.toughness === '0' && /counter|enters/.test(c.text ?? '') && prog.counters === undefined && !prog.triggers.some((t) => t.on === 'enters' && t.self && t.effects.some((e) => e.do === 'deed')) && !based && !prog.clone && !prog.statics.some((s) => s.self && s.t !== undefined && s.t !== 0 && !s.cond)) unread.push('Toughness');
  // A creature that makes two mana of any one color is one of the more particular ways to make it.
  if ((body || (/\bLand\b/.test(type) && prog.mana?.amount === 2)) && prog.mana && prog.mana.amount > 1 && !one(prog.mana.colors) && !prog.mana.chosen) { (prog.yields ??= []).push({ colors: prog.mana.colors, amount: prog.mana.amount, one: true, tap: true, cost: 0 }); delete prog.mana; }
  if (body && /\bLand\b/.test(type) && c.name !== 'Dryad Arbor') unread.push('Both a land and a creature');
  if (prog.mana && prog.mana.amount > 1 && (body ? !one(prog.mana.colors) : /\bLand\b/.test(type) && !one(prog.mana.colors))) unread.push('Several mana from one tap');
  if (prog.mana?.chosen && body) unread.push('A chosen color');
  if (prog.x && c.loyalty !== 'X' && !/Instant|Sorcery/.test(type) && !/"of":"x"|"(?:maxX[pt]?|plusX|x|within)":true|"k":"(?:exarch|mimeo|wrecking|dicehydra|blitzball|mazelost|clowncar|apohydra|trudge|m_niko)"/.test(JSON.stringify(prog))) unread.push('X');
  if (prog.x && prog.statics.some((s) => s.filter?.maxX)) unread.push('X');
  if (prog.x > 1 && !body && !/Instant|Sorcery/.test(type) && prog.tally === undefined) unread.push('More than one X');
  // A card with nothing on it to play is one this didn't understand.
  if (!body && !prog.keywords.length && !prog.triggers.length && !prog.actives.length && !prog.statics.length && !prog.spell.length && !prog.spree && !prog.yields && !prog.loyalty.length && !prog.mana && !prog.only && !prog.wear && !prog.swerve && !prog.counter && !prog.chapters && !prog.crew && !prog.clone && !prog.next && !prog.plot && !made.typed && !unread.length) unread.push('What it does');
  if (/(?:isn['’]t|aren['’]t|not|non)[ -]?legendary|legend rule/i.test(c.text ?? '')) prog.plainCopies = true;
  const proxy = !readable(prog), some = !!(prog.triggers.length || prog.actives.length || prog.statics.length || prog.chapters || prog.next);
  if (proxy && !some) return { ...made, prog: { ...prog, triggers: [], actives: [], statics: [] } };
  const base = { ...made, prog, proxy, immune: prog.immune, colors: 0 }, words = [...new Set(prog.keywords)].join('|');
  if (body) return { ...base, ...(prog.wear && /Equipment/.test(type) ? { kit: { cost: 99, power: prog.wear.p, toughness: prog.wear.t, keywords: prog.wear.keys } } : {}), kind: 'body', colors: prog.mana?.colors ?? (proxy ? made.colors : 0), entry: prog.mana?.amount === 2 ? 'doubleMana' : prog.mana?.amount === 3 ? 'tripleMana' : 'ready', text: proxy ? [...new Set([...made.text.split('|'), ...prog.keywords])].filter(Boolean).join('|') : words, p: numeric ? +c.power! : based ? 0 : made.p, t: numeric ? +c.toughness! : /^\d+$/.test(c.toughness ?? '') ? +c.toughness! : based ? 0 : made.t };
  if (/\bLand\b/.test(type)) return { ...base, kind: 'land', colors: proxy ? made.colors : (prog.mana?.colors ?? 0) | made.typed, entry: prog.tapped === true ? 'tapped' : 'ready', text: words };
  if (/Instant|Sorcery/.test(type)) return proxy ? made : { ...base, kind: prog.swerve ? 'swat' : prog.counter && !prog.counter.or ? 'counter' : 'text' };
  if (/Planeswalker/.test(type)) return proxy ? made : { ...base, kind: 'walker', loyalty: c.loyalty === 'X' ? 0 : Number(c.loyalty) };
  if (/Equipment/.test(type) && !/Planeswalker/.test(type)) return proxy ? made : { ...base, kind: 'equipment', kit: { cost: prog.wear!.equip, power: prog.wear!.p, toughness: prog.wear!.t, keywords: prog.wear!.keys, needs: prog.wear!.needs } };
  if (prog.curse && !prog.wear) unread.push('What the Aura does');
  if (prog.plot) return proxy ? made : { ...base, kind: 'landAura', colors: 0, text: words };
  if (prog.prey) return proxy ? made : { ...base, kind: 'enchantment', text: words };
  if (/Aura/.test(type)) return proxy ? made : { ...base, kind: 'aura', aura: { power: prog.wear!.p, toughness: prog.wear!.t, keywords: prog.wear!.keys, draw: false } };
  if (prog.mana || prog.only || (prog.yields?.some((y) => y.tap) && !prog.wear && !prog.crew)) return { ...base, kind: 'rock', colors: prog.mana?.colors ?? 0, entry: prog.tapped === true ? 'tapped' : 'ready', text: words };
  if (type === 'Battle — Siege') { if (prog.actives.length || prog.statics.length || prog.triggers.some((t) => t.on !== 'enters' || !t.self) || !Number(c.defense)) unread.push('What the battle does'); return proxy || unread.length ? { ...made, prog: { ...prog, unread } } : { ...base, kind: 'walker', siege: true, loyalty: Number(c.defense) }; }
  if (/Battle/.test(type)) return made;
  if (prog.sleeps?.cond && numeric) return proxy ? made : { ...base, kind: 'body', p: +c.power!, t: +c.toughness!, text: words };
  if (/Vehicle/.test(type)) return proxy || !numeric ? made : { ...base, kind: 'engine', p: +c.power!, t: +c.toughness!, text: words };
  return { ...base, kind: /Artifact/.test(type) ? 'engine' : 'enchantment', text: words };
}

const substitute: Record<string,string> = {
  idle: 'No effect', body: 'Basic creature stats and supported keywords', land: 'Estimated mana source',
  draw2: 'Draw two cards', rock: 'Mana source', wipe: 'Destroy all creatures', destroy: 'Destroy one creature',
};

/** What happens instead, for a card that isn't fully modelled. */
export function gap(item: Piece) {
  const p = item.prog;
  if (p && (p.triggers.length || p.actives.length || p.statics.length || p.chapters)) return `Plays without “${p.unread[0].replace(/~/g, item.name.split(',')[0]).replace(/\s+/g, ' ').slice(0, 90)}”${p.unread.length > 1 ? ` and ${p.unread.length - 1} more` : ''}`;
  return substitute[item.kind] ?? 'No effect';
}

/** @param book known combos, so the pilot can look for the ones in this deck */
export function prepare(db: CardDB, list: List, book?: ComboDB): Setup {
  const cards = list.cards.filter(c => c.board !== 'maybe');
  if (cards.some(c => c.board === 'side' || !Number.isSafeInteger(c.qty) || c.qty < 1 || c.qty > 100))
    return { error: 'Remove the sideboard or correct the quantities first.' };
  const check = checkDeck(db, cards, 'commander');
  if (!check.legal || check.count !== 100 || check.unknown)
    return { error: check.issues.filter(i => i.level === 'error').map(i => i.text).slice(0, 3).join(' ') || 'Choose a legal 100-card Commander list.' };
  const seat: Seat = { name: list.name, identity: 0, library: [], command: [], gaps: [] };

  for (const { card, qty, board, print } of resolve(db, { cards })) {
    if (print) (seat.prints ??= {})[card.name] = print;
    const item = piece(card, board === 'command');
    if (item.cmd) seat.identity |= card.identity;
    if (item.proxy) seat.gaps.push(item.name + ' → ' + gap(item)); else { const said = card.name.split(' // ').concat(card.name); if (said.some((n) => standins.has(n))) (seat.loose ??= []).push(item.name); else if (said.some((n) => nearly.has(n))) (seat.near ??= []).push(item.name); }
    for (let i = 0; i < qty; i++) (item.cmd ? seat.command : seat.library).push(item);
  }
  if (book) {
    const all = resolve(db, { cards }), oids = (own: typeof all) => new Set(own.map(x => x.card.oid));
    seat.lines = linesOf(book.find(oids(all), oids(all.filter(x => x.board === 'command'))).complete, all.map(x => x.card.name));
  }
  return { seat };
}

export const plans = [
  { name: 'Rabbit swarm', leader: 'Isamaru, Hound of Konda', land: 'Plains', core: 'Hare Apparent',
    support: ['Holy Day','Make a Stand','Swords to Plowshares', 'Glorious Anthem', 'Inspired Charge', 'Raise the Alarm', 'Day of Judgment', 'Fortify', 'Wrath of God'] },
  { name: 'Rat pack', leader: 'Yargle, Glutton of Urborg', land: 'Swamp', core: 'Rat Colony',
    support: ['Murder', "Night's Whisper", 'Sign in Blood', 'Doom Blade', "Hero's Downfall", 'Damnation'] },
  { name: 'Empty libraries', leader: 'Talrand, Sky Summoner', land: 'Island', core: 'Persistent Petitioners',
    support: ['Counterspell', 'Divination', 'Cancel', 'Concentrate', 'Inspiration', 'Weave Fate', 'Counsel of the Soratami'] },
  {name:'Elf alliance', leader:'Lathril, Blade of the Elves', land:'Forest', core:'',
    support:['Snakeskin Veil','Fog',"Tamiyo's Safekeeping",'Blossoming Defense','Llanowar Elves','Elvish Mystic','Fyndhorn Elves','Priest of Titania','Elvish Archdruid','Imperious Perfect','Elvish Visionary','Llanowar Tribe','Beast Whisperer','Elven Ambush','Elvish Promenade','Overrun','Cultivate',"Kodama's Reach",'Rampant Growth','Murder','Sign in Blood',"Night's Whisper","Hero's Downfall",'Doom Blade','Llanowar Visionary','Birds of Paradise']},
  {name:'Goblin uprising', leader:'Krenko, Mob Boss', land:'Mountain', core:'',
    support:['Goblin Instigator','Shatter','Smelt','Goblin Warchief','Goblin Chieftain','Krenko, Tin Street Kingpin','Dragon Fodder',"Krenko's Command",'Hordeling Outburst','Goblin Rally','Lightning Bolt','Lightning Strike','Incinerate','Searing Spear','Shock','Young Pyromancer','Guttersnipe']},
  {name:'Zombie revival', leader:'Gisa and Geralf', land:'Swamp', core:'',
    support:["Stitcher's Supplier",'Gravecrawler','Tormod, the Desecrator','Death Baron','Gravedigger','Armored Skaab','Crow of Dark Tidings','Victimize','Zombify','Buried Alive','Diabolic Tutor','Diregraf Ghoul','Reanimate','Bojuka Bog','Raise Dead','Walking Corpse','Murder','Doom Blade','Negate','Shore Up','Counterspell',"Night's Whisper",'Sign in Blood','Consider','Rise Again']},
  {name:'Sacrifice and drain', leader:'Ayara, First of Locthwain', land:'Swamp', core:'',
    support:['Blood Artist','Falkenrath Noble','Zulaport Cutthroat','Vindictive Vampire','Carrion Feeder','Doomed Dissenter','Nested Shambler','Village Rites','Corrupted Conviction','Gravecrawler',"Stitcher's Supplier",'Victimize','Gravedigger','Death Baron','Reanimate','Raise Dead','Damnation','Murder','Doom Blade','Diabolic Tutor','Walking Corpse','Zombify','Diregraf Ghoul']},
  {name:'Armored knight', leader:balan, land:'Plains', core:'',
    support:['Sram, Senior Edificer','Danitha Capashen, Paragon','Disenchant','Swords to Plowshares','Path to Exile','Raise the Alarm','Wrath of God',"Blacksmith's Skill",'Adamant Will','Soul Warden','Glorious Anthem']},
  {name:'Aura mastery', leader:fox, land:'Plains', core:'',
    support:['Sram, Senior Edificer','Danitha Capashen, Paragon','Kor Spiritdancer',"Blacksmith's Skill",'Make a Stand','Mesa Enchantress','Disenchant','Swords to Plowshares','Path to Exile','Glorious Anthem']},
  {name:'Life and victory', leader:linden, land:'Plains', core:'',
    support:['Felidar Sovereign','Test of Endurance',approach,'Revitalize','Soul Warden',"Soul's Attendant",'Raise the Alarm','Glorious Anthem','Divine Favor','Swords to Plowshares','Path to Exile','Disenchant','Angelic Gift','Make a Stand','Holy Day','Lifelink','Battle Mastery','Basilisk Collar','Loxodon Warhammer']},
  {name:'Poison and proliferation', leader:atraxa, land:'Forest', core:'',
    support:[fynn,'Conclave Mentor','Hardened Scales','Good-Fortune Unicorn','Pollenbright Druid','Llanowar Elves','Elvish Mystic','Fyndhorn Elves','Sword of Vengeance',
      'Negate','Swords to Plowshares','Path to Exile','Doom Blade','Disenchant','Blossoming Defense',
      'Fireshrieker','Swiftfoot Boots','Basilisk Collar',"Hero's Downfall"]},
];

// Cache only immutable catalog data. The caller gets a fresh shuffled array for each seat.
const pools = new WeakMap<CardDB,Map<number,Card[]>>();
function pool(db:CardDB,identity:number) {
  let byColor=pools.get(db);
  if(!byColor) { byColor=new Map(); pools.set(db,byColor); }
  let cards=byColor.get(identity);
  if(!cards) {
    cards=db.cards.filter(c=>!(c.identity & ~identity) && c.mv>=1 && c.mv<=7 &&
      /Creature/.test(c.type) && !(c.flags & 2) && db.legality(c,'commander')==='legal' && !piece(c,false,false).proxy);
    byColor.set(identity,cards);
  }
  return cards;
}

// Brackets are requested construction limits, never a damage bonus or a strength prediction.
export function generate(db: CardDB, bracket: number, seed: number, strategy: number): Setup {
  const plan = plans[strategy];
  if (!plan || !Number.isInteger(bracket) || bracket < 1 || bracket > 5) return { error: 'Unknown strategy or bracket.' };
  const rnd = random(seed);
  const cards: DeckCard[] = [];
  function add(name: string, qty = 1, board: 'main' | 'command' = 'main') {
    const c = db.byName(name);
    if (!c || db.legality(c, 'commander') !== 'legal' || cards.some(d=>d.oid===c.oid)) return false;
    cards.push({ oid: c.oid, qty, board });
    return true;
  }
  const lands = 43 - 2 * bracket + Math.floor(rnd() * 3);
  const undead = plan.leader==='Gisa and Geralf';
  const poison=plan.leader===atraxa;
  if(poison) {
    const duals=dualLands.filter(n=>add(n)).length;
    const basics=['Forest','Island','Swamp','Plains'];
    const remaining=lands-duals;
    if(!basics.every((name,i)=>add(name,Math.floor(remaining/4)+Number(i<remaining%4)))) return {error:'Missing basic lands.'};
    for(const name of coreCounters) add(name);
  }
  if (!add(plan.leader, 1, 'command') || (!poison && !add(plan.land, (undead || plan.land==='Forest') ? lands-14 : lands))) return { error: 'Missing commander or lands. Try a different strategy.' };
  const identity = db.byName(plan.leader)!.identity;
  if (!plan.core) {
    const green=!poison && plan.land==='Forest';
    if(undead && !add('Island',14)) return {error:'Missing Island.'};
    if(green && !add('Swamp',14)) return {error:'Missing Swamp.'};
    add('Command Tower');
    if (bracket>=2) add('Arcane Signet');
    if (bracket>=3) add('Sol Ring');
    const sacrifice=plan.leader==='Ayara, First of Locthwain';
    if(plan.leader===fox) {
      const staples=['Hyena Umbra','Spirit Mantle','Ethereal Armor','All That Glitters','Battle Mastery'];
      const options=shuffle(whiteAuras.filter(n=>!staples.includes(n)),rnd);
      for(const name of staples.concat(options.slice(0,9+bracket))) {
        const card=db.byName(name);
        if(card && !(bracket<3 && (card.flags&2))) add(name);
      }
    }
    if(plan.leader===balan) {
      const staples=['Swiftfoot Boots','Blackblade Reforged','Loxodon Warhammer','Bonesplitter','Colossus Hammer'];
      const options=shuffle([...gear.keys()].filter(n=>!staples.includes(n)),rnd);
      for(const name of staples.concat(options.slice(0,10+bracket))) {
        const card=db.byName(name);
        if(card && !(bracket<3 && (card.flags&2))) add(name);
      }
    }
    if(bracket>=4 && undead) {
      for(const name of [oracle,consult,maniac,'Demonic Tutor']) add(name);
    }
    if(bracket>=4 && sacrifice) {
      for(const name of [altar,'Walking Corpse','Diregraf Ghoul','Demonic Tutor']) add(name);
    }
    const support=plan.leader===linden
      ? plan.support.slice(0,8).concat(shuffle(plan.support.slice(8),rnd).slice(0,1+2*bracket))
      : sacrifice
      ? plan.support.slice(0,10).concat(shuffle(plan.support.slice(10),rnd).slice(0,bracket*2))
      : shuffle(plan.support,rnd).slice(0,8+bracket*3);
    for(const name of support) {
      const card=db.byName(name);
      if(card && !(bracket<3 && (card.flags&2))) add(name);
    }
    const preferred=poison?'Phyrexian':plan.leader===linden || plan.leader===fox?'Cleric':plan.leader===balan?'Knight':undead || sacrifice?'Zombie':green?'Elf':'Goblin';
    const candidates=shuffle(pool(db,identity),rnd);
    const score=(c:Card)=>Number(poison && /\b(infect|toxic|deathtouch)\b/i.test(c.text))*25+Number(plan.leader===linden && c.text.toLowerCase().includes('lifelink'))*15+Number(c.type.split(' ').includes(preferred))*10 + Number(c.identity!==0)*3 -
      Math.abs(c.mv-(bracket>=3?2:4));
    candidates.sort((a,b)=>score(b)-score(a));
    let needed=100-cards.reduce((n,c)=>n+c.qty,0);
    for(const card of candidates) {
      if([oracle,maniac,'Felidar Sovereign'].includes(card.name)) continue;
      if(!needed) break;
      if(add(card.name)) needed--;
    }
    if(needed) return {error:'The catalog lacks enough supported creatures for this strategy.'};
  } else {
    const fillers = db.cards.filter(c => c.identity === identity &&
      c.layout === 'normal' && /^Creature /.test(c.type) && !c.text && c.mv >= 2 && c.mv <= 7 &&
      c.name !== plan.core && db.legality(c, 'commander') === 'legal' && piece(c).kind === 'body');
    for (const c of shuffle(fillers, rnd).slice(0, (5 - bracket) * 5)) add(c.name);
    if (bracket >= 3) add('Sol Ring');
    if (bracket >= 2) add('Arcane Signet');
    for (const n of shuffle(plan.support, rnd).slice(0, bracket + 1)) add(n);
    if (!add(plan.core, 100 - cards.reduce((n, d) => n + d.qty, 0))) return { error: 'The strategy card is unavailable.' };
  }
  if (bracketFloor(db, resolve(db, { cards }), []).most > bracket) return { error: 'List exceeds the requested bracket. Reroll this seat.' };
  const result=prepare(db, { name: plan.name + ' · B' + bracket, cards });
  return result.seat?.gaps.length ? {error:'This template needs a card update. Try another strategy.'} : result;
}
