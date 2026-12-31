import { nearly } from '../src/playtest/refrains.ts';
import { saga, sagaText, voidwalker, voidText, horror, horrorText, malfunction, malfunctionText, breach, breachText } from '../src/playtest/specialists.ts';
import { asCopy, delirium, mimic, mimicText, mirror, mirrorText, spark, sparkText, woodland, woodlandText } from '../src/playtest/copies.ts';
import { atraxa, ajani, jace } from '../src/playtest/counters.ts';
import { fox, whiteAuras } from '../src/playtest/auras.ts';
import { gear, balan } from '../src/playtest/equipment.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Card, CardDB } from '../src/core/cards.ts';
import { generate, plans, prepare, type Seat } from '../src/playtest/decks.ts';
import { simulate as played } from '../src/playtest/game.ts';
import { trial, summary, schedule } from '../src/playtest/lab.ts';

// Small, deterministic catalog. No network or downloaded card bulk required.
const cards: Card[] = [];
for (const [i, plan] of plans.slice(0,3).entries()) {
  const color = ['W','B','U'][i];
  for (const name of [plan.leader, plan.land, plan.core, ...plan.support]) {
    const land = name === plan.land, cmd = name === plan.leader, core = name === plan.core;
    const mv = cmd ? [1,5,4][i] : land ? 0 : core ? 2 : 3;
    cards.push({ name, oid: name, layout:'normal', colors: [1,4,2][i], identity: [1,4,2][i], keywords: [], tags: [], flags: 0,
      mana: land ? '' : '{' + color + '}', mv, text: core ? 'A deck can have any number of cards named ' + name + '.' : '',
      type: land ? 'Basic Land — ' + name : cmd ? 'Legendary Creature — Beast' : core ? 'Creature — ' + ['Rabbit','Rat','Human Advisor'][i] : 'Instant',
      power: cmd ? ['2','9','2'][i] : i === 2 ? '1' : '2', toughness: '2' } as unknown as Card);
  }
}
const db = { cards, card: (n:string) => cards.find(c => c.name === n), byName: (n:string) => cards.find(c => c.name === n), legality: () => 'legal', tags: [] } as unknown as CardDB;
const table = (n:number, seed=10) => Array.from({length:n},(_,i) => generate(db,3,seed+i,i%3).seat!);

test('Seat preparation rejects missing and illegal lists without editing them', () => {
  const list = {name: 'Missing', cards: [{oid:'absent', qty:100, board:'main' as const}]};
  const before = structuredClone(list);
  assert.ok(prepare(db,list).error);
  assert.deepEqual(list,before);
  assert.ok(generate(db,6,123,1).error);
});
test('100 seeds per strategy and bracket produce complete supported lists', () => {
  for (let b=1;b<=5;b++) for (let p=0;p<3;p++) for (let seed=0;seed<100;seed++) {
    const { seat, error } = generate(db,b,seed,p);
    assert.ok(seat,error);
    assert.equal(seat.library.length,99);
    assert.equal(seat.command.length,1);
    assert.deepEqual(seat.gaps,[]);
  }
});
test('Two, three and four seats replay without mutations or gameplay input', () => {
  for (const n of [2,3,4]) {
    const seats=table(n), before=structuredClone(seats);
    const g=simulate(seats,123);
    assert.deepEqual(g,simulate(seats,123));
    assert.deepEqual(before,seats);
    assert.notEqual(g.winner,null);
    assert.equal(g.exits.length,n-1);
    assert.equal(g.stats[0].draws,g.stats[0].turns - Number(n===2));
    assert.ok(g.frames.some(f => f.event.includes('attacks')));
    for (const [i,f] of g.frames.entries()) if (f.event.includes(' is out ')) {
      const id=f.event[0];
      assert.ok(g.frames.slice(i+1).every(x => !x.event.startsWith(id+' plays ')));
    }
  }
});
test('A player who loses takes everything they own out of the game', () => {
  let seen=0;
  for(const n of [3,4]) for(let seed=1;seed<=12;seed++) {
    const g=simulate(table(n,seed),seed);
    for(const f of g.frames) {
      if(f.table.filter(t=>!t.out).length<2) break;
      for(const t of f.table) if(t.out && !f.event.includes(' is out ')) {
        seen++;
        assert.deepEqual([t.board,t.graveyard,t.exile,t.auras,t.equipment,t.walkers],[[],[],[],[],[],[]],f.event);
        assert.deepEqual([t.hand,t.lands,t.creatures,t.left],[0,0,0,0],f.event);
      }
    }
    for(const b of g.film) if(b.sides.filter(x=>!x.out).length>1) for(const x of b.sides) if(x.out) assert.equal(x.field.length+x.hand.length+x.grave.length+x.exile.length+x.command.length+x.left,0,b.text);
  }
  assert.ok(seen>100);
});
test('Unsupported lists require consent. A timeout is never a win', () => {
  const seats=table(2);
  seats[0].gaps.push('Unsupported');
  assert.throws(() => simulate(seats,2));
  const a=simulate(seats,2,0,false,1,true);
  assert.equal(a.winner,null);
  assert.equal(summary([{a}]).excluded,1);
});
test('Identical decks with the same stream match even after a resumed batch', () => {
  const seats=table(4);
  const run={seats,variant:structuredClone(seats[0]),seed:11,games:10,simplified:false,first:1};
  const batch=Array.from({length:10},(_,i) => trial(run,i));
  assert.deepEqual(batch[7],trial(run,7));
  for(const {a,b} of batch) assert.deepEqual(a,b);
  assert.equal(summary(batch).delta,0);
});
test('Paired scoring ignores a half-finished pair and flags weak evidence', () => {
  const base=simulate(table(2),1,0,false);
  const game=(winner:number|null)=>({...base,winner});
  const trials=Array.from({length:100},(_,i)=>({a:game(i<25?0:1),b:game(i>=10 && i<39?0:1)}));
  trials.push({a:game(0),b:game(null)});
  const s=summary(trials);
  assert.deepEqual([s.n,s.excluded,s.a,s.b,s.both,s.delta,s.uncertain],[100,1,25,29,15,.04,true]);
});

test('Lathril needs black mana and produces Elves in a supported multicolor mirror', async () => {
  const {sampleDB}=await import('./sample.ts');
  const catalog=sampleDB();
  const list={name:'Test elves',cards:[{board:'command' as const,oid:catalog.byName('Lathril, Blade of the Elves')!.oid,qty:1},
    {board:'main' as const,oid:catalog.byName('Forest')!.oid,qty:99}]};
  const before=structuredClone(list);
  const seat=prepare(catalog,list).seat!;
  assert.equal(seat.gaps.length,0);
  const stranded=simulate([seat,seat],73);
  assert.equal(stranded.winner,null);
  assert.equal(stranded.stats[0].cast,0);
  assert.ok(stranded.stats[0].blocked>0);
  const mixed=prepare(catalog,{...list,cards:[list.cards[0],{...list.cards[1],qty:49},{...list.cards[1],oid:catalog.byName('Swamp')!.oid,qty:50}]}).seat!;
  assert.deepEqual(mixed.gaps,[]);
  const result=simulate([mixed,mixed],73);
  assert.notEqual(result.winner,null);
  assert.ok(result.stats.some(x=>x.tokens>0));
  assert.deepEqual(list,before);
});

test('Head-to-head gauntlets and tournaments balance every pairing', () => {
  const pairs=schedule(4,'league',10);
  assert.equal(pairs.length,60);
  for (let i=0;i<4;i++) for(let j=0;j<4;j++) {
    assert.equal(pairs.filter(([a,b])=>a===i && b===j).length,i===j?0:5);
  }
  const panel=schedule(4,'gauntlet',10);
  assert.equal(panel.length,30);
  assert.ok(panel.every(pair=>pair.includes(0)));
  const run={seats:table(4),pairs,seed:3,first:3,games:60,simplified:false};
  assert.equal(trial(run,21).a.stats.length,2);
});

test('Same generated seat is reproducible, and missing strategies never get silently replaced', () => {
  assert.deepEqual(generate(db,4,551,2),generate(db,4,551,2));
  assert.ok(generate(db,4,551,42).error);
});
test('Countermagic, wipes, combat and milling all appear in recorded matches', () => {
  const seen = new Set<string>();
  for(let i=0;i<80 && seen.size<4;i++){
    const g=simulate(table(4,i),i*101,i%4);
    for (const f of g.frames) {
      for(const k of [' counters ',' attacks ',' mills ']) if(f.event.includes(k)) seen.add(k);
      if (/casts (Damnation|Wrath of God|Day of Judgment)/.test(f.event)) seen.add('wipe');
    }
  }
  assert.equal(seen.size,4);
});

import {payment, requirements} from '../src/playtest/mana.ts';
import {piece} from '../src/playtest/decks.ts';
// No handling of its own: a gap, or played from its text by reader.ts, which has its own tests.
const unhandled=(p:Piece)=>p.proxy || !!p.prog;

test('Payment reassigns dual lands, reserves each source once and honors colorless and hybrid costs',()=>{
  const mana=(...m:number[])=>m.map(colors=>({colors,amount:1,spent:false}));
  assert.equal(payment(mana(20),[4,16],2),undefined);
  assert.ok(payment(mana(20,4),[4,16],2));
  assert.equal(payment(mana(16,16,16),[4],3),undefined);
  assert.ok(payment(mana(16,4,32),requirements('{B/G}{G}{C}'),3));
  assert.equal(payment(mana(31),requirements('{C}'),1),undefined);
  assert.deepEqual(payment([{colors:32,amount:2,spent:false}],[],1),{used:[0],excess:1});
  assert.equal(payment([{colors:31,amount:1,spent:true}],[],1),undefined);
});

test('Recognize complete abilities without accepting unrelated rules or unsupported costs',()=>{
  const c=cards.find(c=>c.name==='Hare Apparent')!;
  const make=(text:string,mana='{G}')=>piece({...c,name:'Fixture',text,mana});
  assert.equal(make('Flying, double strike, trample').proxy,false);
  assert.equal(make('Flying\nWhenever this creature attacks, draw a card.').benefit?.when,'attack');
  assert.equal(unhandled(make('Flying\nWhenever this creature attacks, draw a card, then discard a card.')),true);
  assert.equal(unhandled(make('First strike','{G/P}')),true);
  assert.equal(make('{T}: Add {G}.').colors,16);
});

test('Singleton generation at every bracket uses exactly 100 cards with no substitutions',()=>{
  const fixture=[...cards];
  for(const [i,plan] of plans.slice(3).entries()) {
    const green=i===0,knight=i>=4,undead=i===2 || i===3,color=knight?1:undead?4:green?16:8;
    const add=(name:string,type:string,identity=color,mv=2,text='')=>{
      fixture.push({...cards[0],name,oid:name,type,identity,colors:identity,mv,mana:mv?(knight?'{1}{W}':undead?'{1}{B}':green?'{1}{G}':'{1}{R}'):'',text,produces:0});
    };
    if(i===5) for(const name of whiteAuras) add(name,'Enchantment — Aura',1);
    if(i===4) for(const name of gear.keys()) add(name,name===animist?'Legendary Artifact — Equipment':'Artifact — Equipment',0);
    add(plan.leader,plan.leader===atraxa?'Legendary Creature — Phyrexian Angel Horror':knight?'Legendary Creature — Cat Knight':undead?'Legendary Creature — Human Wizard':green?'Legendary Creature — Elf Noble':'Legendary Creature — Goblin Warrior',plan.leader===atraxa?23:knight?1:i===3?4:undead?6:green?20:8,4,green?'Menace':'');
    add(plan.land,'Basic Land — '+plan.land,color,0);
    for(let k=0;k<90;k++) add('Fixture '+i+'-'+k,'Creature — '+(knight?'Knight':undead?'Zombie':green?'Elf':'Goblin'),color,2+k%5);
  }
  const get=(name:string)=>fixture.find(c=>c.name===name);
  const catalog={...db,cards:fixture,byName:get,card:get} as unknown as CardDB;
  const seat=(plan:number,b:number,seed:number)=>{
    const {seat,error}=generate(catalog,b,seed,plan);
    assert.ok(seat,error);
    assert.equal(seat.command.length,1);
    assert.equal(seat.library.length,99);
    assert.deepEqual(seat.gaps,[]);
    const names=seat.library.filter(c=>!c.basic).map(c=>c.name);
    assert.equal(new Set(names).size,names.length);
    return seat;
  };
  let activated=false;
  for(let b=1;b<=5;b++) for(let i=0;i<100;i++) {
    const elves=seat(3,b,i), goblins=seat(4,b,i), undead=seat(5,b,i);
    seat(6,b,i);
    seat(9,b,i);
    const counters=seat(10,b,i);
    assert.equal(counters.identity,23);
    assert.equal(new Set(counters.library.filter(c=>c.basic).map(c=>c.name)).size,4);
    const enchanted=seat(8,b,i);
    assert.equal(enchanted.library.filter(c=>c.kind==='aura').length,14+b);
    const armored=seat(7,b,i);
    assert.equal(armored.library.filter(c=>c.kind==='equipment').length,15+b);
    if(i===0) {
      const game=simulate([elves,goblins],b);
      const zombies=simulate([undead,goblins],b);
      assert.ok(zombies.frames.some(f=>f.table[0].graveyard.length>0));
      assert.ok(game.stats.some(s=>s.cast));
      activated ||= game.frames.some(f=>f.event.includes("activates Krenko"));
    }
  }
  assert.ok(activated);
});

// Isolate specific turns with homogeneous libraries. Real deck legality is exercised separately.
function fixedSeat(name:string, card: ReturnType<typeof piece>, commander?: ReturnType<typeof piece>):Seat {
  return {name,identity:31,library:Array(99).fill(card),command:commander?[{...commander,cmd:true}]:[],gaps:[]};
}
const fixture=(name:string,mana:string,mv:number,type='Enchantment',text='',produces=0)=>
  piece({...cards[0],name,mana,mv,type,text,produces});
const blank=fixedSeat('Idle',fixture('Forest','',0,'Basic Land — Forest'));
const one=fixture('Pilot','{G}',1,'Legendary Creature — Human');

test('Fast, slow, check, shock and crowd lands respect the board on entry',()=>{
  const run=(name:string,others=1)=>simulate([fixedSeat('A',fixture(name,'',0,'Land','',20),one),...Array(others).fill(blank)],7,0,true,3);
  assert.equal(run('Blooming Marsh').stats[0].cast,1);
  assert.equal(run('Deathcap Glade').stats[0].cast,2);
  assert.equal(run('Woodland Cemetery').stats[0].cast,2);
  assert.equal(run('Undergrowth Stadium').stats[0].cast,2);
  assert.equal(run('Undergrowth Stadium',2).stats[0].cast,1);
  const shock=run('Overgrown Tomb');
  assert.equal(shock.stats[0].cast,1);
  assert.equal(shock.frames.find(f=>f.event.includes('plays Overgrown Tomb'))!.table[0].life,38);
});

test('Study draws on an unpaid spell, Arena draws and costs life on upkeep',()=>{
  const island=fixture('Island','',0,'Basic Land — Island');
  const opponent=fixedSeat('B',blank.library[0],one);
  const study=fixedSeat('A',island,fixture('Rhystic Study','{U}',1));
  const g=simulate([study,opponent],1,0,true,1);
  assert.equal(g.stats[0].draws,1);
  assert.ok(g.frames.some(f=>f.event.includes('draws with Rhystic Study')));
  const arena=fixedSeat('A',blank.library[0],fixture('Phyrexian Arena','{G}',1));
  const h=simulate([arena,blank],9,0,true,2);
  assert.equal(h.stats[0].draws,2);
  assert.equal(h.frames.at(-1)!.table[0].life,39);
});

test('A Treasure pays for exactly one spell and never untaps',()=>{
  const tithe=fixedSeat('A',fixture('Plains','',0,'Basic Land — Plains'),fixture('Smothering Tithe','{W}',1));
  const blue=fixture('Blue creature','{U}',1,'Creature — Wizard');
  tithe.library=tithe.library.map((c,i)=>i%2?blue:c);
  const g=simulate([tithe,blank],2,0,true,2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.frames.filter(f=>f.event==='A casts Blue creature.').length,1);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Treasure'));
});

test('Double strike hits twice, and a single blocker cannot block menace',()=>{
  const spell=(text:string)=>fixture('Duelist','{G}',1,'Creature — Elf',text);
  const duelist=fixedSeat('Duelist',blank.library[0],spell('Double strike'));
  assert.equal(simulate([duelist,blank],4,0,true,2).stats[0].damage,4);
  const attacker=fixedSeat('Menace',blank.library[0],spell('Menace'));
  const blocker=fixedSeat('Blocker',blank.library[0],spell('Defender'));
  assert.equal(simulate([attacker,blocker],4,0,true,2).stats[0].damage,2);
  const first=fixedSeat('First',blank.library[0],spell('First strike'));
  const final=simulate([first,blocker],4,0,true,2).frames.at(-1)!;
  assert.deepEqual(final.table.map(x=>x.creatures),[1,0]);
});

test('Landfall, extra land plays, cast triggers and combat draws update the table',()=>{
  const leader=(name:string)=>fixedSeat('Pilot',blank.library[0],fixture(name,'{G}',1,'Legendary Creature — Druid'));
  const tat=simulate([leader('Tatyova, Benthic Druid'),blank],11,0,true,2);
  assert.equal(tat.frames.at(-1)!.table[0].life,41);
  assert.equal(tat.stats[0].draws,2);
  const aesi=simulate([leader('Aesi, Tyrant of Gyre Strait'),blank],11,0,true,2);
  assert.equal(aesi.frames.at(-1)!.table[0].lands,4);
  assert.equal(aesi.stats[0].draws,4);
  const toski=simulate([leader('Toski, Bearer of Secrets'),blank],11,0,true,2);
  assert.equal(toski.stats[0].draws,2);
  const alela=leader('Alela, Artful Provocateur');
  alela.library=alela.library.map((c,i)=>i%2?fixture('Glorious Anthem','{G}',1):c);
  const g=simulate([alela,blank],2,0,true,3);
  assert.ok(g.stats[0].tokens>0);
});

import {arrangeTop,graveTargets,leave,mill,searchLibrary,selectCards,type Zones} from '../src/playtest/zones.ts';
import {random} from '../src/playtest/decks.ts';

const giant=fixture('Giant','{6}',6,'Creature — Giant');
const raise=fixture('Reanimate','{B}',1,'Sorcery');
const graveFixture=():Zones=>({
  library:[giant,one,raise],graveyard:[],hand:[],exile:[],command:[],rnd:random(31)
});

test('Mill preserves card identities and exile is separate from the graveyard',()=>{
  const p=graveFixture();
  assert.equal(mill(p,2),2);
  assert.deepEqual(p.graveyard,[giant,one]);
  assert.deepEqual(p.library,[raise]);
  assert.equal(graveTargets(p,raise,6)[0],one);
  assert.equal(graveTargets(p,raise,7)[0],giant);
  leave(p,p.graveyard.shift()!,'exile');
  assert.equal(graveTargets(p,raise,40)[0],one);
  assert.equal(p.exile[0],giant);
  leave(p,{...one,cmd:true},'exile');
  assert.equal(p.command.length,1);
  assert.equal(p.exile.length,1);
});

test('Tutor destinations and search restrictions preserve all library cards',()=>{
  for(const [name,hand,grave,top] of [
    ['Demonic Tutor',1,0,''],['Buried Alive',0,2,''],['Entomb',0,1,''],
    ['Worldly Tutor',0,0,'Giant'],['Mystical Tutor',0,0,'Reanimate'],['Enlightened Tutor',0,0,'']
  ] as const) {
    const p=graveFixture();
    searchLibrary(p,fixture(name,'{B}',1,'Instant'),7);
    assert.equal(p.hand.length,hand);
    assert.equal(p.graveyard.length,grave);
    if(top) assert.equal(p.library[0].name,top);
    assert.deepEqual(p.library.concat(p.graveyard,p.hand).map(c=>c.name).sort(),['Giant','Pilot','Reanimate']);
  }
});

test('Gisa and Geralf mill four and cast only one non-Gravecrawler Zombie per turn',()=>{
  const zombie=fixture('Walking Corpse','{B}',1,'Creature — Zombie');
  const p=fixedSeat('Undead',fixture('Swamp','',0,'Basic Land — Swamp'),fixture('Gisa and Geralf','{B}',1,'Legendary Creature — Human Wizard'));
  p.library=p.library.map((c,i)=>i%2?zombie:c);
  let seen=false;
  for(let seed=0;seed<20;seed++){
    const g=simulate([p,blank],seed,0,true,5);
    assert.ok(g.frames.some(f=>f.event.includes('mills 4 with Gisa')));
    const casts=g.frames.filter(f=>f.event.includes('from the graveyard'));
    assert.equal(new Set(casts.map(f=>f.round)).size,casts.length);
    seen ||= casts.length>0;
    assert.deepEqual(g.stats,simulate([p,blank],seed,0,false,5).stats);
  }
  assert.ok(seen);
});

test('A reanimated creature leaves the graveyard, costs life and triggers Tormod',()=>{
  const swamp=fixture('Swamp','',0,'Basic Land — Swamp');
  const p=fixedSeat('Revival',swamp,fixture('Tormod, the Desecrator','{B}',1,'Legendary Creature — Zombie Wizard'));
  p.library=p.library.map((_,i)=>[swamp,swamp,fixture('Entomb','{B}',1,'Instant'),raise,giant][i%5]);
  let verified=false;
  for(let seed=0;seed<50&&!verified;seed++){
    const g=simulate([p,blank],seed,0,true,5);
    const event=g.frames.find(f=>f.event.includes('Reanimate · returns Giant'));
    if(!event || !event.table[0].board.some(x=>x.includes('Zombie'))) continue;
    assert.ok(event.table[0].board.some(x=>x.includes('Giant')));
    assert.ok(event.table[0].graveyard.includes('Reanimate'));
    assert.ok(event.table[0].life<=34);
    verified=true;
  }
  assert.ok(verified);
});

test('Bojuka Bog exiles the opposing graveyard and old replay frames do not change',()=>{
  const target=fixedSeat('Mill',blank.library[0],fixture("Stitcher's Supplier",'{G}',1,'Creature — Zombie'));
  const bog=fixedSeat('Bog',fixture('Bojuka Bog','',0,'Land','',4));
  const g=simulate([target,bog],1,0,true,1);
  assert.equal(g.frames.find(f=>f.event.includes("mills 3"))!.table[0].graveyard.length,3);
  const final=g.frames.at(-1)!.table[0];
  assert.equal(final.graveyard.length,0);
  assert.equal(final.exile.length,3);
});

const swampLand=fixture('Swamp','',0,'Basic Land — Swamp');
const blackBody=(name:string)=>({...fixture(name,'{B}',1,'Creature — Human'),black:true});
test('Ayara drains all rivals on entry but gains only one life, then draws for a sacrifice',()=>{
  const a=fixedSeat('A',swampLand,blackBody('Ayara, First of Locthwain'));
  a.library=a.library.map((c,i)=>i%2?blackBody('Doomed Dissenter'):c);
  const game=simulate([a,blank,blank],17,0,true,4);
  const first=game.frames.find(f=>f.event.includes('gains 1 life with Ayara'))!;
  assert.deepEqual(first.table.map(t=>t.life),[41,39,39]);
  const paid=game.frames.find(f=>f.event.includes('sacrifices Doomed Dissenter for Ayara'))!;
  assert.ok(paid.round>1);
  assert.ok(paid.table[0].board.includes('1 × Zombie'));
  assert.ok(paid.table[0].graveyard.includes('Doomed Dissenter'));
  assert.ok(game.stats[0].draws>game.stats[0].turns);
  assert.equal(game.stats[0].deaths,game.stats[0].sacrifices);
  assert.ok(!game.frames.at(-1)!.table[0].graveyard.includes('Zombie'));
});
test('Blood Artist sees both sides in simultaneous lethal combat, Cutthroat sees only its own',()=>{
  for(const [name,n] of [['Blood Artist',2],['Zulaport Cutthroat',1],['Vindictive Vampire',0]] as const) {
    const a=fixedSeat('A',swampLand,blackBody(name));
    const b=fixedSeat('B',swampLand,blackBody('Walking Corpse'));
    const game=simulate([a,b],17,0,true,2);
    assert.deepEqual(game.stats.map(s=>s.deaths),[1,1]);
    assert.equal(game.stats[0].drained,n);
    assert.deepEqual(game.frames.at(-1)!.table.map(t=>t.life),[40+n,40-n]);
  }
});
test('Village Rites requires a creature and sacrifices it even when countered',()=>{
  const rites=fixture('Village Rites','{B}',1,'Instant');
  const a=fixedSeat('A',swampLand);
  a.library=a.library.map((c,i)=>i%2?rites:c);
  assert.equal(simulate([a,blank],11,0,true,5).stats[0].spells,0);
  a.library=a.library.map((c,i)=>i%3?c:blackBody('Doomed Dissenter'));
  const b=fixedSeat('B',fixture('Island','',0,'Basic Land — Island'));
  b.library=b.library.map((c,i)=>i%2?fixture('Negate','{U}',1,'Instant'):c);
  const game=simulate([a,b],11,0,true,8);
  const stopped=game.frames.find(f=>f.event.includes('counters A’s Village Rites'))!;
  assert.ok(stopped.table[0].graveyard.includes('Village Rites'));
  assert.ok(stopped.table[0].graveyard.includes('Doomed Dissenter'));
  assert.ok(stopped.table[0].board.some(n=>n.includes('Zombie')));
});
test('A wipe counts the entire board and leaves newly created Zombies alive',()=>{
  const a=fixedSeat('Artist',swampLand,blackBody('Blood Artist'));
  const b=fixedSeat('Wipe',swampLand);
  b.library=b.library.map((c,i)=>i%2?fixture('Damnation','{B}',1,'Sorcery'):c);
  a.library=a.library.map((c,i)=>i%2?{...blackBody('Doomed Dissenter'),p:8}:c);
  const game=simulate([a,b],17,0,true,2);
  const wipe=game.frames.find(f=>f.event.includes('casts Damnation'))!;
  assert.equal(game.stats[0].drained,game.stats[0].deaths);
  assert.ok(game.stats[0].deaths>=2);
  assert.ok(wipe.table[0].board.some(x=>x.includes('Zombie')));
  assert.equal(wipe.table[0].life,40+game.stats[0].deaths);
});

import { shuffle, type Piece } from '../src/playtest/decks.ts';
const plainsLand=fixture('Plains','',0,'Basic Land — Plains');
const item=(name:string,mv:number)=>fixture(name,'{'+mv+'}',mv,'Artifact — Equipment');
const knight=fixture(balan,'{W}',1,'Legendary Creature — Cat Knight','First strike. Has double strike with two Equipment.');
// Place three chosen spells and four lands in the opening seven, with known future draws.
function opening(index:number, commander:Piece|undefined, ...spells:Piece[]) {
  const seat=fixedSeat('Seat '+index,plainsLand,commander);
  const order=shuffle(Array.from({length:99},(_,i)=>i),random(42+(index+1)*104729));
  for(let i=0;i<3;i++) seat.library[order[i]]=spells[i]??{...item('Unused',20),kind:'idle',proxy:false};
  return seat;
}
test('Balan has first strike alone, then moves Hammer through shroud and gains double strike',()=>{
  const a=opening(0,knight,item('Lightning Greaves',2),item('Colossus Hammer',1));
  const game=simulate([a,blank],42,0,true,3);
  const turns=game.frames.filter(f=>f.event.includes('A attacks'));
  assert.deepEqual(turns.filter(f=>f.round===2).map(f=>f.table[1].life),[38,38]);
  assert.equal(game.stats[0].attachments,2);
  assert.equal(game.stats[0].equippedDamage,26);
  assert.equal(game.reason,'21 commander damage');
  assert.ok(game.frames.some(f=>f.event.includes('activates Balan')));
  assert.equal(game.frames.at(-1)!.table[0].equipment.length,2);
});
test('An ordinary equip cannot target a creature wearing Greaves',()=>{
  const a=opening(0,oneWhite(),item('Lightning Greaves',2),item('Colossus Hammer',1));
  const game=simulate([a,blank],42,0,true,9);
  assert.equal(game.stats[0].attachments,1);
  assert.ok(game.frames.at(-1)!.table[0].equipment.includes('Colossus Hammer · unattached'));
});
function oneWhite() { return fixture('Test knight','{W}',1,'Creature — Knight'); }
test('Skullclamp survives a zero-toughness death, draws two and can be paid for again',()=>{
  const small={...oneWhite(),p:1,t:1};
  const a=opening(0,undefined,item('Skullclamp',1),small,small);
  const game=simulate([a,blank],42,0,true,3);
  assert.equal(game.stats[0].deaths,2);
  assert.equal(game.stats[0].draws,6);
  assert.equal(game.stats[0].attachments,2);
  assert.deepEqual(game.frames.at(-1)!.table[0].equipment,['Skullclamp · unattached']);
  assert.equal(game.frames.at(-1)!.table[0].graveyard.length,2);
});
test('Smelt destroys the attached Equipment and immediately removes the bonus',()=>{
  const a=opening(0,oneWhite(),item('Bonesplitter',1));
  const b=opening(1,undefined,fixture('Smelt','{1}{W}',2,'Instant','Destroy target artifact.'));
  const game=simulate([a,b],42,0,true,3);
  const end=game.frames.at(-1)!.table[0];
  assert.equal(end.power,2);
  assert.deepEqual(end.equipment,[]);
  assert.deepEqual(end.graveyard,['Bonesplitter']);
  assert.equal(game.stats[0].equippedDamage,4);
  assert.equal(game.stats[0].damage,6);
});
test('Sram draws on cast and Danitha reduces only the casting cost',()=>{
  const sram=fixture('Sram, Senior Edificer','{W}',1,'Legendary Creature — Dwarf Advisor');
  const a=opening(0,sram,item('Bonesplitter',1));
  const game=simulate([a,blank],42,0,true,2);
  assert.equal(game.stats[0].draws,2);
  const d=opening(0,{...sram,name:'Danitha Capashen, Paragon'},item('Bonesplitter',1));
  const first=simulate([d,blank],42,0,true,1);
  assert.deepEqual(first.frames.at(-1)!.table[0].equipment,['Bonesplitter · unattached']);
  assert.equal(first.stats[0].attachments,0);
});

const aura=(name:string,mv=1)=>fixture(name,mv===1?'{W}':'{'+(mv-1)+'}{W}',mv,'Enchantment — Aura');
const lightPaws=fixture(fox,'{W}',1,'Legendary Creature — Fox Advisor');
test('Light-Paws searches once, using mana value and excluding names already attached',()=>{
  const a=opening(0,lightPaws,aura('Holy Strength'));
  const order=shuffle(Array.from({length:99},(_,i)=>i),random(42+104729));
  for(const [i,c] of [aura('Holy Strength'),aura('Spirit Mantle',2),aura('Hyena Umbra'),aura('Ethereal Armor')].entries())
    a.library[order[20+i]]=c;
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].searched,1);
  assert.equal(g.stats[0].spells,2);
  assert.equal(g.stats[0].auras,2);
  assert.deepEqual(g.frames.at(-1)!.table[0].auras,['Holy Strength → '+fox,'Hyena Umbra → '+fox]);
  assert.equal(g.frames.find(f=>f.event.includes('enchants'))!.table[0].auras.length,1);
});
test('Umbra armor replaces destruction, but exile removes the creature and all attached Auras',()=>{
  const a=opening(0,{...oneWhite(),p:8},aura('Hyena Umbra'),aura('Holy Strength'));
  for(const name of ['Murder','Wrath of God','Swords to Plowshares']) {
    const b=opening(1,undefined,fixture(name,'{1}{W}',2,'Instant'));
    const g=simulate([a,b],42,0,true,2);
    const t=g.frames.at(-1)!.table[0];
    assert.ok(g.frames.some(f=>f.event.includes('B casts '+name)));
    const exile=name==='Swords to Plowshares';
    assert.equal(t.creatures,exile?0:1);
    assert.equal(g.stats[0].saved,exile?0:1);
    assert.equal(g.stats[0].deaths,0);
    assert.equal(t.auras.length,exile?0:1);
    assert.ok(t.graveyard.includes('Hyena Umbra'));
  }
});
test('Disenchant removes a single Aura and Ethereal Armor immediately recalculates',()=>{
  const a=opening(0,oneWhite(),aura('Ethereal Armor'),aura('Divine Favor',2));
  const b=opening(1,undefined,fixture('Disenchant','{2}{W}',3,'Instant','Destroy target artifact or enchantment.'));
  const g=simulate([a,b],42,0,true,3);
  const before=g.frames.find(f=>f.event.includes('with Divine Favor'))!.table[0];
  assert.equal(before.life,43);
  assert.equal(before.power,5);
  const after=g.frames.at(-1)!.table[0];
  assert.equal(after.power,3);
  assert.deepEqual(after.graveyard,['Divine Favor']);
});
test('Sram draws on casting a countered Aura, while Angelic Gift only draws on entry',()=>{
  const a=opening(0,fixture('Sram, Senior Edificer','{W}',1,'Legendary Creature — Dwarf Advisor'),aura('Angelic Gift',2));
  const b=opening(1,undefined,fixture('Negate','{W}',1,'Instant'));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].draws,2);
  assert.equal(g.stats[0].auras,0);
  assert.deepEqual(g.frames.at(-1)!.table[0].graveyard,['Angelic Gift']);
  assert.equal(simulate([a,blank],42,0,true,2).stats[0].draws,3);
});
test('Protection from creatures gets through blockers and prevents damage when blocking',()=>{
  const a=opening(0,oneWhite(),aura('Spirit Mantle'));
  const b=opening(1,{...oneWhite(),p:8,t:8});
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].damage,3);
  const defender=opening(0,oneWhite(),aura('Spirit Mantle'),aura('Marked by Honor'));
  const block=simulate([defender,b],42,0,true,2);
  assert.ok(block.frames.some(f=>f.event.includes('B attacks A with 1 · 1 blocked')));
  assert.equal(block.stats[0].deaths,0);
  assert.equal(block.stats[1].damage,0);
});
test('Sacrifice bypasses umbra armor and puts the Aura in the graveyard',()=>{
  const a=opening(0,undefined,oneWhite(),aura('Hyena Umbra'),fixture('Village Rites','{W}',1,'Instant'));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].auras,1);
  assert.equal(g.stats[0].saved,0);
  assert.equal(g.stats[0].deaths,1);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes('Hyena Umbra'));
});

const quick=(name:string,n=1)=>fixture(name,n===1?'{W}':('{'+(n-1)+'}{W}'),n,'Instant');
const threat={...oneWhite(),p:7,t:4};
test('A defender can remove an attacker before blocks, but cannot use a sorcery there',()=>{
  const a=opening(0,threat);
  for(const instant of [true,false]) {
    const c=instant?quick('Murder'):fixture('Main phase','{W}',1,'Sorcery','Destroy target creature.');
    const b=opening(1,undefined,c);
    // No target on B's first turn. The attacker arrives with haste on A's second turn.
    const haste={...threat,needs:[1],cost:2,text:'haste'};
    const g=simulate([{...a,command:[{...haste,cmd:true}]},b],42,0,true,2);
    assert.equal(g.stats[1].stopped,Number(instant));
    assert.equal(g.stats[0].damage,instant?0:7);
    assert.equal(g.stats[1].responses,Number(instant));
  }
});
test('The pilot holds mana for Snakeskin Veil and its +1/+1 counter outlasts hexproof',()=>{
  const a=opening(0,threat,quick('Snakeskin Veil'),{...oneWhite(),cost:2});
  const b=opening(1,undefined,quick('Murder',2),quick('Swords to Plowshares',3));
  const g=simulate([a,b],42,0,true,3);
  const save=g.frames.find(f=>f.event.includes('protects Test knight'))!;
  assert.equal(save.table[0].power,8);
  assert.equal(g.stats[0].saves,1);
  assert.equal(g.stats[0].damage,15);
  assert.ok(g.frames.some(f=>f.event.includes('casts Swords to Plowshares')));
  assert.ok(!g.frames.at(-1)!.table[0].board.includes('1 × Test knight') || g.frames.at(-1)!.table[0].power===2);
});
test('Negate can counter protection and both responses are spent once',()=>{
  const a=opening(0,threat,quick('Shore Up'));
  const b=opening(1,undefined,quick('Murder',2),quick('Negate'));
  const g=simulate([a,b],42,0,true,3);
  // A second mana is spent on Murder, leaving none to counter on turn two.
  assert.equal(g.stats[0].saves,1);
  const c=opening(1,undefined,quick('Murder',2),quick('Negate'),fixture('Sol Ring','{1}',1,'Artifact'));
  const game=simulate([a,c],42,0,true,2);
  assert.ok(game.frames.some(f=>f.event.includes('counters A’s Shore Up with Negate')));
  assert.equal(game.stats[0].saves,0);
  assert.equal(game.frames.filter(f=>f.response).length,2);
  assert.equal(game.stats[0].deaths,1);
  assert.deepEqual(game.frames.at(-1)!.table[0].graveyard,['Shore Up']);
  assert.deepEqual(game.frames.at(-1)!.table[1].graveyard.sort(),['Murder','Negate']);
});
test('Fog prevents both combat steps, lifelink, and commander damage for only this turn',()=>{
  const a=opening(0,{...threat,text:'lifelink|double strike'});
  const b=opening(1,undefined,quick('Fog'));
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[1].responses,1);
  assert.equal(g.stats[0].damage,14);
  assert.equal(g.frames.at(-1)!.table[0].life,54);
  assert.equal(g.winner,null);
  assert.ok(g.frames.some(f=>f.event.includes('prevents all combat damage')));
});
test('Team protection works on a board wipe while single-target hexproof alone cannot',()=>{
  for(const name of ['Make a Stand','Shore Up']) {
    const a=opening(0,threat,quick(name));
    const b=opening(1,undefined,quick('Wrath of God',2));
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[0].deaths,Number(name==='Shore Up'));
    assert.equal(g.stats[0].responses,Number(name==='Make a Stand'));
  }
});
test('A pilot responds after blocks only if a toughness boost can save the creature',()=>{
  for (const power of [2,6]) {
    const a=opening(0,oneWhite(),quick('Blossoming Defense'));
    const b=opening(1,{...oneWhite(),p:power});
    const game=simulate([a,b],42,0,true,2,false,true);
    assert.equal(game.stats[0].saves,Number(power===2));
    assert.equal(game.stats[0].deaths,Number(power===6));
    assert.equal(game.stats[1].deaths,1);
  }
});
test('Indestructible alone cannot stop exile',()=>{
  const a=opening(0,threat,quick('Adamant Will'));
  const b=opening(1,undefined,quick('Swords to Plowshares',2));
  const game=simulate([a,b],42,0,true,2);
  assert.equal(game.stats[0].responses,0);
  assert.equal(game.frames.at(-1)!.table[0].creatures,0);
});

import { oracle, maniac, altar, crawler, approach, consult } from '../src/playtest/finishes.ts';

function coloredOpening(index:number,land:Piece,commander:Piece|undefined,...spells:Piece[]) {
  const seat=opening(index,commander,...spells);
  seat.library=seat.library.map(c=>c===plainsLand?land:c);
  return seat;
}
const dual={...plainsLand,colors:6};
const fish=fixture(oracle,'{U}{U}',2,'Creature — Merfolk Wizard');
const exileLibrary=fixture(consult,'{B}',1,'Instant');
test('Oracle waits for distinct mana and wins across the table only after Consultation resolves',()=>{
  const a=coloredOpening(0,dual,undefined,fish,exileLibrary);
  const before=simulate([a,blank],42,0,true,2);
  assert.equal(before.stats[0].spells,0);
  for(const n of [2,3,4]) {
    const table=[a,...Array(n-1).fill(blank)];
    const game=simulate(table,42,0,true,3);
    assert.equal(game.winner,0);
    assert.equal(game.finish,'combo');
    assert.equal(game.stats[0].spells,2);
    assert.equal(game.frames.at(-1)!.table[0].left,0);
    assert.ok(game.frames.at(-1)!.table[0].exile.length>80);
    assert.equal(simulate(table,42,0,false,3).reason,game.reason);
  }
});
test('Countering the Oracle or Consultation interrupts the win',()=>{
  const a=coloredOpening(0,dual,undefined,fish,exileLibrary);
  for(const answer of ['Negate','Essence Scatter']) {
    const b=opening(1,undefined,quick(answer));
    const game=simulate([a,b],42,0,true,3);
    assert.equal(game.winner,null);
    assert.equal(game.stats[0].spells,answer==='Negate'?2:1);
    assert.equal(game.frames.at(-1)!.table[0].exile.length,0);
  }
});
test('Laboratory Maniac needs an attempted draw, not just an empty library',()=>{
  const a=coloredOpening(0,dual,undefined,fixture(maniac,'{2}{U}',3,'Creature — Human Wizard'),exileLibrary);
  const before=simulate([a,blank],42,0,true,4);
  assert.equal(before.frames.at(-1)!.table[0].left,0);
  assert.equal(before.winner,null);
  const game=simulate([a,blank],42,0,true,5);
  assert.equal(game.reason,maniac);
  assert.equal(game.finish,'alternate');
  assert.equal(game.winner,0);
});
test('Felidar Sovereign checks on upkeep and can be removed before then',()=>{
  const a=opening(0,undefined,fixture('Felidar Sovereign','{W}',1,'Creature — Cat Beast'));
  assert.equal(simulate([a,blank],42,0,true,1).winner,null);
  assert.equal(simulate([a,blank],42,0,true,2).reason,'Felidar Sovereign');
  a.library=a.library.map(c=>c.name==='Felidar Sovereign'?{...c,p:4}:c);
  const b=opening(1,undefined,quick('Murder'));
  assert.equal(simulate([a,b],42,0,true,2).winner,null);
});
test('Approach gains seven, is drawn seventh and wins only on the second resolution from hand',()=>{
  const a=opening(0,undefined,fixture(approach,'{W}',1,'Sorcery'));
  const before=simulate([a,blank],42,0,true,7);
  assert.equal(before.winner,null);
  assert.equal(before.frames.at(-1)!.table[0].life,47);
  assert.equal(before.frames.at(-1)!.table[0].graveyard.length,0);
  const game=simulate([a,blank],42,0,true,8);
  assert.equal(game.winner,0);
  assert.equal(game.reason,approach);
  assert.equal(game.stats[0].draws,7);
});
const graveZombie=fixture(crawler,'{B}',1,'Creature — Zombie');
const outlet=fixture(altar,'{3}',3,'Artifact');
const buddy=fixture('Walking Corpse','{B}',1,'Creature — Zombie');
test('Gravecrawler loop spends actual mana and requires a payoff and another Zombie',()=>{
  for(const [other,payoff,win] of [[buddy,'Zulaport Cutthroat',true],[buddy,'Walking Corpse',false],[blackBody('Doomed Dissenter'),'Zulaport Cutthroat',false]] as const) {
    const a=coloredOpening(0,swampLand,other,graveZombie,outlet,blackBody(payoff));
    const game=simulate([a,blank,blank],42,0,true,3);
    assert.equal(game.winner,win?0:null);
    assert.equal(game.finish,win?'combo':undefined);
    if(win) {
      assert.ok(game.stats[0].cycles>=30);
      assert.equal(game.stats[0].sacrifices,game.stats[0].cycles);
      assert.equal(game.stats[0].recovered,game.stats[0].cycles-1);
    } else assert.equal(game.stats[0].cycles,0);
  }
});
test('An instant can break the Altar engine before a second sacrifice',()=>{
  const a=coloredOpening(0,swampLand,buddy,graveZombie,outlet,blackBody('Zulaport Cutthroat'));
  const b=opening(1,undefined,fixture('Disenchant','{1}{W}',2,'Instant','Destroy target artifact or enchantment.'));
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.winner,null);
  assert.equal(g.stats[0].cycles,1);
  assert.equal(g.stats[0].recovered,1);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(altar));
  assert.ok(g.frames.some(f=>f.event.includes('breaks the loop')));
});
test('Test of Endurance waits for 50 life at the start of upkeep',()=>{
  const a=opening(0,undefined,fixture('Test of Endurance','{W}',1,'Enchantment'),
    fixture(approach,'{W}',1,'Sorcery'),quick('Revitalize'));
  assert.equal(simulate([a,blank],42,0,true,2).winner,null);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.reason,'Test of Endurance');
  assert.equal(g.frames.at(-1)!.table[0].life,50);
});

const carrier=(text:string,p=2,t=3)=>({...oneWhite(),text,p,t});
test('Infect is still damage for lifelink but never takes life from the player',()=>{
  const game=simulate([opening(0,carrier('infect|lifelink',5)),blank],42,0,true,3);
  assert.equal(game.reason,'10 poison counters');
  assert.equal(game.winner,0);
  const end=game.frames.at(-1)!.table;
  assert.deepEqual(end.map(s=>s.life),[50,40]);
  assert.equal(end[1].poison,10);
  assert.equal(game.stats[0].damage,10);
});
test('Toxic adds a fixed amount on each damage step. Fog stops both steps',()=>{
  const a=opening(0,carrier('toxic 2|double strike',4));
  const game=simulate([a,blank],42,0,true,2);
  assert.equal(game.frames.at(-1)!.table[1].life,32);
  assert.equal(game.stats[0].poisonGiven,4);
  const fog=simulate([a,opening(1,undefined,quick('Fog'))],42,0,true,2);
  assert.equal(fog.stats[0].poisonGiven,0);
});
test('Infect counters apply after simultaneous damage and reduce even indestructible creatures',()=>{
  const a=opening(0,carrier('infect',2,3));
  const b=opening(1,carrier('indestructible|defender',3,4));
  const end=simulate([a,b],42,0,true,2,false,true).frames.at(-1)!.table;
  assert.equal(end[0].creatures,0);
  assert.equal(end[1].power,1);
  assert.deepEqual(end[1].counters,['Test knight · 2 × −1/−1']);
  const lethal=simulate([opening(0,carrier('infect',4)),b],42,0,true,2,false,true);
  assert.deepEqual(lethal.stats.map(s=>s.deaths),[1,1]);
});
test('Atraxa proliferates existing poison for each opponent without seeding new counters',()=>{
  const a=opening(0,fixture(atraxa,'{W}',1,'Legendary Creature — Angel','Flying, vigilance, deathtouch, lifelink'),quick('Prologue to Phyresis',2));
  const game=simulate([a,blank,blank,blank],42,0,true,2);
  assert.equal(game.stats[0].proliferations,2);
  assert.deepEqual(game.frames.find(f=>f.event.includes('proliferates'))!.table.map(t=>t.poison),[0,0,0,0]);
  assert.deepEqual(game.frames.at(-1)!.table.map(t=>t.poison),[0,2,2,2]);
});
const walkerSpell=(name:string)=>fixture(name,'{W}',1,'Legendary Planeswalker');
test('Ajani can activate once immediately and proliferate grows loyalty and creature counters',()=>{
  const a=opening(0,fixture(atraxa,'{W}',1,'Legendary Creature — Angel','Flying, vigilance, deathtouch, lifelink'),{...walkerSpell(ajani),cost:2});
  const game=simulate([a,blank],42,0,true,2);
  const end=game.frames.at(-1)!.table[0];
  assert.equal(game.stats[0].loyaltyUses,1);
  assert.deepEqual(end.walkers,[ajani+' · 6 loyalty']);
  assert.equal(end.power,4);
  assert.equal(simulate([a,blank],42,0,true,3).stats[0].loyaltyUses,2);
});
test('Attacking a planeswalker removes loyalty without damaging its controller',()=>{
  const a=opening(0,carrier('lifelink',3));
  const b=opening(1,undefined,walkerSpell(jace));
  const game=simulate([a,b],42,0,true,2);
  const end=game.frames.at(-1)!.table;
  assert.equal(end[1].life,40);
  assert.equal(end[0].life,43);
  assert.deepEqual(end[1].graveyard,[jace]);
  assert.equal(game.stats[0].damage,0);
  assert.equal(game.stats[1].loyaltyUses,1);
});
test('A noncreature counter stops a planeswalker before it can activate',()=>{
  const a=opening(0,undefined,{...walkerSpell(jace),cost:2});
  const b=opening(1,undefined,quick('Negate'));
  const game=simulate([a,b],42,0,true,2);
  assert.equal(game.stats[0].loyaltyUses,0);
  assert.deepEqual(game.frames.at(-1)!.table[0].walkers,[]);
  assert.deepEqual(game.frames.at(-1)!.table[0].graveyard,[jace]);
});
test('Hardened Scales increases new +1/+1 counters and additional proliferated counters',()=>{
  const a=opening(0,fixture(atraxa,'{W}',1,'Legendary Creature — Angel'),fixture('Hardened Scales','{W}',1),{...walkerSpell(ajani),cost:3});
  const end=simulate([a,blank],42,0,true,3).frames.at(-1)!.table[0];
  assert.deepEqual(end.counters,[atraxa+' · 4 × +1/+1']);
  assert.equal(end.power,6);
});
test('Blighted Agent cannot be blocked and Fynn adds poison even without toxic',()=>{
  const a=opening(0,fixture('Blighted Agent','{W}',1,'Creature — Human Rogue'));
  const b=opening(1,carrier('defender',8,8));
  assert.equal(simulate([a,b],42,0,true,2).stats[0].poisonGiven,2);
  const f=opening(0,fixture('Fynn, the Fangbearer','{W}',1,'Legendary Creature — Human Warrior','Deathtouch'));
  assert.equal(simulate([f,blank],42,0,true,2).stats[0].poisonGiven,2);
});
test('Proliferating opposing -1/-1 counters can kill an indestructible creature',()=>{
  const a=opening(0,carrier('infect',2,5),quick('Steady Progress',3));
  const b=opening(1,carrier('indestructible|defender',0,3));
  const game=simulate([a,b],42,0,true,3);
  assert.equal(game.stats[1].deaths,1);
  assert.equal(game.stats[0].poisonGiven,2);
});

import { pairs, tymna, kraum } from '../src/playtest/staples.ts';
test('Guild mana sources match their pairs and charge life only for colored pain mana',()=>{
  for(const [mask,guild,talisman,land] of pairs) {
    const rock=fixture(guild+' Signet','{2}',2,'Artifact');
    assert.equal(rock.colors,mask);
    assert.equal(rock.proxy,false);
    const pips=[1,2,4,8,16].filter(bit=>bit&mask);
    for(const c of [fixture(land,'',0,'Land'),fixture('Talisman of '+talisman,'{2}',2,'Artifact')]) {
      assert.equal(c.proxy,false);
      const mana=[{colors:c.colors,pain:true,amount:1,spent:false}];
      assert.equal(payment(mana,[],1)?.life,undefined);
      assert.equal(payment(mana,[32],1)?.life,undefined);
      assert.equal(payment(mana,[pips[0]],1)?.life,1);
      assert.equal(payment(mana,[pips[1]],1)?.life,1);
    }
  }
});
test('Signets need input, can chain, and preserve each floating color',()=>{
  const signet={colors:3,signet:3,amount:1,spent:false};
  const land={colors:32,amount:1,spent:false};
  assert.equal(payment([signet],[1],1),undefined);
  assert.equal(payment([land,signet],[1,1],2),undefined);
  assert.deepEqual(payment([land,signet],[2],1)?.floating,[1]);
  assert.deepEqual(payment([{...land,amount:2,lifeCost:2},signet],[2],1)?.floating,[32,1]);
  const chain=payment([land,signet,{...signet,colors:12,signet:12}],[1,4,8],3);
  assert.equal(new Set(chain?.used).size,3);
  assert.deepEqual(chain?.floating,[]);
  assert.equal(signet.spent,false);
});
test('Farseek excludes pure Forests, while Nature’s Lore finds a Forest ready to tap',()=>{
  const forest=fixture('Forest','',0,'Basic Land — Forest');
  const elf=fixture('Elvish Visionary','{G}',1,'Creature — Elf');
  for(const name of ['Farseek',"Nature's Lore"]) {
    const a=coloredOpening(0,forest,undefined,fixture(name,'{1}{G}',2,'Sorcery'));
    const game=simulate([a,blank],42,0,true,2);
    const frame=game.frames.find(f=>f.event.includes('casts '+name))!;
    assert.equal(frame.table[0].lands,name==='Farseek'?2:3);
  }
  const a=coloredOpening(0,forest,undefined,fixture("Nature's Lore",'{1}{G}',2,'Sorcery'),elf,elf);
  const b=simulate([a,blank],42,0,true,2);
  assert.ok(b.frames.some(f=>f.event.includes("Nature's Lore · Forest")));
  assert.equal(b.stats[0].spells,3);
});
test('Tymna draws once per damaged player even with double strike',()=>{
  const a=opening(0,fixture(tymna,'{W}',1,'Legendary Creature — Human Cleric','Lifelink, double strike'));
  const game=simulate([a,blank],42,0,true,2);
  assert.equal(game.frames.filter(f=>f.event.includes('draw with Tymna')).length,1);
  assert.equal(game.stats[0].draws,2);
});
test('Kraum sees the second opposing spell and ignores the third',()=>{
  const a=opening(0,fixture(kraum,'{W}',1,'Legendary Creature — Zombie Horror','Flying, haste'));
  const b=opening(1,undefined,...Array(3).fill(fixture('Lotus Petal','{0}',0,'Artifact')));
  const game=simulate([a,b],42,0,true,1);
  assert.equal(game.stats[1].spells,3);
  assert.equal(game.frames.filter(f=>f.event.includes('draws with Kraum')).length,1);
});
test('Swan Song cannot stop an artifact, and rewards the controller of a countered enchantment',()=>{
  for(const spell of [item('Bonesplitter',2),fixture('Glorious Anthem','{1}{W}',2)]) {
    const game=simulate([opening(0,undefined,spell),opening(1,undefined,quick('Swan Song'))],42,0,true,2);
    assert.equal(game.stats[0].tokens,spell.enchantment?1:0);
    assert.equal(game.stats[1].responses,spell.enchantment?1:0);
  }
});
test('Only a resolving Offer gives Treasures, and Mana Drain pays out on the next main phase',()=>{
  const offer=quick("An Offer You Can't Refuse");
  const anthem=fixture('Glorious Anthem','{1}{W}',2);
  const a=opening(0,undefined,anthem);
  const game=simulate([a,opening(1,undefined,offer)],42,0,true,2);
  assert.equal(game.stats[0].tokens,2);
  const stopped=simulate([opening(0,undefined,anthem,fixture('Counterspell','{0}',0,'Instant')),opening(1,undefined,offer)],42,0,true,2);
  assert.equal(stopped.stats[0].tokens,0);
  assert.ok(stopped.frames.some(f=>f.event.includes('with Counterspell')));
  const drain=simulate([a,opening(1,undefined,quick('Mana Drain'))],42,0,true,2);
  assert.ok(drain.frames.some(f=>f.event.includes('gets 2 colorless mana')));
});
test('Generous Gift replaces the removed creature with a 3/3 Elephant',()=>{
  const game=simulate([opening(0,{...oneWhite(),p:8}),opening(1,undefined,quick('Generous Gift'))],42,0,true,1);
  assert.ok(game.frames.some(f=>f.table[0].board.includes('1 × Elephant') && f.table[0].power===3));
});
test('An exact draw-on-entry creature works while an extra unsupported clause remains a gap',()=>{
  const creature=(text:string)=>fixture('Researcher','{W}',1,'Creature — Human','Flying\nWhen this creature enters, draw a card.'+text);
  assert.equal(creature('').proxy,false);
  assert.equal(unhandled(creature(' Then discard a card.')),true);
  assert.equal(simulate([opening(0,creature('')),blank],42,0,true,1).stats[0].draws,1);
});
test('Blasphemous Act costs less with creatures in play and deals 13 rather than destroying everything',()=>{
  const act=fixture('Blasphemous Act','{8}{R}',9,'Sorcery');
  const mountain=fixture('Mountain','',0,'Basic Land — Mountain');
  const a=coloredOpening(0,mountain,undefined,act);
  const b=opening(1,{...oneWhite(),p:7,t:14,text:'defender'});
  const game=simulate([a,b],42,0,true,8);
  const frame=game.frames.find(f=>f.event.includes('casts Blasphemous Act'))!;
  assert.equal(frame.round,8);
  assert.equal(frame.table[1].creatures,1);
});
test('A tapped Path of Ancestry scries for a shared commander type, not an unrelated creature',()=>{
  const path=fixture('Path of Ancestry','',0,'Land');
  for(const type of ['Knight','Zombie']) {
    const a=coloredOpening(0,path,{...oneWhite(),cost:10},fixture('Test body','{W}',1,'Creature — '+type));
    const game=simulate([a,blank],42,0,true,2);
    assert.equal(game.frames.find(f=>f.event.includes('casts Test body'))?.round,2);
    assert.equal(game.frames.some(f=>f.event.includes('scries with Path')),type==='Knight');
  }
});

const sentinel={...fixture('Esper Sentinel','{W}',1,'Artifact Creature — Human Soldier'),p:1,t:1};
const remora=fixture('Mystic Remora','{U}',1);
const petal=fixture('Lotus Petal','{0}',0,'Artifact');
test('Sentinel counts the first noncreature separately for each rival, using current power',()=>{
  const a=opening(0,{...sentinel,p:3});
  const rivals=[1,2].map(i=>opening(i,undefined,oneWhite(),petal,petal));
  const g=simulate([a,...rivals],42,0,true,1);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('draws with Esper Sentinel')).map(f=>f.event),[
    'A draws with Esper Sentinel because B did not pay 3.',
    'A draws with Esper Sentinel because C did not pay 3.'
  ]);
  assert.equal(g.stats[1].spells,3);
  assert.equal(simulate([a,opening(1,oneWhite())],42,0,true,1).stats[0].draws,0);
});
test('Sentinel resets on every turn even after a player casts multiple spells',()=>{
  const a=opening(0,undefined,petal,sentinel);
  const b=opening(1,undefined,petal,fixture('Glorious Anthem','{2}{W}',3));
  const g=simulate([a,b],42,0,true,2);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('draws with Esper Sentinel')).map(f=>f.round),[1,2]);
});
test('Remora sees every noncreature, charges cumulative upkeep and goes to the graveyard',()=>{
  const a=coloredOpening(0,dual,undefined,remora);
  const g=simulate([a,opening(1,oneWhite(),petal,petal)],42,0,true,4);
  assert.equal(g.frames.filter(f=>f.event.includes('draws with Mystic Remora')).length,2);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('for Mystic Remora upkeep')).map(f=>f.round),[2,3]);
  const lost=g.frames.find(f=>f.event.includes('sacrifices Mystic Remora'))!;
  assert.equal(lost.round,4);
  assert.ok(lost.table[0].graveyard.includes('Mystic Remora'));
  assert.equal(lost.table[0].board.includes('Mystic Remora'),false);
});
test('Arcane Denial waits for the next player upkeep and rewards both players',()=>{
  const a=opening(0,undefined,fixture('Glorious Anthem','{1}{W}',2));
  const b=opening(1,undefined,quick('Arcane Denial'));
  const g=simulate([a,b,blank],42,0,true,2);
  const stopped=g.frames.find(f=>f.event.includes('with Arcane Denial'))!;
  const later=g.frames.find(f=>f.event.includes('resolves Arcane Denial draws'))!;
  assert.equal(later.active,1);
  assert.deepEqual([0,1].map(i=>later.table[i].hand-stopped.table[i].hand),[2,1]);
});
test('Deadly Rollick requires a commander in play to exile for free and gives no life',()=>{
  for(const cmd of [undefined,oneWhite()]) {
    const a=opening(0,undefined,{...oneWhite(),p:8});
    const b=opening(1,cmd,fixture('Deadly Rollick','{3}{B}',4,'Instant'));
    const g=simulate([a,b],42,0,true,1);
    assert.equal(g.frames.some(f=>f.table[0].exile.includes('Test knight')),!!cmd);
    assert.equal(g.frames.at(-1)!.table[0].life,40);
  }
});
test('Toxic Deluge pays life before countermagic and bypasses indestructible when it resolves',()=>{
  for(const counter of [false,true]) {
    const a=coloredOpening(0,dual,undefined,fixture('Toxic Deluge','{2}{B}',3,'Sorcery'));
    const body={...oneWhite(),p:6,t:3,text:'indestructible|defender'};
    const b=opening(1,body,...(counter?[quick('Counterspell')]:[]));
    const g=simulate([a,b],42,0,true,3);
    assert.equal(g.frames.find(f=>f.event.includes('pays 3 life for Toxic Deluge'))!.table[0].life,37);
    assert.equal(g.stats[1].deaths,counter?0:1);
  }
});
test('A rival can spend spare mana to deny a Sentinel draw on a counterspell',()=>{
  const a=opening(0,sentinel,fixture('Glorious Anthem','{3}{W}',4));
  const b=opening(1,undefined,quick('Counterspell'));
  const g=simulate([a,b],42,0,true,4);
  assert.ok(g.frames.some(f=>f.event.includes('pays 1 mana to prevent a draw from Esper Sentinel')));
  assert.equal(g.frames.some(f=>f.event.includes('draws with Esper Sentinel')),false);
});
test('Casting a creature first does not use up the Sentinel trigger',()=>{
  const a=opening(0,sentinel);
  const b=opening(1,oneWhite(),fixture('Glorious Anthem','{0}',0));
  const g=simulate([a,b],42,0,true,1);
  const first=g.frames.findIndex(f=>f.event.includes('B casts Test knight'));
  assert.ok(first>=0);
  assert.ok(g.frames.findIndex(f=>f.event.includes('draws with Esper Sentinel'))>first);
});

const rift=fixture('Cyclonic Rift','{1}{U}',2,'Instant');
const blast=fixture('Vandalblast','{R}',1,'Sorcery');
const warp=fixture('Chaos Warp','{2}{R}',3,'Instant');
const redLand=fixture('Mountain','',0,'Basic Land — Mountain');
// Seat A draws at position 7 on turn two in a duel and turn one in multiplayer.
function drawAt(a:Seat,position:number,spell:Piece) {
  const order=shuffle(Array.from({length:99},(_,i)=>i),random(42+104729));
  a.library[order[position]]=spell;
  return a;
}
test('Overloaded Rift returns attachments together, ignores hexproof and leaves lands and the caster intact',()=>{
  const own={...oneWhite(),needs:[2],p:0,t:99,text:'defender'};
  const a=drawAt(coloredOpening(0,dual,own),13,rift);
  const b=opening(1,undefined,{...oneWhite(),p:0,text:'hexproof'},aura('Holy Strength'),item('Bonesplitter',1));
  const c=opening(2,undefined,fixture('Raise the Alarm','{1}{W}',2,'Instant'),fixture('Glorious Anthem','{1}{W}',2));
  const g=simulate([a,b,c],42,0,true,7);
  const i=g.frames.findIndex(f=>f.event.includes('casts Cyclonic Rift with overload'));
  assert.ok(i>0);
  const before=g.frames[i-1].table, after=g.frames[i].table;
  assert.equal(before[1].auras.length,1);
  assert.equal(before[1].equipment.length,1);
  assert.equal(after[1].hand-before[1].hand,3);
  assert.equal(after[2].hand-before[2].hand,1);
  assert.deepEqual(after[1].graveyard,[]);
  assert.deepEqual(after.map(s=>s.creatures),[1,0,0]);
  assert.deepEqual(after.map(s=>s.lands),before.map(s=>s.lands));
  assert.equal(g.stats[2].deaths,0);
});
test('A normal Rift targets only one threat and cannot bypass hexproof',()=>{
  for(const text of ['defender','defender|hexproof']) {
    const a=coloredOpening(0,dual,undefined,rift);
    const b=opening(1,undefined,{...oneWhite(),text,p:8},oneWhite());
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.frames.some(f=>f.event.includes('casts Cyclonic Rift on B')),text==='defender');
  }
});
test('Countering overloaded Rift prevents all returns',()=>{
  const a=drawAt(coloredOpening(0,dual,undefined),12,rift);
  const b=opening(1,undefined,{...oneWhite(),text:'defender'},item('Bonesplitter',1),quick('Counterspell'));
  const g=simulate([a,b],42,0,true,7);
  const frame=g.frames.find(f=>f.event.includes('counters A’s Cyclonic Rift'))!;
  assert.equal(frame.table[1].creatures,1);
  assert.equal(frame.table[1].equipment.length,1);
  assert.ok(frame.table[0].graveyard.includes('Cyclonic Rift'));
});
test('Vandalblast overload removes rival mana rocks and artifact creatures but leaves indestructible gear',()=>{
  const ring=fixture('Sol Ring','{1}',1,'Artifact');
  const a=drawAt(coloredOpening(0,redLand,undefined,ring),11,blast);
  const b=opening(1,undefined,ring,{...sentinel,text:'hexproof|defender'});
  const c=opening(2,undefined,item('Darksteel Plate',3),{...sentinel,text:'defender'});
  const g=simulate([a,b,c],42,0,true,5);
  const f=g.frames.find(f=>f.event.includes('casts Vandalblast with overload'))!;
  assert.ok(f.table[1].graveyard.includes('Sol Ring'));
  assert.ok(f.table[1].graveyard.includes('Esper Sentinel'));
  assert.equal(f.table[2].equipment.length,1);
  assert.equal(f.table[2].creatures,1);
  assert.equal(f.table[0].graveyard.includes('Sol Ring'),false);
});
test('Chaos Warp puts a revealed land directly onto the battlefield and sends commanders to command',()=>{
  const a=coloredOpening(0,redLand,undefined,warp);
  const b=opening(1,{...oneWhite(),p:5,text:'defender|indestructible'});
  const g=simulate([a,b],42,0,true,3);
  const frame=g.frames.find(f=>f.event.includes('casts Chaos Warp'))!;
  assert.equal(frame.table[1].lands,3);
  assert.equal(frame.table[1].creatures,0);
  assert.deepEqual(frame.table[1].graveyard,[]);
  assert.equal(g.frames.filter(f=>f.event.includes('B casts Test knight')).length,2);
});
test('Chaos Warp leaves a revealed instant on top and puts a revealed creature into play without casting it',()=>{
  for(const top of [quick('Counterspell'),fixture('Elvish Visionary','{G}',1,'Creature — Elf')]) {
    const a=coloredOpening(0,redLand,undefined,warp);
    const b=opening(1,{...oneWhite(),p:5,text:'defender'});
    const order=shuffle(Array.from({length:99},(_,i)=>i),random(42+2*104729));
    // Preserve the opening and two draws, then force the type of the shuffled reveal.
    for(const i of order.slice(9)) b.library[i]=top;
    const g=simulate([a,b],42,0,true,3);
    const i=g.frames.findIndex(f=>f.event.includes('reveals '+top.name));
    assert.ok(i>=0);
    const after=g.frames.find(f=>f.event.includes('casts Chaos Warp'))!.table[1];
    assert.equal(after.creatures,top.instant?0:1);
    assert.equal(g.frames[i].table[1].left-after.left,top.instant?0:2);
    assert.equal(g.frames.slice(0,i+2).some(f=>f.event.includes('B casts '+top.name)),false);
  }
});
test('Below overload mana, Vandalblast destroys only one opposing artifact',()=>{
  const ring=fixture('Sol Ring','{1}',1,'Artifact');
  const a=coloredOpening(0,redLand,undefined,blast);
  const b=opening(1,undefined,ring,item('Bonesplitter',1));
  const g=simulate([a,b],42,0,true,2);
  const f=g.frames.find(f=>f.event.includes('casts Vandalblast on B'))!;
  assert.equal(f.table[1].graveyard.length,1);
  assert.equal(f.table[0].lands,2);
});
test('Artifact lands survive Rift, while Vandalblast destroys only the destructible ones',()=>{
  const den=fixture('Ancient Den','',0,'Artifact Land','{T}: Add {W}.');
  const citadel=fixture('Darksteel Citadel','',0,'Artifact Land','Indestructible\n{T}: Add {C}.');
  assert.ok(!den.proxy && !citadel.proxy);
  const b=coloredOpening(1,den,undefined);
  const c=coloredOpening(2,citadel,undefined);
  const a=drawAt(coloredOpening(0,redLand,undefined),11,blast);
  const f=simulate([a,b,c],42,0,true,5).frames.find(f=>f.event.includes('Vandalblast with overload'))!;
  assert.deepEqual(f.table.map(t=>t.lands),[5,0,4]);
  assert.equal(f.table[1].graveyard.length,4);
  const g=simulate([coloredOpening(0,dual,undefined,rift),b,c],42,0,true,7);
  assert.equal(g.frames.some(f=>f.event.includes('casts Cyclonic Rift')),false);
});

const oneRing=fixture('The One Ring','{4}',4,'Legendary Artifact');
const earlyRing={...oneRing,cost:1};
test('The One Ring is distinct from Sol Ring and unsupported artifacts stay visible',()=>{
  assert.equal(oneRing.kind,'oneRing');
  assert.equal(oneRing.proxy,false);
  assert.equal(fixture('Sol Ring','{1}',1,'Artifact').kind,'ring');
  assert.ok(fixture('Unknown Ring','{4}',4,'Legendary Artifact','Indestructible\nSings a song.').proxy);
  assert.ok(piece({...cards[0],name:oneRing.name,type:'Legendary Artifact',mana:'{4}',layout:'transform'}).proxy);
});
test('The One Ring spends four mana, taps once per turn and can kill before the draw step',()=>{
  const seats=[opening(0,undefined,oneRing),blank];
  const g=simulate(seats,42,0,true,15,false,true);
  const taps=g.frames.filter(f=>f.event.includes('taps The One Ring'));
  assert.deepEqual(taps.map(f=>f.round),[4,5,6,7,8,9,10,11,12]);
  assert.ok(taps[1].table[0].board.includes('The One Ring · 2 burden · tapped'));
  assert.equal(taps[1].table[0].life,39);
  assert.equal(g.stats[0].spells,1);
  assert.equal(g.stats[0].draws,11+45);
  assert.equal(g.reason,'The One Ring');
  assert.equal(g.winner,1);
  assert.deepEqual({...g,frames:[],film:[]},simulate(seats,42,0,false,15,false,true));
});
test('The One Ring prevents three opponents’ damage but allows attacks and attack triggers',()=>{
  const attacker={...oneWhite(),p:21,text:'haste|lifelink'};
  const seats=[opening(0,undefined,earlyRing),opening(1,attacker),
    opening(2,{...attacker,text:'haste|infect'}),opening(3,{...attacker,name:'Krenko, Tin Street Kingpin'})];
  const g=simulate(seats,42,0,true,1,false,true);
  const attacks=g.frames.filter(f=>f.event.includes('attacks A'));
  assert.equal(attacks.length,3);
  assert.ok(attacks.every(f=>f.event.includes('0 damage') && f.table[0].board.includes('Protection from everything')));
  assert.equal(g.stats[3].tokens,22);
  assert.equal(attacks[2].table[0].poison,0);
  assert.equal(attacks[2].table[1].life,40);
  assert.equal(g.winner,null);
  assert.deepEqual({...g,frames:[],film:[]},simulate(seats,42,0,false,1,false,true));
  const next=simulate(seats.slice(0,2),42,0,true,2,false,true);
  assert.equal(next.reason,'21 commander damage');
  assert.equal(next.frames.at(-1)!.table[0].life,18);
});
test('Burn chooses another legal opponent or waits until protection expires',()=>{
  const a=opening(0,undefined,earlyRing);
  const b=opening(1,undefined,quick('Lightning Bolt'));
  const g=simulate([a,b,blank],42,0,true,1);
  assert.equal(g.frames.at(-1)!.table[2].life,37);
  const duel=simulate([a,b],42,0,true,2);
  assert.equal(duel.frames.find(f=>f.event.includes('casts Lightning Bolt'))?.round,2);
});
test('Protection stops Guttersnipe but allows poison, untargeted life loss and burden proliferation',()=>{
  const a=opening(0,undefined,{...oneRing,cost:2});
  const b=opening(1,{...oneWhite(),name:'Guttersnipe',p:0},quick('Prologue to Phyresis'),quick('Contentious Plan'));
  const c=opening(2,undefined,{...oneWhite(),name:'Ayara, First of Locthwain',cost:2,black:true,p:0});
  const g=simulate([a,b,c],42,0,true,3);
  const before=g.frames.find(f=>f.event.includes('loses protection'))!.table[0];
  assert.equal(before.life,39);
  assert.equal(before.poison,2);
  assert.ok(before.board.includes('The One Ring · 2 burden · untapped'));
  assert.equal(g.frames.find(f=>f.event.includes('loses 2 life to The One Ring'))?.table[0].life,37);
});
test('A countered Ring gives no protection or draws',()=>{
  const g=simulate([opening(0,undefined,oneRing),opening(1,undefined,quick('Negate'))],42,0,true,4);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(oneRing.name));
  assert.equal(g.stats[0].draws,3);
  assert.equal(g.frames.at(-1)!.table[0].board.length,0);
});
test('Rift returns the indestructible Ring without ending protection and recasting resets burden',()=>{
  const a=drawAt(opening(0,undefined,item('Bonesplitter',1)),12,oneRing);
  const b=coloredOpening(1,dual,undefined,{...rift,cost:2,needs:[2]});
  const g=simulate([a,b],42,0,true,8);
  const after=g.frames.find(f=>f.event.includes('casts Cyclonic Rift with overload'))!;
  assert.deepEqual(after.table[0].board,['Protection from everything']);
  assert.ok(g.frames.some(f=>f.round===8 && f.event.includes('taps The One Ring · 1 burden')));
});
test('Chaos Warp can put The One Ring into play without cast protection',()=>{
  const a=coloredOpening(0,redLand,undefined,warp);
  const b=opening(1,{...oneWhite(),p:5,text:'defender'});
  const order=shuffle(Array.from({length:99},(_,i)=>i),random(42+2*104729));
  for(const i of order.slice(9)) b.library[i]=oneRing;
  const g=simulate([a,b],42,0,true,3);
  const after=g.frames.find(f=>f.event.includes('casts Chaos Warp'))!.table[1];
  assert.deepEqual(after.board,['The One Ring · 0 burden · untapped']);
  assert.ok(g.frames.some(f=>f.event.includes('B taps The One Ring · 1 burden')));
  assert.ok(!g.frames.some(f=>f.event.includes('B casts The One Ring')));
});
test('Vandalblast cannot destroy The One Ring or remove its burden counters',()=>{
  const a=opening(0,undefined,earlyRing,item('Bonesplitter',1));
  const b=coloredOpening(1,redLand,undefined,blast);
  const g=simulate([a,b],42,0,true,3);
  const final=g.frames.at(-1)!.table[0];
  assert.ok(final.graveyard.includes('Bonesplitter'));
  assert.deepEqual(final.board,['The One Ring · 3 burden · tapped']);
});
test('Protection prevents City of Brass damage while Mana Confluence still costs life',()=>{
  for(const name of ['City of Brass','Mana Confluence']) {
    const land=fixture(name,'',0,'Land');
    const a=drawAt(coloredOpening(0,land,undefined,oneWhite(),oneWhite(),oneWhite()),7,earlyRing);
    const g=simulate([a,blank],42,0,true,2);
    const end=g.frames.at(-1)!.table[0];
    assert.equal(end.life,name==='City of Brass'?38:37);
    assert.equal(end.creatures,2);
  }
});

const brainstormText='Draw three cards, then put two cards from your hand on top of your library in any order.';
const lootText='Draw two cards, then discard two cards.\nFlashback {2}{R}';
const franticText='Draw two cards, then discard two cards. Untap up to three lands.';
const brainstorm=fixture('Brainstorm','{U}',1,'Instant',brainstormText);
const looting=fixture('Faithless Looting','{R}',1,'Sorcery',lootText+' (You may cast this card from your graveyard for its flashback cost. Then exile it.)');
const frantic=fixture('Frantic Search','{2}{U}',3,'Instant',franticText);

test('Card selection requires complete text, matching timing and supported layout',()=>{
  assert.deepEqual([brainstorm.kind,looting.kind,frantic.kind],['brainstorm','looting','frantic']);
  assert.ok(fixture('Brainstorm','{U}',1,'Instant',brainstormText+' Howl at the moon.').proxy);
  assert.ok(unhandled(fixture('Faithless Looting','{R}',1,'Sorcery',lootText.replace('{2}','{1}'))));
  assert.ok(unhandled(fixture('Frantic Search','{2}{U}',3,'Sorcery',franticText)));
  assert.ok(piece({...cards[0],layout:'split',name:'Brainstorm',mana:'{U}',type:'Instant',text:brainstormText}).proxy);
});
test('Brainstorm orders less useful cards below better redraws, with stable hand order for ties',()=>{
  const second={...giant,name:'Second giant'};
  const p={...graveFixture(),life:40,lands:1,hand:[giant,second,one,plainsLand],library:[raise]};
  selectCards(p,true);
  assert.deepEqual(p.hand,[one,plainsLand]);
  assert.deepEqual(p.library,[second,giant,raise]);
  assert.deepEqual(p.graveyard,[]);
  const q={...graveFixture(),life:40,lands:1,hand:[one,giant,plainsLand],library:[raise]};
  selectCards(q,true);
  assert.deepEqual(q.library,[one,giant,raise]);
});
test('Brainstorm draws three, hides the two returned cards and leaves them available to a later search',()=>{
  const a=coloredOpening(0,dual,undefined,brainstorm,giant,{...giant,name:'Hidden Giant',cost:8});
  const g=simulate([a,blank],42,0,true,1);
  const frame=g.frames.find(f=>f.event.includes('casts Brainstorm'))!;
  assert.equal(g.stats[0].draws,3);
  assert.equal(frame.table[0].left,91);
  assert.equal(frame.table[0].hand,6);
  assert.deepEqual(frame.table[0].graveyard,['Brainstorm']);
  assert.ok(!JSON.stringify(g.frames).includes('Hidden Giant'));
  const p={...graveFixture(),life:40,lands:6,library:[one,plainsLand,raise],hand:[giant,{...giant,name:'Smaller giant',cost:5}]};
  selectCards(p,true);
  assert.deepEqual(searchLibrary(p,fixture('Worldly Tutor','{G}',1,'Instant'),6),['Giant']);
  assert.equal(p.library[0],giant);
  assert.equal(p.library.length,5);
  assert.equal(new Set(p.library).size,5);
});
test('Looting discards into the graveyard, pays for flashback once and exiles on resolution',()=>{
  const a=coloredOpening(0,redLand,undefined,looting);
  const g=simulate([a,blank],42,0,true,5);
  const first=g.frames.find(f=>f.event.includes('casts Faithless Looting ·'))!;
  assert.deepEqual(first.table[0].graveyard,['Unused','Unused',looting.name]);
  assert.equal(first.table[0].hand,5);
  const casts=g.frames.filter(f=>f.event.includes('casts Faithless Looting'));
  assert.deepEqual(casts.map(f=>f.round),[1,3]);
  assert.equal(g.stats[0].spells,2);
  assert.equal(g.stats[0].draws,8);
  const last=g.frames.at(-1)!.table[0];
  assert.deepEqual(last.exile,[looting.name]);
  assert.equal(last.graveyard.length,4);
  assert.deepEqual({...g,frames:[],film:[]},simulate([a,blank],42,0,false,5));
});
test('Looting saves Reanimate and puts its expensive target in the graveyard',()=>{
  const a=coloredOpening(0,{...redLand,colors:12},undefined,looting,giant,raise);
  const g=simulate([a,blank],42,0,true,2);
  assert.ok(g.frames.find(f=>f.event.includes('casts Faithless Looting'))!.table[0].graveyard.includes('Giant'));
  const end=g.frames.at(-1)!.table[0];
  assert.ok(end.board.includes('1 × Giant'));
  assert.equal(end.life,34);
  assert.ok(!end.graveyard.includes('Giant'));
});
test('A countered flashback is exiled without drawing or discarding again and triggers Tormod once',()=>{
  const a=coloredOpening(0,redLand,undefined,looting,{...oneWhite(),name:'Tormod, the Desecrator',needs:[8],cost:2});
  const b=opening(1,undefined,quick('Negate'));
  const g=simulate([a,b],42,0,true,4);
  const stopped=g.frames.find(f=>f.event.includes('counters A’s Faithless Looting'))!;
  assert.deepEqual(stopped.table[0].exile,[looting.name]);
  assert.equal(stopped.table[0].graveyard.length,2);
  assert.equal(g.stats[0].draws,5);
  assert.equal(g.stats[0].tokens,1);
});
test('Frantic Search untaps paid lands for a second spell, never Sol Ring',()=>{
  const follow={...oneWhite(),name:'Follow-up',needs:[2],cost:3};
  const a=coloredOpening(0,dual,undefined,frantic,follow);
  const g=simulate([a,blank],42,0,true,3);
  const f=g.frames.find(x=>x.event.includes('casts Frantic Search'))!;
  assert.match(f.event,/untaps 3 lands/);
  assert.ok(g.frames.some(x=>x.round===3 && x.event.includes('casts Follow-up')));
  const b=coloredOpening(0,dual,undefined,fixture('Sol Ring','{1}',1,'Artifact'),frantic,follow);
  const fast=simulate([b,blank],42,0,true,2);
  assert.match(fast.frames.find(x=>x.event.includes('casts Frantic Search'))!.event,/untaps 1 land\./);
  assert.equal(fast.frames.at(-1)!.table[0].creatures,0);
});
test('Countered Frantic Search does not untap, draw or discard',()=>{
  const a=coloredOpening(0,dual,undefined,frantic,{...oneWhite(),cost:3,needs:[2]});
  const g=simulate([a,opening(1,undefined,quick('Negate'))],42,0,true,3);
  assert.equal(g.stats[0].draws,2);
  const end=g.frames.at(-1)!.table[0];
  assert.deepEqual(end.graveyard,[frantic.name]);
  assert.equal(end.creatures,0);
});
test('Brainstorm avoids a short library unless Laboratory Maniac replaces the failed draw',()=>{
  for(const replacement of [false,true]) {
    const a=opening(0,replacement?{...oneWhite(),name:maniac,needs:[2]}:undefined);
    const order=shuffle(Array.from({length:9},(_,i)=>i),random(42+104729));
    a.library=Array(9).fill(dual);
    for(const i of order.slice(0,3)) a.library[i]={...giant,cost:20};
    a.library[order[7]]=brainstorm;
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.winner,replacement?0:null);
    assert.equal(g.stats[0].draws,replacement?2:1);
    if(replacement) assert.equal(g.reason,maniac);
    else assert.equal(g.stats[0].spells,0);
  }
});
test('A discarded Looting needs red for flashback even with three other mana available',()=>{
  const a=coloredOpening(0,dual,undefined,frantic,looting);
  const g=simulate([a,blank],42,0,true,4);
  assert.ok(g.frames.find(f=>f.event.includes('casts Frantic Search'))!.table[0].graveyard.includes(looting.name));
  assert.equal(g.stats[0].spells,1);
  assert.deepEqual(g.frames.at(-1)!.table[0].exile,[]);
});
test('Looting can be countered from hand, then cast again from the graveyard',()=>{
  const a=drawAt(coloredOpening(0,redLand,undefined),7,looting);
  const b=opening(1,undefined,quick('Negate'));
  const g=simulate([a,b],42,0,true,3);
  const counter=g.frames.find(f=>f.event.includes('counters A’s Faithless Looting'))!;
  assert.deepEqual(counter.table[0].graveyard,[looting.name]);
  assert.deepEqual(g.frames.at(-1)!.table[0].exile,[looting.name]);
  assert.equal(g.stats[0].draws,4);
});
test('Four-player selection is identical with and without replay and keeps the original decks intact',()=>{
  const seats=[coloredOpening(0,dual,undefined,brainstorm),coloredOpening(1,redLand,undefined,looting),
    coloredOpening(2,dual,undefined,frantic),blank];
  const before=structuredClone(seats);
  const game=simulate(seats,42,0,true,5);
  for(const c of [brainstorm,looting,frantic]) assert.ok(game.frames.some(f=>f.event.includes('casts '+c.name)));
  assert.deepEqual({...game,frames:[],film:[]},simulate(seats,42,0,false,5));
  assert.deepEqual(game,simulate(seats,42,0,true,5));
  assert.deepEqual(seats,before);
});

const lantern=fixture('Chromatic Lantern','{3}',3,'Artifact');
const landscape=fixture('Myriad Landscape','',0,'Land');
const passage=fixture("Rogue's Passage",'',0,'Land');
const legendLand=(name:string)=>fixture(name,'',0,'Legendary Land');
const urborg=legendLand('Urborg, Tomb of Yawgmoth');
const yavimaya=legendLand('Yavimaya, Cradle of Growth');
const boseiju=legendLand('Boseiju, Who Endures');
const otawara=legendLand('Otawara, Soaring City');
const uprising=fixture("Garruk's Uprising",'{2}{G}',3);
const feed=fixture('Feed the Swarm','{1}{B}',2,'Sorcery');
const swat=fixture('Deflecting Swat','{2}{R}',3,'Instant');
const forestLand=fixture('Forest','',0,'Basic Land — Forest');
const blocker={...oneWhite(),name:'Wall',text:'defender',p:0,t:10};
const testBody=(name:string,cost:number,needs:number[],p=1)=>({...oneWhite(),name,cost,needs,p,t:4});
function position(seat:Seat,index:number,at:number,c:Piece) {
  const order=shuffle(Array.from({length:99},(_,i)=>i),random(42+(index+1)*104729));
  seat.library[order[at]]=c;
  return seat;
}
test('All ten additions recognize their supported types and leave unrelated cards as gaps',()=>{
  for(const c of [lantern,landscape,passage,urborg,yavimaya,boseiju,otawara,uprising,feed,swat]) assert.equal(c.proxy,false,c.name);
  assert.ok(fixture('Deflecting Swat','{2}{R}',3,'Sorcery').proxy);
  assert.ok(fixture('Feed the Swarm','{1}{B}',2,'Instant').proxy);
  assert.ok(unhandled(fixture('Other Landscape','',0,'Land','{T}: Add {C}. Draw a card.')));
  assert.ok(piece({...cards[0],name:otawara.name,type:'Legendary Land',layout:'modal_dfc'}).proxy);
});
test('Urborg and Yavimaya grant types and mana across the table without replacing printed colors',()=>{
  const a=opening(0,undefined,testBody('Three colors',3,[1,4,16]));
  const b=position(opening(1,undefined),1,3,urborg);
  const c=position(opening(2,undefined),2,3,yavimaya);
  const g=simulate([a,b,c,blank],42,0,true,3);
  assert.ok(g.frames.some(f=>f.event.includes('A casts Three colors')));
  assert.equal(simulate([a,b,blank,blank],42,0,true,3).stats[0].spells,0);
  assert.equal(plainsLand.colors,1);
  assert.equal(urborg.typed|yavimaya.typed,0);
});
test('A granted Swamp enables check lands only when another land is already present',()=>{
  const check=fixture('Drowned Catacomb','',0,'Land','',6);
  const a=coloredOpening(0,check,undefined,testBody('Two mana',2,[2,4]),testBody('Blue',1,[2]));
  const b=position(opening(1,undefined),1,3,urborg);
  const g=simulate([a,b],42,1,true,2);
  assert.ok(!g.frames.some(f=>f.round===1 && f.event.includes('A casts')));
  assert.ok(g.frames.some(f=>f.round===2 && f.event.includes('A casts Two mana')));
});
test('Lantern fixes only its controller’s lands, taps for mana and does not grant basic types',()=>{
  const hard=testBody('Color puzzle',5,[1,2,4,8,16]);
  const a=opening(0,undefined,lantern,hard);
  const b=opening(1,undefined,hard);
  const g=simulate([a,b],42,0,true,5);
  assert.equal(g.frames.find(f=>f.event.includes('A casts Color puzzle'))?.round,4);
  assert.equal(g.stats[1].spells,0);
  const check=fixture('Drowned Catacomb','',0,'Land','',6);
  const only=coloredOpening(0,check,undefined,lantern,hard);
  assert.equal(simulate([only,blank],42,0,true,4).stats[0].spells,1);
});
test('Mana grants offer alternative taps without doubling output or charging for a free color',()=>{
  const tomb={colors:32,amount:2,lifeCost:2,spent:false,alternative:{colors:31,amount:1,spent:false}};
  assert.equal(payment([tomb],[4],2),undefined);
  assert.deepEqual(payment([tomb],[4],1)?.alternatives,[0]);
  assert.equal(payment([tomb],[],2)?.life,2);
  const pain={colors:39,amount:1,spent:false,pain:true,freeColors:36};
  assert.equal(payment([pain],[4],1)?.life,undefined);
  assert.equal(payment([pain],[2],1)?.life,1);
});
test('Myriad Landscape pays with two other sources, sacrifices and finds a matching tapped pair',()=>{
  const a=position(opening(0,undefined,testBody('Next turn',4,[])),0,3,landscape);
  for(let i=9;i<99;i++) drawAt(a,i,i===9?forestLand:redLand);
  const g=simulate([a,blank],42,0,true,4);
  const frame=g.frames.find(f=>f.event.includes('sacrifices Myriad Landscape'))!;
  assert.equal(frame.round,3);
  assert.match(frame.event,/Mountain and Mountain/);
  assert.equal(frame.table[0].lands,4);
  assert.ok(frame.table[0].graveyard.includes(landscape.name));
  assert.equal(g.stats[0].searched,2);
  assert.equal(g.frames.find(f=>f.event.includes('casts Next turn'))?.round,4);
});
test('Landscape does not combine different basic types or pair two Wastes',()=>{
  const wastes=fixture('Wastes','',0,'Basic Land');
  const a=position(opening(0,undefined),0,3,landscape);
  for(let i=9;i<99;i++) drawAt(a,i,i===9?forestLand:i===10?redLand:wastes);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].searched,1);
  assert.equal(g.frames.at(-1)!.table[0].lands,3);
});
test('Passage cannot pay for itself, bypasses blockers and respects shroud',()=>{
  for(const text of ['','shroud']) {
    const a=position(opening(0,{...oneWhite(),text,p:4}),0,4,passage);
    const g=simulate([a,opening(1,blocker)],42,0,true,5);
    assert.equal(g.frames.some(f=>f.round<5 && f.event.includes("activates Rogue's Passage")),false);
    assert.equal(g.stats[0].damage,text?0:4);
  }
});
test('Uprising draws for an existing large creature, grants trample and draws for later entries',()=>{
  const large=testBody('Large',1,[16],5);
  const a=drawAt(coloredOpening(0,forestLand,undefined,large,uprising),9,{...large,name:'Later'});
  const b=opening(1,{...blocker,t:2});
  const g=simulate([a,b],42,0,true,4,false,true);
  assert.equal(g.frames.filter(f=>f.event.includes("draws with Garruk's Uprising")).length,2);
  assert.equal(g.stats[0].draws,5);
  const empty=coloredOpening(0,forestLand,undefined,uprising);
  assert.equal(simulate([empty,blank],42,0,true,3,false,true).stats[0].draws,2);
  const trample=coloredOpening(0,forestLand,undefined,{...uprising,cost:1},large);
  const run=simulate([trample,b],42,0,true,3,false,true);
  assert.equal(run.stats[0].damage,3);
});

test('Boseiju channels at a legendary discount, removes Urborg and allows a typed nonbasic replacement',()=>{
  const legend={...testBody('Legend',1,[16]),legendary:true};
  const a=position(coloredOpening(0,forestLand,legend),0,3,boseiju);
  const b=position(opening(1,undefined,testBody('Black',2,[4,4])),1,3,urborg);
  const dualLand=fixture('Overgrown Tomb','',0,'Land — Swamp Forest','',20);
  position(b,1,8,dualLand);
  const g=simulate([a,b],42,0,true,2);
  const event=g.frames.find(f=>f.event.includes('channels Boseiju'))!;
  assert.match(event.event,/for 1 mana/);
  assert.ok(event.table[0].graveyard.includes(boseiju.name));
  assert.ok(g.frames.some(f=>f.event.includes('searches with Boseiju · Overgrown Tomb')));
  assert.ok(g.frames.at(-1)!.table[1].graveyard.includes(urborg.name));
  assert.equal(g.stats[1].spells,0);
  assert.equal(g.stats[0].spells,1);
});
test('Boseiju cannot target basic lands and both channel lands can instead be played for mana',()=>{
  for(const land of [boseiju,otawara]) {
    const a=position(opening(0,testBody('Colored',1,[land.colors])),0,3,land);
    // No other lands are available in the opening hand.
    for(let i=4;i<7;i++) drawAt(a,i,{...land});
    const g=simulate([a,blank],42,0,true,1);
    assert.ok(g.frames.some(f=>f.event.includes('plays '+land.name)));
    assert.equal(g.stats[0].spells,1);
    assert.ok(!g.frames.some(f=>f.event.includes('channels')));
  }
});
test('Otawara bounces through indestructible with no spell cast, counterspell or cast trigger',()=>{
  const a=position(coloredOpening(0,dual,undefined),0,3,otawara);
  const b=opening(1,undefined,{...blocker,p:5,text:'defender|indestructible'},quick('Counterspell'),
    fixture('Rhystic Study','{W}',1));
  const g=simulate([a,b],42,0,true,5);
  const channel=g.frames.findIndex(f=>f.event.includes('channels Otawara'));
  assert.ok(channel>=0);
  assert.equal(g.frames[channel].round,4);
  const after=g.frames[channel+1].table[1];
  assert.equal(after.creatures,0);
  assert.equal(after.hand,g.frames[channel].table[1].hand+1);
  assert.equal(g.stats[0].spells,0);
  assert.equal(g.stats[1].responses,0);
  assert.equal(g.stats[1].draws,5);
});
test('Otawara cannot channel without blue mana or against a shrouded creature',()=>{
  for(const land of [plainsLand,dual]) {
    const a=position(coloredOpening(0,land,undefined),0,3,otawara);
    const b=opening(1,{...blocker,text:land===dual?'shroud|defender':'defender'});
    const g=simulate([a,b],42,0,true,5);
    assert.ok(!g.frames.some(f=>f.event.includes('channels')));
  }
});
test('Lantern removal immediately closes its granted mana paths',()=>{
  const a=opening(0,undefined,lantern,testBody('Needs blue',4,[2]));
  const b=position(coloredOpening(1,forestLand,undefined),1,3,boseiju);
  const g=simulate([a,b],42,0,true,5);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(lantern.name));
  assert.equal(g.stats[0].spells,1);
});
test('Feed the Swarm destroys a creature or enchantment and loses its mana value on resolution',()=>{
  for(const target of [blocker,{...uprising,cost:1,needs:[1]}]) {
    const a=coloredOpening(0,dual,undefined,feed);
    const b=opening(1,undefined,target);
    const g=simulate([a,b],42,0,true,2);
    const end=g.frames.at(-1)!.table;
    assert.equal(end[0].life,39);
    assert.ok(end[1].graveyard.includes(target.name));
    assert.ok(end[0].graveyard.includes(feed.name));
  }
});
test('Feed loses life through indestructibility but not hexproof or a counterspell',()=>{
  for(const response of ['Adamant Will','Snakeskin Veil','Negate']) {
    const a=coloredOpening(0,dual,undefined,{...feed,cost:3});
    const b=opening(1,undefined,blocker,quick(response));
    const g=simulate([a,b],42,0,true,3);
    const end=g.frames.at(-1)!.table;
    assert.equal(end[0].life,response==='Adamant Will'?39:40);
    assert.equal(end[1].creatures,1);
    assert.ok(end[1].graveyard.includes(response));
  }
});
test('Deflecting Swat is free with a commander, changes a removal target and can itself be countered',()=>{
  for(const counter of [false,true]) {
    const a=drawAt(opening(0,undefined,{...blocker,name:'Decoy'},...(counter?[quick('Negate')]:[])),8,quick('Murder',2));
    const b=opening(1,{...blocker,p:5},swat);
    const g=simulate([a,b],42,0,true,3);
    const end=g.frames.find(f=>f.event.includes('casts Murder on'))!.table;
    assert.ok(end[1].graveyard.includes(swat.name));
    assert.equal(end[0].creatures,counter?1:0);
    assert.equal(end[1].creatures,counter?0:1);
    assert.equal(g.frames.some(f=>f.event.includes('redirects Murder')),!counter);
  }
});
test('Deflecting Swat pays red without a commander and cannot be cast proactively',()=>{
  for(const land of [redLand,plainsLand]) {
    const a=drawAt(opening(0,undefined),10,quick('Lightning Bolt'));
    const b=coloredOpening(1,land,undefined,swat);
    const g=simulate([a,b],42,0,true,5);
    assert.equal(g.stats[1].spells,land===redLand?1:0);
    assert.equal(g.frames.at(-1)!.table[0].life,land===redLand?37:40);
    assert.equal(g.frames.at(-1)!.table[1].life,land===redLand?40:37);
  }
});
test('Swat must respect opponent-only targeting in a duel and can redirect Feed in multiplayer',()=>{
  const a=coloredOpening(0,dual,undefined,feed);
  const b=opening(1,{...blocker,p:6},swat);
  const duel=simulate([a,b],42,0,true,2);
  assert.equal(duel.stats[1].responses,0);
  const c=opening(2,undefined,{...blocker,name:'Alternate'});
  const g=simulate([a,b,c],42,0,true,2);
  assert.ok(g.frames.some(f=>f.event.includes('redirects Feed the Swarm')));
  assert.ok(g.frames.at(-1)!.table[2].graveyard.includes('Alternate'));
  assert.equal(g.frames.at(-1)!.table[1].creatures,1);
  assert.deepEqual({...g,frames:[],film:[]},simulate([a,b,c],42,0,false,2));
});
test('Swat can redirect a channel ability while its activation costs stay paid',()=>{
  const a=position(coloredOpening(0,dual,{...blocker,needs:[2],legendary:true,name:'Decoy'}),0,3,otawara);
  const b=opening(1,{...blocker,p:6},swat);
  const g=simulate([a,b],42,0,true,4);
  assert.ok(g.frames.some(f=>f.event.includes('redirects Otawara')));
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(otawara.name));
  assert.equal(g.stats[1].responses,1);
});
test('Swat can redirect Negate to itself but cannot turn a creature-only counter on an instant',()=>{
  for(const creature of [false,true]) {
    const spell=creature?testBody('Creature',2,[1]):quick('Lightning Bolt',2);
    const a=opening(0,{...blocker,legendary:true},swat,spell);
    const b=opening(1,undefined,quick(creature?'Essence Scatter':'Negate'));
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[0].responses,creature?0:1);
    assert.equal(g.frames.at(-1)!.table[1].life,creature?40:37);
    assert.equal(g.frames.some(f=>f.event.includes('redirects Negate')),!creature);
  }
});
test('A countered Uprising never grants trample or draws for later entries',()=>{
  const a=coloredOpening(0,forestLand,undefined,{...uprising,cost:2},testBody('Big',3,[16],5));
  const b=opening(1,undefined,quick('Negate'),{...blocker,t:2,cost:2});
  const g=simulate([a,b],42,0,true,4,false,true);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(uprising.name));
  assert.equal(g.stats[0].draws,3);
  assert.equal(g.stats[0].damage,0);
});
test('Uprising checks power before a Unicorn trigger and stops granting trample after removal',()=>{
  const unicorn={...testBody('Good-Fortune Unicorn',1,[16]),p:1};
  const a=coloredOpening(0,forestLand,undefined,unicorn,{...uprising,cost:2},testBody('Small',3,[16],3));
  const b=position(coloredOpening(1,forestLand,undefined,{...blocker,needs:[16],t:2}),1,9,boseiju);
  const g=simulate([a,b],42,0,true,4,false,true);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(uprising.name));
  assert.equal(g.stats[0].draws,3);
  assert.equal(g.stats[0].damage,1);
});
test('Swat does not change an overloaded spell and cannot redirect to a shrouded creature',()=>{
  const a=drawAt(coloredOpening(0,dual,undefined,{...blocker,needs:[2],text:'defender|shroud'}),12,rift);
  const b=opening(1,blocker,swat,item('Bonesplitter',1));
  const g=simulate([a,b],42,0,true,7);
  assert.ok(g.frames.some(f=>f.event.includes('Cyclonic Rift with overload')));
  assert.equal(g.stats[1].responses,0);
  const single=opening(0,undefined,{...blocker,text:'defender|shroud'},quick('Murder',2));
  const duel=simulate([single,opening(1,{...blocker,p:4},swat)],42,0,true,2);
  assert.equal(duel.stats[1].responses,0);
  assert.ok(duel.frames.some(f=>f.event.includes('casts Murder on B')));
});
test('Swat redirects Passage to a legal blocker before blocks without refunding mana',()=>{
  const a=position(opening(0,{...oneWhite(),p:4}),0,4,passage);
  const g=simulate([a,opening(1,blocker,swat)],42,0,true,5);
  assert.ok(g.frames.some(f=>f.event.includes("redirects Rogue's Passage to Wall")));
  assert.equal(g.stats[0].damage,0);
  assert.equal(g.stats[1].responses,1);
});
test('A protected channel target stays in play and no replacement search occurs',()=>{
  const a=drawAt(coloredOpening(0,forestLand,undefined),8,boseiju);
  const b=opening(1,undefined,{...uprising,cost:1,needs:[1]},quick("Tamiyo's Safekeeping"));
  const g=simulate([a,b],42,0,true,3);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(boseiju.name));
  assert.ok(g.frames.at(-1)!.table[1].board.includes(uprising.name));
  assert.equal(g.frames.some(f=>f.event.includes('searches with Boseiju')),false);
});

const ponderText='Look at the top three cards of your library, then put them back in any order. You may shuffle.\nDraw a card.';
const ponder=fixture('Ponder','{U}',1,'Sorcery',ponderText);
const preordain=fixture('Preordain','{U}',1,'Sorcery','Scry 2, then draw a card.');
const fortune=fixture('Wheel of Fortune','{2}{R}',3,'Sorcery','Each player discards their hand, then draws seven cards.');
const windfall=fixture('Windfall','{2}{U}',3,'Sorcery','Each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way.');
const templeText='This land enters tapped.\nWhen this land enters, scry 1.\n{T}: Add {G} or {U}.';
const temple=fixture('Temple of Mystery','',0,'Land',templeText);
const fallsText='({T}: Add {U} or {R}.)\nThis land enters tapped.\nWhen this land enters, surveil 1. (Look at the top card of your library. You may put it into your graveyard.)';
const falls=fixture('Thundering Falls','',0,'Land — Island Mountain',fallsText);
test('Selection, group draws and tapped lands only recognize complete rules',()=>{
  assert.deepEqual([ponder,preordain,fortune,windfall].map(c=>c.kind),['ponder','preordain','wheel','windfall']);
  assert.deepEqual([temple.entry,temple.colors,temple.typed],['scry',18,0]);
  assert.deepEqual([falls.entry,falls.colors,falls.typed],['surveil',10,10]);
  assert.ok(unhandled(fixture('Ponder','{U}',1,'Sorcery',ponderText+' Exile this spell.')));
  assert.ok(fixture('Odd temple','',0,'Land',templeText+' Howl at the moon.').proxy);
  assert.ok(unhandled(fixture('Odd falls','',0,'Land — Island Mountain',fallsText+' You lose 1 life.')));
  assert.ok(fixture('Odd wheel','{R}',1,'Sorcery','Each player discards their hand, then draws seven cards. Howl at the moon.').proxy);
});
test('Ponder orders only three cards and shuffles the whole library only for a poor selection',()=>{
  const p={...graveFixture(),lands:1,library:[giant,one,plainsLand,raise]};
  assert.equal(arrangeTop(p,'ponder',3).mix,false);
  assert.deepEqual(p.library,[plainsLand,one,giant,raise]);
  const pile=[redLand,plainsLand,forestLand,one,giant];
  const q={...graveFixture(),lands:5,library:pile.slice()};
  assert.equal(arrangeTop(q,'ponder',3).mix,true);
  assert.deepEqual(q.library,shuffle(pile,random(31)));
});
test('Scry can keep, reorder or bottom cards without discarding, even in a short library',()=>{
  const p={...graveFixture(),lands:5,library:[redLand,one,raise]};
  assert.equal(arrangeTop(p,'scry',2).moved,1);
  assert.deepEqual(p.library,[one,raise,redLand]);
  assert.deepEqual(p.graveyard,[]);
  p.library=[redLand,plainsLand,one];
  assert.equal(arrangeTop(p,'scry',2).moved,2);
  assert.equal(p.library[0],one);
  p.library=[one];
  assert.equal(arrangeTop(p,'scry',2).moved,0);
  assert.deepEqual(p.library,[one]);
});
test('Ponder and Preordain draw a selected card without exposing private choices in replay',()=>{
  for(const spell of [ponder,preordain]) {
    const chosen=testBody('Hidden selection',2,[2]);
    const a=coloredOpening(0,dual,undefined,spell);
    drawAt(a,7,{...giant,cost:20});
    drawAt(a,8,chosen);
    drawAt(a,9,{...giant,cost:20});
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.stats[0].draws,2);
    assert.ok(!JSON.stringify(g.frames.filter(f=>f.round===1)).includes(chosen.name));
    assert.ok(g.frames.some(f=>f.event.includes('casts Hidden selection')));
    assert.deepEqual(g.frames.at(-1)!.table[0].graveyard,[spell.name]);
  }
});
test('Tapped selection lands cannot pay immediately and only surveil puts cards in the graveyard',()=>{
  for(const land of [temple,falls]) {
    const a=coloredOpening(0,land,undefined,testBody('Blue',1,[2]));
    drawAt(a,7,{...giant,cost:20});
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.frames.find(f=>f.event.includes('casts Blue'))?.round,2);
    assert.equal(g.frames.at(-1)!.table[0].graveyard.includes('Giant'),land===falls);
    assert.ok(g.frames.some(f=>f.event.includes(land===falls?'surveils with':'scries with')));
  }
});
test('Fetching a typed surveil land triggers once after the shuffle and the land stays tapped',()=>{
  const fetch=fixture('Scalding Tarn','',0,'Land');
  const a=position(opening(0,testBody('Blue',1,[2])),0,3,fetch);
  drawAt(a,20,falls);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.frames.filter(f=>f.event.includes('surveils with Thundering Falls')).length,1);
  assert.equal(g.frames.find(f=>f.event.includes('casts Blue'))?.round,2);
  assert.equal(g.frames.at(-1)!.table[0].life,39);
});
test('Surveil can set up a reanimation and never counts as milling',()=>{
  const a=coloredOpening(0,dual,undefined,quick('Consider'),raise);
  a.library=a.library.map(c=>c.name==='Consider'?{...c,needs:[2]}:c);
  drawAt(a,7,giant);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].milled,0);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Giant'));
});
test('Wheel of Fortune discards every hand before drawing seven and leaves the spell out of the discard',()=>{
  const seats=[coloredOpening(0,redLand,undefined,fortune),opening(1,undefined),opening(2,undefined),opening(3,undefined)];
  const g=simulate(seats,42,0,true,3);
  const discarded=g.frames.find(f=>f.event.startsWith('Wheel of Fortune ·'))!;
  assert.deepEqual(discarded.table.map(t=>t.hand),[0,0,0,0]);
  assert.deepEqual(discarded.table.map(t=>t.graveyard.length),[6,7,7,7]);
  const after=g.frames.find(f=>f.event.includes('casts Wheel of Fortune'))!;
  assert.deepEqual(after.table.map(t=>t.hand),[7,7,7,7]);
  assert.ok(!discarded.table[0].graveyard.includes(fortune.name));
  assert.equal(after.table[0].graveyard.at(-1),fortune.name);
  assert.deepEqual({...g,frames:[],film:[]},simulate(seats,42,0,false,3));
});
test('Windfall uses the largest actual discard and starts with the active player',()=>{
  const a=opening(0,undefined);
  const b=coloredOpening(1,dual,undefined,windfall,testBody('Helper',1,[2]));
  const g=simulate([a,b],42,0,true,3);
  const discard=g.frames.find(f=>f.event.startsWith('Windfall ·'))!;
  assert.match(discard.event,/B 5 · A 6/);
  const after=g.frames.find(f=>f.event.includes('casts Windfall'))!;
  assert.deepEqual(after.table.map(t=>t.hand),[6,6]);
});
test('A countered wheel never discards hands or triggers extra draws',()=>{
  const a=coloredOpening(0,redLand,undefined,fortune);
  const b=opening(1,undefined,quick('Negate'));
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[0].draws,2);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.graveyard),[[fortune.name],['Negate']]);
  assert.ok(!g.frames.some(f=>f.event.includes('hands discarded')));
});
test('A wheel finishes all seats’ draws before eliminating multiple opponents with short libraries',()=>{
  const short={...blank,library:blank.library.slice(0,11)};
  const g=simulate([coloredOpening(0,redLand,undefined,fortune),short,short],42,0,true,3);
  assert.equal(g.winner,0);
  assert.equal(g.exits.length,2);
  assert.deepEqual(g.stats.map(s=>s.draws),[10,7,7]);
  assert.equal(g.frames.find(f=>f.event.includes('B is out'))!.table[2].left,0);
});
test('Smothering Tithe observes each individual wheel draw only after the hands refill',()=>{
  const a=coloredOpening(0,redLand,undefined,fortune);
  const b=opening(1,undefined,fixture('Smothering Tithe','{W}',1));
  const g=simulate([a,b],42,0,true,3);
  const i=g.frames.findIndex(f=>f.event.startsWith('Wheel of Fortune ·'));
  const taxes=g.frames.slice(i).filter(f=>f.event.includes('makes a Treasure'));
  assert.equal(taxes.length,7);
  assert.deepEqual(taxes[0].table.map(t=>t.hand),[7,7]);
});

const triome=fixture('Ketria Triome','',0,'Land — Forest Island Mountain','({T}: Add {G}, {U}, or {R}.)\nThis land enters tapped.\nCycling {3}');
const ash=fixture('Ash Barrens','',0,'Land','{T}: Add {C}.\nBasic landcycling {1}');
const snarlText="As this land enters, you may reveal an Island or Mountain card from your hand. If you don't, this land enters tapped.\n{T}: Add {U} or {R}.";
const snarl=fixture('Frostboil Snarl','',0,'Land',snarlText);
const costDraw=(name:string,mana:string,cost:number,extra:string,effect:string)=>
  fixture(name,mana,cost,'Instant','As an additional cost to cast this spell, '+extra+'.\nDraw two cards'+effect+'.');
const bigScore=costDraw('Big Score','{3}{R}',4,'discard a card',' and create two Treasure tokens');
const unexpected=costDraw('Unexpected Windfall','{2}{R}{R}',4,'discard a card',' and create two Treasure tokens');
const thrill=costDraw('Thrill of Possibility','{1}{R}',2,'discard a card','');
const demand=costDraw('Demand Answers','{1}{R}',2,'sacrifice an artifact or discard a card','');
const dispute=costDraw('Deadly Dispute','{1}{B}',2,'sacrifice an artifact or creature',' and create a Treasure token');
test('Typed cycling and reveal lands retain real colors and do not recognize extra abilities',()=>{
  assert.deepEqual([triome.entry,triome.typed,triome.colors],['cycle3',26,26]);
  assert.deepEqual([snarl.entry,snarl.colors,snarl.typed],['reveal',10,0]);
  assert.equal(ash.entry,'basicCycle');
  assert.ok(fixture('More','',0,'Land',snarlText+' Howl at the moon.').proxy);
  assert.ok(fixture('More','',0,'Land — Forest Island Mountain','This land enters tapped. Cycling {3} Draw a card.').proxy);
});
test('Snarl reveals a matching land type from hand, never a matching mana ability alone',()=>{
  for(const other of [triome,temple,plainsLand]) {
    const a=position(opening(0,testBody('Blue',1,[2])),0,3,snarl);
    position(a,0,4,other);
    const g=simulate([a,blank],42,0,true,1);
    assert.equal(g.stats[0].spells,Number(other===triome));
    assert.equal(g.frames.some(f=>f.event.includes('reveals Ketria Triome')),other===triome);
    assert.equal(g.frames.at(-1)!.table[0].hand,6);
  }
});
test('Triomes enter tapped early and cycle for three with five lands, without triggering counters',()=>{
  const early=position(opening(0,testBody('Blue',1,[2])),0,3,triome);
  const game=simulate([early,blank],42,0,true,2);
  assert.equal(game.frames.find(f=>f.event.includes('casts Blue'))?.round,2);
  const a=drawAt(opening(0,undefined),11,triome);
  const b=opening(1,undefined,quick('Counterspell'));
  const g=simulate([a,b],42,0,true,6);
  assert.equal(g.frames.find(f=>f.event.includes('cycles Ketria'))?.round,6);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(triome.name));
  assert.equal(g.stats[0].draws,6);
  assert.equal(g.stats[0].spells+g.stats[1].spells,0);
});
test('Ash Barrens searches to hand for a needed basic, shuffles and does not count as drawing',()=>{
  const a=position(opening(0,testBody('Red',1,[8])),0,4,ash);
  drawAt(a,20,redLand);
  const g=simulate([a,blank],42,0,true,2);
  const event=g.frames.find(f=>f.event.includes('cycles Ash Barrens'))!;
  assert.ok(event.event.includes('Mountain'));
  assert.equal(event.table[0].lands,1);
  assert.equal(g.stats[0].searched,1);
  assert.equal(g.stats[0].draws,1);
  assert.ok(g.frames.some(f=>f.event.includes('casts Red')));
});
test('Paid discard draws charge one card before responses and create Treasures only on resolution',()=>{
  for(const spell of [bigScore,unexpected,thrill,demand]) {
    assert.equal(spell.proxy,false);
    for(const counter of [false,true]) {
      const a=coloredOpening(0,redLand,undefined,spell);
      const g=simulate([a,counter?opening(1,undefined,quick('Negate')):blank],42,0,true,spell.cost);
      const cost=g.frames.findIndex(f=>f.event.includes('discards Unused for '+spell.name));
      assert.ok(cost>=0,spell.name);
      const end=g.frames.at(-1)!.table[0];
      assert.deepEqual(end.graveyard,['Unused',spell.name]);
      assert.equal(g.stats[0].tokens,!counter && spell.kind==='score'?2:0);
      assert.equal(g.stats[0].draws,spell.cost-1+(counter?0:2));
      if(counter) assert.ok(g.frames.findIndex(f=>f.event.includes('counters A’s'))>cost);
    }
  }
});
test('Deadly Dispute sacrifices a dying creature even when countered and only a resolving spell makes Treasure',()=>{
  for(const counter of [false,true]) {
    const a=coloredOpening(0,dual,undefined,fixture('Doomed Dissenter','{B}',1,'Creature — Human'),dispute);
    const g=simulate([a,counter?opening(1,undefined,quick('Negate')):blank],42,0,true,2);
    const end=g.frames.at(-1)!.table[0];
    assert.ok(end.board.includes('1 × Zombie'));
    assert.equal(g.stats[0].sacrifices,1);
    assert.equal(g.stats[0].tokens,counter?1:2);
    assert.equal(end.board.includes('1 × Treasure'),!counter);
  }
});
test('Dispute can sacrifice a tapped mana rock but cannot reuse a Lotus Petal consumed as mana',()=>{
  const rock=fixture('Sol Ring','{1}',1,'Artifact');
  const a=coloredOpening(0,dual,undefined,rock,{...dispute,cost:3});
  const g=simulate([a,blank],42,0,true,2);
  assert.ok(g.frames.some(f=>f.event.includes('sacrifices Sol Ring for Deadly Dispute')));
  const b=opening(0,undefined,fixture('Lotus Petal','{0}',0,'Artifact'),dispute);
  const bad=simulate([b,blank],42,0,true,2);
  assert.equal(bad.stats[0].spells,1);
  assert.equal(bad.stats[0].sacrifices,0);
});

import {discounted, ritualMana, medallions} from '../src/playtest/economy.ts';
const relic=(name:string,cost:number,legendary=false)=>fixture(name,'{'+cost+'}',cost,legendary?'Legendary Artifact':'Artifact');
const witness=(name:string,cost=1,type='Creature — Human',text='')=>
  fixture(name,cost===1?'{W}':'{'+(cost-1)+'}{W}',cost,type,text);
const vault=relic('Mana Vault',1);
const opal=relic('Mox Opal',0,true);
const amber=relic('Mox Amber',0,true);
const dynamo=relic('Thran Dynamo',4);
const drakeTarget=testBody('Big play',5,[]);
const resolveTurn=(game:ReturnType<typeof simulate>,name:string)=>game.frames.find(f=>f.event.includes('A casts '+name))?.round;
test('Engine handlers require the right layout and type, and triggered mana is not a tap ability',()=>{
  assert.equal(fixture('Lotus Cobra','{1}{G}',2,'Creature — Snake','Landfall — Add one mana of any color.',31).colors,0);
  assert.equal(witness('Ornithopter of Paradise',2,'Artifact Creature — Thopter','Flying').colors,31);
  assert.ok(fixture('Mana Vault','{1}',1,'Enchantment').proxy);
  assert.ok(fixture('Mox Amber','{0}',0,'Artifact').proxy);
  assert.ok(fixture('Other rock','{2}',2,'Artifact','This artifact enters tapped. {T}: Add {R}. Draw a card.').proxy);
  assert.ok(piece({...cards[0],layout:'transform',name:'Thran Dynamo',mana:'{4}',type:'Artifact'}).proxy);
});
test('Gilded Lotus cannot split colors, and excess mana keeps the chosen color',()=>{
  const source={oneColor:true,colors:31,amount:3,spent:false};
  assert.equal(payment([source],[2,4],2),undefined);
  assert.equal(payment([source],[32],1),undefined);
  assert.deepEqual(payment([source],[8,8],2)?.chosen,{0:8});
  const lotus=relic('Gilded Lotus',5);
  const a=opening(0,undefined,lotus,testBody('Double red',2,[8,8]),testBody('Third red',1,[8]));
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(resolveTurn(g,'Double red'),5);
  assert.equal(resolveTurn(g,'Third red'),5);
});
test('Dynamo produces three true colorless, while Worn Powerstone and diamonds enter tapped',()=>{
  for(const [rock,needs,turn] of [
    [dynamo,[32,32,32],4],[relic('Worn Powerstone',3),[32,32],4],
    [fixture('Fire Diamond','{2}',2,'Artifact','This artifact enters tapped.\n{T}: Add {R}.'),[8],3],
  ] as const) {
    const g=simulate([opening(0,undefined,rock,testBody('Precise',needs.length,[...needs])),blank],42,0,true,turn);
    assert.equal(resolveTurn(g,'Precise'),turn);
  }
});
test('A spent Mana Vault deals draw-step damage until four other mana pay its upkeep',()=>{
  const a=opening(0,undefined,vault,testBody('First',3,[32,32,32]));
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(resolveTurn(g,'First'),1);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('takes 1 damage from Mana Vault')).map(f=>f.round),[2,3,4]);
  assert.equal(g.frames.find(f=>f.event.includes('pays 4 to untap Mana Vault'))?.round,5);
  assert.equal(g.frames.at(-1)!.table[0].life,37);
});
test('Monoliths stay tapped and recharge only at their individual costs',()=>{
  for(const [name,mv,charge] of [['Grim Monolith',2,4],['Basalt Monolith',3,3]] as const) {
    const a=opening(0,undefined,relic(name,mv),testBody('First',3,[32,32,32]),testBody('Second',3,[32,32,32]));
    const g=simulate([a,blank],42,0,true,5);
    assert.equal(resolveTurn(g,'First'),mv);
    assert.ok(g.frames.some(f=>f.event.includes('pays '+charge+' to untap '+name)));
    assert.equal(resolveTurn(g,'Second'),5);
  }
});
test('Mox Amber uses printed legend colors, not identity, and follows a removed commander',()=>{
  const body={...witness('Legend'),legendary:true,printedColors:8,p:0,text:'defender'};
  const a=opening(0,body,amber,testBody('Red',1,[8]),testBody('Blue',1,[2]));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Red'),1);
  assert.equal(resolveTurn(g,'Blue'),undefined);
  const b=opening(1,undefined,{...quick('Swords to Plowshares'),instant:false});
  const after=simulate([drawAt(opening(0,body,amber),7,testBody('Red',1,[8])),b],42,0,true,2);
  assert.equal(resolveTurn(after,'Red'),undefined);
});
test('Metalcraft counts the Opal itself and shuts off immediately after artifact removal',()=>{
  const a=drawAt(opening(0,undefined,opal,item('Bonesplitter',1),item('Skullclamp',1)),8,testBody('Red',1,[8]));
  assert.equal(resolveTurn(simulate([a,blank],42,0,true,3),'Red'),3);
  const answer=fixture('Shatter','{1}{W}',2,'Instant','Destroy target artifact.');
  const g=simulate([a,opening(1,undefined,answer)],42,0,true,3);
  assert.equal(resolveTurn(g,'Red'),undefined);
  assert.equal(g.frames.at(-1)!.table[0].graveyard.length,1);
});
test('All five Medallions reduce matching spells only and never remove required pips',()=>{
  for(const [name,color] of medallions) {
    const p={artifacts:[relic(name,2)],board:[],walkers:[],sources:[],treasures:0,loose:[]};
    assert.equal(p.artifacts[0].kind,'engine');
    assert.equal(discounted(p,{...drakeTarget,printedColors:color}),4);
    assert.equal(discounted(p,{...drakeTarget,printedColors:31^color}),5);
    assert.equal(discounted(p,{...drakeTarget,printedColors:color,cost:2,needs:[color,color]}),2);
  }
  const a=opening(0,undefined,relic('Pearl Medallion',2),{...drakeTarget,cost:4,printedColors:1});
  assert.equal(resolveTurn(simulate([a,blank],42,0,true,3),'Big play'),3);
});
test('Artifact cost reduction applies to rocks and stays off unrelated spells',()=>{
  for(const name of ['Etherium Sculptor','Foundry Inspector']) {
    const a=opening(0,undefined,witness(name,2,'Artifact Creature — Artificer'),dynamo);
    assert.equal(resolveTurn(simulate([a,blank],42,0,true,3),dynamo.name),3);
  }
});
test('Wayfarer’s Bauble sacrifices for a tapped basic, then triggers landfall once',()=>{
  const a=opening(0,undefined,relic("Wayfarer's Bauble",1),witness('Tireless Provisioner'));
  const g=simulate([a,blank],42,0,true,3);
  const f=g.frames.find(x=>x.event.includes("sacrifices Wayfarer's Bauble"))!;
  assert.equal(f.table[0].lands,4);
  assert.equal(g.stats[0].searched,1);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].tokens,2);
});
test('War Room needs three separate mana, taps, and charges life for commander identity',()=>{
  for(const [identity,life] of [[0,40],[5,38],[31,35]]) {
    const a=position({...opening(0,undefined),identity},0,3,fixture('War Room','',0,'Land'));
    const g=simulate([a,blank],42,0,true,4);
    assert.equal(g.frames.find(f=>f.event.includes('draw with War Room'))?.round,4);
    assert.equal(g.frames.at(-1)!.table[0].life,life);
    assert.equal(g.stats[0].draws,4);
  }
});

const goblinMaker=witness('Goblin Instigator',1,'Creature — Goblin Rogue');
const deathFuel=witness('Doomed Dissenter');
const plunder=witness('Pitiless Plunderer');
const opportunistCard=witness('Morbid Opportunist');
const watcher=witness('Welcoming Vampire',1,'Creature — Vampire','Flying');
const wrath=fixture('Wrath of God','{2}{W}{W}',4,'Sorcery');
test('Plunderer sees each other friendly death including a token, Opportunist sees the whole wipe once',()=>{
  const a=opening(0,undefined,plunder,opportunistCard,goblinMaker);
  const b=opening(1,undefined,wrath);
  const g=simulate([a,b],42,0,true,4);
  assert.equal(g.stats[0].deaths,4);
  assert.equal(g.frames.filter(f=>f.event.includes('draws with Morbid Opportunist')).length,1);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('3 × Treasure'));
  assert.equal(g.stats[0].tokens,4);
});
test('Welcoming Vampire draws once per turn for other small creatures, including tokens',()=>{
  const a=opening(0,undefined,watcher,goblinMaker,oneWhite());
  drawAt(a,9,quick('Raise the Alarm'));
  const g=simulate([a,blank],42,0,true,3);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('draws with Welcoming Vampire')).map(f=>f.round),[2,3]);
  assert.equal(g.stats[0].tokens,3);
});
test('Guardian Project skips tokens, duplicate names in play and creatures already in the graveyard',()=>{
  const project=fixture('Guardian Project','{W}',1);
  const a=opening(0,undefined,project,goblinMaker,goblinMaker);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.frames.filter(f=>f.event.includes('draws with Guardian Project')).length,1);
  const b=opening(0,undefined,project,deathFuel,quick('Village Rites'));
  drawAt(b,11,deathFuel);
  const second=simulate([b,blank],42,0,true,3);
  assert.ok(second.frames.at(-1)!.table[0].graveyard.includes(deathFuel.name));
  assert.equal(second.frames.filter(f=>f.event.includes('draws with Guardian Project')).length,1);
  assert.equal(second.frames.filter(f=>f.event.includes('casts Doomed Dissenter')).length,2);
});
test('Storm-Kiln Artist and Archmage Emeritus trigger before a counter, with power following Treasures',()=>{
  const a=opening(0,undefined,witness('Storm-Kiln Artist'),witness('Archmage Emeritus'),quick('Opt'));
  const b=opening(1,undefined,quick('Negate'));
  const g=simulate([a,b],42,0,true,2);
  const frame=g.frames.find(f=>f.event.includes('counters A’s Opt'))!;
  assert.ok(frame.table[0].board.includes('1 × Treasure'));
  assert.equal(frame.table[0].power,5);
  assert.equal(g.stats[0].draws,2);
});
test('Impact Tremors counts creature tokens and respects player protection in a four-seat replay',()=>{
  const a=opening(0,undefined,fixture('Impact Tremors','{W}',1),goblinMaker);
  const seats=[a,opening(1,undefined,earlyRing),blank,blank];
  const before=structuredClone(seats);
  const g=simulate(seats,42,0,true,2);
  const events=g.frames.filter(f=>f.event.includes('triggers Impact Tremors'));
  assert.equal(events.length,2);
  assert.deepEqual(events[1].table.map(t=>t.life),[40,40,38,38]);
  assert.deepEqual({...g,frames:[],film:[]},simulate(seats,42,0,false,2));
  assert.deepEqual(seats,before);
});
test('Lotus Cobra uses landfall for one missing color without tapping or duplicating a mana source',()=>{
  const a=opening(0,undefined,witness('Lotus Cobra'),testBody('Third',3,[8]));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Third'),2);
  assert.equal(g.frames.filter(f=>f.event.includes('red mana with Lotus Cobra')).length,1);
});
test('Ashnod’s Altar spends a spare creature to supply two colorless, never a colored pip',()=>{
  for(const required of [32,8]) {
    const a=opening(0,undefined,relic("Ashnod's Altar",1),deathFuel,testBody('Payoff',3,[required]));
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.stats[0].sacrifices,Number(required===32));
    assert.equal(resolveTurn(g,'Payoff'),required===32?2:undefined);
    if(required===32) assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Zombie'));
  }
});
test('Skirk Prospector sacrifices a Goblin token for red and Viscera Seer scries after a death',()=>{
  const pros=witness('Skirk Prospector',1,'Creature — Goblin');
  const a=opening(0,undefined,pros,goblinMaker,testBody('Payoff',2,[8]));
  const g=simulate([a,blank],42,0,true,2);
  assert.ok(g.frames.some(f=>f.event.includes('sacrifices Goblin for Skirk Prospector')));
  assert.equal(resolveTurn(g,'Payoff'),2);
  const b=opening(0,undefined,witness('Viscera Seer'),deathFuel);
  const s=simulate([b,blank],42,0,true,2);
  assert.ok(s.frames.find(f=>f.event.includes('scries with Viscera Seer'))!.table[0].board.includes('1 × Zombie'));
  assert.equal(s.stats[0].spells,2);
});
test('Ritual amounts use the pre-resolution graveyard, all graveyards for Rite and only opposing tapped lands for Geyser',()=>{
  assert.equal(ritualMana('Cabal Ritual',6,0,0).amount,3);
  assert.equal(ritualMana('Cabal Ritual',7,0,0).amount,5);
  assert.equal(ritualMana('Rite of Flame',0,2,0).amount,4);
  const geyser=fixture('Mana Geyser','{3}{R}{R}',5,'Sorcery');
  const a=coloredOpening(0,redLand,undefined,geyser,testBody('Six',6,[8,8]));
  const b=opening(1,undefined,testBody('Four',4,[]));
  const c=opening(2,undefined,testBody('Four more',4,[]));
  const g=simulate([a,b,c],42,0,true,5);
  assert.ok(g.frames.some(f=>f.event.includes('Mana Geyser · adds 8 red mana')));
  assert.equal(resolveTurn(g,'Six'),5);
});
test('Seething Song and Cabal Ritual pay for real follow-up spells without increasing the land count',()=>{
  for(const [spell,land,color,amount] of [
    [fixture('Seething Song','{2}{R}',3,'Instant'),redLand,8,5],
    [fixture('Cabal Ritual','{1}{B}',2,'Instant'),dual,4,3],
    [fixture('Rite of Flame','{R}',1,'Sorcery'),redLand,8,2]
  ] as const) {
    const a=coloredOpening(0,land,undefined,spell,testBody('Payoff',amount,[color]));
    const g=simulate([a,blank],42,0,true,spell.cost);
    assert.equal(resolveTurn(g,'Payoff'),spell.cost,spell.name);
    assert.equal(g.frames.at(-1)!.table[0].lands,spell.cost);
  }
});
test('Culling the Weak needs a creature, and its sacrifice remains paid through Negate',()=>{
  const cull=fixture('Culling the Weak','{B}',1,'Instant');
  const a=coloredOpening(0,{...plainsLand,colors:5},undefined,deathFuel,cull,testBody('Payoff',5,[4]));
  for(const stopped of [false,true]) {
    const g=simulate([a,stopped?opening(1,undefined,quick('Negate')):blank],42,0,true,2);
    assert.equal(g.stats[0].sacrifices,1);
    assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(deathFuel.name));
    assert.equal(resolveTurn(g,'Payoff'),stopped?undefined:2);
  }
  const noBody=coloredOpening(0,dual,undefined,cull,drakeTarget);
  assert.equal(simulate([noBody,blank],42,0,true,2).stats[0].spells,0);
});
test('Replays preserve mana rock tap states across later untaps',()=>{
  const g=simulate([opening(0,undefined,dynamo,testBody('Payoff',3,[32,32,32])),blank],42,0,true,5);
  assert.ok(g.frames.find(f=>f.event.includes('casts Payoff'))!.table[0].board.includes('Thran Dynamo · tapped'));
  assert.ok(g.frames.at(-1)!.table[0].board.includes('Thran Dynamo · untapped'));
});
test('Hedron Archive trades for two draws with two other mana and an almost empty hand',()=>{
  const a=opening(0,undefined,{...relic('Hedron Archive',4),cost:1},oneWhite(),oneWhite());
  for(let i=7;i<=11;i++) drawAt(a,i,oneWhite());
  const g=simulate([a,blank],42,0,true,6);
  const f=g.frames.find(f=>f.event.includes('sacrifices Hedron Archive'));
  assert.ok(f?.table[0].graveyard.includes('Hedron Archive'));
  assert.equal(g.stats[0].draws,7);
});
test('A ritual is saved when its output cannot cover the required colors',()=>{
  const a=coloredOpening(0,redLand,undefined,fixture('Seething Song','{2}{R}',3,'Instant'),testBody('Blue',5,[2]));
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].spells,0);
});
test('A Sapphire Medallion discounts a response while keeping its blue cost',()=>{
  const a=drawAt(opening(0,undefined),9,quick('Lightning Bolt'));
  const b=coloredOpening(1,dual,undefined,relic('Sapphire Medallion',2),
    {...fixture('Negate','{3}{U}',4,'Instant'),printedColors:2});
  const g=simulate([a,b],42,0,true,4);
  assert.ok(g.frames.some(f=>f.event.includes('counters A’s Lightning Bolt')));
  assert.equal(g.frames.at(-1)!.table[1].life,40);
});
test('Chrome Mox exiles a colored nonartifact and produces only its printed colors',()=>{
  const chrome=relic('Chrome Mox',0);
  const imprint={...giant,printedColors:12,colors:0};
  for(const color of [2,4,8]) {
    const a=opening(0,undefined,chrome,imprint,testBody('Second',2,[color]));
    const g=simulate([a,blank],42,0,true,1);
    assert.deepEqual(g.frames.at(-1)!.table[0].exile,['Giant']);
    assert.equal(resolveTurn(g,'Second'),color===2?undefined:1);
    assert.equal(chrome.colors,0);
  }
  const bad=opening(0,undefined,chrome,{...dynamo,printedColors:8},{...giant,printedColors:0});
  bad.library=bad.library.map(c=>c.kind==='land'?{...c,printedColors:8}:c);
  assert.equal(simulate([bad,blank],42,0,true,1).stats[0].spells,0);
});
test('Mox Diamond discards a land only on entry and fixes the missing color immediately',()=>{
  const diamond=relic('Mox Diamond',0);
  const a=opening(0,undefined,diamond,testBody('Second',2,[8]));
  const g=simulate([a,blank],42,0,true,1);
  assert.deepEqual(g.frames.at(-1)!.table[0].graveyard,['Plains']);
  assert.equal(resolveTurn(g,'Second'),1);
  const noLand=drawAt(opening(0,undefined),10,diamond);
  for(let i=7;i<10;i++) drawAt(noLand,i,{...giant,cost:20});
  assert.equal(simulate([noLand,blank],42,0,true,5).stats[0].spells,0);
});
test('A countered Mox does not discard or exile anything',()=>{
  for(const name of ['Mox Diamond','Chrome Mox']) {
    const a=drawAt(opening(0,undefined,giant),7,relic(name,0));
    const g=simulate([a,opening(1,undefined,quick('Negate'))],42,0,true,2);
    assert.deepEqual(g.frames.at(-1)!.table[0].graveyard,[name]);
    assert.deepEqual(g.frames.at(-1)!.table[0].exile,[]);
  }
});

const will=fixture('Force of Will','{3}{U}{U}',5,'Instant');
const negation=fixture('Force of Negation','{1}{U}{U}',3,'Instant');
const bluePitch={...testBody('Blue reserve',8,[2]),printedColors:2};
const misstep=fixture('Mental Misstep','{U/P}',1,'Instant');
const verdict=fixture('Supreme Verdict','{1}{W}{W}{U}',4,'Sorcery');
const maneuver=fixture('Flawless Maneuver','{2}{W}',3,'Instant');
const wave=fixture('Aetherize','{3}{U}',4,'Instant');
const spotNames=['Terminate','Go for the Throat','Infernal Grasp','Withering Torment','Anguished Unmaking',
  'Stroke of Midnight','Despark','Bedevil',"Nature's Claim"];
test('Interaction cards require supported types and layouts',()=>{
  for(const c of [will,negation,misstep,verdict,maneuver,wave,quick("Dovin's Veto"),...spotNames.map(n=>quick(n))]) {
    assert.equal(c.proxy,false,c.name);
    assert.ok(fixture(c.name,'{W}',1,'Artifact').proxy,c.name);
    assert.ok(piece({...cards[0],layout:'split',name:c.name,type:'Instant',mana:'{W}',text:''}).proxy,c.name);
  }
  assert.ok(quick('Mental Misstep').proxy);
  assert.ok(unhandled(fixture('Unseen answer','{W}',1,'Instant','Destroy target creature. Draw a card.')));
});
test('Interaction costs use blue cards in hand and distinguish exile from a countered spell in the graveyard',()=>{
  for(const c of [will,negation]) {
    const seats=[opening(0,undefined,earlyRing),opening(1,undefined,c,bluePitch)];
    const game=simulate(seats,42,0,true,1);
    const [a,b]=game.frames.at(-1)!.table;
    assert.ok((c===will?a.graveyard:a.exile).includes(earlyRing.name));
    assert.deepEqual(b.exile,[bluePitch.name]);
    assert.equal(b.life,c===will?39:40);
    assert.ok(b.graveyard.includes(c.name));
    assert.deepEqual(simulate(seats,42,0,false,1).stats,game.stats);
    for(const other of [undefined,{...bluePitch,printedColors:1}]) {
      const g=simulate([seats[0],opening(1,undefined,c,...other?[other]:[])],42,0,true,1);
      assert.equal(g.stats[1].responses,0);
    }
  }
  assert.equal(simulate([opening(0,undefined,oneWhite()),opening(1,undefined,negation,bluePitch)],42,0,true,1).stats[1].responses,0);
});
test('Interaction on the active turn requires mana for Force of Negation and a paid Force keeps its blue card',()=>{
  const a=opening(0,undefined,earlyRing,negation,bluePitch);
  const b=opening(1,undefined,will,bluePitch);
  assert.equal(simulate([a,b],42,0,true,1).stats[0].responses,0);
  const paid=simulate([coloredOpening(0,dual,undefined,negation,bluePitch),opening(1,undefined,quick('Raise the Alarm',3))],42,0,true,3);
  assert.deepEqual(paid.frames.at(-1)!.table[0].exile,[]);
  assert.deepEqual(paid.frames.at(-1)!.table[1].exile,['Raise the Alarm']);
});
test('Interaction with Mental Misstep pays blue or two life and checks printed mana value',()=>{
  for(const land of [dual,plainsLand]) {
    const game=simulate([coloredOpening(0,land,undefined,misstep),opening(1,undefined,oneWhite())],42,0,true,1);
    assert.equal(game.frames.at(-1)!.table[0].life,land===dual?40:38);
    assert.equal(game.frames.at(-1)!.table[1].creatures,0);
  }
  assert.equal(simulate([opening(0,undefined,misstep),opening(1,undefined,quick('Raise the Alarm',2))],42,0,true,2).stats[0].responses,0);
});
test("Interaction with Dovin's Veto ends a counter exchange but leaves creature spells alone",()=>{
  for(const spell of [quick('Raise the Alarm',2),testBody('Bear',2,[1])]) {
    const game=simulate([opening(0,undefined,quick("Dovin's Veto")),opening(1,undefined,spell,will,bluePitch)],42,0,true,2);
    assert.equal(game.stats[0].responses,Number(!!spell.spell));
    assert.equal(game.stats[1].responses,0);
    assert.equal(game.frames.at(-1)!.table[1].creatures,spell.spell?0:1);
  }
});
test('Interaction with Supreme Verdict allows free team protection but no counterspell',()=>{
  for(const leader of [true,false]) {
    const big={...testBody('Captain',1,[1],8),text:'defender'};
    const a=opening(0,leader?big:undefined,leader?oneWhite():big,quick('Counterspell'),{...maneuver,cost:8});
    const b=coloredOpening(1,{...plainsLand,colors:3},undefined,verdict);
    const game=simulate([a,b],42,0,true,4);
    assert.equal(game.stats[0].saves,Number(leader));
    assert.equal(game.stats[0].responses,Number(leader));
    assert.equal(game.frames.at(-1)!.table[0].creatures,leader?2:0);
  }
});
test('Interaction removal checks type, mana value and the actual zone of an indestructible target',()=>{
  const large={...blocker,cost:4,text:'defender|indestructible'};
  for(const [spell,target,zone] of [
    ['Terminate',blocker,'graveyard'],['Go for the Throat',{...blocker,artifact:true},'board'],
    ['Go for the Throat',blocker,'graveyard'],['Bedevil',relic('Mind Stone',1),'graveyard'],
    ['Bedevil',{...uprising,cost:1,needs:[1]},'board'],['Despark',blocker,'board'],
    ['Despark',large,'exile'],['Terminate',large,'board'],['Anguished Unmaking',large,'exile'],
    ['Withering Torment',{...uprising,cost:1,needs:[1]},'graveyard'],
  ] satisfies [string,Piece,'board'|'graveyard'|'exile'][]) {
    const game=simulate([opening(0,undefined,quick(spell,5)),opening(1,undefined,target)],42,0,true,5);
    const [a,b]=game.frames.at(-1)!.table;
    assert.ok(b[zone].some(n=>n.includes(target.name)),spell+' '+zone);
    assert.equal(a.life,spell==='Anguished Unmaking'?37:spell==='Withering Torment'?38:40);
    if(zone==='exile') assert.equal(game.stats[1].deaths,0);
  }
});
test('Interaction side effects require a legal target even when destruction is prevented',()=>{
  for(const response of ['Adamant Will','Snakeskin Veil','Negate']) {
    const game=simulate([opening(0,undefined,quick('Infernal Grasp',3)),opening(1,undefined,blocker,quick(response))],42,0,true,3);
    assert.equal(game.frames.at(-1)!.table[0].life,response==='Adamant Will'?38:40);
    assert.equal(game.frames.at(-1)!.table[1].creatures,1);
  }
  const claim=simulate([opening(0,undefined,quick("Nature's Claim")),opening(1,undefined,relic('Mind Stone',1))],42,0,true,2);
  assert.equal(claim.frames.at(-1)!.table[1].life,44);
  const stroke=simulate([opening(0,undefined,quick('Stroke of Midnight',3)),opening(1,undefined,relic('Mind Stone',1))],42,0,true,3);
  assert.ok(stroke.frames.at(-1)!.table[1].board.includes('1 × Human'));
});
test('Interaction in combat returns only attackers and single-target removal respects artifact restrictions',()=>{
  for(const response of [wave,quick('Terminate'),quick('Go for the Throat')]) {
    const a=coloredOpening(0,{...dual,colors:3},undefined,response);
    const b=opening(1,undefined,{...testBody('Machine',4,[1],4),text:'haste',artifact:true},{...blocker,text:'shroud|defender'});
    const game=simulate([a,b],42,0,true,4);
    const end=game.frames.at(-1)!.table;
    assert.equal(game.stats[0].stopped,response.name==='Go for the Throat'?0:1);
    assert.ok(end[1].board.includes('1 × Wall'));
    assert.equal(end[1].graveyard.includes('Machine'),response.name==='Terminate');
    if(response===wave) assert.ok(game.frames.some(f=>f.event.includes('returns all attacking') && f.table[1].creatures===1));
  }
});
test('Interaction redirects Stroke of Midnight and awards the token to the new target’s controller',()=>{
  const a=opening(0,undefined,blocker,quick('Stroke of Midnight',3));
  const b=opening(1,{...blocker,name:'Captain',p:5},swat);
  const game=simulate([a,b],42,0,true,3);
  const end=game.frames.at(-1)!.table;
  assert.ok(game.frames.some(f=>f.event.includes('redirects Stroke of Midnight')));
  assert.ok(end[0].graveyard.includes(blocker.name));
  assert.ok(end[0].board.includes('1 × Human'));
  assert.deepEqual(end[1].board,['1 × Captain']);
});

const farewell=fixture('Farewell','{4}{W}{W}',6,'Sorcery');
const austere=fixture('Austere Command','{4}{W}{W}',6,'Sorcery');
const damn=fixture('Damn','{B}{B}',2,'Sorcery');
const abrade=fixture('Abrade','{1}{R}',2,'Instant');
const sage=fixture('Reclamation Sage','{2}{G}',3,'Creature — Elf Shaman','When this creature enters, you may destroy target artifact or enchantment.');
const stone=relic('Mind Stone',1);
const callSpell=quick('Inspiring Call',3);
const wildspeaker=quick('Return of the Wildspeaker',5);
const dispatch=quick('Dispatch');
const redAnswers=['Red Elemental Blast','Pyroblast'];
test('Modal support stays limited to the intended spell and permanent types',()=>{
  for(const c of [farewell,austere,damn,abrade,sage,callSpell,wildspeaker,dispatch,quick('Putrefy'),...redAnswers.map(n=>quick(n))]) {
    assert.equal(c.proxy,false,c.name);
    assert.ok(fixture(c.name,'{W}',1,'Artifact').proxy,c.name);
  }
  assert.ok(quick('Reclamation Sage').proxy);
  assert.ok(quick('Damn').proxy);
  assert.ok(fixture('Abrade','{R}',1,'Sorcery').proxy);
});
test('Modal Damn pays black for one creature or overloads with white through hexproof',()=>{
  for(const land of [plainsLand,swampLand]) {
    const a=coloredOpening(0,land,undefined,damn);
    const b=opening(1,undefined,blocker,{...blocker,name:'Hidden',text:'hexproof|defender'});
    const g=simulate([a,b],42,0,true,4);
    assert.equal(g.stats[1].deaths,land===plainsLand?2:1);
    assert.equal(g.frames.some(f=>f.event.includes('overloads Damn')),land===plainsLand);
    assert.equal(g.frames.find(f=>f.table[0].graveyard.includes('Damn'))?.round,land===plainsLand?4:2);
  }
  const g=simulate([coloredOpening(0,redLand,undefined,damn),opening(1,undefined,blocker)],42,0,true,5);
  assert.equal(g.stats[1].deaths,0);
});
test('Modal Farewell exiles indestructible creatures, artifacts and graveyards but preserves friendly enchantments',()=>{
  const a=opening(0,undefined,farewell,{...uprising,cost:1,needs:[1]});
  const b=opening(1,undefined,{...blocker,text:'indestructible|hexproof'},earlyRing,quick('Raise the Alarm',2));
  const g=simulate([a,b],42,0,true,6);
  const [self,foe]=g.frames.at(-1)!.table;
  assert.ok(self.board.includes(uprising.name));
  assert.ok(self.graveyard.includes('Farewell'));
  assert.ok(foe.exile.includes('Raise the Alarm'));
  assert.ok(foe.exile.includes(earlyRing.name));
  assert.ok(foe.exile.includes(blocker.name));
  assert.equal(foe.creatures,0);
  assert.equal(g.stats[1].deaths,0);
  assert.deepEqual({...g,frames:[],film:[]},simulate([a,b],42,0,false,6));
});
test('Modal Austere Command chooses two modes, preserves friendly large creatures and delays death triggers',()=>{
  const a=opening(0,undefined,austere,{...blocker,cost:4,name:'Keeper'});
  const b=opening(1,undefined,stone,{...blocker,name:'Doomed Dissenter'},{...blocker,cost:4,name:'Giant'});
  const g=simulate([a,b],42,0,true,6);
  assert.ok(g.frames.some(f=>f.event.includes('chooses artifacts and small creatures')));
  const [self,foe]=g.frames.at(-1)!.table;
  assert.ok(self.board.includes('1 × Keeper'));
  assert.ok(foe.board.includes('1 × Giant'));
  assert.ok(foe.board.includes('1 × Zombie'));
  assert.ok(foe.graveyard.includes(stone.name));
  assert.equal(g.stats[1].deaths,1);
});
test('Modal sweep announcements precede counters and countered sweeps change no permanents',()=>{
  for(const c of [farewell,austere]) {
    const g=simulate([opening(0,undefined,c),opening(1,undefined,blocker,quick('Negate'))],42,0,true,6);
    const chosen=g.frames.findIndex(f=>f.event.includes('chooses') && f.event.includes(c.name));
    assert.ok(chosen>=0 && chosen<g.frames.findIndex(f=>f.event.includes('counters')));
    assert.equal(g.frames.at(-1)!.table[1].creatures,1);
  }
});
test('Modal Abrade deals three damage or destroys an artifact and keeps the chosen mode through Swat',()=>{
  for(const target of [stone,{...blocker,t:3},{...blocker,t:4}]) {
    const g=simulate([coloredOpening(0,redLand,undefined,abrade),opening(1,undefined,target)],42,0,true,2);
    assert.equal(g.frames.at(-1)!.table[1].graveyard.includes(target.name),target===stone || target.t===3);
  }
  const a=opening(0,undefined,stone,quick('Abrade',3));
  const b=opening(1,{...blocker,t:3},swat);
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[1].responses,0);
  assert.equal(g.stats[1].deaths,1);
});
test('Modal Putrefy and Reclamation Sage share artifact targets but Sage cannot hit a plain creature',()=>{
  for(const c of [quick('Putrefy',3),{...sage,needs:[1]}]) for(const target of [stone,blocker]) {
    const g=simulate([opening(0,undefined,c),opening(1,undefined,target)],42,0,true,3);
    const [a,b]=g.frames.at(-1)!.table;
    assert.equal(a.creatures,Number(c.kind==='body'));
    assert.equal(b.graveyard.includes(target.name),c.kind!=='body' || target===stone);
  }
});
test('Modal red answers use printed blue, both on the stack and after a permanent resolves',()=>{
  for(const name of redAnswers) for(const color of [1,2]) {
    const target={...blocker,printedColors:color};
    const early=simulate([opening(0,undefined,quick(name)),opening(1,undefined,target)],42,0,true,1);
    assert.equal(early.stats[0].responses,Number(color===2));
    const late=simulate([opening(0,undefined,quick(name,2)),opening(1,undefined,target)],42,0,true,2);
    assert.equal(late.stats[1].deaths,Number(color===2));
  }
});
test('Modal Dispatch checks metalcraft after payment and otherwise taps a blocker',()=>{
  for(const third of [false,true]) {
    const a=opening(0,undefined,{...oneWhite(),artifact:true},stone,third?relic('Thought Vessel',1):oneWhite());
    drawAt(a,9,dispatch);
    const g=simulate([a,opening(1,undefined,blocker)],42,0,true,4);
    const end=g.frames.at(-1)!.table[1];
    assert.equal(end.exile.includes(blocker.name),third);
    assert.ok(g.frames.some(f=>f.event.includes(third?'Dispatch exiles':'Dispatch taps')));
  }
});
test('Modal Wildspeaker ignores Humans for draw and boosts multiple ready non-Humans',()=>{
  const beast={...testBody('Beast',1,[1],3),subtypes:['Beast']};
  const human={...testBody('Human',1,[1],6),subtypes:['Human'],text:'defender'};
  for(const other of [human,beast]) {
    const g=simulate([opening(0,undefined,beast,other,wildspeaker),blank],42,0,true,5);
    assert.equal(g.stats[0].draws,other===human?7:4);
    assert.ok(g.frames.some(f=>f.event.includes(other===human?'chooses draw':'chooses +3/+3')));
    if(other===beast) assert.ok(g.frames.some(f=>f.table[0].power===12));
  }
});
test('Modal Inspiring Call saves only creatures with positive counters from a wipe',()=>{
  const leader={...blocker,p:8};
  const a=opening(0,leader,quick('Snakeskin Veil'),callSpell,blocker);
  const b=opening(1,undefined,quick('Terminate',3),wrath);
  const game=simulate([a,b],42,0,true,4);
  assert.equal(game.stats[0].saves,2);
  assert.equal(game.stats[0].deaths,1);
  assert.equal(game.stats[0].draws,4);
  assert.ok(game.frames.some(f=>f.event.includes('draws 1 and protects')));
});
test('Modal Pyroblast alone can be diverted to a nonblue spell or permanent',()=>{
  for(const name of redAnswers) for(const stack of [true,false]) {
    const captain={...blocker,printedColors:2};
    const a=opening(0,undefined,quick(name,stack?1:2));
    const b=opening(1,stack?blocker:captain,swat,...stack?[{...captain,name:'Blue Wall',cost:2}]:[]);
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[1].responses,Number(name==='Pyroblast'));
    assert.equal(g.frames.at(-1)!.table[1].creatures,Number(stack)+Number(name==='Pyroblast'));
  }
});
test('Modal Abrade announces before counters and cannot damage through hexproof',()=>{
  for(const answer of ['Negate','Snakeskin Veil']) {
    const g=simulate([opening(0,undefined,quick('Abrade',3)),opening(1,undefined,{...blocker,t:3},quick(answer))],42,0,true,3);
    const choice=g.frames.findIndex(f=>f.event.includes('chooses 3 damage'));
    assert.ok(choice>=0 && choice<g.frames.findIndex(f=>f.event.includes(answer)));
    assert.equal(g.stats[1].deaths,0);
  }
});

const chamberText="This land enters tapped.\nWhen this land enters, return a land you control to its owner's hand.\n{T}: Add {G}{U}.";
const chamber=fixture('Simic Growth Chamber','',0,'Land',chamberText);
const filterLand=fixture('Skycloud Expanse','',0,'Land','{1}, {T}: Add {W}{U}.');
const tainted=fixture('Tainted Wood','',0,'Land','{T}: Add {C}.\n{T}: Add {B} or {G}. Activate only if you control a Swamp.');
const verge=fixture('Blazemire Verge','',0,'Land','{T}: Add {B}.\n{T}: Add {R}. Activate only if you control a Swamp or a Mountain.');
const poolLand=fixture('Reflecting Pool','',0,'Land');
const spire=fixture('Spire of Industry','',0,'Land');
const vista=fixture('Prismatic Vista','',0,'Land');
const cradle=legendLand("Gaea's Cradle");
const grounds=fixture('Scavenger Grounds','',0,'Land — Desert');
const exploration=fixture('Exploration','{G}',1,'Enchantment');
const azusa=fixture('Azusa, Lost but Seeking','{2}{G}',3,'Legendary Creature — Human Monk','You may play two additional lands on each of your turns.');
const explore=fixture('Explore','{1}{G}',2,'Sorcery');
const spiral=fixture('Growth Spiral','{G}{U}',2,'Instant');
const baloths=witness('Rampaging Baloths',1,'Creature — Beast','Trample. Landfall — Create a Beast.');
test('Land expansion accepts exact abilities and rejects unrelated layouts, clauses and types',()=>{
  for(const c of [chamber,filterLand,tainted,verge,poolLand,spire,vista,cradle,grounds,exploration,azusa,explore,spiral,baloths]) {
    assert.equal(c.proxy,false,c.name);
    assert.ok(fixture(c.name,'{1}',1,'Artifact').proxy,c.name);
  }
  assert.ok(unhandled(fixture('Extra','',0,'Land',chamberText+' Draw a card.')));
  assert.ok(fixture('Mismatch','',0,'Land','{T}: Add {G}. {T}: Add {U}. Activate only if you control a Swamp or a Mountain.').proxy);
  assert.ok(fixture('Explore','{G}',1,'Instant').proxy);
  assert.ok(piece({...cards[0],layout:'modal_dfc',name:'Prismatic Vista',type:'Land',mana:'',text:''}).proxy);
});
test('Land expansion keeps paired outputs distinct through Signets, hybrid mana and alternative taps',()=>{
  const pair={pair:true,colors:18,spent:false,amount:2};
  assert.equal(payment([pair],[16,16],2),undefined);
  assert.deepEqual(payment([pair],[2],1)?.floating,[16]);
  assert.deepEqual(payment([pair],[16],1)?.floating,[2]);
  assert.deepEqual(payment([pair],[18,2],2)?.used,[0]);
  assert.deepEqual(payment([pair,{colors:9,signet:9,spent:false,amount:1}],[1,8],2)?.floating,[16]);
  const granted={...pair,alternative:{colors:4,spent:false,amount:1}};
  assert.deepEqual(payment([granted],[4],1)?.alternatives,[0]);
  assert.equal(payment([granted],[4,2],2),undefined);
  assert.equal(pair.spent,false);
});
test('Land expansion bounces an existing land, enters tapped and supports replaying the returned land',()=>{
  const a=position(opening(0,undefined,testBody('Simic',2,[2,16])),0,3,chamber);
  const g=simulate([a,blank],42,0,true,3);
  const back=g.frames.find(f=>f.event.includes('returns Plains to hand'));
  assert.equal(back?.round,2);
  assert.equal(back?.table[0].lands,1);
  assert.equal(resolveTurn(g,'Simic'),3);
  assert.equal(g.frames.at(-1)!.table[0].lands,2);
  const only=simulate([fixedSeat('Only',chamber),blank],42,0,true,2);
  assert.equal(only.stats[0].mulligans,3);
  assert.equal(only.frames.at(-1)!.table[0].lands,0);
  assert.equal(only.stats[0].misses,0);
});
test('Land expansion filters require a real input and cannot supply duplicate pips',()=>{
  for(const needs of [[1,2],[2,2]]) {
    const a=position(opening(0,undefined,testBody('Filter',2,needs)),0,3,filterLand);
    assert.equal(simulate([a,blank],42,0,true,2).stats[0].spells,Number(needs[0]===1));
  }
  const only=coloredOpening(0,filterLand,undefined,oneWhite());
  assert.equal(simulate([only,blank],42,0,true,3).stats[0].spells,0);
});
test('Land expansion checks Swamp and Mountain types, including grants from another seat',()=>{
  for(const [land,bit] of [[tainted,16],[verge,8]] as const) {
    for(const enabled of [true,false]) {
      const a=coloredOpening(0,land,undefined,testBody('Gated',1,[bit]));
      const b=enabled?position(opening(1,undefined),1,3,urborg):blank;
      assert.equal(simulate([a,b],42,1,true,1).stats[0].spells,Number(enabled));
    }
  }
  for(const [land,bit] of [[tainted,32],[verge,4]] as const) {
    assert.equal(simulate([coloredOpening(0,land,undefined,testBody('Base',1,[bit])),blank],42,0,true,1).stats[0].spells,1);
  }
});
test('Land expansion distinguishes possible mana types from costs and activation restrictions',()=>{
  const red=testBody('Red',1,[8]);
  const a=position(coloredOpening(0,spire,undefined,red),0,3,poolLand);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Red'),2);
  assert.equal(g.frames.at(-1)!.table[0].life,40);
  const alone=coloredOpening(0,poolLand,undefined,red);
  assert.equal(simulate([alone,blank],42,0,true,3).stats[0].spells,0);
  const colorless=position(coloredOpening(0,tainted,undefined,testBody('Void',2,[32,32])),0,3,poolLand);
  assert.equal(simulate([colorless,blank],42,0,true,2).stats[0].spells,1);
});
test('Land expansion requires an artifact and a life payment for colored Spire mana',()=>{
  const a=coloredOpening(0,spire,undefined,stone,testBody('Red',1,[8]));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Red'),2);
  assert.equal(g.frames.at(-1)!.table[0].life,39);
  assert.equal(simulate([coloredOpening(0,spire,undefined,oneWhite()),blank],42,0,true,2).stats[0].spells,0);
});
test('Land expansion recalculates Cradle mana as creatures enter and leaves empty boards at zero',()=>{
  const a=position(opening(0,undefined,oneWhite(),oneWhite(),testBody('Double green',2,[16,16])),0,3,cradle);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Double green'),2);
  assert.equal(simulate([coloredOpening(0,cradle,undefined,testBody('Green',1,[16])),blank],42,0,true,2).stats[0].spells,0);
});
test('Land expansion separates temporary land plays, persistent permissions and Growth Spiral placement',()=>{
  for(const c of [explore,spiral,exploration,azusa]) {
    const a=coloredOpening(0,{...forestLand,colors:18},undefined,c);
    const g=simulate([a,blank],42,0,true,3);
    const end=g.frames.at(-1)!.table[0];
    assert.equal(end.lands,c===exploration?6:c===azusa?5:4,c.name);
    assert.equal(g.stats[0].draws,c===spiral || c===explore?3:2,c.name);
    assert.equal(g.frames.filter(f=>f.event.includes('puts into play with Growth Spiral')).length,Number(c===spiral));
    assert.equal(g.stats[0].misses,0);
    assert.deepEqual({...g,frames:[],film:[]},simulate([a,blank],42,0,false,3));
  }
});
test('Land expansion permits stacked effects but countered spells grant no land plays or draws',()=>{
  const a=coloredOpening(0,forestLand,undefined,exploration,explore);
  assert.equal(simulate([a,blank],42,0,true,2).frames.at(-1)!.table[0].lands,5);
  for(const c of [explore,spiral]) {
    const g=simulate([coloredOpening(0,{...forestLand,colors:18},undefined,c),opening(1,undefined,quick('Negate'))],42,0,true,2);
    assert.equal(g.frames.at(-1)!.table[0].lands,2);
    assert.equal(g.stats[0].draws,1);
  }
});
test('Land expansion Vista finds an untapped basic, pays one life and gives Baloths two entries',()=>{
  const a=position(opening(0,undefined,baloths,testBody('Two white',2,[1,1])),0,4,vista);
  const g=simulate([a,blank],42,0,true,2);
  const end=g.frames.at(-1)!.table[0];
  assert.equal(end.life,39);
  assert.ok(end.graveyard.includes(vista.name));
  assert.ok(end.board.includes('2 × Beast'));
  assert.equal(resolveTurn(g,'Two white'),2);
  assert.equal(g.stats[0].tokens,2);
});
test('Land expansion Scavenger Grounds pays two with other sources and exiles itself and both graveyards',()=>{
  const a=position(opening(0,undefined,quick('Raise the Alarm')),0,3,grounds);
  const b=opening(1,undefined,quick('Raise the Alarm'),quick('Raise the Alarm'));
  const g=simulate([a,b],42,0,true,3);
  const [left,right]=g.frames.at(-1)!.table;
  assert.equal(g.frames.find(f=>f.event.includes('sacrifices Scavenger Grounds'))?.round,3);
  assert.equal(left.lands,2);
  assert.ok(left.exile.includes(grounds.name));
  assert.equal(left.exile.length,2);
  assert.equal(right.exile.length,2);
});

const doubling=fixture('Doubling Season','{W}',1);
const lives=fixture('Parallel Lives','{W}',1);
const procession=fixture('Anointed Procession','{W}',1);
const evolution=fixture('Branching Evolution','{W}',1);
const authority=fixture('Authority of the Consuls','{W}',1);
const bastion=fixture('Bastion of Remembrance','{1}{W}',2);
const bats={...witness('Mirkwood Bats',1,'Creature — Bat','Flying'),text:'defender'};
const scute={...witness('Scute Swarm',1,'Creature — Insect','Landfall — Create a token.'),p:1,t:1,text:'defender'};
const avenger=witness('Avenger of Zendikar',2,'Creature — Elemental','Landfall — Grow Plants.');
const lotho={...witness('Lotho, Corrupt Shirriff',1,'Legendary Creature — Halfling Rogue'),text:'defender'};
const field=fixture('Field of the Dead','',0,'Land');
const hoof={...witness('Craterhoof Behemoth',3,'Creature — Beast','Haste'),p:5,t:5};
const stampede=fixture('Overwhelming Stampede','{2}{W}',3,'Sorcery');
const revelation=fixture('Shamanic Revelation','{2}{W}',3,'Sorcery');
const rally=quick('Raise the Alarm',3);
test('Token engines require supported types and layouts',()=>{
  for(const c of [doubling,lives,procession,evolution,authority,bastion,bats,scute,avenger,lotho,field,hoof,stampede,revelation]) {
    assert.equal(c.proxy,false,c.name);
    assert.ok(fixture(c.name,'{2}',2,'Artifact').proxy,c.name);
  }
  assert.ok(piece({...cards[0],name:lives.name,layout:'split',mana:'{G}',type:'Enchantment',text:''}).proxy);
  assert.ok(quick(stampede.name).proxy);
  assert.ok(fixture('Other multiplier','{G}',1,'Enchantment','If you would create tokens, create twice that many.').proxy);
});
test('Token engines stack multiplicatively for the recipient and leave other seats unchanged',()=>{
  const a=opening(0,undefined,lives,procession,rally);
  const b=opening(1,undefined,rally);
  const g=simulate([a,b],42,0,true,3);
  assert.deepEqual(g.stats.map(t=>t.tokens),[8,2]);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('8 × Soldier'));
  assert.deepEqual({...g,frames:[],film:[]},simulate([a,b],42,0,false,3));
  const removed=simulate([opening(0,undefined,lives,rally),opening(1,undefined,quick("Nature's Claim"))],42,0,true,3);
  assert.equal(removed.stats[0].tokens,2);
});
test('Token engines double Treasures from landfall, spell resolution and opposing taxes',()=>{
  for(const c of [lives,procession,doubling]) {
    const a=opening(0,undefined,c,{...witness('Tireless Provisioner'),cost:2});
    assert.equal(simulate([a,blank],42,0,true,3).stats[0].tokens,2);
    const b=opening(0,undefined,c,{...bigScore,needs:[1]},blocker);
    assert.equal(simulate([b,blank],42,0,true,4).stats[0].tokens,4);
    const d=opening(0,undefined,c,fixture('Smothering Tithe','{1}{W}',2));
    assert.equal(simulate([d,blank],42,0,true,2).stats[0].tokens,2);
  }
});
test('Token engines distinguish loyalty entry, loyalty costs and burden counters',()=>{
  const a=opening(0,undefined,doubling,{...walkerSpell(jace),cost:2});
  const g=simulate([a,blank],42,0,true,2);
  assert.ok(g.frames.some(f=>f.table[0].walkers.includes(jace+' · 6 loyalty')));
  assert.ok(g.frames.at(-1)!.table[0].walkers.includes(jace+' · 8 loyalty'));
  const b=opening(0,undefined,doubling,{...earlyRing,cost:2});
  const h=simulate([b,blank],42,0,true,2);
  assert.ok(h.frames.some(f=>f.event.includes('2 burden · draws 2')));
});
test('Token engines grow only Plants and apply additive counters before multipliers',()=>{
  const a=opening(0,undefined,doubling,avenger,evolution);
  const g=simulate([a,blank],42,0,true,4);
  const end=g.frames.at(-1)!.table[0];
  assert.ok(end.board.includes('4 × Plant'));
  assert.deepEqual(end.counters,Array(4).fill('Plant · 6 × +1/+1'));
  const b=opening(0,undefined,fixture('Hardened Scales','{W}',1),evolution,{...avenger,cost:3});
  assert.deepEqual(simulate([b,blank],42,0,true,4).frames.at(-1)!.table[0].counters,Array(3).fill('Plant · 4 × +1/+1'));
});
test('Token engines count each Scute once per land and play on with a full table',()=>{
  const a=opening(0,undefined,scute);
  const g=simulate([a,blank],42,0,true,7);
  const end=g.frames.at(-1)!.table[0];
  assert.ok(end.board.includes('4 × Insect'));
  assert.ok(end.board.includes('4 × Scute Swarm'));
  assert.equal(g.stats[0].tokens,7);
  const h=simulate([opening(0,undefined,{...scute,cost:5},lives,procession),blank],42,0,true,20);
  // The table is full, but the game goes on.
  assert.equal(h.round,20);
  assert.ok(h.frames.some(f=>f.event.includes('as many creatures as the table can hold')));
  assert.equal(Math.max(...h.frames.map(f=>f.table[0].creatures)),250);
});
test('Token engines Scute sees both entries when a fetch is the sixth land',()=>{
  const a=opening(0,undefined,scute);
  position(a,0,8,vista);
  const g=simulate([a,blank],42,0,true,6);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('4 × Scute Swarm'));
});
test('Token engines Field needs seven different land names and enters tapped',()=>{
  for(const distinct of [true,false]) {
    const a=opening(0,undefined,oneWhite());
    position(a,0,3,field);
    for(let i=4;i<15;i++) position(a,0,i,{...plainsLand,name:distinct?'Land '+i:'Plains'});
    const g=simulate([a,blank],42,0,true,7);
    assert.equal(g.stats[0].tokens,Number(distinct));
  }
  const tapped=simulate([coloredOpening(0,field,undefined,testBody('Generic',1,[])),blank],42,0,true,1);
  assert.equal(tapped.stats[0].spells,0);
});
test('Token engines Bats count token creation and Treasure sacrifice without gaining life',()=>{
  const a=opening(0,undefined,bats,{...witness('Tireless Provisioner'),cost:2,text:'defender'},testBody('Needs four',4,[]));
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(resolveTurn(g,'Needs four'),3);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),[40,38]);
  assert.equal(g.stats[0].drained,2);
});
test('Token engines Bastion sees simultaneous deaths while Bats ignore destruction',()=>{
  const a=opening(0,undefined,{...bats,p:7},bastion,rally);
  const b=opening(1,undefined,{...wrath,cost:3});
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[0].deaths,4);
  assert.equal(g.stats[0].drained,7);
  assert.equal(g.frames.at(-1)!.table[0].life,44);
});
test('Token engines Authority taps opposing haste creatures and gains life for each opposing token',()=>{
  const a=opening(0,undefined,authority,oneWhite());
  const b=opening(1,undefined,{...oneWhite(),text:'haste'},quick('Raise the Alarm',2));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[1].damage,0);
  assert.ok(g.frames.some(f=>f.table[0].life===43));
});
test('Token engines Lotho counts each player’s second spell once, including its controller',()=>{
  const a=opening(0,undefined,lotho,blocker,blocker);
  const b=position(opening(1,undefined,blocker,blocker),1,8,blocker);
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.frames.at(-1)!.table[0].life,38);
});
test('Token engines Craterhoof counts itself while Stampede snapshots the greatest power',()=>{
  for(const c of [hoof,stampede]) {
    const a=opening(0,undefined,quick('Raise the Alarm'),testBody('Big',2,[1],5),c);
    const g=simulate([a,blank],42,0,true,3);
    const n=c===hoof?4:5;
    assert.ok(g.frames.some(f=>f.event.includes('+'+n+'/+'+n+' and trample')));
    assert.ok(g.stats[0].damage>=22);
  }
});
test('Token engines Revelation draws per creature and gains four per qualifying body',()=>{
  const a=opening(0,undefined,testBody('Large',1,[1],4),testBody('Small',2,[1],3),revelation);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].draws,4);
  assert.equal(g.frames.at(-1)!.table[0].life,44);
});
test('Token engines Bats see a creature token sacrificed to Viscera Seer separately from creation',()=>{
  // A token isn't thrown away for a scry unless something gains from it.
  assert.equal(simulate([opening(0,undefined,witness('Viscera Seer'),rally),blank],42,0,true,3).stats[0].sacrifices,0);
  const a=opening(0,undefined,{...bats,said:'Whenever you create or sacrifice a token, each opponent loses 1 life.'},witness('Viscera Seer'),rally);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].drained,3);
  assert.ok(g.frames.some(f=>f.event.includes('sacrifices Soldier for Viscera Seer')));
});

const sheoldred={...witness('Sheoldred, the Apocalypse',1,'Legendary Creature — Phyrexian Praetor','Deathtouch'),text:'defender'};
const mastermind={...witness('Faerie Mastermind',1,'Creature — Faerie Rogue','Flash, flying'),text:'defender'};
const psychosis={...piece({...cards[0],name:'Psychosis Crawler',type:'Artifact Creature — Phyrexian Horror',mana:'{1}',mv:1,power:'*',toughness:'*',text:"Psychosis Crawler's power and toughness are each equal to the number of cards in your hand."}),text:'defender'};
const merchant=fixture('Gray Merchant of Asphodel','{B}{B}',2,'Creature — Zombie','When this creature enters, each opponent loses X life.');
const exsanguinate=fixture('Exsanguinate','{X}{B}{B}',2,'Sorcery');
const reservoir=relic('Aetherflux Reservoir',1);
const idol=relic('Idol of Oblivion',1);
const sanitarium=legendLand('Geier Reach Sanitarium');
const henge=fixture('The Great Henge','{7}{G}{G}',9,'Legendary Artifact','{T}: Add {G}{G}. You gain 2 life.',16);
const frostfang=witness('Ohran Frostfang',1,'Snow Creature — Snake','Attacking creatures you control have deathtouch.');
const vito=witness('Vito, Thorn of the Dusk Rose',1,'Legendary Creature — Vampire Cleric','Creatures you control gain lifelink until end of turn.');
const bond=fixture('Sanguine Bond','{W}',1);
test('Draw engines match supported types and distinguish granted keywords from printed ones',()=>{
  for(const card of [sheoldred,mastermind,psychosis,merchant,exsanguinate,reservoir,idol,sanitarium,henge,frostfang,vito,bond]) {
    assert.equal(card.proxy,false,card.name);
    assert.ok(quick(card.name).proxy,card.name);
  }
  assert.ok(!vito.text.includes('lifelink'));
  assert.ok(!frostfang.text.includes('deathtouch'));
  assert.ok(fixture('Exsanguinate','{X}{B}',1,'Sorcery').proxy);
  assert.ok(fixture('Other variable','{X}{B}{B}',2,'Sorcery').proxy);
});
test('Draw engines finish all wheel draws before applying Sheoldred life changes',()=>{
  const a=opening(0,undefined,sheoldred,{...fortune,needs:[1]});
  const seats=[a,opening(1,undefined),opening(2,undefined)];
  const g=simulate(seats,42,0,true,3);
  const i=g.frames.findIndex(f=>f.event.startsWith('Wheel of Fortune ·'));
  const trigger=g.frames.slice(i).find(f=>f.event.includes('Sheoldred'))!;
  assert.deepEqual(trigger.table.map(t=>t.hand),[7,7,7]);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),[58,20,20]);
  assert.deepEqual({...g,frames:[],film:[]},simulate(seats,42,0,false,3));
});
test('Draw engines Crawler uses current hand size and survives an empty hand within a wheel',()=>{
  const a=opening(0,undefined,psychosis,{...fortune,needs:[1]});
  const g=simulate([a,blank],42,0,true,3);
  const refill=g.frames.find(f=>f.event.includes('Psychosis Crawler · each opponent loses 7'))!;
  assert.equal(refill.table[0].power,7);
  assert.equal(refill.table[0].creatures,1);
  assert.equal(g.stats[0].deaths,0);
  assert.equal(g.frames.at(-1)!.table[1].life,31);
});
test('Draw engines Mastermind counts each opposing second draw once per turn, including on another turn',()=>{
  const a=opening(0,undefined,mastermind,{...fortune,needs:[1]});
  const b=opening(1,undefined,quick('Revitalize',2),quick('Revitalize',3));
  const g=simulate([a,b,blank],42,0,true,3);
  const triggers=g.frames.filter(f=>f.event.includes('draws with Faerie Mastermind'));
  assert.deepEqual(triggers.map(f=>f.round),[2,3,3]);
  const paid=simulate([coloredOpening(0,{...plainsLand,colors:3},undefined,mastermind),blank],42,0,true,4);
  assert.equal(paid.frames.filter(f=>f.event.includes('activates Faerie Mastermind')).length,1);
  assert.deepEqual(paid.stats.map(s=>s.draws),[4,5]);
});
test('Draw engines Geier Reach draws and discards once per seat with two other mana sources',()=>{
  const a=position(opening(0,undefined,mastermind),0,3,sanitarium);
  const g=simulate([a,opening(1,undefined)],42,0,true,3);
  assert.equal(g.frames.find(f=>f.event.includes('activates Geier Reach'))?.round,3);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.graveyard.length),[1,1]);
  assert.deepEqual(g.stats.map(s=>s.draws),[3,4]);
});
test('Draw engines Gray Merchant includes its own symbols and gains the total lost across opponents',()=>{
  const a=coloredOpening(0,swampLand,undefined,merchant,{...blocker,needs:[5]});
  const g=simulate([a,opening(1,undefined),opening(2,undefined)],42,0,true,2);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),[46,37,37]);
  assert.equal(g.stats[0].drained,6);
});
test('Draw engines Exsanguinate spends maximum X with two black sources and respects countermagic',()=>{
  for(const counter of [true,false]) {
    const a=coloredOpening(0,swampLand,undefined);
    drawAt(a,9,exsanguinate);
    const b=opening(1,undefined,...counter?[quick('Mana Drain')]:[]);
    const g=simulate([a,b],42,0,true,4);
    assert.ok(g.frames.some(f=>f.event.includes('X = 2 for Exsanguinate')));
    assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),counter?[40,40]:[42,38]);
    if(counter) assert.ok(g.frames.some(f=>f.event.includes('gets 4 colorless mana from Mana Drain')));
  }
  const wrong=simulate([opening(0,undefined,exsanguinate),blank],42,0,true,5);
  assert.equal(wrong.stats[0].spells,0);
});
test('Draw engines targeted life loss respects protection while untargeted draw loss passes through',()=>{
  for(const source of [bond,{...vito,text:'defender'}]) {
    const a=opening(0,undefined,source,quick('Revitalize',2));
    const b=opening(1,undefined,earlyRing);
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[0].drained,0);
    const h=simulate([a,blank],42,0,true,2);
    assert.equal(h.stats[0].drained,3);
    assert.deepEqual(h.frames.at(-1)!.table.map(t=>t.life),[43,37]);
  }
  const g=simulate([opening(0,undefined,sheoldred),opening(1,undefined,earlyRing)],42,0,true,1);
  assert.equal(g.frames.at(-1)!.table[1].life,36);
});
test('Draw engines Vito pays five mana for team lifelink and gains life on damage',()=>{
  const a=coloredOpening(0,{...plainsLand,colors:5},undefined,{...vito,p:2});
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(g.frames.find(f=>f.event.includes('grants lifelink with Vito'))?.round,5);
  assert.equal(g.stats[0].drained,2);
  assert.equal(g.frames.at(-1)!.table[0].life,42);
});
test('Draw engines Reservoir counts spells cast before it entered and resets on a new turn',()=>{
  const a=opening(0,undefined,reservoir,blocker,blocker);
  drawAt(a,8,blocker);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.frames.at(-1)!.table[0].life,44);
  const b=opening(0,undefined,reservoir,fixture(approach,'{1}{W}',2,'Sorcery'),quick('Revitalize',3));
  const h=simulate([b,blank],42,0,true,3);
  assert.ok(h.frames.some(f=>f.event.includes('pays 50 life')));
  assert.equal(h.winner,0);
});
test('Draw engines Idol draws once after tokens and can sacrifice for a colorless Eldrazi',()=>{
  const a=opening(0,undefined,idol,quick('Raise the Alarm',2));
  const g=simulate([a,blank],42,0,true,8);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('draws with Idol')).map(f=>f.round),[2]);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Eldrazi'));
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(idol.name));
});
test('Draw engines Henge discounts generic mana, taps for two green and triggers only for nontokens',()=>{
  const a=coloredOpening(0,{...plainsLand,colors:17},undefined,{...testBody('Giant',1,[1],8),text:'defender'},henge,testBody('Follow',2,[16,16]));
  drawAt(a,8,quick('Raise the Alarm',3));
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(resolveTurn(g,henge.name),2);
  assert.equal(resolveTurn(g,'Follow'),2);
  assert.equal(g.frames.at(-1)!.table[0].life,44);
  assert.equal(g.stats[0].draws,3);
  assert.deepEqual(g.frames.at(-1)!.table[0].counters,['Follow · 1 × +1/+1']);
});
test('Draw engines Frostfang gives attacking creatures deathtouch and draws per player hit',()=>{
  const a=opening(0,undefined,{...frostfang,p:1,t:4});
  const blocked=simulate([a,opening(1,undefined,blocker)],42,0,true,2);
  assert.equal(blocked.stats[1].deaths,1);
  assert.equal(blocked.stats[0].draws,1);
  const unblocked=simulate([a,blank],42,0,true,2);
  assert.equal(unblocked.stats[0].draws,2);
});

const gamble=fixture('Gamble','{R}',1,'Sorcery');
const fabricate=fixture('Fabricate','{2}{U}',3,'Sorcery');
const intent=fixture('Diabolic Intent','{1}{B}',2,'Sorcery');
const rotation=fixture('Crop Rotation','{G}',1,'Instant');
const harrow=fixture('Harrow','{2}{G}',3,'Instant');
const mapCard=relic('Expedition Map',1);
const landTax=fixture('Land Tax','{W}',1);
const sanctuary=fixture('Mystic Sanctuary','',0,'Land — Island');
const islandLand=fixture('Island','',0,'Basic Land — Island');
const academy=legendLand('Academy Ruins');
const hall=legendLand("Hall of Heliod's Generosity");
const tower=legendLand('Phyrexian Tower');
const ruin=fixture('Buried Ruin','',0,'Land');
const market=fixture('High Market','',0,'Land');
const bombardment=fixture('Goblin Bombardment','{W}',1);
const marauder=witness('Accursed Marauder',2,'Creature — Zombie Warrior','When this creature enters, each player sacrifices a nontoken creature of their choice.');
const trader=witness('Warren Soultrader',1,'Creature — Zombie Goblin Wizard','Pay 1 life, Sacrifice another creature: Create a Treasure token.');
const anger=witness('Anger',4,'Creature — Incarnation','Haste. As long as this card is in your graveyard and you control a Mountain, creatures you control have haste.');
test('Search and sacrifice handlers require the right types and layouts',()=>{
  for(const c of [gamble,fabricate,intent,rotation,harrow,mapCard,landTax,sanctuary,academy,hall,tower,ruin,market,bombardment,marauder,trader,anger]) {
    assert.equal(c.proxy,false,c.name);
    assert.ok(fixture(c.name,'{G}',1,'Planeswalker').proxy,c.name);
  }
  assert.ok(quick(intent.name).proxy);
  assert.ok(fixture('Harrow','{2}{G}',3,'Sorcery').proxy);
  assert.ok(piece({...cards[0],name:'Expedition Map',layout:'modal_dfc',mana:'{1}',type:'Artifact',text:''}).proxy);
});
test('Search and sacrifice Fabricate takes only artifacts and shuffles even on a miss',()=>{
  for(const eligible of [true,false]) {
    const p=graveFixture();
    p.library.push(uprising);
    if(eligible) p.library.push(stone);
    let calls=0;
    p.rnd=()=>{ calls++; return 0; };
    assert.deepEqual(searchLibrary(p,fabricate,5),eligible?[stone.name]:[]);
    assert.deepEqual(p.hand,eligible?[stone]:[]);
    assert.equal(calls,3);
  }
});
test('Search and sacrifice Gamble can discard its own find before shuffling and replays deterministically',()=>{
  const p=graveFixture();
  p.hand=[stone];
  p.rnd=()=>0.99;
  const found=searchLibrary(p,gamble,7);
  assert.deepEqual(p.graveyard.map(c=>c.name),found);
  assert.deepEqual(p.hand,[stone]);
  const a=coloredOpening(0,redLand,undefined,gamble);
  const g=simulate([a,blank],42,0,true,1);
  assert.ok(g.frames.some(f=>f.event.includes('randomly discards')));
  assert.deepEqual({...g,frames:[],film:[]},simulate([a,blank],42,0,false,1));
  assert.deepEqual(g,simulate([a,blank],42,0,true,1));
});
test('Search and sacrifice Intent pays before Negate and is uncastable without a creature',()=>{
  for(const counter of [false,true]) {
    const a=coloredOpening(0,{...plainsLand,colors:5},undefined,intent,deathFuel);
    const b=opening(1,undefined,...counter?[quick('Negate')]:[]);
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[0].sacrifices,1);
    assert.equal(g.stats[0].searched,Number(!counter));
    assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Zombie'));
    const paid=g.frames.findIndex(f=>f.event.includes('sacrifices Doomed Dissenter'));
    assert.ok(paid>=0 && paid<g.frames.findIndex(f=>f.event.includes(counter?'counters':'finds')));
  }
  assert.equal(simulate([coloredOpening(0,swampLand,undefined,intent),blank],42,0,true,4).stats[0].spells,0);
});
test('Search and sacrifice Harrow pays a land up front and finds two ready basics only on resolution',()=>{
  for(const counter of [true,false]) {
    const a=coloredOpening(0,forestLand,undefined,harrow);
    const b=opening(1,undefined,...counter?[quick('Negate')]:[]);
    const g=simulate([a,b],42,0,true,3);
    assert.equal(g.stats[0].sacrifices,1);
    assert.equal(g.stats[0].searched,counter?0:2);
    assert.equal(g.frames.at(-1)!.table[0].lands,counter?2:4);
  }
  const a=coloredOpening(0,forestLand,undefined,harrow,testBody('Fresh',2,[16,16]));
  drawAt(a,8,testBody('Second',2,[16,16]));
  assert.equal(resolveTurn(simulate([a,blank],42,0,true,3),'Second'),3);
});
test('Search and sacrifice Map goes to hand while Rotation places a utility land directly',()=>{
  for(const c of [mapCard,rotation]) {
    const a=coloredOpening(0,forestLand,undefined,c);
    position(a,0,40,academy);
    const g=simulate([a,blank],42,0,true,c===mapCard?2:1);
    const end=g.frames.at(-1)!.table[0];
    assert.equal(g.stats[0].searched,1);
    assert.equal(g.stats[0].sacrifices,1);
    assert.equal(end.lands,c===mapCard?2:1);
    assert.ok(end.graveyard.includes(c.name));
    assert.ok(g.frames.some(f=>f.event.includes(c===mapCard?'Expedition Map and finds Academy Ruins':'with Crop Rotation · Academy Ruins')));
  }
});
test('Search and sacrifice Land Tax checks relative land counts during upkeep and finds basics only',()=>{
  for(const start of [0,1]) {
    const a=opening(0,undefined,landTax);
    position(a,0,14,academy);
    const g=simulate([a,opening(1,undefined)],42,start,true,2);
    assert.equal(g.stats[0].searched,start*3);
    if(start) assert.ok(g.frames.some(f=>f.event.includes('Plains, Plains, Plains with Land Tax')));
  }
});
test('Search and sacrifice Sanctuary requires three other Islands and returns spells to the top',()=>{
  for(const ready of [false,true]) {
    const a=coloredOpening(0,islandLand,undefined,{...quick('Raise the Alarm'),needs:[2]});
    position(a,0,ready?6:5,sanctuary);
    const g=simulate([a,blank],42,0,true,5);
    assert.equal(g.stats[0].recovered,Number(ready));
    assert.equal(g.stats[0].tokens,ready?4:2);
    if(ready) assert.ok(g.frames.some(f=>f.event.includes('puts Raise the Alarm on top with Mystic Sanctuary')));
  }
});
test('Search and sacrifice recursion lands use separate mana, honor colors and recover to the correct zone',()=>{
  for(const land of [academy,hall,ruin]) {
    const target=land===hall?lives:stone;
    const a=coloredOpening(0,{...plainsLand,colors:3},undefined,target);
    position(a,0,4,land);
    const b=opening(1,undefined,quick("Nature's Claim"));
    const g=simulate([a,b],42,0,true,3);
    assert.equal(g.stats[0].recovered,1,land.name);
    const end=g.frames.at(-1)!.table[0];
    assert.equal(end.lands,land===ruin?2:3);
    assert.equal(end.graveyard.includes(land.name),land===ruin);
    assert.ok(g.frames.some(f=>f.event.includes(land===ruin?'returns Mind Stone to hand':'on top with '+land.name)));
  }
  const a=position(opening(0,undefined,stone),0,4,academy);
  assert.equal(simulate([a,opening(1,undefined,quick("Nature's Claim"))],42,0,true,4).stats[0].recovered,0);
});
test('Search and sacrifice Tower cannot tap for colorless alongside its two black mana',()=>{
  for(const cost of [3,4]) {
    const a=position(opening(0,undefined,deathFuel,testBody('Payoff',cost,[4,4])),0,4,tower);
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.stats[0].sacrifices,Number(cost===3));
    assert.equal(resolveTurn(g,'Payoff'),cost===3?2:undefined);
  }
});
test('Search and sacrifice Soultrader pays life for a Treasure and cannot sacrifice itself',()=>{
  for(const other of [true,false]) {
    const a=opening(0,undefined,trader,testBody('Missing red',2,[8]),...other?[deathFuel]:[]);
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.frames.at(-1)!.table[0].life,other?39:40);
    assert.equal(g.stats[0].sacrifices,Number(other));
    assert.equal(resolveTurn(g,'Missing red'),other?2:undefined);
  }
});
test('Search and sacrifice Marauder chooses simultaneous nontoken sacrifices, including itself',()=>{
  const a=opening(0,undefined,quick('Raise the Alarm'),marauder);
  const b=opening(1,undefined,{...blocker,text:'indestructible|hexproof|defender'});
  const g=simulate([a,b],42,0,true,2);
  assert.deepEqual(g.stats.map(s=>s.sacrifices),[1,1]);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.creatures),[2,0]);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(marauder.name));
});
test('Search and sacrifice Market sacrifices a token while Bombardment removes a one-toughness blocker',()=>{
  // A life isn't worth a creature unless something else gains from it dying.
  for(const mourned of [false,true]) {
    const a=position(opening(0,undefined,quick('Raise the Alarm'),{...witness('Mourner'),cost:0,needs:[],text:'defender',said:mourned?'Whenever a creature you control dies, scry 1.':''}),0,4,market);
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.frames.at(-1)!.table[0].life,mourned?41:40);
  }
  const b=opening(0,undefined,bombardment,quick('Raise the Alarm',2));
  const h=simulate([b,opening(1,undefined,{...blocker,t:1})],42,0,true,2);
  assert.equal(h.stats[0].sacrifices,1);
  assert.equal(h.stats[1].deaths,1);
  assert.ok(h.frames.some(f=>f.event.includes('deals 1 damage to Wall with Goblin Bombardment')));
});
test('Search and sacrifice Anger grants haste from the graveyard only with a Mountain',()=>{
  for(const mountain of [true,false]) {
    const a=coloredOpening(0,mountain?{...redLand,colors:13}:{...plainsLand,colors:13},undefined,fixture('Entomb','{B}',1,'Instant'),testBody('Runner',2,[1],3));
    position(a,0,24,anger);
    const g=simulate([a,blank],42,0,true,2);
    assert.ok(g.frames.at(-1)!.table[0].graveyard.includes('Anger'));
    assert.equal(g.stats[0].damage,mountain?3:0);
  }
});
test('Search and sacrifice Academy Ruins triggers Tormod and the recovered card is the next draw',()=>{
  const leader={...blocker,name:'Tormod, the Desecrator',cost:2};
  const a=position(coloredOpening(0,{...plainsLand,colors:3},undefined,stone,leader),0,5,academy);
  const b=opening(1,undefined,quick("Nature's Claim"));
  const g=simulate([a,b],42,0,true,4);
  assert.equal(g.stats[0].recovered,1);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(g.frames.filter(f=>f.event==='A casts Mind Stone.').length,2);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Zombie'));
});
test('Search and sacrifice a countered Rotation cannot trigger landfall for the missing land',()=>{
  const a=coloredOpening(0,{...forestLand,colors:17},undefined,baloths);
  drawAt(a,7,rotation);
  const g=simulate([a,opening(1,undefined,quick('Negate'))],42,0,true,2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].searched,0);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(g.frames.at(-1)!.table[0].lands,1);
});

import {tribalPayment} from '../src/playtest/tribal.ts';
const tribeLand=(name:string)=>fixture(name,'',0,'Land');
const halflingDork=witness('Delighted Halfling',1,'Creature — Halfling Citizen');
const primal=fixture('Ghalta, Primal Hunger','{10}{G}{G}',12,'Legendary Creature — Elder Dinosaur','Trample');
test('Tribal lands spend restricted mana only for the chosen type and Courtyard abilities',()=>{
  for(const name of ['Cavern of Souls','Secluded Courtyard','Unclaimed Territory']) {
    const card=tribeLand(name), pool=[{card,colors:32,spent:false,amount:1}];
    const state={artifacts:[],chosen:new Map([[card,'Knight']])};
    assert.equal(card.proxy,false);
    assert.equal(tribalPayment(state,pool,goblinMaker,[8],1),undefined);
    assert.equal(tribalPayment(state,pool,quick('Raise the Alarm'),[1],1),undefined);
    assert.equal(!!tribalPayment(state,pool,oneWhite(),[1],1,true),name==='Secluded Courtyard');
    assert.equal(tribalPayment(state,pool,oneWhite(),[32],1)?.protectedBy,undefined);
    assert.equal(tribalPayment(state,pool,oneWhite(),[],1)?.protectedBy,name==='Cavern of Souls'?name:undefined);
    const b=position(opening(1,undefined,testBody('Green Knight',1,[16])),1,3,card);
    const game=simulate([opening(0,undefined,quick('Essence Scatter')),b],42,0,true,1);
    assert.ok(game.frames.some(f=>f.event.includes('B chooses Knight for '+name)));
    assert.equal(game.stats[1].spells,1);
    assert.equal(game.frames.at(-1)!.table[1].creatures,name==='Cavern of Souls'?1:0);
  }
  assert.ok(fixture('Secluded Courtyard','{1}',1,'Sorcery').proxy);
});
test('Tribal Halfling protects a legendary spell and cannot fix a nonlegendary one',()=>{
  for(const legendary of [false,true]) {
    const a=opening(0,undefined,halflingDork,{...testBody('Green Knight',2,[1,16]),legendary});
    const g=simulate([a,opening(1,undefined,quick('Counterspell'))],42,0,true,2);
    assert.equal(resolveTurn(g,'Green Knight'),legendary?2:undefined);
    assert.equal(g.frames.at(-1)!.table[0].creatures,legendary?2:1);
  }
});
test('Tribal Three Tree City spends two other mana for a single color counted from creatures and tokens',()=>{
  for(const needs of [[16,16,16,16],[16,16,16,8],[16,16,16,16,16]]) {
    const big={...testBody('Big Goblin',needs.length,needs),subtypes:['Goblin']};
    const a=position(opening(0,undefined,goblinMaker,goblinMaker,big),0,5,legendLand('Three Tree City'));
    const g=simulate([a,blank],42,0,true,3);
    const legal=needs.length===4 && !needs.includes(8);
    assert.equal(resolveTurn(g,big.name),legal?3:undefined);
    assert.equal(g.frames.some(f=>f.event.includes('taps Three Tree City for 4 G')),legal);
    assert.deepEqual({...g,frames:[],film:[]},simulate([a,blank],42,0,false,3));
  }
});
test('Tribal Incubator discounts opposing creatures but preserves colored requirements',()=>{
  for(const needs of [[1],[1,1,1]]) {
    const a=opening(0,testBody('Leader',9,[1]),relic("Urza's Incubator",1));
    const b=opening(1,undefined,testBody('Rival',3,needs));
    const g=simulate([a,b],42,0,true,3);
    assert.equal(g.frames.find(f=>f.event.includes('B casts Rival'))?.round,needs.length);
  }
});
test('Tribal Horn puts a hit in hand without drawing and discounts its own creature',()=>{
  const a=opening(0,undefined,relic("Herald's Horn",1));
  drawAt(a,7,testBody('Hit',3,[1]));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Hit'),2);
  assert.ok(g.frames.some(f=>f.event.includes('reveals Hit')));
  assert.equal(g.stats[0].draws,1);
});
test('Tribal Banner draws on a countered cast, Discovery only on entry and attack',()=>{
  const a=opening(0,undefined,relic("Vanquisher's Banner",1),fixture('Kindred Discovery','{2}',2),testBody('Visitor',3,[1]));
  for(const counter of [true,false]) {
    const g=simulate([a,counter?opening(1,undefined,quick('Essence Scatter')):blank],42,0,true,4);
    assert.equal(g.frames.filter(f=>f.event.includes("draws with Vanquisher's Banner")).length,1);
    assert.equal(g.frames.filter(f=>f.event.includes('with Kindred Discovery on')).length,counter?0:2);
    assert.equal(g.frames.at(-1)!.table[0].power,counter?0:2);
  }
});
test('Tribal Patchwork Banner fixes mana and loses its bonus on removal',()=>{
  const a=opening(0,undefined,relic('Patchwork Banner',1),testBody('Visitor',3,[16]));
  for(const remove of [true,false]) {
    const g=simulate([a,remove?opening(1,undefined,quick("Nature's Claim",2)):blank],42,0,true,2);
    assert.equal(resolveTurn(g,'Visitor'),2);
    assert.equal(g.frames.at(-1)!.table[0].power,remove?1:2);
  }
});
test('Tribal Nexus includes off-type creatures and makes a changeling with spare mana',()=>{
  const a=opening(0,testBody('Knight leader',12,[1]),relic('Maskwood Nexus',1),relic('Patchwork Banner',1),goblinMaker);
  position(a,0,20,oneWhite());
  const g=simulate([a,blank],42,0,true,3);
  assert.ok(g.frames.some(f=>f.event.includes('chooses Knight for Patchwork Banner')));
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.frames.at(-1)!.table[0].power,goblinMaker.p+1+2+3);
});
test('Tribal Rhythm protects creatures and gives riot only to nontokens',()=>{
  const a=opening(0,undefined,fixture('Rhythm of the Wild','{1}',1),{...goblinMaker,cost:2});
  const g=simulate([a,opening(1,undefined,quick('Essence Scatter'))],42,0,true,2);
  assert.equal(g.frames.filter(f=>f.event.includes('with riot')).length,1);
  assert.equal(g.stats[0].damage,goblinMaker.p);
});
test('Tribal Ghalta counts total power but still requires two green mana',()=>{
  for(const land of [forestLand,plainsLand]) {
    const a=coloredOpening(0,land,primal,{...blocker,needs:[],p:10});
    assert.equal(resolveTurn(simulate([a,blank],42,0,true,2),primal.name),land===forestLand?2:undefined);
  }
});

const defense=(name:string)=>fixture(name,'{0}',0);
const freeAttacker=(p:number,text='')=>({...carrier(text,p),cost:0,needs:[]});
const arbiterCard=fixture('Silent Arbiter','{0}',0,'Artifact Creature — Construct');
const bairdCard=fixture('Baird, Steward of Argive','{0}',0,'Legendary Creature — Human Soldier','Vigilance');
const museCard=fixture('Windborn Muse','{0}',0,'Creature — Spirit','Flying');
const eventsOf=(g:ReturnType<typeof simulate>)=>g.frames.map(f=>f.event);
test('Defenses require supported card types and preserve flying and vigilance',()=>{
  for(const c of [museCard,bairdCard,arbiterCard]) assert.equal(c.kind,'body');
  assert.equal(museCard.text,'flying');
  assert.equal(bairdCard.text,'vigilance');
  for(const name of ['Ghostly Prison','Propaganda','Collective Restraint','Sphere of Safety',
    'Revenge of Ravens','Hissing Miasma','Blood Reckoning']) {
    assert.equal(defense(name).kind,'enchantment');
    assert.ok(fixture(name,'{1}',1,'Sorcery').proxy);
  }
  assert.equal(relic('Crawlspace',3).kind,'engine');
  assert.ok(defense('Crawlspace').proxy);
});
test('Defenses charge per attacker, keep the strongest attackers and stack across permanents',()=>{
  const a=opening(0,undefined,freeAttacker(1),freeAttacker(5,'unblockable'),freeAttacker(2));
  for(const card of [defense('Ghostly Prison'),defense('Propaganda'),museCard]) {
    const b=opening(1,undefined,card);
    const game=simulate([a,b],42,0,true,2);
    assert.equal(game.stats[0].damage,5,card.name);
    assert.ok(eventsOf(game).some(e=>e.includes('A pays 2 mana to attack B') && e.includes(card.name)));
    assert.deepEqual({...game,frames:[],film:[]},simulate([a,b],42,0,false,2));
  }
  const b=opening(1,undefined,defense('Ghostly Prison'),defense('Propaganda'));
  const g=simulate([a,b],42,0,true,4);
  assert.equal(g.stats[0].damage,5);
  assert.equal(eventsOf(g).filter(e=>e.includes('A holds back')).length,2);
  assert.ok(eventsOf(g).some(e=>e.includes('pays 4 mana to attack B')));
});
test('Defenses forbid tapping an attacker for its own tax but allow a held-back mana creature',()=>{
  const dork={...freeAttacker(1),colors:16};
  const b=opening(1,undefined,defense('Propaganda'),bairdCard);
  for(const other of [false,true]) {
    const a=opening(0,undefined,dork,...(other?[freeAttacker(5,'unblockable')]:[]));
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[0].damage,other?5:0);
    assert.equal(eventsOf(g).some(e=>e.includes('pays 3 mana to attack B')),other);
  }
});
test('Defenses count current enchantments for Sphere and distinct basic types for domain',()=>{
  const a=opening(0,undefined,freeAttacker(3),freeAttacker(2));
  const sphere=opening(1,undefined,defense('Sphere of Safety'),defense('Hissing Miasma'));
  const domain=opening(1,undefined,defense('Collective Restraint'));
  const dualType=fixture('Test dual','',0,'Land — Plains Forest','{T}: Add {W} or {G}.');
  const both=coloredOpening(1,dualType,undefined,defense('Collective Restraint'));
  for(const [seat,amount] of [[sphere,3],[domain,5],[both,3]] as const) {
    assert.equal(simulate([a,seat],42,0,true,2).stats[0].damage,amount);
  }
});
test('Defenses distinguish player-only effects from planeswalker protection and attack triggers',()=>{
  const a=opening(0,undefined,freeAttacker(4,'unblockable'));
  for(const card of [defense('Propaganda'),defense('Ghostly Prison'),museCard,defense('Collective Restraint'),
    bairdCard,defense('Sphere of Safety'),defense('Revenge of Ravens'),defense('Blood Reckoning'),defense('Hissing Miasma')]) {
    const b=opening(1,undefined,walkerSpell(jace),card);
    const g=simulate([a,b],42,0,true,2);
    const taxed=card===bairdCard || card.name==='Sphere of Safety';
    assert.equal(eventsOf(g).some(e=>e.includes('A pays 1 mana to attack '+jace)),taxed,card.name);
    assert.equal(g.stats[1].drained,['Revenge of Ravens','Blood Reckoning'].includes(card.name)?1:0,card.name);
    assert.equal(g.stats[0].damage,0);
    assert.ok(g.frames.at(-1)!.table[1].graveyard.includes(jace));
  }
});
test('Defenses resolve life loss for each declared creature even when attacks are blocked',()=>{
  const a=opening(0,undefined,freeAttacker(1),freeAttacker(1));
  const b=opening(1,undefined,defense('Revenge of Ravens'),defense('Hissing Miasma'),blocker);
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[1].drained,4);
  assert.equal(g.stats[0].damage,1);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[36,41]);
});
test('Defenses let the pilot choose a different opponent without paying the first tax',()=>{
  const a=opening(0,undefined,freeAttacker(5),freeAttacker(2));
  const b=opening(1,undefined,defense('Ghostly Prison'));
  const g=simulate([a,b,blank],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes('A attacks C with 2')));
  assert.ok(!eventsOf(g).some(e=>e.includes('A pays')));
  assert.equal(g.stats[0].damage,7);
});
test('Defenses end immediately when the enchantment is removed',()=>{
  const a=opening(0,undefined,freeAttacker(4),freeAttacker(2),quick("Nature's Claim",2));
  const b=opening(1,undefined,defense('Ghostly Prison'));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].damage,6);
  assert.ok(!eventsOf(g).some(e=>e.includes('pays 2 mana to attack')));
});
test('Defenses limit attacks with Crawlspace and apply Silent Arbiter to menace and all seats',()=>{
  const a=opening(0,undefined,freeAttacker(2),freeAttacker(3),freeAttacker(5,'menace'));
  const b=opening(1,undefined,relic('Crawlspace',1));
  assert.equal(simulate([a,b],42,0,true,2).stats[0].damage,8);
  const d=opening(1,undefined,arbiterCard,blocker);
  const g=simulate([a,d],42,0,true,2);
  assert.equal(g.stats[0].damage,5);
  assert.ok(eventsOf(g).some(e=>e.includes('A attacks B with 1') && e.includes('0 blocked')));
  const c=opening(2,undefined,arbiterCard);
  assert.equal(simulate([a,blank,c],42,0,true,2).stats[0].damage,5);
});
test('Defenses make a pilot stop before an attack trigger would cost its last life',()=>{
  const a=opening(0,undefined,freeAttacker(1));
  const b=opening(1,undefined,defense('Hissing Miasma'),blocker);
  const game=simulate([a,b],42,0,true,41);
  assert.equal(game.stats[1].drained,39);
  assert.equal(game.frames.at(-1)!.table[0].life,1);
  assert.ok(eventsOf(game).some(e=>e.includes('A holds back against B · Hissing Miasma')));
});

const guardNames=['Boros Charm',"Dawn's Truce",'Unbreakable Formation','Your Temple Is Under Attack',
  'Rootborn Defenses',"Loran's Escape",'Sheltering Light','Withstand Death',"Gaea's Gift",'Take Up the Shield'];
const guardWall={...blocker,p:8,t:8};
test('Safeguards require instant cards, normal layouts and supported costs',()=>{
  for(const name of guardNames) {
    assert.equal(quick(name).kind,'guard',name);
    assert.ok(fixture(name,'{1}',1,'Artifact').proxy);
    assert.ok(piece({...cards[0],name,type:'Instant',mana:'{W}',layout:'split',text:''}).proxy);
  }
});
test('Safeguards distinguish a team wipe from single-creature protection and scry after resolution',()=>{
  for(const [i,name] of guardNames.entries()) {
    const a=opening(0,undefined,guardWall,blocker,quick(name,2));
    const b=opening(1,undefined,wrath);
    const g=simulate([a,b],42,0,true,4);
    assert.equal(g.stats[0].saves,1,name);
    assert.equal(g.frames.at(-1)!.table[0].creatures,i<5?2:1,name);
    assert.equal(eventsOf(g).some(x=>x.includes('scries 1 with '+name)),[5,6].includes(i));
    assert.equal(g.frames.at(-1)!.table[0].counters.length,i>=8?1:0);
    assert.equal(g.stats[1].draws,name==="Dawn's Truce"?5:4);
    assert.deepEqual({...g,frames:[],film:[]},simulate([a,b],42,0,false,4));
  }
});
test('Safeguards hold indestructibility against exile, mass bounce and toughness loss',()=>{
  for(const effect of [farewell,fixture('Toxic Deluge','{2}{W}',3,'Sorcery'),{...rift,needs:[1]}]) {
    const a=opening(0,undefined,guardWall,{...blocker,t:5},quick('Boros Charm'));
    const turns=effect===farewell?6:effect.name==='Toxic Deluge'?3:7;
    const foe=position(opening(1,undefined),1,6+turns,effect);
    const g=simulate([a,foe],42,0,true,turns);
    assert.ok(eventsOf(g).some(e=>e.includes('B casts '+effect.name)));
    assert.equal(g.stats[0].responses,0,effect.name);
    assert.equal(g.frames.at(-1)!.table[0].creatures,0,effect.name);
  }
});
test('Safeguards protect against targeted exile only with hexproof and Truce need not promise a gift',()=>{
  for(const name of ["Dawn's Truce","Gaea's Gift","Loran's Escape",'Withstand Death','Boros Charm']) {
    const a=opening(0,undefined,guardWall,quick(name));
    const g=simulate([a,opening(1,undefined,quick('Swords to Plowshares',2))],42,0,true,2);
    const hex=!['Withstand Death','Boros Charm'].includes(name);
    assert.equal(g.stats[0].saves,Number(hex),name);
    assert.equal(g.frames.at(-1)!.table[0].creatures,Number(hex),name);
    assert.equal(g.stats[1].draws,2);
  }
});
test('Safeguards resolve a promised gift only after Dawn’s Truce survives the stack',()=>{
  const a=opening(0,undefined,guardWall,quick("Dawn's Truce"));
  const b=position(opening(1,undefined,quick('Negate')),1,10,{...wrath,cost:3});
  const g=simulate([a,b],42,0,true,4);
  assert.ok(eventsOf(g).some(e=>e.includes('promises B a card')));
  assert.equal(g.stats[1].draws,4);
  assert.equal(g.stats[0].saves,0);
  assert.equal(g.frames.at(-1)!.table[0].creatures,0);
});
test('Safeguards populate before protection and spare the new token from Blasphemous Act',()=>{
  const a=opening(0,guardWall,goblinMaker,quick('Rootborn Defenses',2));
  const b=opening(1,undefined,fixture('Blasphemous Act','{8}{W}',9,'Sorcery'));
  const g=simulate([a,b],42,0,true,6);
  assert.ok(eventsOf(g).some(e=>e.includes('populates')));
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.frames.at(-1)!.table[0].creatures,4);
  assert.equal(g.stats[0].deaths,0);
});
test('Safeguards extend to mana rocks during overload, while creature-only protection stays in hand',()=>{
  for(const name of ['Heroic Intervention','Boros Charm',"Dawn's Truce","Loran's Escape",'Unbreakable Formation']) {
    const a=opening(0,undefined,stone,relic('Sol Ring',1),quick(name));
    const foe=position(coloredOpening(1,redLand,undefined),1,11,blast);
    const g=simulate([a,foe],42,0,true,5);
    assert.ok(eventsOf(g).some(e=>e.includes('Vandalblast with overload')));
    const losses=g.frames.at(-1)!.table[0].graveyard.filter(n=>[stone.name,'Sol Ring'].includes(n));
    assert.equal(losses.length,name==='Unbreakable Formation'?2:name==="Loran's Escape"?1:0,name);
  }
});
test('Safeguards grant double strike after blocks and let Boros Charm finish a low-life opponent',()=>{
  const a=opening(0,undefined,freeAttacker(6),quick('Boros Charm'));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].damage,12);
  assert.ok(eventsOf(g).some(e=>e.includes('grants double strike')));
  const b=drawAt(opening(0,undefined,freeAttacker(36)),8,quick('Boros Charm'));
  const finish=simulate([b,blank],42,0,true,3);
  assert.equal(finish.reason,'Boros Charm');
});
test('Safeguards distinguish addendum during a main phase and the Temple draw mode',()=>{
  const a=opening(0,undefined,freeAttacker(1),freeAttacker(1),freeAttacker(1));
  drawAt(a,7,quick('Unbreakable Formation'));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].damage,6);
  assert.equal(g.frames.at(-1)!.table[0].counters.length,3);
  const b=opening(0,undefined,quick('Your Temple Is Under Attack'));
  const other=simulate([b,blank],42,0,true,1);
  assert.deepEqual(other.stats.map(x=>x.draws),[2,3]);
});
test('Safeguards protect the player from targeted burn for one turn without preventing combat damage',()=>{
  const a=opening(0,undefined,quick("Dawn's Truce"));
  const b=opening(1,undefined,quick('Lightning Bolt'),quick('Lightning Bolt'),freeAttacker(2));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.frames.at(-1)!.table[0].life,35);
  assert.equal(g.stats[0].responses,1);
  assert.equal(g.stats[1].draws,2);
});
test('Safeguards stop Boros Charm targeting a walker with hexproof, while indestructible cannot save loyalty',()=>{
  for(const name of ["Dawn's Truce",'Boros Charm']) {
    const a=opening(0,undefined,quick('Boros Charm',2));
    const b=opening(1,undefined,{...walkerSpell(jace),cost:0,needs:[]},quick(name));
    const game=simulate([a,b],42,0,true,2);
    assert.equal(game.frames.at(-1)!.table[1].walkers.length,Number(name==="Dawn's Truce"));
    assert.equal(game.stats[1].responses,Number(name==="Dawn's Truce"));
  }
});
test('Safeguards protect current permanents from follow-up removal and expire on the next turn',()=>{
  const a=opening(0,undefined,{...guardWall,cost:2},stone,quick('Heroic Intervention'));
  const foe=position(opening(1,undefined,quick('Terminate',3)),1,9,{...quick("Nature's Claim"),needs:[],cost:0});
  const g=simulate([a,foe],42,0,true,4);
  assert.equal(g.stats[0].saves,1);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(stone.name));
  assert.equal(g.frames.find(f=>f.event.includes("B casts Nature's Claim"))?.round,4);
});
test('Safeguards exclude creatures arriving after Formation resolves',()=>{
  const a=opening(0,undefined,freeAttacker(1),freeAttacker(1),freeAttacker(1));
  drawAt(a,7,quick('Unbreakable Formation',3));
  drawAt(a,8,{...freeAttacker(6,'haste'),name:'Late attacker'});
  const b=opening(1,undefined,{...blocker,p:7,t:20,cost:2});
  const game=simulate([a,b],42,0,true,3,false,true);
  assert.equal(resolveTurn(game,'Unbreakable Formation'),3);
  assert.ok(eventsOf(game).findIndex(e=>e.includes('casts Unbreakable Formation'))<eventsOf(game).findIndex(e=>e.includes('casts Late attacker')));
  assert.ok(game.frames.at(-1)!.table[0].graveyard.includes('Late attacker'));
});

import {blink,conceal,convoke,escapes,ghostway,interlude,protection,rebound,slip} from '../src/playtest/evasion.ts';
const phaseCaptain={...guardWall,text:"",p:2,name:'Watch captain',drawOnEntry:true};
const lateSpell=(turn:number,c:Piece)=>position(opening(1,undefined),1,turn+6,c);
test('Phasing and blink handlers reject mismatched types and split layouts',()=>{
  assert.equal(escapes.size,10);
  for(const name of escapes) {
    assert.equal(quick(name).kind,'escape',name);
    assert.ok(fixture(name,'{1}',1,'Enchantment').proxy);
    assert.ok(piece({...cards[0],name,type:'Instant',mana:'{W}',layout:'split',text:''}).proxy);
  }
});
test('Phasing preserves attachments, counters and commander identity without a second entry',()=>{
  for(const name of [protection,conceal,slip]) {
    const a=opening(0,phaseCaptain,aura('Holy Strength'),item('Bonesplitter',1),quick(name));
    const b=lateSpell(5,quick('Swords to Plowshares'));
    const g=simulate([a,b],42,0,true,6);
    const off=g.frames.find(f=>f.event.includes('phases out'))!.table[0];
    const back=g.frames.find(f=>f.event.includes('phases in'))!.table[0];
    assert.equal(off.creatures,0);
    assert.equal(off.auras.length+off.equipment.length,0);
    assert.equal(off.lands,name===protection?0:5);
    assert.equal(back.creatures,1);
    assert.equal(back.auras.length,1);
    assert.equal(back.equipment.length,1);
    assert.equal(back.counters.length,Number(name===slip));
    assert.equal(g.stats[0].draws,6);
    assert.equal(g.stats[0].deaths,0);
    assert.equal(g.frames.at(-1)!.table[0].exile.includes(name),name===protection);
    assert.deepEqual({...g,frames:[],film:[]},simulate([a,b],42,0,false,6));
  }
});
test('Phasing survives Farewell with tokens and mana rocks, without exiling or creating them again',()=>{
  for(const name of [protection,conceal]) {
    const a=opening(0,undefined,goblinMaker,stone,quick(name));
    const g=simulate([a,lateSpell(6,farewell)],42,0,true,7);
    const off=g.frames.find(f=>f.event.includes('casts Farewell'))!.table[0];
    assert.equal(off.creatures,0);
    assert.ok(!off.board.some(x=>x.includes(stone.name)));
    const back=g.frames.find(f=>f.event.includes('phases in'))!.table[0];
    assert.equal(back.creatures,2);
    assert.ok(back.board.some(x=>x.includes(stone.name)));
    assert.equal(g.stats[0].tokens,1);
    assert.equal(g.stats[0].deaths,0);
  }
});
test('Phasing convokes with summoning sick white creatures but cannot use a mana creature twice',()=>{
  const white={card:{...oneWhite(),white:true},tapped:false};
  const green={card:{...oneWhite(),white:false,printedColors:16,colors:16},tapped:false};
  const mana={unit:green,amount:1,colors:16,spent:false};
  assert.equal(convoke([white,green],[mana],[1],3),undefined);
  assert.equal(convoke([white,green],[mana],[1,1],2),undefined);
  assert.equal(convoke([{...white,tapped:true}],[],[1],1),undefined);
  const a=opening(0,undefined,{...freeAttacker(8,'defender'),white:true},{...freeAttacker(1,'defender'),white:true},
    fixture(conceal,'{2}{W}{W}',4,'Instant'));
  const g=simulate([a,lateSpell(2,{...wrath,cost:2})],42,0,true,3);
  assert.ok(eventsOf(g).some(e=>e.includes('convokes with 2 creatures')));
  assert.equal(g.stats[0].deaths,0);
});
test('Phasing protects life from lethal commander combat and expires at the next untap',()=>{
  const a=opening(0,undefined,quick(protection));
  const b=opening(1,carrier('',22));
  const g=simulate([a,b],42,0,true,3);
  const off=g.frames.find(f=>f.event.includes('phases out'))!.table[0];
  assert.ok(off.board.includes('Life total locked'));
  assert.equal(off.life,40);
  assert.equal(g.stats[1].damage,22);
  assert.equal(g.reason,'21 commander damage');
  assert.equal(g.round,3);
});
test('Phasing countered protection goes to the graveyard and leaves the board exposed',()=>{
  const a=opening(0,undefined,guardWall,quick(protection));
  const b=position(opening(1,undefined,quick('Negate')),1,10,{...wrath,cost:3});
  const g=simulate([a,b],42,0,true,4);
  assert.equal(g.stats[0].saves,0);
  assert.equal(g.stats[0].deaths,1);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(protection));
});
test('Phasing blink effects create new creatures, retrigger entry and detach Auras',()=>{
  for(const name of blink) {
    const a=opening(0,{...phaseCaptain,subtypes:['Spirit']},aura('Holy Strength'),quick(name));
    const g=simulate([a,lateSpell(3,quick('Terminate'))],42,0,true,4);
    const end=g.frames.at(-1)!.table[0];
    assert.equal(end.creatures,1,name);
    assert.equal(end.auras.length,0,name);
    assert.ok(end.graveyard.includes('Holy Strength'));
    assert.equal(g.stats[0].deaths,0);
    assert.equal(g.stats[0].draws,5+Number(name==='Blur' || name===rebound),name);
    assert.equal(end.counters.length,Number(name==='Essence Flux'));
    assert.equal(eventsOf(g).filter(x=>x.includes('with rebound')).length,Number(name===rebound));
    assert.ok(end.graveyard.includes(name));
  }
});
test('Phasing delayed exile returns creatures at the end step, while an immediate blink cannot dodge a wipe',()=>{
  for(const name of [ghostway,interlude,...blink]) {
    const a=opening(0,undefined,{...phaseCaptain,p:8,drawOnEntry:false},goblinMaker,quick(name));
    const g=simulate([a,lateSpell(4,wrath)],42,0,true,4);
    const delayed=!blink.includes(name);
    const end=g.frames.at(-1)!.table[0];
    assert.equal(g.stats[0].responses,Number(delayed),name);
    assert.equal(end.creatures,delayed?3:0,name);
    assert.equal(g.stats[0].deaths,name===ghostway?0:name===interlude?1:3,name);
    if(delayed) {
      const during=g.frames.find(f=>f.event.includes('casts Wrath'))!.table[0];
      assert.ok(during.exile.includes(phaseCaptain.name));
      assert.equal(end.exile.length,0);
      assert.equal(g.stats[0].tokens,2);
    }
  }
});
test('Phasing Teferi locks life through a third player’s turn and excludes that seat from drain totals',()=>{
  const a=opening(0,undefined,guardWall,quick(protection));
  const b=lateSpell(4,wrath);
  const c=position(coloredOpening(2,swampLand,undefined),2,10,exsanguinate);
  const g=simulate([a,b,c],42,0,true,4);
  assert.equal(g.stats[2].drained,2);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[40,38,42]);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('Life total locked'));
});
test('Phasing Slip Out the Back can stop a lethal attacker and returns it with its counter',()=>{
  const a=opening(0,carrier('',21));
  const b=opening(1,undefined,quick(slip));
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[1].stopped,1);
  assert.equal(g.stats[0].damage,22);
  assert.equal(g.round,3);
  assert.equal(g.reason,'21 commander damage');
});
test('Phasing shroud stops targeted protection but not Ghostway or Teferi',()=>{
  for(const name of [slip,conceal,protection,interlude,ghostway]) {
    const a=opening(0,undefined,{...guardWall,text:'shroud|defender'},quick(name));
    const g=simulate([a,lateSpell(4,wrath)],42,0,true,5);
    assert.equal(g.stats[0].deaths,Number(name!==protection && name!==ghostway),name);
  }
});
test('Phasing Clever Concealment leaves lands behind and dodges overloaded bounce',()=>{
  const a=opening(0,undefined,guardWall,stone,quick(conceal));
  const b=lateSpell(7,{...rift,needs:[1]});
  const g=simulate([a,b],42,0,true,8);
  const frame=g.frames.find(f=>f.event.includes('casts Cyclonic Rift with overload'))!;
  assert.equal(frame.table[0].lands,7);
  assert.equal(frame.table[0].creatures,0);
  assert.equal(g.frames.at(-1)!.table[0].creatures,1);
  assert.equal(eventsOf(g).filter(e=>e.includes('A casts Wall')).length,1);
});
test('Phasing Ephemerate can reuse a draw trigger and casts from exile only once',()=>{
  const a=opening(0,undefined,{...phaseCaptain,text:'defender'},quick(rebound));
  const g=simulate([a,blank],42,0,true,4);
  assert.equal(g.stats[0].draws,6);
  assert.equal(g.stats[0].spells,3);
  assert.equal(g.stats[0].responses,0);
  assert.equal(eventsOf(g).filter(e=>e.includes('casts Ephemerate from exile')).length,1);
  assert.deepEqual(g.frames.at(-1)!.table[0].graveyard,[rebound]);
  assert.deepEqual({...g,frames:[],film:[]},simulate([a,blank],42,0,false,4));
});

import { acolyte, circle, coffers, devotionTo, elder, filterAbility, filters, hues, kami,
  marwyn, nykthos, producers, sanctum, stronghold, tender } from '../src/playtest/acceleration.ts';
const manaBody=(name:string,color=16)=>({...witness(name,1,'Creature — Elf Druid',name===elder?'Vigilance':''),
  printedColors:color,white:!!(color&1),needs:[],p:1,t:2});
const fixedMana=(colors:number,amount=1)=>({colors,amount,spent:false});
test('Acceleration recognizes the land cycle and producer types and handles a printed zero toughness Elder',()=>{
  for(const name of [coffers,stronghold,...filters.keys()]) {
    assert.equal(tribeLand(name).proxy,false,name);
    assert.ok(legendLand(name).proxy);
  }
  for(const name of [nykthos,sanctum]) {
    assert.equal(legendLand(name).proxy,false,name);
    assert.ok(tribeLand(name).proxy);
  }
  for(const name of producers) {
    assert.equal(manaBody(name).proxy,false,name);
    assert.ok(quick(name).proxy);
  }
  const tree=piece({...cards[0],name:elder,mana:'{1}{G}{W}',mv:3,type:'Creature — Treefolk Druid',
    colors:17,power:'0',toughness:'0',text:'Vigilance'});
  assert.equal(tree.proxy,false);
  assert.equal(tree.p,0);
  assert.equal(tree.text,'vigilance');
});
test('Acceleration filters require a matching input and make any of three pairs or ordinary colorless',()=>{
  assert.equal(filters.size,10);
  for(const [name,mask] of filters) {
    const [a,b]=hues.filter(bit=>mask&bit);
    const land={...fixedMana(32),activation:filterAbility(mask)};
    const wrong=hues.find(bit=>!(mask&bit))!;
    assert.deepEqual(payment([land],[32],1)?.used,[0]);
    assert.equal(payment([land],[a],1),undefined);
    assert.equal(payment([land,fixedMana(wrong)],[a,b],2),undefined);
    for(const needs of [[a,a],[a,b],[b,b]]) for(const color of [a,b]) {
      const paid=payment([land,fixedMana(color)],needs,2)!;
      assert.equal(new Set(paid.used).size,2,name);
      assert.equal(paid.floating?.length,0);
      assert.equal(payment([land,fixedMana(color)],needs,3),undefined);
    }
    const seat=position(coloredOpening(0,{...plainsLand,colors:a},undefined,testBody('Filtered',2,[b,b])),0,3,tribeLand(name));
    const g=simulate([seat,blank],42,0,true,2);
    assert.equal(resolveTurn(g,'Filtered'),2,name);
    assert.ok(eventsOf(g).some(e=>e.includes('taps '+name+' for ')));
  }
});
test('Acceleration filters chain without tapping twice or losing the unused color',()=>{
  const first={...fixedMana(32),activation:filterAbility(3)};
  const second={...fixedMana(32),activation:filterAbility(6)};
  const pool=[fixedMana(1),first,second];
  const pay=payment(pool,[4,4,1],3)!;
  assert.equal(pay.taps?.length,2);
  assert.deepEqual([...pay.used].sort(),[0,1,2]);
  assert.equal(payment(pool,[4,4,4],3),undefined);
  assert.deepEqual(payment([first,fixedMana(1)],[2],1)?.floating,[1]);
  assert.deepEqual(payment([first,{...fixedMana(1),lifeCost:1}],[2,2],2)?.life,1);
  assert.ok(pool.every(x=>!x.spent));
});
test('Acceleration Coffers pays two other mana, scales with Swamps and funds maximum X',()=>{
  const a=position(coloredOpening(0,swampLand,undefined),0,3,tribeLand(coffers));
  drawAt(a,11,exsanguinate);
  const game=simulate([a,blank],42,0,true,6);
  assert.ok(eventsOf(game).some(e=>e.includes('taps Cabal Coffers for 5 B')));
  assert.ok(eventsOf(game).some(e=>e.includes('X = 6 for Exsanguinate')));
  assert.equal(game.stats[0].drained,6);
  assert.deepEqual({...game,frames:[],film:[]},simulate([a,blank],42,0,false,6));
  const noSwamps=coloredOpening(0,tribeLand(coffers),undefined,testBody('Not free',1,[]));
  assert.equal(simulate([noSwamps,blank],42,0,true,3).stats[0].spells,0);
});
test('Acceleration Urborg adds Swamps including Coffers itself, Stronghold only counts basics',()=>{
  const other=position(opening(1,undefined),1,3,urborg);
  for(const name of [coffers,stronghold]) {
    const a=position(opening(0,undefined,testBody('Large',8,Array(8).fill(4))),0,3,tribeLand(name));
    const game=simulate([a,other],42,0,true,6);
    assert.equal(resolveTurn(game,'Large'),name===coffers?6:undefined);
    if(name===coffers) assert.ok(eventsOf(game).some(e=>e.includes('taps '+name+' for 6 B')));
    else {
      const seven=position(opening(0,undefined,testBody('Seven',7,Array(7).fill(4))),0,3,tribeLand(stronghold));
      const paid=simulate([seven,other],42,0,true,6);
      assert.equal(resolveTurn(paid,'Seven'),6);
      assert.ok(eventsOf(paid).some(e=>e.includes('taps Cabal Stronghold for 5 B')));
    }
  }
});
test('Acceleration Nykthos counts hybrid devotion once per color and cannot split an activation',()=>{
  const hybrid={...testBody('Hybrid',1,[17]),text:'defender'};
  const devotion={...testBody('Three symbols',3,[1,1,1]),text:'defender'};
  assert.equal(devotionTo([hybrid,devotion],1),4);
  assert.equal(devotionTo([hybrid,devotion],16),1);
  for(const needs of [[1,1,1,1,1],[1,1,1,1,16]]) {
    const a=position(opening(0,undefined,hybrid,devotion,testBody('Devoted',5,needs)),0,6,legendLand(nykthos));
    const game=simulate([a,blank],42,0,true,4);
    assert.equal(resolveTurn(game,'Devoted'),needs.includes(16)?undefined:4);
  }
});
test('Acceleration Sanctum counts attached Auras and enchantments but cannot tap on an empty board',()=>{
  const a=position(opening(0,oneWhite(),aura('Holy Strength'),defense('Propaganda'),testBody('Prayer',4,[1,1,1,1])),0,5,legendLand(sanctum));
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(resolveTurn(g,'Prayer'),3);
  assert.equal(simulate([coloredOpening(0,legendLand(sanctum),undefined,oneWhite()),blank],42,0,true,2).stats[0].spells,0);
});
test('Acceleration Bloom Tender and Elder use distinct permanent colors, excluding offered mana and repeated colors',()=>{
  for(const name of [tender,elder]) for(const needs of [[2,4,16],[2,2,16],[2,8,16]]) {
    const body={...manaBody(name,name===elder?17:16),p:name===elder?0:1,text:'defender'};
    const multi={...freeAttacker(1,'defender'),printedColors:6};
    const seat=opening(0,undefined,body,multi,testBody('Rainbow',3,needs));
    const game=simulate([seat,blank],42,0,true,2);
    assert.equal(resolveTurn(game,'Rainbow'),needs[1]===4?2:undefined,name);
    if(name===elder) assert.equal(game.frames.at(-1)!.table[0].power,5+Number(needs[1]===4));
  }
});
test('Acceleration Kami increases counter placement and taps for one color based on current power',()=>{
  for(const needs of [[8,8,8],[8,8,4]]) {
    const a=opening(0,{...manaBody(kami),t:4},quick('Snakeskin Veil'),testBody('Burst',3,needs));
    const g=simulate([a,lateSpell(2,quick('Terminate'))],42,0,true,3);
    assert.equal(g.frames.at(-1)!.table[0].counters[0],kami+' · 2 × +1/+1');
    assert.equal(resolveTurn(g,'Burst'),needs.includes(4)?undefined:3);
  }
});
test('Acceleration Marwyn counts other Elves including tokens and Circle counts all creatures',()=>{
  const elves=opening(0,undefined,manaBody(marwyn),quick('Elven Ambush',2),testBody('Two',2,[16,16]));
  const game=simulate([elves,blank],42,0,true,2);
  assert.equal(game.stats[0].tokens,1);
  assert.equal(resolveTurn(game,'Two'),2);
  for(const name of [marwyn,circle]) {
    const a=opening(0,undefined,manaBody(name),{...goblinMaker,subtypes:['Elf']},testBody('Green payoff',3,[16,16,16]));
    const g=simulate([a,blank],42,0,true,3);
    assert.equal(resolveTurn(g,'Green payoff'),name===circle?2:undefined);
    if(name===marwyn) assert.deepEqual(g.frames.at(-1)!.table[0].counters,[marwyn+' · 1 × +1/+1']);
  }
});
test('Acceleration Acolyte uses green mana symbols on permanents, not green creatures or lands',()=>{
  const a=opening(0,undefined,{...manaBody(acolyte),needs:[17]},
    {...freeAttacker(1,'defender'),printedColors:16},testBody('Two green',2,[16,16]));
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(resolveTurn(g,'Two green'),undefined);
  const b=opening(0,undefined,{...manaBody(acolyte),needs:[17]},oneWhite(),testBody('Two green',2,[16,16]));
  position(b,0,1,{...oneWhite(),needs:[17]});
  assert.equal(resolveTurn(simulate([b,blank],42,0,true,3),'Two green'),2);
});
test('Acceleration floating mana excludes colors already spent across multiple large producers',()=>{
  const pool=[fixedMana(16,2),fixedMana(4,2)];
  assert.deepEqual(payment(pool,[16,16,4],3)?.floating,[4]);
  assert.deepEqual(payment(pool,[4,4,16],3)?.floating,[16]);
  const city={...fixedMana(32),activation:{cost:2,outputs:[{colors:4,amount:4}]}};
  const paying=[city,fixedMana(32,2),fixedMana(16,2)];
  const plan=payment(paying,[16,16,4,4,4],5)!;
  assert.deepEqual(plan.floating,[4]);
  assert.equal(plan.used.length,3);
  assert.equal(payment([city,fixedMana(32)],[4],1),undefined);
  assert.equal(payment([city,fixedMana(32,2)],[32,4],2),undefined);
});
test('Acceleration a second spell can spend Bloom Tender’s unused colors, but cannot tap it twice',()=>{
  const multi={...freeAttacker(1,'defender'),printedColors:6};
  const a=opening(0,undefined,manaBody(tender),multi,testBody('First',2,[2,4]));
  drawAt(a,7,testBody('Second',1,[16]));
  const g=simulate([a,blank],42,0,true,2);
  for(const name of ['First','Second']) assert.equal(resolveTurn(g,name),2);
  drawAt(a,7,testBody('Second',1,[2]));
  assert.equal(resolveTurn(simulate([a,blank],42,0,true,2),'Second'),undefined);
});

import {archangel,cave,dryad,fair,fertile,haven,karnLand,landAuras,minas,muse,sprawl,treasureVault,wolfRun} from '../src/playtest/landEffects.ts';
const groveDryad=witness(dryad,1,'Enchantment Creature — Nymph Dryad');
const untapSpirit=witness(muse,1,'Creature — Spirit');
const treasureLand=fixture(treasureVault,'',0,'Artifact Land');
const searchCave=fixture(cave,'',0,"Land — Urza's Cave");
test('Land effects require the supported types and layouts',()=>{
  for(const c of [groveDryad,untapSpirit,treasureLand,searchCave,legendLand(fair),legendLand(minas),
    tribeLand(wolfRun),tribeLand(archangel),tribeLand(karnLand),...landAuras.map(n=>aura(n))]) {
    assert.equal(c.proxy,false,c.name);
    assert.ok(fixture(c.name,'{1}',1,'Instant').proxy,c.name);
    assert.ok(piece({...cards[0],layout:'split',name:c.name,type:'Enchantment — Aura',mana:'{W}',text:''}).proxy);
  }
  assert.ok(tribeLand(treasureVault).proxy);
  assert.ok(fixture(sprawl,'{G}',1,'Enchantment').proxy);
});
test('Land effects account for each Aura output once, leaving other colors in the pool',()=>{
  const land={...fixedMana(1),bonus:[16,16]};
  assert.deepEqual(payment([land],[1],1)?.floating,[16,16]);
  assert.deepEqual(payment([land],[16,16],2)?.floating,[1]);
  assert.equal(payment([land],[1,1],2),undefined);
  assert.equal(payment([land],[],4),undefined);
  assert.equal(payment([{...land,spent:true}],[],1),undefined);
  assert.equal(payment([{...land,lifeCost:2}],[16,16],2)?.life,2);
  assert.equal(payment([{...land,colors:0}],[16],1),undefined);
  const filter={...fixedMana(3),signet:3,bonus:[16]};
  assert.equal(payment([filter],[16],1),undefined);
  assert.deepEqual(payment([filter,fixedMana(32)],[2,16],2)?.floating,[1]);
});
test('Land effects Wild Growth and Overgrowth grant additional green, Fertile Ground chooses as needed',()=>{
  for(const [name,needs] of [['Wild Growth',[1,1,16]],['Overgrowth',[1,1,16,16]],[fertile,[1,1,4]]] as const) {
    const a=opening(0,undefined,aura(name),testBody('Payoff',needs.length,[...needs]));
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(resolveTurn(g,'Payoff'),2,name);
    assert.deepEqual(g.frames.at(-1)!.table[0].auras,[name+' → Plains']);
    assert.deepEqual({...g,frames:[],film:[]},simulate([a,blank],42,0,false,2));
  }
});
test('Land effects Sprawl needs a Forest and commits to a single color',()=>{
  const spell=fixture(sprawl,'{G}',1,'Enchantment — Aura');
  for(const land of [forestLand,{...plainsLand,colors:16}]) {
    const seat=coloredOpening(0,land,undefined,spell,testBody('Red',3,[8,16,16]));
    const g=simulate([seat,blank],42,0,true,2);
    assert.equal(resolveTurn(g,'Red'),land===forestLand?2:undefined);
    assert.equal(eventsOf(g).some(x=>x.includes('chooses red')),land===forestLand);
  }
});
test('Land effects Dryad grants an extra land play and Forest status until removal',()=>{
  for(const remove of [true,false]) {
    const a=opening(0,undefined,groveDryad,aura(sprawl),testBody('Rainbow',4,[1,2,8,16]));
    const g=simulate([a,remove?opening(1,undefined,quick('Terminate')):blank],42,0,true,2);
    assert.equal(g.frames.find(f=>f.event.includes('A casts Utopia Sprawl'))!.table[0].lands,2);
    assert.equal(g.frames.at(-1)!.table[0].graveyard.includes(sprawl),remove);
    assert.equal(resolveTurn(g,'Rainbow'),remove?undefined:2);
    assert.equal(plainsLand.typed,1);
  }
});
test('Land effects bounce sends the land to hand and its Aura to the graveyard',()=>{
  const a=position(opening(0,undefined,aura('Wild Growth')),0,4,chamber);
  const g=simulate([a,blank],42,0,true,2);
  const end=g.frames.at(-1)!.table[0];
  assert.ok(end.graveyard.includes('Wild Growth'));
  assert.equal(end.auras.length,0);
  assert.equal(end.lands,1);
});
test('Land effects Wolfwillow Haven can use its own additional mana to create a Wolf',()=>{
  const a=opening(0,undefined,aura(haven));
  const g=simulate([a,blank],42,0,true,4);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('1 × Wolf'));
  assert.equal(g.stats[0].sacrifices,1);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(haven));
});
test('Land effects Seedborn Muse restores mana for a response on an opponent’s turn',()=>{
  const a=opening(0,untapSpirit,quick('Negate'));
  const g=simulate([a,opening(1,undefined,quick('Lightning Bolt'))],42,0,true,1);
  assert.equal(g.stats[0].responses,1);
  assert.equal(g.frames.at(-1)!.table[0].life,40);
  assert.ok(eventsOf(g).some(e=>e.includes('untaps permanents with Seedborn Muse')));
});
test('Land effects Karn’s Bastion pays four other mana to proliferate an existing poison counter',()=>{
  const a=position(opening(0,undefined,quick('Prologue to Phyresis')),0,3,tribeLand(karnLand));
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(g.stats[0].proliferations,1);
  assert.equal(g.frames.at(-1)!.table[1].poison,2);
});
test('Land effects Kessig Wolf Run spends red and green separately and grants trample through a blocker',()=>{
  const a=position(coloredOpening(0,{...forestLand,colors:24},undefined,freeAttacker(3)),0,3,tribeLand(wolfRun));
  const g=simulate([a,opening(1,undefined,{...blocker,t:3,cost:3})],42,0,true,4,false,true);
  assert.ok(eventsOf(g).some(e=>e.includes('+1/+0 and trample')));
  assert.equal(g.stats[0].damage,7);
  assert.equal(g.stats[1].deaths,1);
});
test('Land effects Vault of the Archangel grants lifelink and deathtouch after blockers',()=>{
  const a=position(coloredOpening(0,{...plainsLand,colors:5},undefined,freeAttacker(2)),0,3,tribeLand(archangel));
  const g=simulate([a,opening(1,undefined,blocker)],42,0,true,5);
  assert.equal(g.frames.at(-1)!.table[0].life,42);
  assert.equal(g.stats[1].deaths,1);
});
test('Land effects Minas Tirith checks legendary creatures on entry and draws after two attackers',()=>{
  for(const legendary of [true,false]) {
    const a=position(opening(0,undefined,{...freeAttacker(1),legendary},freeAttacker(1),testBody('On curve',2,[1,1])),0,4,legendLand(minas));
    const g=simulate([a,blank],42,0,true,3);
    assert.equal(resolveTurn(g,'On curve'),legendary?2:3);
    assert.equal(eventsOf(g).some(e=>e.includes('draws with Minas Tirith')),legendary);
  }
});
test('Land effects Inventors’ Fair gains life and searches only with three artifacts',()=>{
  for(const enough of [false,true]) {
    const a=position(opening(0,undefined,relic('Crawlspace',0),relic('Crawlspace',0),...(enough?[relic('Crawlspace',0)]:[])),0,3,legendLand(fair));
    drawAt(a,30,relic('Sol Ring',1));
    const g=simulate([a,blank],42,0,true,5);
    assert.equal(g.stats[0].searched,Number(enough));
    assert.equal(g.frames.at(-1)!.table[0].life,enough?44:40);
    assert.equal(eventsOf(g).some(e=>e.includes('reveals Sol Ring')),enough);
  }
});
test('Land effects Treasure Vault sacrifices itself once and doubles the resulting Treasures',()=>{
  const a=position(opening(0,undefined,procession),0,3,treasureLand);
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.frames.at(-1)!.table[0].lands,4);
  assert.ok(g.frames.at(-1)!.table[0].board.includes('4 × Treasure'));
});
test('Land effects Urza’s Cave puts the searched land onto the battlefield tapped',()=>{
  const a=position(opening(0,undefined,testBody('Green',1,[16])),0,3,searchCave);
  drawAt(a,40,{...forestLand,basic:false,name:'Forest copy'});
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(g.stats[0].searched,1);
  assert.equal(resolveTurn(g,'Green'),5);
  assert.equal(g.frames.at(-1)!.table[0].lands,5);
});
test('Land effects Cavern pays a restricted pip and produces independent Aura mana',()=>{
  const card=tribeLand('Cavern of Souls');
  const state={artifacts:[],chosen:new Map([[card,'Knight']])};
  const pool=[{card,...fixedMana(32),bonus:[16]}];
  const plan=tribalPayment(state,pool,oneWhite(),[1,16],2);
  assert.equal(plan?.protectedBy,card.name);
  assert.deepEqual(plan?.used,[0]);
  assert.deepEqual(tribalPayment(state,pool,oneWhite(),[1],1)?.floating,[16]);
});
test('Land effects Seedborn Muse leaves a fresh mana creature summoning sick',()=>{
  const a=opening(0,untapSpirit,{...manaBody(tender),cost:0,needs:[],printedColors:1},quick('Negate',2));
  const g=simulate([a,opening(1,undefined,quick('Lightning Bolt'))],42,0,true,1);
  assert.equal(g.stats[0].responses,0);
  assert.equal(g.frames.at(-1)!.table[0].life,37);
  assert.equal(g.frames.at(-1)!.table[0].creatures,2);
});

import { animist, attackPumps, bident, edric, intelligence, piracy, raid, unnatural } from '../src/playtest/combat.ts';
const animistSword=fixture(animist,'{0}',0,'Legendary Artifact — Equipment');
const thassaBident=fixture(bident,'{0}',0,'Legendary Enchantment Artifact');
const spy=witness(edric,1,'Legendary Creature — Elf Rogue');
test('Combat payoffs recognize the legendary types and reject unrelated printings',()=>{
  assert.equal(animistSword.kind,'equipment');
  assert.equal(thassaBident.kind,'engine');
  assert.ok(thassaBident.artifact && thassaBident.enchantment);
  assert.ok(item(animist,2).proxy);
  assert.ok(relic(bident,4,true).proxy);
  for(const name of [raid,piracy,intelligence,unnatural]) assert.equal(defense(name).kind,'enchantment');
  for(const name of [edric,...attackPumps]) assert.equal(witness(name,1,'Creature — Human','Custom text').proxy,false);
});
test('Combat payoffs Sword searches once on attack even when blocked, and triggers landfall',()=>{
  const a=opening(0,undefined,freeAttacker(2),animistSword,witness('Tatyova, Benthic Druid'));
  const g=simulate([a,opening(1,undefined,freeAttacker(4,'defender'))],42,0,true,2);
  assert.equal(g.stats[0].searched,1);
  assert.equal(g.frames.at(-1)!.table[0].lands,3);
  assert.ok(eventsOf(g).some(e=>e.includes('Plains tapped with '+animist)));
  assert.equal(g.frames.at(-1)!.table[0].life,42);
});
test('Combat payoffs Unnatural Growth doubles both sides on each combat and resets',()=>{
  const a=opening(0,undefined,defense(unnatural),freeAttacker(2));
  const g=simulate([a,blank],42,0,true,3,false,true);
  const growth=g.frames.filter(f=>f.event.includes('doubles power'));
  assert.deepEqual(growth.map(f=>f.table[0].power),[4,4,4,4,4,4]);
  assert.equal(g.stats[0].damage,8);
  const h=simulate([opening(0,undefined,freeAttacker(5)),opening(1,undefined,defense(unnatural),freeAttacker(3,'defender'))],42,0,true,2,false,true);
  assert.equal(h.frames.at(-1)!.table[1].creatures,1);
  assert.equal(h.stats[0].deaths,1);
});
for(const name of attackPumps) test('Combat payoffs '+name+' boosts only other attacking creatures',()=>{
  const a=opening(0,undefined,witness(name),freeAttacker(2),freeAttacker(2,'defender'));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].damage,5);
  assert.equal(g.frames.find(f=>f.event.includes('other attackers'))!.table[0].power,7);
});
test('Combat payoffs Raid Bombardment snapshots power before two overlapping attacks boost each other',()=>{
  const a=opening(0,undefined,defense(raid),...attackPumps.slice(0,2).map(n=>({...witness(n),cost:0,needs:[]})));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].damage,6);
  assert.equal(g.frames.at(-1)!.table[1].life,32);
});
test('Combat payoffs Military Intelligence counts declarations once even if attackers are blocked',()=>{
  for(const n of [1,2]) {
    const a=opening(0,undefined,defense(intelligence),...Array.from({length:n},()=>freeAttacker(2)));
    const g=simulate([a,opening(1,undefined,freeAttacker(4,'defender'))],42,0,true,2,false,true);
    assert.equal(eventsOf(g).filter(e=>e.includes('draws 1 with '+intelligence)).length,n-1);
  }
});
for(const card of [thassaBident,defense(piracy),spy]) test('Combat payoffs '+card.name+' draws per connecting creature per damage step',()=>{
  const a=opening(0,undefined,card,freeAttacker(2,'double strike'),freeAttacker(1));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].draws,card===spy?5:4);
  assert.equal(eventsOf(g).filter(e=>e.includes('with '+card.name+'.')).length,2);
});
test('Combat payoffs Bident can force an otherwise idle attacker, respecting defenders',()=>{
  const a=opening(0,undefined,freeAttacker(0),freeAttacker(1,'defender'));
  const b=coloredOpening(1,{...plainsLand,colors:2},undefined,thassaBident);
  const g=simulate([a,b],42,0,true,3);
  assert.ok(eventsOf(g).some(e=>e.includes('activates '+bident)));
  assert.ok(eventsOf(g).some(e=>e.includes('A attacks B with 1')));
  assert.equal(g.stats[1].draws,3);
});
test('Combat payoffs Edric can reward a third player but never for hitting his controller',()=>{
  for(const own of [true,false]) {
    const a=opening(0,undefined,freeAttacker(2,'unblockable'));
    const b=opening(1,undefined,own?spy:freeAttacker(1,'defender'));
    const c=opening(2,undefined,own?freeAttacker(1,'defender'):spy,freeAttacker(1,'defender'));
    const g=simulate([a,b,c],42,0,true,2,false,true);
    assert.ok(eventsOf(g).some(e=>e.includes('A attacks B')));
    assert.equal(g.stats[0].draws,own?2:3);
  }
});
test('Combat payoffs no combat draw for blocked damage or attacks on planeswalkers',()=>{
  const a=opening(0,undefined,defense(piracy),freeAttacker(1));
  const blocked=simulate([a,opening(1,undefined,freeAttacker(4,'defender'))],42,0,true,2);
  assert.equal(blocked.stats[0].draws,1);
  const other=opening(1,undefined,fixture(ajani,'{0}',0,'Legendary Planeswalker — Ajani'));
  const walkerGame=simulate([a,other],42,0,true,2);
  assert.ok(eventsOf(walkerGame).some(e=>e.includes('attacks '+ajani)));
  assert.equal(walkerGame.stats[0].draws,1);
});

import { abolisher, dosan, dromoka, flail, herald, kutzil, myrel, silence, solitude, voice } from '../src/playtest/timing.ts';
const timingGuard=(name:string)=>({...witness(name,1,name===myrel?'Legendary Creature — Human Soldier':'Creature — Human',
  name===dromoka?'Flying, lifelink':'Your opponents cannot cast spells during your turn.'),p:1,t:3});
test('Timing recognizes ten card types and keeps unrelated types unsupported',()=>{
  for(const name of [abolisher,dosan,dromoka,herald,kutzil,myrel,voice]) assert.equal(timingGuard(name).proxy,false,name);
  assert.equal(defense(solitude).kind,'enchantment');
  assert.equal(item(flail,2).kind,'equipment');
  assert.equal(quick(silence).kind,'silence');
  assert.ok(defense(silence).proxy && defense(flail).proxy && quick(solitude).proxy);
});
for(const guard of [abolisher,myrel,kutzil,voice,dromoka,dosan,solitude]) test('Timing '+guard+' prevents Fog on the protected attack',()=>{
  const a=opening(0,undefined,guard===solitude?defense(guard):timingGuard(guard),freeAttacker(7));
  const g=simulate([a,opening(1,undefined,quick('Fog'))],42,0,true,2);
  assert.equal(g.stats[1].responses,0);
  assert.ok(g.stats[0].damage>=7);
});
test('Timing only symmetric restrictions prevent counters on the other player’s turn',()=>{
  for(const guard of [abolisher,dosan,solitude]) {
    const a=opening(0,undefined,guard===solitude?defense(guard):{...timingGuard(guard),cost:0,needs:[]},quick('Negate'));
    const g=simulate([a,opening(1,undefined,quick('Lightning Bolt'))],42,0,true,1);
    assert.equal(g.stats[0].responses,Number(guard===abolisher),guard);
  }
});
test('Timing Dromoka cannot be countered but Grand Abolisher can be stopped before it resolves',()=>{
  for(const guard of [abolisher,dromoka]) {
    const g=simulate([opening(0,undefined,quick('Essence Scatter')),opening(1,undefined,timingGuard(guard))],42,0,true,1);
    assert.equal(g.stats[0].responses,Number(guard===abolisher));
    assert.equal(g.frames.at(-1)!.table[1].creatures,Number(guard===dromoka));
  }
});
test('Timing Gaea’s Herald protects opposing creature spells but leaves instants vulnerable',()=>{
  const a=opening(0,undefined,{...timingGuard(herald),cost:0,needs:[]},quick('Counterspell'));
  const b=opening(1,undefined,freeAttacker(2),quick('Lightning Bolt'));
  const g=simulate([a,b],42,0,true,1);
  assert.ok(eventsOf(g).some(e=>e.includes('thanks to '+herald)));
  assert.ok(eventsOf(g).some(e=>e.includes('counters B’s Lightning Bolt')));
});
test('Timing Silence can be countered and closes responses only after resolution',()=>{
  for(const counter of [true,false]) {
    const a=opening(0,undefined,quick(counter?'Negate':'Essence Scatter'));
    const b=opening(1,undefined,quick(silence),freeAttacker(2));
    const g=simulate([a,b],42,0,true,1);
    assert.equal(g.stats[0].responses,Number(counter));
    assert.ok(eventsOf(g).some(e=>e.includes(counter?'counters B’s Silence':'opponents cannot cast spells')));
    assert.equal(g.frames.at(-1)!.table[1].creatures,1);
  }
});
test('Timing Silence expires before the next turn',()=>{
  const a=opening(0,undefined,quick(silence),freeAttacker(2));
  const b=opening(1,undefined,quick('Negate'));
  position(a,0,7,quick('Lightning Bolt'));
  const g=simulate([a,b],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes('casts Silence')));
  assert.ok(eventsOf(g).some(e=>e.includes('counters A’s Lightning Bolt')));
});
test('Timing attached Flail counts distinct colors and prevents Fog only once equipped',()=>{
  for(const cost of [0,2]) {
    const a=opening(0,undefined,{...item(flail,cost),printedColors:0},{...freeAttacker(6),printedColors:3});
    const g=simulate([a,opening(1,undefined,quick('Fog'))],42,0,true,2);
    assert.equal(g.stats[1].responses,Number(cost===2));
    assert.equal(g.stats[0].damage,cost===2?0:8);
  }
});
test('Timing Myrel counts Soldiers and makes nonattacking artifacts that double on the next attack',()=>{
  const g=simulate([opening(0,undefined,timingGuard(myrel)),blank],42,0,true,3);
  assert.equal(g.stats[0].tokens,3);
  assert.equal(g.stats[0].damage,3);
  assert.equal(g.frames.at(-1)!.table[0].creatures,4);
});
test('Timing mobilize skips declarations, doubles tokens and sacrifices only surviving Warriors',()=>{
  const a=opening(0,undefined,timingGuard(voice),defense(intelligence),defense('Parallel Lives'));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].tokens,4);
  assert.equal(g.stats[0].damage,5);
  assert.equal(g.stats[0].draws,1);
  assert.equal(g.stats[0].sacrifices,4);
  assert.equal(g.frames.at(-1)!.table[0].creatures,1);
  const h=simulate([a,opening(1,undefined,freeAttacker(1,'defender'),freeAttacker(1,'defender'))],42,0,true,2);
  assert.equal(h.stats[0].sacrifices,3);
  assert.equal(h.stats[0].deaths,4);
});
test('Timing Kutzil draws once per damage step for enhanced creatures only',()=>{
  for(const boost of [true,false]) {
    const a=opening(0,undefined,timingGuard(kutzil),freeAttacker(3,'double strike'),boost?defense(unnatural):freeAttacker(4));
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(g.stats[0].draws,boost?3:1);
  }
});
test('Timing City stops land abilities while Grand Abolisher allows Vault of the Archangel',()=>{
  for(const guard of [abolisher,solitude]) {
    const a=position(coloredOpening(0,{...plainsLand,colors:5},undefined,blocker),0,3,tribeLand(archangel));
    const b=opening(1,undefined,guard===solitude?defense(guard):timingGuard(guard),freeAttacker(1));
    const g=simulate([a,b],42,0,true,5);
    assert.equal(eventsOf(g).some(e=>e.includes('with '+archangel)),guard===abolisher);
  }
});
test('Timing Grand Abolisher stops Bident activation while spell-only restrictions allow it',()=>{
  for(const guard of [abolisher,kutzil]) {
    const a=opening(0,undefined,freeAttacker(0),timingGuard(guard));
    const b=coloredOpening(1,{...plainsLand,colors:2},undefined,thassaBident);
    const g=simulate([a,b],42,0,true,3);
    assert.equal(eventsOf(g).some(e=>e.includes('activates '+bident)),guard===kutzil);
  }
});
test('Timing Myrel’s artifact Soldiers add power to Storm-Kiln Artist',()=>{
  const a=opening(0,undefined,timingGuard(myrel),{...witness('Storm-Kiln Artist'),p:1,cost:0,needs:[]});
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].damage,3);
});

import { beacon, demolition, edge, fieldRuin, gemstone, quarter, removalLands, restoration, stripMine, village, wasteland } from '../src/playtest/landEffects.ts';
const restoreSpell=fixture(restoration,'{2}{G}',3,'Instant');
const withLand=(index:number,name:string,...spells:Piece[])=>position(opening(index,undefined,...spells),index,3,tribeLand(name));
test('Land interactions recognize specific types and mana outputs',()=>{
  for(const name of [beacon,...removalLands.keys()]) {
    assert.equal(tribeLand(name).kind,'land',name);
    assert.equal(tribeLand(name).colors,32);
  }
  assert.equal(tribeLand(village).colors,2);
  assert.equal(legendLand(gemstone).colors,32);
  assert.equal(restoreSpell.kind,'landSearch');
  assert.ok(tribeLand(gemstone).proxy && legendLand(village).proxy && fixture(restoration,'{2}{G}',3,'Sorcery').proxy);
});
test('Land interactions Gemstone Caverns starts only for a nonstarter, exiles once and supplies any color',()=>{
  for(const starter of [0,1]) {
    const seats=[0,1].map(i=>position(opening(i,undefined,testBody('Blue',2,[1,2])),i,3,legendLand(gemstone)));
    const g=simulate(seats,42,starter,true,1);
    const end=g.frames.at(-1)!.table;
    assert.equal(end[starter].exile.length,0);
    assert.equal(end[starter].lands,1);
    assert.equal(end[1-starter].exile.length,1);
    assert.equal(end[1-starter].lands,2);
    assert.equal(end[1-starter].creatures,1);
    assert.equal(eventsOf(g).filter(e=>e.includes('luck counter')).length,1);
  }
});
test('Land interactions a normally played Gemstone Caverns cannot supply colored mana',()=>{
  const a=position(opening(0,undefined,testBody('Blue',1,[2])),0,3,legendLand(gemstone));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].spells,0);
  assert.ok(eventsOf(g).includes('A plays '+gemstone+'.'));
});
test('Land interactions Beacon recast from hand bypasses but does not increase or reset command tax',()=>{
  const a=position(opening(0,carrier('',4)),0,4,tribeLand(beacon));
  const b=opening(1,undefined,quick('Murder'),quick('Murder'));
  const g=simulate([a,b],42,0,true,5);
  assert.deepEqual(g.frames.filter(f=>f.event.includes('A casts Test knight')).map(f=>f.round),[1,2,4]);
  assert.equal(g.stats[0].sacrifices,1);
  assert.ok(eventsOf(g).some(e=>e.includes('sacrifices '+beacon)));
});
test('Land interactions Mistrise Village checks Mountain or Forest before entering',()=>{
  for(const other of [forestLand,redLand,plainsLand]) {
    const a=position(coloredOpening(0,other,undefined,testBody('Blue',2,[2,other.colors])),0,4,tribeLand(village));
    const g=simulate([a,blank],42,0,true,3);
    assert.equal(resolveTurn(g,'Blue'),other===plainsLand?3:2);
  }
});
test('Land interactions Village spends a separate blue and protects only the next spell',()=>{
  const a=position(coloredOpening(0,islandLand,undefined),0,3,tribeLand(village));
  position(a,0,8,testBody('Protected',1,[2]));
  position(a,0,9,testBody('Later',3,[2]));
  const g=simulate([a,opening(1,undefined,quick('Essence Scatter'))],42,0,true,4);
  assert.ok(eventsOf(g).some(e=>e.includes('Protected cannot be countered thanks to '+village)));
  assert.ok(eventsOf(g).some(e=>e.includes('counters A’s Later')));
});
test('Land interactions Entish Restoration resolves before sacrificing and checks current power',()=>{
  for(const power of [3,4]) for(const counter of [true,false]) {
    const a=coloredOpening(0,forestLand,undefined,restoreSpell,freeAttacker(power));
    const b=opening(1,undefined,...counter?[quick('Negate')]:[]);
    const g=simulate([a,b],42,0,true,3);
    const amount=power===4?3:2;
    assert.equal(g.stats[0].sacrifices,counter?0:1);
    assert.equal(g.stats[0].searched,counter?0:amount);
    assert.equal(g.frames.at(-1)!.table[0].lands,counter?3:2+amount);
  }
});
test('Land interactions Entish Restoration puts basics into play tapped',()=>{
  const a=coloredOpening(0,forestLand,undefined,restoreSpell);
  position(a,0,8,testBody('Delayed',2,[16,16]));
  const g=simulate([a,blank],42,0,true,4);
  assert.equal(resolveTurn(g,'Delayed'),4);
});
test('Land interactions Strip Mine can hit a basic, Wasteland cannot, and Ghost Quarter replaces it',()=>{
  for(const name of [stripMine,wasteland,quarter]) {
    const g=simulate([opening(0,undefined),withLand(1,name)],42,0,true,1);
    assert.equal(g.stats[1].sacrifices,Number(name!==wasteland),name);
    assert.equal(g.frames.at(-1)!.table[0].lands,Number(name!==stripMine),name);
    assert.equal(g.stats[0].searched,Number(name===quarter),name);
  }
});
test('Land interactions Tectonic Edge waits for four opposing lands, Wasteland activates immediately',()=>{
  for(const name of [edge,wasteland]) {
    const g=simulate([withLand(0,'Command Tower'),withLand(1,name)],42,0,true,4);
    assert.equal(g.frames.find(f=>f.event.includes('sacrifices '+name))?.round,name===edge?4:1);
    assert.ok(g.frames.at(-1)!.table[0].graveyard.includes('Command Tower'));
  }
});
test('Land interactions Field of Ruin searches all seats and Demolition Field searches only two',()=>{
  for(const name of [fieldRuin,demolition]) {
    const g=simulate([withLand(0,'Command Tower'),withLand(1,name),opening(2,undefined)],42,0,true,3);
    assert.deepEqual(g.stats.map(s=>s.searched),[1,1,Number(name===fieldRuin)]);
    assert.equal(g.frames.find(f=>f.event.includes('sacrifices '+name))?.round,3);
    assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.lands),[3,3,name===fieldRuin?4:3]);
  }
});
test('Land interactions Wasteland pays the sacrifice even if a response gives its target hexproof',()=>{
  const a=position(opening(0,undefined,quick("Tamiyo's Safekeeping")),0,3,{...tribeLand('Command Tower'),colors:31});
  const g=simulate([a,withLand(1,wasteland)],42,0,true,2);
  assert.equal(g.stats[1].sacrifices,1);
  assert.equal(g.stats[0].saves,1);
  assert.ok(!g.frames.at(-1)!.table[0].graveyard.includes('Command Tower'));
});
test('Land interactions the pilot skips indestructible nonbasic lands',()=>{
  const land=fixture('Darksteel Citadel','',0,'Artifact Land','Indestructible\n{T}: Add {C}.');
  const g=simulate([position(opening(0,undefined),0,3,land),withLand(1,wasteland)],42,0,true,2);
  assert.equal(g.stats[1].sacrifices,0);
});
test('Land interactions Mistrise cannot pay its own blue activation cost',()=>{
  const a=position(opening(0,undefined),0,3,tribeLand(village));
  position(a,0,8,testBody('No blue left',1,[1]));
  const g=simulate([a,opening(1,undefined,quick('Essence Scatter'))],42,0,true,3);
  assert.equal(g.stats[1].responses,1);
  assert.ok(!eventsOf(g).some(e=>e.includes('activates '+village)));
});

import { bend, counterTaxes, fluster, lightning, lofty, pact, pierce, snap, snare } from '../src/playtest/responses.ts';
const negatePact=fixture(pact,'{0}',0,'Instant');
const redBend=fixture(bend,'{3}{R}',4,'Instant');
const redRedirect=fixture(lightning,'{R}',1,'Instant — Lesson');
const blueSnap=fixture(snap,'{1}{U}',2,'Instant');
test('Stack responses require supported instant types and preserve mana values',()=>{
  assert.equal(negatePact.kind,'counter');
  assert.equal(redBend.cost,4);
  assert.equal(redRedirect.kind,'swat');
  assert.ok(redRedirect.instant && redRedirect.spell && redRedirect.subtypes.includes('Lesson'));
  assert.equal(blueSnap.kind,'bounce');
  assert.equal(quick(snare).kind,'counter');
  for(const name of counterTaxes.keys()) assert.equal(quick(name).kind,name===pierce?'noncreature':'counter');
  for(const name of [pact,bend,lightning,snap,snare,...counterTaxes.keys()]) assert.ok(defense(name).proxy,name);
});
for(const [name,tax] of counterTaxes) if(name!==fluster) test('Stack responses '+name+' charges exactly the required mana',()=>{
  for(const paid of [true,false]) {
    const turn=tax+2;
    const a=drawAt(opening(0,undefined),turn+5,quick('Lightning Bolt',paid?2:3));
    const g=simulate([a,opening(1,undefined,quick(name))],42,0,true,turn);
    assert.equal(g.frames.at(-1)!.table[1].life,paid?37:40);
    assert.equal(eventsOf(g).some(e=>e.includes('pays '+tax+' mana for '+name)),paid);
    assert.equal(g.stats[1].responses,1);
  }
});
test('Stack responses Lofty Denial increases its price with a flier',()=>{
  const a=drawAt(opening(0,undefined),9,quick('Lightning Bolt',2));
  const b=opening(1,undefined,quick(lofty),freeAttacker(0,'flying'));
  const g=simulate([a,b],42,0,true,4);
  assert.equal(g.frames.at(-1)!.table[1].life,40);
  assert.ok(eventsOf(g).some(e=>e.includes('counters A’s Lightning Bolt')));
});
test('Stack responses Spell Pierce and Flusterstorm skip creatures, Spell Snare checks mana value',()=>{
  for(const [name,cost,stop] of [[pierce,2,false],[fluster,2,false],[snare,2,true],[snare,3,false]] as const) {
    const a=opening(0,undefined,testBody('Body',cost,[1]));
    const g=simulate([a,opening(1,undefined,quick(name))],42,0,true,cost);
    assert.equal(g.stats[1].responses,Number(stop));
    assert.equal(g.frames.at(-1)!.table[0].creatures,Number(!stop));
  }
});
test('Stack responses paying for a counter on a counter still lets the first counter resolve',()=>{
  const a=opening(0,undefined,quick('Lightning Bolt',3),{...quick('Force Spike'),needs:[],cost:0});
  const b=opening(1,undefined,quick('Negate'));
  const g=simulate([a,b],42,0,true,3);
  assert.ok(eventsOf(g).some(e=>e.includes('pays 1 mana for Force Spike to keep Negate')));
  assert.equal(g.frames.at(-1)!.table[1].life,40);
});
test('Stack responses storm counts earlier casts, not copies, and allows payment for all',()=>{
  const a=drawAt(opening(0,undefined),9,quick('Lightning Bolt'));
  const b=opening(1,undefined,quick(fluster));
  const g=simulate([a,b],42,0,true,4);
  assert.ok(eventsOf(g).some(e=>e.includes('pays 2 mana for '+fluster)));
  assert.equal(g.stats[1].spells,1);
  assert.equal(g.frames.at(-1)!.table[1].life,37);
});
test('Stack responses countering Flusterstorm itself leaves the storm copy and one physical card',()=>{
  const a=opening(0,undefined,quick('Lightning Bolt',2),{...quick('Negate'),needs:[],cost:0});
  const b=opening(1,undefined,quick(fluster));
  const g=simulate([a,b],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes('counters B’s Flusterstorm')));
  assert.equal(g.frames.at(-1)!.table[1].life,40);
  assert.equal(g.frames.at(-1)!.table[1].graveyard.filter(n=>n===fluster).length,1);
});
test('Stack responses Pact forecasts two blue and five total before committing',()=>{
  for(const land of [islandLand,plainsLand]) {
    const a=coloredOpening(0,land,undefined,negatePact);
    const b=position(opening(1,undefined),1,11,quick('Lightning Bolt'));
    const g=simulate([a,b],42,0,true,6);
    assert.equal(g.stats[0].responses,Number(land===islandLand));
    assert.equal(g.frames.some(f=>f.round===6 && f.event.includes('pays {3}{U}{U}')),land===islandLand);
  }
});
test('Stack responses losing mana after a Pact can lose the game during upkeep',()=>{
  const a=coloredOpening(0,islandLand,undefined,negatePact);
  const b=position(position(opening(1,undefined),1,7,tribeLand(stripMine)),1,11,{...quick('Lightning Bolt'),needs:[]});
  const g=simulate([a,b],42,0,true,6);
  assert.equal(g.reason,pact);
  assert.equal(g.winner,1);
});
test('Stack responses a countered Pact creates no debt',()=>{
  const a=coloredOpening(0,islandLand,undefined,negatePact);
  const b=position(opening(1,undefined,quick('Negate')),1,11,quick('Lightning Bolt'));
  const g=simulate([a,b],42,0,true,6);
  assert.ok(eventsOf(g).some(e=>e.includes('counters A’s Pact')));
  assert.ok(!eventsOf(g).some(e=>e.includes('pays {3}{U}{U}')));
});
test('Stack responses Bolt Bend checks power and never borrows the free commander cost',()=>{
  for(const power of [3,4]) {
    const a=drawAt(opening(0,undefined),7,quick('Lightning Bolt'));
    const b=coloredOpening(1,redLand,{...blocker,p:power,cost:0,needs:[]},redBend);
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[1].responses,Number(power===4));
    assert.equal(g.frames.at(-1)!.table[0].life,power===4?37:40);
  }
});
test('Stack responses Redirect Lightning prefers mana and pays life even if countered',()=>{
  for(const turn of [2,4]) for(const counter of [true,false]) {
    const a=drawAt(opening(0,undefined,...counter?[quick('Negate')]:[]),turn+5,quick('Lightning Bolt'));
    const b=coloredOpening(1,redLand,undefined,redRedirect);
    const g=simulate([a,b],42,0,true,turn);
    assert.equal(g.frames.at(-1)!.table[1].life,40-(turn===2?5:0)-(counter?3:0));
    assert.equal(g.frames.at(-1)!.table[0].life,counter?40:37);
  }
});
test('Stack responses Snap untaps two lands only on a successful bounce',()=>{
  for(const guard of ['', 'Negate','Snakeskin Veil']) {
    const a=coloredOpening(0,islandLand,undefined,blueSnap);
    position(a,0,7,testBody('Follow-up',2,[2,2]));
    const b=opening(1,undefined,freeAttacker(4,'defender'),...guard?[quick(guard)]:[]);
    const g=simulate([a,b],42,0,true,2);
    assert.equal(eventsOf(g).some(e=>e.includes('untaps 2 lands with Snap')),!guard);
    assert.equal(resolveTurn(g,'Follow-up'),guard?undefined:2);
  }
});
test('Stack responses storm includes a creature cast earlier in the turn',()=>{
  // Use the second seat so the first player has mana for the counter.
  const caster=opening(1,freeAttacker(1),quick('Lightning Bolt'));
  const g=simulate([opening(0,undefined,quick(fluster)),caster],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes('creates 2 storm copies')));
});
test('Stack responses no redirection is free with a commander except Deflecting Swat',()=>{
  for(const answer of [redRedirect,redBend,swat]) {
    const a=drawAt(opening(0,undefined),7,quick('Lightning Bolt'));
    const b=opening(1,{...blocker,p:4},answer);
    const g=simulate([a,b],42,0,true,2);
    assert.equal(g.stats[1].responses,Number(answer===swat));
    assert.equal(g.frames.at(-1)!.table[1].life,answer===swat?40:37);
  }
});

import { artifactFinders, closet, enchantmentFinders, hunter, loran, recommission, returnCandidate,
  sevinne, smallPermanents, takenuma, titan } from '../src/playtest/zones.ts';
const restoreSmall=fixture(sevinne,'{2}{W}',3,'Sorcery');
const commission=fixture(recommission,'{1}{W}',2,'Sorcery');
const sunGiant=witness(titan,2,'Creature — Giant','Vigilance');
const thirdPath=witness(loran,1,'Legendary Creature — Human Artificer','Vigilance');
const millStart=witness("Stitcher's Supplier",1,'Creature — Zombie');
const blinkCabinet=relic(closet,2);
const spareRing=relic('Sol Ring',1);
const artifactBody=(name:string)=>witness(name,1,'Artifact Creature — Myr',name==='Junk Diver'?'Flying':'');
function recoveryOpening(spells:Piece[],cards:Piece[]) {
  const a=opening(0,undefined,millStart,...spells);
  cards.forEach((c,i)=>position(a,0,7+i,c));
  return a;
}
test('Permanent recovery recognizes supported types and preserves vigilance and flying',()=>{
  assert.equal(restoreSmall.kind,'restorePermanent');
  assert.equal(commission.kind,'restorePermanent');
  assert.equal(sunGiant.text,'vigilance');
  assert.equal(thirdPath.text,'vigilance');
  assert.equal(artifactBody('Junk Diver').text,'flying');
  assert.equal(blinkCabinet.kind,'engine');
  assert.equal(legendLand(takenuma).colors,4);
  assert.ok(tribeLand(takenuma).proxy && quick(sevinne).proxy && quick(recommission).proxy && defense(closet).proxy);
  for(const name of [...artifactFinders,...enchantmentFinders,hunter]) assert.equal(witness(name,1,'Creature — Human','Custom text').proxy,false);
});
test('Permanent recovery distinguishes mana value, card type and destination',()=>{
  const p=graveFixture(), rock=relic('Sol Ring',1), enchant=defense('Hardened Scales'), walker=walkerSpell(ajani);
  p.graveyard=[quick('Murder'),plainsLand,rock,giant,enchant,walker];
  assert.deepEqual(smallPermanents(p,recommission),[rock]);
  assert.deepEqual(new Set(smallPermanents(p,titan)),new Set([plainsLand,rock,enchant,walker]));
  assert.equal(returnCandidate(p,legendLand(takenuma)),giant);
  assert.equal(returnCandidate(p,rock),undefined);
});
test('Permanent recovery Sun Titan returns a land on entry and another on attack without using the land play',()=>{
  const g=simulate([recoveryOpening([sunGiant],[]),blank],42,0,true,3);
  assert.equal(g.stats[0].recovered,2);
  assert.equal(g.frames.at(-1)!.table[0].lands,5);
  assert.equal(eventsOf(g).filter(e=>e.includes('returns Plains to the battlefield with Sun Titan')).length,2);
});
test('Permanent recovery Recommission applies the counter before checking Garruk’s Uprising',()=>{
  const a=recoveryOpening([commission,defense('Garruk\'s Uprising')],[testBody('Three',3,[1],3)]);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].recovered,1);
  assert.equal(g.stats[0].draws,2);
  assert.equal(g.frames.at(-1)!.table[0].power,6);
});
test('Permanent recovery Recommission returns a mana rock ready to cast another spell',()=>{
  const a=recoveryOpening([commission,testBody('Paid by Ring',2,[])],[spareRing]);
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(resolveTurn(g,'Paid by Ring'),2);
  assert.equal(g.stats[0].recovered,1);
  assert.equal(g.stats[0].spells,3);
});
test('Permanent recovery Sevinne flashes back for five, copies once and exiles the physical spell',()=>{
  const a=recoveryOpening([],[restoreSmall,oneWhite(),testBody('Second',2,[1])]);
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(g.frames.find(f=>f.event.includes('casts '+sevinne))?.round,5);
  assert.equal(g.stats[0].spells,2);
  assert.equal(g.frames.at(-1)!.table[0].creatures,3);
  assert.equal(eventsOf(g).filter(e=>e.includes('copy of '+sevinne)).length,1);
  assert.deepEqual(g.frames.at(-1)!.table[0].exile,[sevinne]);
});
test('Permanent recovery countering Sevinne on flashback prevents the copy and still exiles it',()=>{
  const a=recoveryOpening([],[restoreSmall,oneWhite(),plainsLand]);
  const g=simulate([a,opening(1,undefined,quick('Negate'))],42,0,true,5);
  assert.deepEqual(g.frames.at(-1)!.table[0].exile,[sevinne]);
  assert.equal(g.frames.at(-1)!.table[0].creatures,1);
  assert.equal(eventsOf(g).some(e=>e.includes('copy of '+sevinne)),false);
});
test('Permanent recovery Sevinne leaves an Aura in the graveyard when no host is legal',()=>{
  const a=recoveryOpening([restoreSmall],[aura('Holy Strength'),quick('Murder'),quick('Negate')]);
  position(a,0,0,{...millStart,p:4});
  const g=simulate([a,opening(1,undefined,quick('Swords to Plowshares'))],42,0,true,3);
  assert.equal(g.stats[0].auras,0);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes('Holy Strength'));
});
test('Permanent recovery Takenuma can choose a freshly milled planeswalker and ignores Negate',()=>{
  const a=position(position(coloredOpening(0,swampLand,undefined),0,3,legendLand(takenuma)),0,10,walkerSpell(ajani));
  const g=simulate([a,opening(1,undefined,quick('Negate'))],42,0,true,4);
  assert.equal(g.stats[0].milled,3);
  assert.equal(g.stats[0].recovered,1);
  assert.equal(g.stats[1].responses,0);
  assert.ok(eventsOf(g).some(e=>e.includes('returns '+ajani+' to hand')));
});
test('Permanent recovery Takenuma gets the legendary discount and remains a black land when needed',()=>{
  const a=position(position(coloredOpening(0,swampLand,undefined,{...thirdPath,needs:[4]}),0,3,legendLand(takenuma)),0,9,giant);
  const g=simulate([a,blank],42,0,true,3);
  assert.ok(eventsOf(g).some(e=>e.includes('channels '+takenuma+' for 3 mana')));
  const b=position(opening(0,undefined,testBody('Black',1,[4])),0,3,legendLand(takenuma));
  for(let i=4;i<7;i++) position(b,0,i,legendLand(takenuma));
  assert.equal(resolveTurn(simulate([b,blank],42,0,true,1),'Black'),1);
});
test('Permanent recovery Loran removes an enchantment, then both players draw after a vigilant attack',()=>{
  const g=simulate([opening(0,undefined,defense('Propaganda')),opening(1,undefined,thirdPath)],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes(loran+' destroys A’s Propaganda')));
  assert.equal(g.stats[1].damage,2);
  assert.equal(g.stats[0].draws,2);
  assert.equal(g.stats[1].draws,3);
});
test('Permanent recovery Closet repeats a creature entry only on its controller’s end step',()=>{
  const a=opening(0,undefined,witness('Elvish Visionary'),blinkCabinet);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].draws,5);
  assert.equal(g.stats[0].spells,2);
  assert.equal(eventsOf(g).filter(e=>e.includes('returns Elvish Visionary with '+closet)).length,2);
  assert.equal(g.frames.at(-1)!.table[0].exile.length,0);
});
for(const name of [hunter,...enchantmentFinders]) test('Permanent recovery '+name+' returns only the matching type to hand',()=>{
  const a=recoveryOpening([witness(name,2)],[spareRing,defense('Hardened Scales'),giant]);
  const g=simulate([a,blank],42,0,true,2);
  const wanted=name===hunter?'Sol Ring':'Hardened Scales';
  assert.ok(eventsOf(g).some(e=>e.includes(name+' · returns '+wanted+' to hand')));
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes('Giant'));
});
for(const name of artifactFinders) test('Permanent recovery '+name+' returns a different artifact on death',()=>{
  const a=recoveryOpening([{...artifactBody(name),p:4}],[spareRing]);
  const b=position(opening(1,undefined),1,8,quick('Murder'));
  const g=simulate([a,b],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes(name+' · returns Sol Ring to hand')));
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(name));
});
test('Permanent recovery Sevinne from hand returns one permanent and triggers Tormod without a cast',()=>{
  const a=recoveryOpening([restoreSmall,witness('Tormod, the Desecrator',2)],[oneWhite(),spareRing,plainsLand]);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].recovered,1);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(g.stats[0].spells,3);
  assert.ok(g.frames.at(-1)!.table[0].graveyard.includes(sevinne));
});
test('Permanent recovery Closet can blink commander Loran to destroy another permanent',()=>{
  const a=opening(0,undefined,defense('Propaganda'),defense('Ghostly Prison'));
  const g=simulate([a,opening(1,thirdPath,blinkCabinet)],42,0,true,2);
  assert.equal(eventsOf(g).filter(e=>e.includes(loran+' destroys')).length,2);
  assert.equal(g.frames.at(-1)!.table[1].creatures,1);
  assert.equal(g.stats[1].spells,2);
});
test('Permanent recovery Sun Titan attaches a returned Aura and leaves equipment unattached',()=>{
  const a=recoveryOpening([sunGiant],[aura('Holy Strength'),item('Bonesplitter',1),plainsLand]);
  const g=simulate([a,blank],42,0,true,3);
  assert.equal(g.stats[0].auras,1);
  assert.equal(g.stats[0].recovered,2);
  assert.ok(g.frames.some(f=>f.table[0].equipment.includes('Bonesplitter · unattached')));
});

import {otherLand} from '../src/playtest/modalLands.ts';
function modalCard(name:string,type='Instant',back='Example Mire',text='This land enters tapped.\n{T}: Add {B}.',mv=1,mana='{W}') {
  const front={name,type,mana,power:'2',toughness:'3',colors:1,text:type==='Land'?'{T}: Add {U}.':''};
  return piece({...cards[0],layout:'modal_dfc',name:name+' // '+back,type:type+' // Land',mv,
    faces:[front,{name:back,type:'Land',text,mana:'',colors:0}]});
}
const modalGame=(card:Piece,n=1)=>simulate([opening(0,undefined,card),blank],42,0,true,n);
const modalLast=(g:GameForModal,i=0)=>g.frames.at(-1)!.table[i];
type GameForModal=ReturnType<typeof simulate>;
test('Modal lands recognize the 22 spell fronts and preserve unknown layouts as gaps',()=>{
  for(const [type,names] of Object.entries({
    Instant:['Sink into Stupor','Fell the Profane','Malakir Rebirth','Jwari Disruption','Hagra Mauling','Silundi Vision',
      'Valakut Awakening','Revitalizing Repast','Waterlogged Teachings','Beyeen Veil'],
    Sorcery:['Bala Ged Recovery','Sea Gate Restoration',"Emeria's Call",'Makindi Stampede','Zof Consumption'],
    'Creature — Human':['Witch Enchanter','Disciple of Freyalise','Tangled Florahedron','Kazandu Mammoth','Skyclave Cleric','Umara Wizard','Akoum Warrior']
  })) for(const name of names) {
    const c=modalCard(name,type);
    assert.equal(c.proxy,false,name);
    assert.equal(c.back?.entry,'tapped',name);
    assert.equal(c.spell,type==='Instant'||type==='Sorcery',name);
    assert.equal(c.name,name);
  }
  assert.ok(modalCard('Unknown Ritual').proxy);
  assert.equal(modalCard('Fell the Profane','Instant','Bog','{T}: Add {B}. Draw a card.').back,undefined);
});
test('Modal lands use a Pathway back to pay for a missing color and revert when leaving play',()=>{
  const c=modalCard('Clearwater Pathway','Land','Murkwater Pathway','{T}: Add {B}.',0,'');
  const a=position(opening(0,undefined,testBody('Black spell',1,[4],3)),0,3,c);
  const g=simulate([a,blank],42,0,true,1);
  assert.ok(eventsOf(g).some(x=>x.includes('plays Murkwater Pathway')));
  assert.equal(modalLast(g).creatures,1);
  const z=graveFixture();
  for(const dest of ['graveyard','hand','library','exile'] as const) {
    leave(z,otherLand(c),dest);
    assert.equal(z[dest].at(-1),c);
  }
});
test('Modal lands keep one land plus a spell land and pay three life for immediate mana',()=>{
  const c=modalCard('Fell the Profane','Instant','Fell Mire',"As this land enters, you may pay 3 life. If you don't, it enters tapped.\n{T}: Add {B}.",4,'{2}{B}{B}');
  const a=opening(0,undefined,c,testBody('Black spell',2,[4,1]));
  for(let i=4;i<8;i++) position(a,0,i,testBody('Late',12,[]));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(g.stats[0].mulligans,0);
  assert.equal(modalLast(g).life,37);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(modalLast(g).lands,2);
});
test('Modal lands support hybrid backs and limit Teachings searches to instants and flash',()=>{
  const c=modalCard('Waterlogged Teachings','Instant','Inundated Archive','This land enters tapped.\n{T}: Add {U} or {B}.',4,'{3}{U/B}');
  assert.equal(c.back?.colors,6);
  assert.deepEqual(c.needs,[6]);
  const z=graveFixture();
  z.library=[giant,raise,witness('Flash body',3,'Creature — Elf','Flash')];
  assert.deepEqual(searchLibrary(z,c,4),['Flash body']);
  assert.deepEqual(searchLibrary(z,c,4),[]);
});
test('Modal lands Sea Gate draws after casting and removes cleanup hand limit',()=>{
  const g=modalGame(modalCard('Sea Gate Restoration','Sorcery'));
  assert.equal(modalLast(g).hand,11);
  assert.deepEqual(modalLast(g).graveyard,['Sea Gate Restoration']);
});
test('Modal lands Valakut puts cards on the bottom without discarding',()=>{
  const g=modalGame(modalCard('Valakut Awakening'));
  assert.equal(modalLast(g).hand,6);
  assert.deepEqual(modalLast(g).graveyard,['Valakut Awakening']);
  assert.ok(eventsOf(g).some(e=>e.includes('puts 2 on the bottom')));
});
test('Modal lands Silundi reveals one spell and bottoms the rest',()=>{
  const a=position(opening(0,undefined,modalCard('Silundi Vision')),0,12,raise);
  const g=simulate([a,blank],42,0,true,1);
  assert.ok(eventsOf(g).some(e=>e.includes('reveals Reanimate')));
  assert.equal(modalLast(g).hand,6);
});
test('Modal lands Zof drains all opponents and gains four once',()=>{
  const g=simulate([opening(0,undefined,modalCard('Zof Consumption','Sorcery')),blank,blank],42,0,true,1);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[44,36,36]);
});
test('Modal lands Emeria makes two 4/4 Angels and Cleric gains two life',()=>{
  const g=modalGame(modalCard("Emeria's Call",'Sorcery'));
  assert.equal(modalLast(g).power,8);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(modalLast(modalGame(modalCard('Skyclave Cleric','Creature — Cleric'))).life,42);
});
test('Modal lands landfall grows the Mammoth for combat',()=>{
  const g=modalGame(modalCard('Kazandu Mammoth','Creature — Elephant'),2);
  assert.equal(modalLast(g,1).life,36);
});
test('Modal lands Sink returns an uncounterable spell to hand',()=>{
  const a=opening(0,undefined,modalCard('Sink into Stupor'));
  const b=opening(1,undefined,testBody('Toski, Bearer of Secrets',1,[1]));
  const g=simulate([a,b],42,0,true,1);
  assert.ok(eventsOf(g).some(x=>x.includes('returns to hand') && x.includes('Toski')));
  assert.equal(modalLast(g,1).creatures,0);
  assert.deepEqual(modalLast(g,1).graveyard,[]);
});
test('Modal lands Jwari counters only if the caster cannot pay one',()=>{
  for(const price of [0,1]) {
    const g=simulate([opening(0,undefined,modalCard('Jwari Disruption')),opening(1,undefined,testBody('Victim',price,[]))],42,0,true,1);
    assert.equal(modalLast(g,1).creatures,1-price);
    assert.equal(g.stats[0].responses,1);
  }
});
test('Modal lands Rebirth returns a destroyed creature while Repast keeps it alive',()=>{
  for(const name of ['Malakir Rebirth','Revitalizing Repast']) {
    const a=opening(0,undefined,freeAttacker(6),modalCard(name));
    const b=opening(1,undefined,modalCard('Fell the Profane'));
    const g=simulate([a,b],42,0,true,1);
    assert.equal(modalLast(g).creatures,1,name);
    assert.equal(g.stats[0].deaths,Number(name==='Malakir Rebirth'),name);
    assert.equal(modalLast(g).life,name==='Malakir Rebirth'?38:40);
    assert.equal(modalLast(g).counters.length,Number(name==='Revitalizing Repast'));
  }
});
test('Modal lands Beyeen reduces opposing attack power for the turn',()=>{
  const g=simulate([opening(0,undefined,modalCard('Beyeen Veil')),opening(1,undefined,freeAttacker(6,'haste'))],42,0,true,1);
  assert.equal(modalLast(g).life,36);
});
test('Modal lands support cards trigger on first main and spell casts',()=>{
  const g=modalGame(defense('Black Market Connections'),2);
  assert.equal(modalLast(g).life,34);
  assert.equal(modalLast(g).power,3);
  assert.equal(g.stats[0].tokens,2);
  const a=opening(0,undefined,witness('Forgotten Ancient'));
  const b=opening(1,undefined,defense('Propaganda'));
  const h=simulate([a,b],42,0,true,1);
  assert.ok(modalLast(h).counters.some(x=>x.includes('Forgotten Ancient')));
});
test('Modal lands support cards exile Spirit Guide only to fund a spell',()=>{
  const spirit=witness('Simian Spirit Guide',3);
  const a=opening(0,undefined,spirit,testBody('Red spell',2,[8]));
  const g=simulate([a,blank],42,0,true,1);
  assert.deepEqual(modalLast(g).exile,['Simian Spirit Guide']);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(g.stats[0].spells,1);
  assert.equal(modalLast(modalGame(spirit,3)).creatures,1);
});
test('Modal lands support cards Chalice spends two mana per counter',()=>{
  const a=position(opening(0,undefined),0,9,relic('Everflowing Chalice',0));
  const g=simulate([a,blank],42,0,true,4);
  assert.ok(eventsOf(g).some(e=>e.includes('Everflowing Chalice · 2 charge counters')));
});
test('Modal lands support cards Rakdos Charm chooses only one mode',()=>{
  const a=opening(0,undefined,freeAttacker(1),relic('Sol Ring',1));
  const b=opening(1,undefined,quick('Rakdos Charm'));
  const g=simulate([a,b],42,0,true,1);
  assert.deepEqual(modalLast(g).graveyard,['Sol Ring']);
  assert.equal(modalLast(g).life,40);
  const h=simulate([opening(0,undefined,freeAttacker(1)),b],42,0,true,1);
  assert.equal(modalLast(h).life,39);
});
test('Modal lands Witch destroys a rock and Disciple trades another creature for life and cards',()=>{
  const a=opening(0,undefined,relic('Sol Ring',1));
  const b=opening(1,undefined,modalCard('Witch Enchanter','Creature — Human'));
  assert.deepEqual(modalLast(simulate([a,b],42,0,true,1)).graveyard,['Sol Ring']);
  const c=opening(0,undefined,freeAttacker(4),modalCard('Disciple of Freyalise','Creature — Elf',undefined,undefined,2));
  const g=simulate([c,blank],42,0,true,2);
  assert.equal(modalLast(g).life,44);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].draws,5);
});
test('Modal lands Florahedron supplies green after untapping and Makindi boosts a pair',()=>{
  const a=opening(0,undefined,modalCard('Tangled Florahedron','Creature — Elemental'),testBody('Green spell',3,[16],4));
  const g=simulate([a,blank],42,0,true,2);
  assert.equal(modalLast(g).creatures,2);
  const b=opening(0,undefined,freeAttacker(2),freeAttacker(2),modalCard('Makindi Stampede','Sorcery'));
  const h=simulate([b,blank],42,0,true,2);
  assert.equal(modalLast(h,1).life,32);
});
test('Modal lands Hagra costs less against nonbasic lands and Recovery retrieves a spell',()=>{
  const hagra=modalCard('Hagra Mauling','Instant',undefined,undefined,4);
  for(const basic of [false,true]) {
    const a=coloredOpening(0,{...plainsLand,basic},undefined,freeAttacker(4));
    const b=opening(1,undefined,hagra);
    const g=simulate([a,b],42,0,true,3);
    assert.equal(modalLast(g).creatures,Number(basic));
  }
  const c=opening(0,undefined,modalCard('Zof Consumption','Sorcery'),modalCard('Bala Ged Recovery','Sorcery'));
  const h=simulate([c,blank],42,0,true,2);
  assert.equal(h.stats[0].recovered,1);
  assert.equal(modalLast(h,1).life,32);
});
test('Modal lands Rakdos Charm can exile a graveyard and Forgotten Ancient moves counters at upkeep',()=>{
  const a=opening(0,undefined,modalCard('Zof Consumption','Sorcery'));
  const b=opening(1,undefined,quick('Rakdos Charm'));
  const g=simulate([a,b],42,0,true,1);
  assert.deepEqual(modalLast(g).exile,['Zof Consumption']);
  const c=opening(0,undefined,witness('Forgotten Ancient'),freeAttacker(1,'flying'));
  const d=opening(1,undefined,defense('Propaganda'));
  const h=simulate([c,d],42,0,true,2);
  assert.ok(eventsOf(h).some(x=>x.includes('Forgotten Ancient moves')));
});

import {adeline, expertise, ignition, mondrak, shift} from '../src/playtest/tokens.ts';
import {coat, helm, spear} from '../src/playtest/equipment.ts';
const squad=(text:string,name='Token spell')=>fixture(name,'{W}',1,'Sorcery',text);
const trio=squad('Create three 1/1 white Soldier creature tokens.',"Captain's Call");
const recruit=witness('Attended Knight',1,'Creature — Human Knight','First strike\nWhen this creature enters, create a 1/1 white Soldier creature token.');
const dominus={...witness(mondrak,1,'Legendary Creature — Phyrexian Horror','Put an indestructible counter on Mondrak.'),p:4,t:4};
const legendGear=(name:string,n:number)=>fixture(name,'{'+n+'}',n,'Legendary Artifact — Equipment',name===coat?'Flash\nIndestructible':'');
const instantKill=fixture('Removal','{W}',1,'Sorcery','Destroy target creature.');
const faceShift=quick(shift);
test('Token expansion recognizes complete instructions and keeps unmatched riders as gaps',()=>{
  assert.equal(trio.kind,'create');
  assert.equal(recruit.text,'first strike');
  const effect=squad('Create two tapped 1/2 white and blue Bird Soldier creature tokens with flying and vigilance.').creates!;
  assert.deepEqual([effect.token.p,effect.token.t,effect.token.printedColors,effect.token.text,effect.tapped],[1,2,3,'flying|vigilance',true]);
  assert.deepEqual(effect.token.subtypes,['Bird','Soldier']);
  assert.equal(squad('Create a 1/1 colorless Thopter artifact creature token with flying.').creates?.token.artifact,true);
  for(const text of ['Create two 1/1 white Soldier creature tokens. Draw a card.',
    'Create a 3/3 green Beast creature token with ward {2}.','Create X 1/1 red Goblin creature tokens.']) assert.equal(unhandled(squad(text)),true);
  assert.equal(witness('Complex',1,'Creature — Elf','Whenever this creature attacks, create a 1/1 green Elf creature token tapped and attacking.').proxy,true);
});
test('Token expansion entry and upkeep effects run at the right time',()=>{
  assert.equal(modalLast(modalGame(recruit)).creatures,2);
  const engine=fixture('Upkeep','{W}',1,'Enchantment','At the beginning of your upkeep, create a 2/2 black Zombie creature token.');
  assert.equal(modalGame(engine).stats[0].tokens,0);
  assert.equal(modalGame(engine,3).stats[0].tokens,2);
  const producer=witness('Attack maker',1,'Creature — Human','Whenever this creature attacks, create a 1/1 white Soldier creature token.');
  assert.equal(modalGame(producer,2).stats[0].tokens,1);
});
test('Token expansion death creates a token only when the original dies',()=>{
  const maker=witness('Death maker',1,'Creature — Human','When this creature dies, create a 2/2 black Zombie creature token.');
  for(const spell of [instantKill,faceShift]) {
    const g=simulate([opening(0,undefined,{...maker,p:5}),opening(1,undefined,spell)],42,0,true,1);
    assert.equal(g.stats[0].tokens,Number(spell===instantKill));
    assert.equal(modalLast(g).power,2);
  }
});
test('Token expansion simple equipment preserves stats and keywords without changing the generator',()=>{
  const card=fixture('Test weapon','{0}',0,'Artifact — Equipment','Equipped creature gets +2/+1 and has flying and lifelink.\nEquip {1}');
  assert.equal(card.kind,'equipment');
  assert.equal(gear.has(card.name),false);
  const g=simulate([opening(0,undefined,card,freeAttacker(2,'haste')),blank],42,0,true,1);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),[44,36]);
  assert.equal(unhandled(fixture('Other','{1}',1,'Artifact — Equipment','Equipped creature gets +1/+1.\nWhenever you attack, draw a card.\nEquip {1}')),true);
});
test('Token expansion Mondrak doubles without starting indestructible',()=>{
  assert.equal(dominus.text,'');
  const a=opening(0,undefined,dominus,{...trio,cost:2});
  assert.equal(simulate([a,blank],42,0,true,2).stats[0].tokens,6);
  const b=opening(1,undefined,instantKill);
  assert.equal(modalLast(simulate([a,b],42,0,true,1)).creatures,0);
});
test('Token expansion Mondrak sacrifices two other creatures to survive removal',()=>{
  const a=opening(0,undefined,{...dominus,cost:0,needs:[]},{...trio,cost:0,needs:[]});
  const b=opening(1,undefined,instantKill);
  const g=simulate([a,b],42,0,true,1);
  assert.equal(g.stats[0].sacrifices,2);
  assert.equal(modalLast(g).life,36);
  assert.ok(modalLast(g).counters.some(x=>x.includes('indestructible')));
});
test('Token expansion Adeline distributes Humans and counts the whole team',()=>{
  const leader=piece({...cards[0],name:adeline,layout:'normal',type:'Legendary Creature — Human Knight',mana:'{W}',mv:1,power:'*',toughness:'4',text:'Vigilance'});
  assert.equal(leader.proxy,false);
  const g=simulate([opening(0,undefined,leader),blank,blank],42,0,true,2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(modalLast(g).power,5);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),[40,36,39]);
});
test('Token expansion Helm copies a legendary commander with haste and entry effects',()=>{
  const leader={...recruit,cmd:true,legendary:true,p:3};
  const a=opening(0,leader,legendGear(helm,0));
  const g=simulate([a,blank],42,0,true,5);
  assert.equal(g.stats[0].tokens,3);
  assert.equal(modalLast(g).creatures,4);
  assert.ok(eventsOf(g).some(x=>x.includes('nonlegendary copies')));
  assert.equal(modalLast(g,1).life,21);
});
test('Token expansion Mithril Coat attaches on entry and has a separate equip cost',()=>{
  const a=opening(0,undefined,{...freeAttacker(6),legendary:true},legendGear(coat,1));
  const b=opening(1,undefined,instantKill);
  const g=simulate([a,b],42,0,true,1);
  assert.equal(g.stats[0].attachments,1);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(gear.get(coat)?.cost,3);
});
test('Token expansion Shadowspear strips opposing protections for removal',()=>{
  const a=opening(0,undefined,freeAttacker(4,'hexproof|indestructible'));
  const b=opening(1,undefined,legendGear(spear,0),instantKill);
  const g=simulate([a,b],42,0,true,2);
  assert.ok(eventsOf(g).some(x=>x.includes('activates Shadowspear')));
  assert.equal(modalLast(g).creatures,0);
});
test('Token expansion manifest hides a creature then turns up without entry triggers',()=>{
  const a=position(opening(0,undefined,freeAttacker(6)),0,7,{...recruit,p:4,t:4});
  const b=opening(1,undefined,faceShift);
  const g=simulate([a,b],42,0,true,2);
  assert.ok(eventsOf(g).some(x=>x.includes('turns Attended Knight face up')));
  assert.equal(modalLast(g).power,4);
  assert.equal(g.stats[0].tokens,0);
  assert.equal(g.stats[0].spells,1);
});
test('Token expansion a dying manifest sends the actual card to the graveyard',()=>{
  const a=position(opening(0,undefined,freeAttacker(6)),0,7,plainsLand);
  const b=opening(1,undefined,faceShift,{...instantKill,cost:2});
  const g=simulate([a,b],42,0,true,2);
  assert.deepEqual(modalLast(g).graveyard,['Plains']);
});
test('Token expansion Expertise casts exactly one newly drawn spell for free',()=>{
  const a=opening(0,undefined,freeAttacker(3),squad('',expertise));
  position(a,0,7,testBody('Too big',6,[8],7));
  position(a,0,8,testBody('Free',5,[8],5));
  position(a,0,9,testBody('Cheaper',4,[8],4));
  const g=simulate([a,blank],42,0,true,1);
  assert.equal(g.stats[0].draws,3);
  assert.equal(g.stats[0].spells,3);
  assert.equal(modalLast(g).power,8);
  assert.ok(eventsOf(g).some(x=>x.includes('Free without paying')));
});
test('Token expansion Ignition uses its source for lifelink, damage and deathtouch',()=>{
  const a=opening(0,undefined,{...freeAttacker(6),t:9});
  const b=opening(1,undefined,freeAttacker(4,'lifelink|deathtouch'),squad('',ignition));
  const g=simulate([a,b,blank],42,0,true,1);
  assert.equal(modalLast(g).creatures,0);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[36,52,36]);
});
test('Token expansion Tymna counts two opponents even when one takes double strike',()=>{
  const leader=fixture(tymna,'{W}',1,'Legendary Creature — Human Cleric','Lifelink, double strike');
  const a=opening(0,leader,{...witness(adeline),cost:0,needs:[]});
  const g=simulate([a,blank,blank],42,0,true,2);
  assert.equal(eventsOf(g).filter(x=>x.includes('pays 2 life to draw with Tymna')).length,1);
  assert.equal(g.stats[0].draws,4);
});
test('Token expansion Ignition can poison opponents but never deals commander combat damage',()=>{
  const leader={...freeAttacker(5,'infect'),cmd:true};
  const g=simulate([opening(0,leader,squad('',ignition)),blank,blank],42,0,true,1);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.poison),[0,5,5]);
  assert.equal(g.stats[0].damage,0);
});
test('Token expansion Shadowspear protections return on the next turn',()=>{
  const a=opening(0,undefined,freeAttacker(4,'hexproof|indestructible'));
  const b=opening(1,undefined,legendGear(spear,0),freeAttacker(1,'haste|shroud'));
  const c=opening(2,undefined,instantKill);
  const g=simulate([a,b,c],42,0,true,1);
  assert.ok(eventsOf(g).some(x=>x.includes('activates Shadowspear')));
  assert.equal(modalLast(g).creatures,1);
  assert.equal(g.stats[2].spells,0);
});
test('Token expansion Expertise still allows a counter to stop the free spell',()=>{
  const a=opening(0,undefined,freeAttacker(4),{...squad('',expertise),cost:2});
  position(a,0,8,testBody('Follow-up',5,[8],5));
  const b=opening(1,undefined,fixture('Essence Scatter','{W}',1,'Instant','Counter target creature spell.'));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[1].responses,1);
  assert.ok(eventsOf(g).some(x=>x.includes('counters A’s Follow-up')));
  assert.equal(modalLast(g).creatures,1);
});

import {ballista, eiganjo, fanatic, ozolith, selvala, skin, vitality} from '../src/playtest/development.ts';
const machineCard=piece({...cards[0],name:ballista,type:'Artifact Creature — Construct',mana:'{X}{X}',mv:0,power:'0',toughness:'0',text:''});
const channelWhite=fixture(eiganjo,'',0,'Legendary Land','{T}: Add {W}.\nChannel — Discard this card.');
const auraSpell=(text:string)=>fixture('Simple Aura','{W}',1,'Enchantment — Aura','Enchant creature\n'+text);
const runPower=(n:number,...cards:Piece[])=>simulate([opening(0,undefined,...cards),blank],42,0,true,n);
test('Mana and counters friendly Auras apply their complete bonuses, granted abilities and draw',()=>{
  const c=auraSpell('When this Aura enters, draw a card.\nEnchanted creature gets +2/+1 and has flying and lifelink.');
  assert.equal(c.kind,'aura');
  const g=runPower(1,freeAttacker(2,'haste'),c);
  assert.equal(g.stats[0].draws,1);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[44,36]);
  assert.equal(unhandled(auraSpell('Enchanted creature gets +2/+2.\nWhen this Aura enters, sacrifice a creature.')),true);
  assert.equal(unhandled(auraSpell('Enchanted creature gets -1/-1.')),true);
});
test('Mana and counters umbra armor saves its host and falls off after destruction',()=>{
  const c=auraSpell('Enchanted creature gets +2/+2.\nUmbra armor');
  const g=simulate([opening(0,undefined,freeAttacker(2),c),opening(1,undefined,instantKill)],42,0,true,1);
  assert.equal(modalLast(g).power,2);
  assert.deepEqual(modalLast(g).graveyard,[c.name]);
});
test('Mana and counters attack draws trigger on declaration, even if the creature is blocked',()=>{
  const a=witness('Sky scout',1,'Creature — Bird','Flying\nWhenever this creature attacks, draw a card.');
  const b=opening(1,undefined,freeAttacker(1,'reach'));
  const g=simulate([opening(0,undefined,a),b],42,0,true,2);
  assert.equal(g.stats[0].draws,2);
  assert.equal(modalLast(g,1).life,40);
});
test('Mana and counters fixed life and draw effects preserve timing and multiplayer scope',()=>{
  const debt=squad('You draw two cards and you lose 2 life.');
  assert.equal(modalLast(modalGame(debt)).life,38);
  assert.equal(modalGame(debt).stats[0].draws,2);
  const c=witness('Visitor',1,'Creature — Bird','Flying\nWhen this creature enters, each opponent loses 3 life and you gain 3 life.');
  const g=simulate([opening(0,undefined,c),blank,blank],42,0,true,1);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[43,37,37]);
  const engine=fixture('Fountain','{W}',1,'Artifact','At the beginning of your upkeep, you gain 2 life.');
  assert.equal(modalLast(modalGame(engine,3)).life,44);
  assert.equal(unhandled(squad('You gain 3 life. If you control a Plains, draw a card.')),true);
  assert.equal(unhandled(squad('Draw a card. Discard a card.')),true);
});
test('Mana and counters fixed death draw does not trigger from exile',()=>{
  const c=witness('Sad robot',1,'Artifact Creature — Construct','When this creature dies, draw a card.');
  for(const spell of [instantKill,faceShift]) {
    const g=simulate([opening(0,undefined,{...c,p:5}),opening(1,undefined,spell)],42,0,true,1);
    assert.equal(g.stats[0].draws,Number(spell===instantKill));
  }
});
test('Mana and counters Waterskin untaps for a response on the next opponent turn',()=>{
  const a=opening(0,undefined,relic(skin,1),testBody('Mana user',1,[8]),{...quick('Counterspell'),needs:[2]});
  const b=opening(1,undefined,testBody('Threat',1,[1]));
  const g=simulate([a,b],42,0,true,1);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(g.stats[0].responses,1);
  assert.equal(modalLast(g,1).creatures,0);
  assert.ok(eventsOf(g).some(x=>x.includes('untaps '+skin)));
});
test('Mana and counters Selvala watches every player and ties never draw',()=>{
  const scout={...witness(selvala),p:2};
  const a=opening(0,undefined,scout);
  for(const power of [2,3]) {
    const g=simulate([a,opening(1,undefined,freeAttacker(power))],42,0,true,1);
    assert.equal(g.stats[0].draws,0);
    assert.equal(g.stats[1].draws,power===3?2:1);
  }
});
test('Mana and counters Selvala activation spends a green source and produces mixed colors',()=>{
  for(const land of [plainsLand,forestLand]) {
    const a=coloredOpening(0,land,undefined,{...witness(selvala),needs:[]},freeAttacker(4),testBody('Mixed',5,[1,2,4,8]));
    const g=simulate([a,blank],42,0,true,2);
    assert.equal(modalLast(g).creatures,land===forestLand?3:2);
  }
});
test('Mana and counters Fanatic uses four green only with ferocious',()=>{
  for(const n of [3,4]) {
    const g=runPower(2,witness(fanatic),freeAttacker(n),testBody('Demanding',6,[16,16,16,16]));
    assert.equal(modalLast(g).creatures,n===4?3:2);
  }
});
test('Mana and counters eternalize exiles the physical Fanatic and makes a 4/4 token',()=>{
  const a=coloredOpening(0,forestLand,undefined,{...witness(fanatic),needs:[]});
  const b=opening(1,undefined,instantKill);
  const g=simulate([a,b],42,0,true,4);
  assert.deepEqual(modalLast(g).exile,[fanatic]);
  assert.equal(modalLast(g).power,4);
  assert.equal(g.stats[0].tokens,1);
});
test('Mana and counters Vitality survives death as an enchantment and grants rainbow mana',()=>{
  const a=opening(0,undefined,{...witness(vitality,1,'Enchantment Creature — Elk Glimmer'),p:5},freeAttacker(1),testBody('Red spell',3,[8]));
  const b=opening(1,undefined,instantKill);
  const g=simulate([a,b],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes('returns as a noncreature enchantment')));
  assert.equal(modalLast(g).creatures,2);
  assert.ok(modalLast(g).board.includes(vitality));
  assert.deepEqual(modalLast(g).graveyard,[]);
});
test('Mana and counters Eiganjo channels for one white with two legends, without casting',()=>{
  const a=opening(0,undefined,{...freeAttacker(1),legendary:true},{...freeAttacker(1),name:'Second knight',legendary:true});
  position(a,0,3,channelWhite);
  const b=opening(1,undefined,freeAttacker(4,'haste'));
  const g=simulate([a,b],42,0,true,1);
  assert.deepEqual(modalLast(g).graveyard,[eiganjo]);
  assert.equal(g.stats[0].spells,2);
  assert.equal(modalLast(g,1).creatures,0);
  assert.equal(modalLast(g).life,40);
});
test('Mana and counters Eiganjo respects hexproof and the printed channel cost',()=>{
  for(const text of ['haste','haste|hexproof']) {
    const a=position(opening(0,undefined),0,3,channelWhite);
    const b=opening(1,undefined,freeAttacker(4,text));
    const g=simulate([a,b],42,0,true,3);
    assert.equal(modalLast(g,1).creatures,Number(text.includes('hexproof')));
    assert.equal(modalLast(g).life,text.includes('hexproof')?28:32);
  }
});
test('Mana and counters Ballista pays twice X and grows using spare mana',()=>{
  assert.equal(machineCard.proxy,false);
  assert.equal(modalLast(modalGame(machineCard)).creatures,0);
  const g=modalGame(machineCard,4);
  assert.equal(modalLast(g).power,2);
  assert.ok(eventsOf(g).some(e=>e.includes('pays 4 to add a counter')));
  const a=position(opening(0,undefined),0,9,machineCard);
  const h=simulate([a,blank],42,0,true,4);
  assert.equal(modalLast(h).power,2);
  assert.ok(eventsOf(h).some(e=>e.includes('X = 2')));
});
test('Mana and counters Ballista pays its last counter before the damage resolves',()=>{
  const a=opening(0,undefined,{...freeAttacker(4),t:1});
  const g=simulate([a,opening(1,undefined,machineCard)],42,0,true,2);
  assert.equal(modalLast(g).creatures,0);
  assert.equal(modalLast(g,1).creatures,0);
  assert.deepEqual(modalLast(g,1).graveyard,[ballista]);
});
test('Mana and counters Ballista entry counters use additive replacements once',()=>{
  const a=position(opening(0,undefined,defense('Hardened Scales')),0,9,machineCard);
  const g=simulate([a,blank],42,0,true,4);
  assert.equal(modalLast(g).power,3);
});
test('Mana and counters Ozolith preserves counters across exile and transfers them at combat',()=>{
  const a=opening(0,undefined,relic(ozolith,0,true),machineCard,defense('Hardened Scales'));
  const b=opening(1,undefined,{...faceShift,cost:2,instant:false});
  const g=simulate([a,b],42,0,true,3);
  assert.ok(eventsOf(g).some(e=>e.includes(ozolith+' moves its counters')));
  assert.deepEqual(modalLast(g).exile,[ballista]);
  assert.equal(modalLast(g).power,5);
});

import { breaker, citadel as blackCitadel, divining, forge as mysticForge, jeska, mosswort, sylvan } from '../src/playtest/selection.ts';
const willCard=squad('',jeska);
const reckless=squad('Exile the top two cards of your library. Until the end of your next turn, you may play those cards.', 'Reckless Impulse');
const hideLand=fixture(mosswort,'',0,'Land','Hideaway 4\nThis land enters tapped.\n{T}: Add {G}.');
const runLibrary=(a:Seat,n=1)=>simulate([a,blank],42,0,true,n);
test('Library access recognizes whole effects and refuses extra costs and riders',()=>{
  assert.equal(reckless.select?.n,2);
  assert.equal(reckless.select?.nextTurn,true);
  assert.equal(squad('Surveil 2. Draw a card.').select?.draw,1);
  assert.equal(unhandled(squad('Scry 2. Draw a card. Discard a card.')),true);
  assert.equal(unhandled(squad('Exile the top two cards of your library. You may play them this turn. Lose 1 life.')),true);
  assert.equal(witness('Mystery',4,'Creature — Sphinx','Flying\nWhenever an opponent sings a song, scry 1.\nCycling {U}').proxy,true);
  assert.equal(witness('Flying',4,'Creature — Bird','Flying\nCycling {1}').proxy,false);
});
test('Library access normal cycling costs mana, discards and draws without casting',()=>{
  const c=witness('Drake',5,'Creature — Drake','Flying\nCycling {U}');
  for(const land of [plainsLand,fixture('Island','',0,'Basic Land — Island')]) {
    const g=runLibrary(coloredOpening(0,land,undefined,c));
    assert.equal(g.stats[0].draws,Number(land.colors===2));
    assert.equal(g.stats[0].spells,0);
    assert.equal(modalLast(g).graveyard.includes('Drake'),land.colors===2);
  }
});
test('Library access typecycling finds a nonbasic of the right type instead of drawing',()=>{
  const c=witness('Big forest creature',6,'Creature — Beast','Trample\nForestcycling {1}');
  const a=position(opening(0,undefined,c),0,17,{...forestLand,name:'Woodland',basic:false});
  const g=runLibrary(a);
  assert.equal(g.stats[0].draws,0);
  assert.equal(g.stats[0].searched,1);
  assert.ok(eventsOf(g).some(x=>x.includes('cycles Big forest creature for Woodland')));
});
test('Library access surveil, scry and selection move cards to different zones',()=>{
  const spell=testBody('Selected',1,[1]);
  for(const text of ['Surveil 1.\nDraw a card.','Scry 1.\nDraw a card.',
    'Look at the top two cards of your library. Put one of them into your hand and the other on the bottom of your library.']) {
    const a=opening(0,undefined,squad(text));
    position(a,0,7,{...spell,name:'Skip',kind:'idle'});
    position(a,0,8,spell);
    const g=runLibrary(a,2);
    assert.ok(eventsOf(g).some(e=>e.includes('casts Selected')));
    assert.equal(g.stats[0].draws,text.startsWith('Look')?1:2);
    assert.equal(modalLast(g).graveyard.includes('Skip'),text.startsWith('Surveil'));
  }
});
test('Library access entry and hit triggers preserve creature keywords and draw timing',()=>{
  const body=witness('Scout',1,'Creature — Bird','Flying\nWhen this creature enters, scry 2.');
  assert.equal(body.text,'flying');
  assert.ok(eventsOf(modalGame(body)).some(e=>e.includes('scry 2')));
  const thief=witness('Thief',1,'Creature — Human','Double strike\nWhenever this creature deals combat damage to a player, draw a card.');
  assert.equal(modalGame(thief,2).stats[0].draws,3);
});
test('Library access one-turn exile expires without moving unused cards to the graveyard',()=>{
  const c=squad('Exile the top two cards of your library. You may play them this turn.');
  const a=position(opening(0,undefined,c),0,7,testBody('Later',2,[1]));
  position(a,0,8,freeAttacker(3));
  const g=runLibrary(a,3);
  assert.equal(modalLast(g).creatures,1);
  assert.deepEqual(modalLast(g).exile,['Later']);
  assert.equal(g.stats[0].draws,2);
});
test('Library access next-turn permissions expire after exactly one extra turn',()=>{
  const a=position(opening(0,undefined,reckless),0,7,testBody('Next',2,[1]));
  position(a,0,8,testBody('Too late',3,[1]));
  const g=runLibrary(a,4);
  assert.deepEqual(modalLast(g).exile,['Too late']);
  assert.ok(eventsOf(g).some(e=>e.includes('casts Next from exile')));
  assert.equal(modalLast(g).creatures,1);
});
test('Library access playing an exiled land consumes a land play and pays no spell cost',()=>{
  const a=opening(0,undefined,reckless);
  const g=runLibrary(a,2);
  assert.equal(modalLast(g).lands,2);
  assert.equal(modalLast(g).exile.length,1);
  assert.equal(g.stats[0].spells,1);
  assert.ok(eventsOf(g).some(e=>e.includes('plays Plains from exile')));
});
test('Library access Jeska chooses mana for a follow-up without a commander',()=>{
  const a=opening(0,undefined,willCard,testBody('Red',5,[8,8]));
  const g=simulate([a,opening(1,undefined)],42,0,true,1);
  assert.equal(modalLast(g).creatures,1);
  assert.deepEqual(modalLast(g).exile,[]);
  assert.ok(eventsOf(g).some(e=>e.includes('adds 7 red mana')));
});
test('Library access Jeska uses both modes with a commander on the battlefield',()=>{
  const a=opening(0,{...freeAttacker(2),cmd:true},{...willCard,cost:2});
  position(a,0,8,testBody('Exiled red',5,[8]));
  const g=simulate([a,opening(1,undefined)],42,0,true,2);
  assert.ok(eventsOf(g).some(e=>e.includes('casts Exiled red from exile')));
  assert.equal(modalLast(g).exile.length,2);
  assert.equal(modalLast(g).creatures,2);
});
test('Library access Forge pays normal costs and cannot cast an artifact land',()=>{
  const a=opening(0,undefined,relic(mysticForge,0));
  position(a,0,7,{...plainsLand,name:'Artifact land',artifact:true});
  position(a,0,8,relic('Sol Ring',1));
  position(a,0,9,{...testBody('Colored',1,[1]),printedColors:1});
  const g=runLibrary(a);
  assert.deepEqual(modalLast(g).exile,['Artifact land']);
  assert.equal(modalLast(g).life,39);
  assert.equal(modalLast(g).lands,1);
  assert.ok(eventsOf(g).some(e=>e.includes('casts Sol Ring from the library with Mystic Forge')));
  assert.equal(modalLast(g).creatures,0);
});
test('Library access Forge can cast colorless creatures but cannot skip their costs',()=>{
  const a=opening(0,undefined,relic(mysticForge,0));
  position(a,0,7,{...testBody('Colorless',2,[]),printedColors:0});
  assert.equal(modalLast(runLibrary(a)).creatures,0);
  position(a,0,7,{...testBody('Cheap',1,[]),printedColors:0});
  assert.equal(modalLast(runLibrary(a)).creatures,1);
});
test('Library access Citadel spends life and leaves unplayable cards on top',()=>{
  const a=opening(0,undefined,relic(blackCitadel,1,true));
  position(a,0,7,testBody('Off color',6,[8,4]));
  position(a,0,8,testBody('Unaffordable',34,[8]));
  const g=runLibrary(a);
  assert.equal(modalLast(g).life,34);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(modalLast(g).hand,5);
  assert.equal(g.stats[0].spells,2);
});
test('Library access Citadel can play the top land without adding a second land drop',()=>{
  const a=opening(0,undefined,relic(blackCitadel,0,true));
  position(a,0,8,forestLand);
  const g=runLibrary(a,2);
  assert.equal(modalLast(g).lands,2);
  assert.ok(eventsOf(g).some(e=>e.includes('plays Forest from the library')));
});
test('Library access Top orders three and can draw before returning to the library',()=>{
  const a=opening(0,undefined,relic(divining,0));
  position(a,0,7,{...testBody('Unwanted',10,[]),kind:'idle'});
  position(a,0,8,testBody('Expensive',12,[]));
  position(a,0,9,freeAttacker(3));
  const g=runLibrary(a);
  assert.equal(g.stats[0].draws,1);
  assert.equal(modalLast(g).creatures,1);
  assert.ok(!modalLast(g).board.includes(divining));
  assert.deepEqual(modalLast(g).graveyard,[]);
});
test('Library access Sylvan pays only for cards drawn this turn',()=>{
  const a=opening(0,undefined,defense(sylvan));
  const g=runLibrary(a,2);
  assert.equal(g.stats[0].draws,3);
  assert.equal(modalLast(g).life,32);
  const b=opening(0,undefined,defense(sylvan));
  for(const i of [7,8,9]) position(b,0,i,{...testBody('Useless',10,[]),kind:'idle'});
  const h=runLibrary(b,2);
  assert.equal(modalLast(h).life,40);
  assert.equal(modalLast(h).left,91);
});
test('Library access Bridge keeps the hidden card linked and requires ten power',()=>{
  for(const size of [9,10]) {
    const a=coloredOpening(0,forestLand,undefined,freeAttacker(size));
    position(a,0,3,hideLand);
    position(a,0,9,testBody('Hidden giant',9,[8],6));
    const g=runLibrary(a,2);
    assert.equal(modalLast(g).creatures,size===10?2:1);
    assert.equal(modalLast(g).exile.length,size===10?0:1);
  }
});
test('Library access Face-Breaker rewards a player hit once per damage step',()=>{
  const c=witness(breaker,1,'Creature — Human Warrior','Menace');
  const g=runPower(1,c,freeAttacker(2,'haste|double strike'),freeAttacker(3,'haste'));
  assert.equal(g.stats[0].tokens,2);
  assert.ok(modalLast(g).board.some(x=>x.includes('2 × Treasure')));
});
test('Library access Bridge plays a hidden land in place of the normal land drop',()=>{
  const a=coloredOpening(0,forestLand,undefined,freeAttacker(10));
  position(a,0,3,hideLand);
  const g=runLibrary(a,3);
  assert.equal(modalLast(g).lands,3);
  assert.equal(modalLast(g).exile.length,0);
  assert.ok(eventsOf(g).some(e=>e.includes('puts into play with Mosswort Bridge')));
});
test('Library access Face-Breaker exchanges one treasure for a playable card',()=>{
  const a=opening(0,undefined,witness(breaker),freeAttacker(2,'haste'));
  position(a,0,8,testBody('Exiled',1,[1]));
  const g=runLibrary(a,2);
  assert.ok(eventsOf(g).some(e=>e.includes('casts Exiled from exile')));
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(modalLast(g).creatures,3);
});
test('Library access Citadel can sacrifice ten tokens for lethal life loss',()=>{
  const a=opening(0,undefined,freeAttacker(30,'haste'),squad('Create ten 1/1 white Soldier creature tokens.'),{...relic(blackCitadel,2,true)});
  const g=runLibrary(a,2);
  assert.equal(g.winner,0);
  assert.equal(g.stats[0].sacrifices,10);
  assert.equal(g.stats[0].deaths,10);
  assert.ok(eventsOf(g).some(x=>x.includes('sacrifices ten nonland permanents')));
});
test('Library access Citadel pays life before a counter and the spell goes to the graveyard',()=>{
  const a=opening(0,undefined,relic(blackCitadel,2,true));
  position(a,0,8,testBody('Countered',6,[4]));
  const b=opening(1,undefined,fixture('Essence Scatter','{W}',1,'Instant','Counter target creature spell.'));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(modalLast(g).life,34);
  assert.equal(modalLast(g).creatures,0);
  assert.deepEqual(modalLast(g).graveyard,['Countered']);
});
test('Library access Top can be recast through Citadel without an unbounded loop',()=>{
  const a=opening(0,undefined,relic(divining,0),relic(blackCitadel,0,true));
  for(const i of [7,8,9]) position(a,0,i,{...freeAttacker(1),kind:'idle'});
  const g=runLibrary(a);
  assert.equal(g.stats[0].draws,1);
  assert.equal(g.stats[0].spells,3);
  assert.ok(modalLast(g).board.includes(divining));
});

import {akroma,finale,mother,plate,plaza,squelcher,summer} from '../src/playtest/combatEffects.ts';
const battle=(a:Seat,n:number,...cards:Piece[])=>simulate([a,opening(1,undefined,...cards)],42,0,true,n);
const battleKill=(cost:number,printedColors=1)=>({...instantKill,cost,printedColors});
const protectedKnight={...witness('Paladin',1,'Creature — Knight','First strike, protection from red'),p:4,t:3};
const boostSpell=(text:string)=>fixture('Battle lesson','{W}',1,'Instant',text);
const freeCounter={...quick('Counterspell'),cost:0,needs:[],printedColors:2};
const redImp={...witness(squelcher),p:2,t:2,printedColors:8};
const heroes={...fixture(plaza,'',0,'Land'),printedColors:0};
const finish=fixture(finale,'{X}{G}{G}',2,'Sorcery');
test('Combat expansion matches printed protection against any shared color',()=>{
  assert.equal(protectedKnight.immune,8);
  for(const color of [8,9,0,1]) {
    const g=battle(opening(0,undefined,protectedKnight),1,battleKill(1,color));
    assert.equal(modalLast(g).creatures,Number(!!(color&8)));
  }
});
test('Combat expansion protection prevents a multicolored blocker',()=>{
  const g=battle(opening(0,undefined,protectedKnight),2,{...freeAttacker(2,'defender'),printedColors:10});
  assert.equal(modalLast(g,1).life,36);
});
test('Combat expansion recognizes only complete supported boost instructions',()=>{
  for(const text of ['Target creature gets +3/+3 until end of turn. Draw two cards.',
    'Target creature gains banding until end of turn.','Target creature gets +2/+2 for each Forest you control.'])
    assert.equal(boostSpell(text).pump,undefined);
  assert.equal(witness('Conditional',1,'Creature','Protection from red during your turn.').immune,0);
});
test('Combat expansion temporary power and double strike wear off',()=>{
  const card=boostSpell('Target creature gets +3/+3 and gains double strike until end of turn.');
  const g=runPower(2,freeAttacker(4,'haste'),card);
  assert.equal(modalLast(g,1).life,22);
});
test('Combat expansion team haste includes shrouded creatures',()=>{
  const g=runPower(1,freeAttacker(3,'shroud'),freeAttacker(2),
    boostSpell('Creatures you control get +1/+1 and gain haste until end of turn.'));
  assert.equal(modalLast(g,1).life,33);
});
test('Combat expansion a targeted boost cannot bypass shroud',()=>{
  const g=runPower(1,freeAttacker(4,'haste|shroud'),boostSpell('Target creature gets +3/+3 until end of turn.'));
  assert.equal(modalLast(g,1).life,36);
});
test('Combat expansion Mother needs to be ready to protect a teammate',()=>{
  for(const n of [1,2]) {
    const g=battle(opening(0,undefined,witness(mother),freeAttacker(6)),n,battleKill(n,8));
    assert.equal(modalLast(g).creatures,n);
    assert.equal(eventsOf(g).some(x=>x.includes('taps '+mother)),n===2);
  }
});
test('Combat expansion Shelter draws and sheds matching Auras',()=>{
  const shelter=boostSpell('Target creature you control gains protection from the color of your choice until end of turn.\nDraw a card.');
  const g=battle(opening(0,undefined,freeAttacker(4),{...aura('Holy Strength'),cost:0,needs:[]},shelter),1,instantKill);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(g.stats[0].draws,1);
  assert.equal(modalLast(g).graveyard.length,2);
});
test('Combat expansion Will without a commander doubles damage without lifelink',()=>{
  const g=runPower(1,freeAttacker(3,'haste'),quick(akroma));
  assert.equal(modalLast(g,1).life,34);
  assert.equal(modalLast(g).life,40);
});
test('Combat expansion Will grants both modes with a commander',()=>{
  const g=runLibrary(opening(0,freeAttacker(3),quick(akroma,2)),2);
  assert.equal(modalLast(g).life,46);
  assert.equal(modalLast(g,1).life,34);
});
test('Combat expansion Plate uses commander identity and ignores ordinary carriers',()=>{
  const gear={...item(plate,0),printedColors:0};
  for(const color of [1,8]) {
    const a=opening(0,freeAttacker(3),gear);
    a.identity=1;
    const g=battle(a,3,battleKill(3,color));
    assert.equal(g.stats[0].attachments,1);
    assert.equal(modalLast(g).creatures,Number(color===8));
  }
  assert.equal(runPower(3,freeAttacker(4),gear).stats[0].attachments,0);
});
test('Combat expansion Squelcher protects itself and subsequent spells on the stack',()=>{
  const g=battle(opening(0,undefined,redImp,testBody('Friend',2,[1])),2,freeCounter);
  assert.equal(modalLast(g).creatures,2);
});
test('Combat expansion Squelcher charges ward for another creature',()=>{
  const g=battle(opening(0,undefined,redImp,freeAttacker(5)),1,instantKill);
  assert.equal(modalLast(g,1).life,38);
  assert.equal(modalLast(g).creatures,1);
});
test('Combat expansion Veil can win a counter fight and draw once',()=>{
  const g=battle(opening(0,undefined,freeAttacker(5),quick(summer)),1,freeCounter);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(g.stats[0].draws,1);
});
test('Combat expansion Veil matches blue and black removal only',()=>{
  for(const color of [2,4,8]) {
    const g=battle(opening(0,undefined,freeAttacker(5),quick(summer)),1,battleKill(1,color));
    assert.equal(modalLast(g).creatures,Number(color!==8));
    assert.equal(g.stats[0].draws,Number(color!==8));
  }
});
test('Combat expansion Plaza restricts its any-color mana to legendary spells',()=>{
  for(const legendary of [true,false]) {
    const a=position(opening(0,undefined,{...testBody('Visitor',1,[8]),legendary}),0,3,heroes);
    assert.equal(modalLast(runLibrary(a)).creatures,Number(legendary));
  }
});
test('Combat expansion Plaza exiles itself and needs three other mana',()=>{
  for(const n of [3,4]) {
    const a=position(opening(0,undefined,{...freeAttacker(4),legendary:true}),0,3,heroes);
    const g=battle(a,n,battleKill(n));
    assert.equal(modalLast(g).creatures,Number(n===4));
    assert.equal(modalLast(g).exile.length,Number(n===4));
  }
});
test('Combat expansion Finale searches within X without casting the creature',()=>{
  const a=coloredOpening(0,forestLand,undefined,finish);
  position(a,0,19,testBody('Fetched',2,[8],5));
  position(a,0,22,testBody('Too expensive',3,[8],9));
  const g=runLibrary(a,4);
  assert.ok(eventsOf(g).some(x=>x.includes('puts Fetched onto the battlefield from the library')));
  assert.equal(g.stats[0].spells,1);
});
test('Combat expansion Finale returns a dead creature',()=>{
  const a=coloredOpening(0,forestLand,undefined,finish,testBody('Lost',1,[16],4));
  const g=battle(a,3,instantKill);
  assert.ok(eventsOf(g).some(x=>x.includes('puts Lost onto the battlefield from the graveyard')));
});
test('Combat expansion Finale at ten grants the new arrival haste and power',()=>{
  const a=coloredOpening(0,forestLand,undefined);
  position(a,0,17,finish);
  position(a,0,22,testBody('Runner',3,[8],4));
  assert.equal(modalLast(runLibrary(a,12),1).life,26);
});

import {arena, arenaText, goldspan, dragonText, manufactor, manufacture} from '../src/playtest/resources.ts';
const maker=piece({...cards[0],name:manufactor,mana:'{3}',mv:3,type:'Artifact Creature — Assembly-Worker',
  power:'1',toughness:'3',text:manufacture,colors:0});
const dragon=piece({...cards[0],name:goldspan,mana:'{3}{R}{R}',mv:5,type:'Creature — Dragon',
  power:'4',toughness:'4',text:dragonText,colors:8});
const glory={...fixture(arena,'',0,'Land',arenaText,8),printedColors:0};
const provision={...witness('Tireless Provisioner'),cost:0,needs:[],text:'defender'};
const earlyMaker={...maker,cost:0};
test('Resources recognize exact instructions, types and colors',()=>{
  assert.deepEqual([maker,dragon,glory].map(c=>[c.proxy,c.printedColors,c.colors]),[[false,0,0],[false,8,0],[false,0,8]]);
  assert.ok(maker.artifact);
  assert.equal(dragon.text,'flying|haste');
  assert.ok(fixture(arena,'',0,'Land',arenaText+' Draw a card.',8).proxy);
  assert.ok(fixture(manufactor,'{3}',3,'Artifact Creature — Assembly-Worker',manufacture+' Draw a card.').proxy);
});
test('Resources replace a Treasure once per Manufactor and preserve separate artifacts',()=>{
  for(const n of [1,2]) {
    const a=opening(0,undefined,provision,...Array.from({length:n},()=>({...earlyMaker})));
    const g=runLibrary(a,2), amount=n===1?1:3;
    assert.equal(g.stats[0].tokens,3*amount);
    assert.ok(modalLast(g).board.includes(amount+' × Treasure'));
    assert.equal(modalLast(g).board.filter(x=>x==='Food').length,amount);
    assert.equal(modalLast(g).board.filter(x=>x==='Clue').length,amount-1);
    assert.equal(g.stats[0].sacrifices,1);
    assert.ok(!modalLast(g).graveyard.includes('Clue'));
  }
});
test('Resources replace both Big Score Treasures and spend spare mana on Food after damage',()=>{
  const a=coloredOpening(0,redLand,undefined,earlyMaker,bigScore);
  const g=battle(a,8,freeAttacker(2,'flying'));
  assert.equal(g.stats[0].tokens,6);
  assert.ok(eventsOf(g).some(x=>x.includes('sacrifices a Food')));
  assert.ok(!modalLast(g).graveyard.includes('Food'));
});
test('Resources Goldspan triggers separately on attack and removal, then loses the mana bonus',()=>{
  const a=coloredOpening(0,redLand,undefined,dragon,testBody('Nine',9,[]));
  const g=battle(a,5,battleKill(5));
  assert.equal(modalLast(g,1).life,36);
  assert.equal(modalLast(g).creatures,0);
  assert.equal(g.stats[0].tokens,2);
  assert.ok(modalLast(g).board.includes('2 × Treasure'));
  assert.equal(resolveTurn(battle(a,7,battleKill(5)),'Nine'),7);
});
test('Resources existing Treasures pay two of one color while Goldspan is present',()=>{
  for(const needs of [[2,2],[2,4]]) {
    const a=coloredOpening(0,redLand,undefined,provision,{...dragon,cost:2,text:'defender'},testBody('Visitor',2,needs));
    const g=runLibrary(a,2);
    assert.equal(resolveTurn(g,'Visitor'),needs[1]===2?2:undefined);
  }
});
test('Resources Arena checks Mountain on entry and spends regular red without haste',()=>{
  const a=coloredOpening(0,glory,undefined,testBody('Runner',1,[8],3));
  assert.equal(resolveTurn(runLibrary(a,2),'Runner'),2);
  assert.equal(modalLast(runLibrary(a,2),1).life,40);
});
test('Resources Arena uses a separate red payment, grants haste and skips only one untap',()=>{
  const a=coloredOpening(0,redLand,undefined,testBody('Runner',2,[8,8],3),testBody('Later',3,[],2));
  position(a,0,4,glory);
  const g=runLibrary(a,4);
  assert.equal(resolveTurn(g,'Runner'),2);
  assert.equal(modalLast(runLibrary(a,2),1).life,37);
  assert.equal(resolveTurn(g,'Later'),4);
  assert.equal(eventsOf(g).filter(x=>x.includes('skips untapping')).length,1);
});

import {panharmonicon,panText} from '../src/playtest/resources.ts';
const pan=fixture(panharmonicon,'{4}',4,'Artifact',panText);
const freePan={...pan,cost:0};
test('Entry repeats give one additional trigger per Panharmonicon and only one artifact',()=>{
  assert.equal(pan.proxy,false);
  assert.ok(fixture(panharmonicon,'{4}',4,'Artifact',panText+' Draw a card.').proxy);
  const bauble=fixture('Lens','{1}',1,'Artifact','When this artifact enters, you gain 2 life.');
  const g=runLibrary(opening(0,undefined,freePan,{...freePan},bauble));
  assert.equal(modalLast(g).life,46);
  assert.equal(modalLast(g).board.filter(x=>x==='Lens').length,1);
  assert.equal(g.stats[0].spells,3);
});
test('Entry repeats copy the creature trigger and each Tremors trigger independently',()=>{
  const a=opening(0,undefined,freePan,fixture('Impact Tremors','{W}',1),goblinMaker);
  const g=runLibrary(a,2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(modalLast(g).creatures,3);
  assert.equal(modalLast(g,1).life,34);
});
test('Entry repeats use the controller of the watching permanent for opposing creatures',()=>{
  for(const own of [true,false]) {
    const a=opening(0,undefined,witness('Soul Warden'),...(own?[freePan]:[]));
    const g=battle(a,1,...(own?[]:[freePan]),testBody('Opponent',1,[]));
    assert.equal(modalLast(g).life,own?42:41);
    assert.equal(modalLast(g,1).creatures,1);
  }
});
test('Entry repeats exclude enchantment entry and respect once-per-turn limits',()=>{
  const a=opening(0,undefined,freePan,fixture('Prayer','{W}',1,'Enchantment','When this enchantment enters, you gain 2 life.'));
  assert.equal(modalLast(runLibrary(a)).life,42);
  const b=opening(0,undefined,freePan,{...witness('Welcoming Vampire'),cost:0,needs:[],p:5},{...goblinMaker,cost:2});
  assert.equal(eventsOf(runLibrary(b,2)).filter(x=>x.includes('draws with Welcoming Vampire')).length,1);
});
test('Entry repeats landfall for an artifact land only',()=>{
  for(const artifact of [true,false]) {
    const land=artifact?fixture('Treasure Vault','',0,'Artifact Land'):plainsLand;
    const a=coloredOpening(0,land,undefined,freePan,provision);
    assert.equal(runLibrary(a,2).stats[0].tokens,artifact?2:1);
  }
});
test('Resources Arena can split its two red mana between two creature spells',()=>{
  const a=coloredOpening(0,redLand,undefined,testBody('Setup',1,[8],1),testBody('One',1,[8],2),testBody('Two',1,[8],3));
  position(a,0,4,glory);
  const g=runLibrary(a,2);
  assert.equal(g.stats[0].spells,3);
  assert.equal(modalLast(g,1).life,34);
  assert.equal(eventsOf(g).filter(x=>x.includes('exerts Arena')).length,1);
});
test('Resources Goldspan triggers on a targeted pump but not a team boost',()=>{
  for(const team of [true,false]) {
    const trick=boostSpell((team?'Creatures you control get':'Target creature gets')+' +2/+2 until end of turn.');
    assert.equal(trick.proxy,false);
    const a=opening(0,undefined,{...dragon,cost:0,needs:[]},trick);
    const g=runLibrary(a,1);
    assert.equal(g.stats[0].spells,2);
    assert.equal(g.stats[0].tokens,team?1:2);
  }
});

import {throne, throneText, bowmasters, bowText} from '../src/playtest/tribal.ts';
const roaming=piece({...cards[0],name:throne,mana:'{4}',mv:4,type:'Artifact Creature — Golem',
  power:'4',toughness:'4',text:throneText,colors:0});
const orcs=piece({...cards[0],name:bowmasters,mana:'{1}{B}',mv:2,type:'Creature — Orc Archer',
  power:'1',toughness:'1',text:bowText,colors:4});
const freeThrone={...roaming,cost:0,text:'defender'};
const earlyOrcs={...orcs,cost:0,needs:[],text:'defender'};
const shotsOf=(g:GameForModal)=>eventsOf(g).filter(x=>x.includes('triggers '+bowmasters));
test('Throne and Bowmasters use printed types, costs and colors and reject extra conditions',()=>{
  assert.deepEqual([roaming.proxy,roaming.artifact,roaming.printedColors,roaming.cost],[false,true,0,4]);
  assert.deepEqual([orcs.proxy,orcs.flash,orcs.printedColors,orcs.needs],[false,true,4,[4]]);
  assert.ok(fixture(throne,'{4}',4,'Artifact Creature — Golem',throneText+' Draw a card.').proxy);
  assert.ok(fixture(bowmasters,'{1}{B}',2,'Creature — Orc Archer',bowText+' Howl at the moon.').proxy);
  assert.ok(fixture(throne,'{4}',4,'Creature — Human',throneText).proxy);
});
test('Throne and Panharmonicon are additive for another matching creature',()=>{
  for(const second of [freePan,{...freeThrone}]) {
    const g=runLibrary(opening(0,undefined,freeThrone,second,goblinMaker));
    assert.ok(eventsOf(g).includes('A chooses Goblin for Roaming Throne.'));
    assert.equal(g.stats[0].tokens,3);
    assert.equal(g.stats[0].spells,3);
    assert.equal(modalLast(g).creatures,second===freePan?5:6);
  }
});
test('Throne repeats a matching watcher, even on an opposing nonmatching entry',()=>{
  const a=opening(0,undefined,freeThrone,witness('Soul Warden'));
  const g=battle(a,1,goblinMaker);
  assert.equal(modalLast(g).life,44);
  assert.equal(g.stats[1].tokens,1);
});
test('Throne does not grant an extra entry trigger to an unrelated type',()=>{
  const a=opening(0,{...testBody('Leader',10,[]),subtypes:['Elf']},freeThrone,goblinMaker);
  const g=runLibrary(a);
  assert.ok(eventsOf(g).includes('A chooses Elf for Roaming Throne.'));
  assert.equal(g.stats[0].tokens,1);
});
test('Throne checks ward on targeted removal without charging a board wipe',()=>{
  for(const mana of [1,3]) {
    const a=opening(0,undefined,freeThrone);
    const b=position(opening(1,undefined),1,6+mana,instantKill);
    const g=simulate([a,b],42,0,true,mana);
    assert.equal(modalLast(g).creatures,Number(mana===1));
    assert.ok(eventsOf(g).some(x=>x.includes('ward')));
  }
  const g=battle(opening(0,undefined,{...freeThrone,p:7}),1,{...wrath,cost:1,needs:[1]});
  assert.equal(modalLast(g).creatures,0);
  assert.ok(!eventsOf(g).some(x=>x.includes('ward')));
});
test('Throne counts a simultaneous death trigger before either source leaves play',()=>{
  const g=battle(opening(0,undefined,{...freeThrone,p:7},deathFuel),1,{...wrath,cost:1,needs:[1]});
  assert.equal(g.stats[0].deaths,2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(modalLast(g).creatures,2);
});
test('Throne repeats attack triggers without duplicating combat damage',()=>{
  const a=opening(0,undefined,freeThrone,{...dragon,cost:1,needs:[]});
  const g=runLibrary(a);
  assert.equal(modalLast(g,1).life,36);
  assert.equal(g.stats[0].tokens,2);
});
test('Throne leaves once-per-turn triggers capped',()=>{
  const a=opening(0,undefined,freeThrone,watcher,{...goblinMaker,cost:2,subtypes:['Vampire']});
  const g=runLibrary(a,2);
  assert.equal(eventsOf(g).filter(x=>x.includes('draws with Welcoming Vampire')).length,1);
  assert.equal(g.stats[0].tokens,2);
});
test('Bowmasters normal draws are exempt but the upkeep draw is not',()=>{
  const a=opening(0,undefined,earlyOrcs);
  const g=battle(a,2,fixture('Phyrexian Arena','{W}',1));
  assert.equal(shotsOf(g).length,2);
  assert.equal(g.stats[0].tokens,1);
  assert.ok(modalLast(g).counters.includes('Orc Army · 2 × +1/+1'));
});
test('Bowmasters count each card in a wheel, skipping the controller’s hand',()=>{
  const a=opening(0,undefined,earlyOrcs);
  const g=battle(a,1,{...fortune,cost:1,needs:[]});
  assert.equal(shotsOf(g).length,8);
  assert.equal(modalLast(g,1).life,32);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(modalLast(g).power,9);
});
test('Bowmasters with Panharmonicon and Doubling Season keep only the Army that received counters',()=>{
  const g=runLibrary(opening(0,undefined,{...doubling,cost:0,needs:[]},freePan,{...orcs,cost:2,needs:[]}),2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.stats[0].deaths,1);
  assert.equal(modalLast(g).creatures,2);
  assert.ok(modalLast(g).counters.includes('Orc Army · 4 × +1/+1'));
});
test('Bowmasters prefer a vulnerable creature and still amass',()=>{
  const g=battle(coloredOpening(0,swampLand,undefined,orcs),2,{...testBody('Fragile',1,[]),t:1,text:'defender'});
  assert.equal(modalLast(g,1).life,40);
  assert.ok(modalLast(g,1).graveyard.includes('Fragile'));
  assert.equal(g.stats[0].tokens,1);
});
test('Bowmasters use flash before an opposing draw spell',()=>{
  const b=opening(1,undefined,earlyOrcs);
  const g=simulate([opening(0,undefined,{...brainstorm,needs:[1]}),b],42,0,true,1);
  assert.equal(g.stats[1].responses,1);
  assert.equal(shotsOf(g).length,4);
  assert.equal(modalLast(g).life,32);
});

import {braids,braidsText,konrad,konradText} from '../src/playtest/zones.ts';
const nightmare=piece({...cards[0],name:braids,type:'Legendary Creature — Nightmare',text:braidsText,
  power:'3',toughness:'3',mana:'{1}{B}{B}',colors:4,mv:3});
const knightGrim=piece({...cards[0],name:konrad,type:'Legendary Creature — Human Knight',text:konradText,
  power:'5',toughness:'4',mana:'{3}{B}{B}',colors:4,mv:5});
const earlyGrim={...knightGrim,cost:0,needs:[],text:'defender'};
const earlyBraids={...nightmare,cost:0,needs:[],text:'defender'};
test('Braids and Konrad recognize full text with double black and reject extra instructions',()=>{
  for(const c of [nightmare,knightGrim]) {
    assert.equal(c.proxy,false);
    assert.equal(c.printedColors,4);
    assert.deepEqual(c.needs,[4,4]);
  }
  assert.ok(fixture(braids,'{1}{B}{B}',3,'Legendary Creature — Nightmare',braidsText+' Draw a card.').proxy);
  assert.ok(fixture(konrad,'{3}{B}{B}',5,'Legendary Creature — Human Knight',konradText+' Draw a card.').proxy);
});
test('Braids offers a token and draws for each opponent who declines',()=>{
  const a=opening(0,undefined,earlyBraids,goblinMaker);
  const g=simulate([a,blank,blank,blank],42,0,true,1);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].draws,4);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[40,38,38,38]);
  assert.equal(modalLast(g).creatures,2);
  assert.deepEqual(modalLast(g).graveyard,['Unused']);
});
test('Braids multi-type sacrifice lets one opponent offer a creature and another an artifact',()=>{
  const a=opening(2,undefined,earlyBraids,{...deathFuel,artifact:true});
  const b=opening(0,undefined,goblinMaker);
  const c=opening(1,undefined,petal);
  const g=simulate([b,c,a,blank],42,0,true,1);
  assert.deepEqual(g.stats.map(x=>x.sacrifices),[1,1,1,0]);
  assert.deepEqual(g.frames.at(-1)!.table.map(x=>x.life),[40,40,40,38]);
  assert.equal(g.stats[2].draws,2);
  assert.ok(modalLast(g,2).board.includes('1 × Zombie'));
});
test('Braids may skip a sacrifice when only valuable permanents remain',()=>{
  const g=runLibrary(opening(0,undefined,earlyBraids,testBody('Giant',1,[],7)));
  assert.equal(g.stats[0].sacrifices,0);
  assert.equal(modalLast(g,1).life,40);
});
test('Konrad counts other nontokens and tokens in a simultaneous wipe exactly once each',()=>{
  const g=battle(opening(0,undefined,earlyGrim,goblinMaker),1,{...wrath,cost:1,needs:[1]});
  assert.equal(g.stats[0].deaths,3);
  assert.equal(g.stats[0].drained,2);
  assert.equal(modalLast(g,1).life,38);
  assert.equal(modalLast(g).graveyard.length,2);
});
test('Konrad watches creature cards discarded by either player, ignoring lands',()=>{
  const a=opening(0,undefined,earlyGrim,testBody('Heavy',9,[]));
  const g=battle(a,1,{...fortune,cost:1,needs:[1]},testBody('Large',9,[]));
  assert.equal(g.stats[0].drained,2);
  assert.equal(modalLast(g,1).life,38);
});
test('Konrad mill needs black mana and counts each creature card plus its return',()=>{
  for(const land of [plainsLand,swampLand]) {
    const a=coloredOpening(0,land,undefined,earlyGrim,raise);
    position(a,0,8,testBody('Milled',3,[]));
    const b=position(opening(1,undefined),1,8,testBody('Also milled',4,[]));
    const g=simulate([a,b],42,0,true,2);
    const active=land===swampLand;
    assert.equal(g.stats[0].milled,active?2:0);
    assert.equal(g.stats[0].drained,active?2:0);
    if(active) {
      const h=simulate([a,b],42,0,true,3);
      assert.equal(h.stats[0].drained,3);
      assert.ok(modalLast(h).board.includes('1 × Milled'));
    }
  }
});

import {ragavan,ragavanText,etali,etaliText,riseRealms,riseText,livingDeath,livingText} from '../src/playtest/zones.ts';
const pilferer=piece({...cards[0],name:ragavan,mana:'{R}',mv:1,colors:8,power:'2',toughness:'1',
  type:'Legendary Creature — Monkey Pirate',text:ragavanText+' (You may cast this spell for its dash cost.)'});
const stormDino=piece({...cards[0],name:etali,mana:'{4}{R}{R}',mv:6,colors:8,power:'6',toughness:'6',
  type:'Legendary Creature — Elder Dinosaur',text:etaliText});
const earlyStorm={...stormDino,cost:1,needs:[8],text:'haste'};
const realms=fixture(riseRealms,'{7}{B}{B}',9,'Sorcery',riseText);
const exchangeDead=fixture(livingDeath,'{3}{B}{B}',5,'Sorcery',livingText);
const fastReturn=(c:Piece)=>({...c,cost:2,needs:[1,1],printedColors:4});
const tombSeat=(index:number,spell:Piece|undefined,...buried:Piece[])=>{
  const a=opening(index,undefined,{...millStart,text:'defender'},...(spell?[spell]:[]));
  buried.forEach((c,i)=>position(a,index,7+Number(index>0)+i,c));
  return a;
};
test('Borrowed cards recognize complete instructions and preserve printed mana',()=>{
  assert.deepEqual([pilferer,stormDino,realms,exchangeDead].map(c=>[c.proxy,c.cost,c.needs]),[
    [false,1,[8]],[false,6,[8,8]],[false,9,[4,4]],[false,5,[4,4]]]);
  assert.equal(pilferer.text,'');
  assert.equal(stormDino.printedColors,8);
  assert.ok(fixture(etali,'{4}{R}{R}',6,'Legendary Creature — Elder Dinosaur',etaliText+' Howl at the moon.').proxy);
  assert.ok(fixture(livingDeath,'{3}{B}{B}',5,'Sorcery',livingText+' Draw a card.').proxy);
});
test('Borrowed cards Ragavan uses Treasure to pay a foreign pip and returns a spell to its owner',()=>{
  const a=coloredOpening(0,redLand,undefined,pilferer);
  const lesson=fixture('Foreign lesson','{U}',1,'Sorcery','Draw two cards.');
  const b=position(opening(1,undefined),1,8,lesson);
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(g.stats[0].draws,3);
  assert.equal(modalLast(g,1).life,38);
  assert.ok(!modalLast(g).board.some(c=>c.includes('Treasure')));
  assert.ok(modalLast(g,1).graveyard.includes(lesson.name));
  assert.ok(!modalLast(g).graveyard.includes(lesson.name));
  assert.deepEqual(modalLast(g,1).exile,[]);
});
test('Borrowed cards Ragavan leaves lands and unaffordable spells in exile after the turn',()=>{
  for(const card of [forestLand,testBody('Too early',4,[],8),testBody('Wrong pips',2,[2,2])]) {
    const a=coloredOpening(0,redLand,undefined,pilferer);
    const b=position(opening(1,undefined),1,8,card);
    const g=simulate([a,b],42,0,true,4);
    assert.equal(g.stats[0].spells,1);
    assert.equal(g.stats[0].tokens,3);
    assert.equal(modalLast(g,1).exile[0],card.name);
    assert.equal(modalLast(g).lands,4);
  }
});
test('Borrowed cards Ragavan deals no player damage when blocked',()=>{
  const g=battle(coloredOpening(0,redLand,undefined,pilferer),2,testBody('Guard',1,[],3));
  assert.equal(g.stats[0].tokens,0);
  assert.deepEqual(modalLast(g,1).exile,[]);
});
test('Borrowed cards dash grants haste, returns the same card and can be paid again',()=>{
  const a=position(coloredOpening(0,redLand,undefined),0,7,pilferer);
  const g=runLibrary(a,3);
  assert.equal(g.stats[0].spells,2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(modalLast(g).creatures,0);
  assert.equal(modalLast(g,1).life,36);
  assert.equal(eventsOf(g).filter(x=>x.includes('to hand after dash')).length,2);
});
test('Borrowed cards Etali exiles every seat first and casts off-color cards for free',()=>{
  const a=position(coloredOpening(0,redLand,undefined,earlyStorm),0,7,forestLand);
  const b=position(opening(1,undefined),1,7,testBody('Visitor',9,[2,2,2],6));
  const c=position(opening(2,undefined),2,7,fixture('Study abroad','{3}{G}',4,'Sorcery','Draw two cards.'));
  const d=position(opening(3,undefined),3,7,plainsLand);
  const seats=[a,b,c,d],before=structuredClone(seats);
  const g=simulate(seats,42,0,true,1);
  const events=eventsOf(g);
  const indices=events.flatMap((s,i)=>s.startsWith(etali+' exiles')?[i]:[]);
  assert.equal(indices.length,4);
  assert.ok(indices[3]<events.findIndex(x=>x.includes('from exile without paying')));
  assert.equal(g.stats[0].spells,3);
  assert.ok(modalLast(g).board.includes('1 × Visitor'));
  assert.ok(modalLast(g,2).graveyard.includes('Study abroad'));
  assert.deepEqual(modalLast(g,3).exile,['Plains']);
  assert.deepEqual(seats,before);
});
test('Borrowed cards Etali creates no land plays and borrowed creatures die into the owner’s graveyard',()=>{
  const a=coloredOpening(0,redLand,undefined,earlyStorm);
  const b=position(opening(1,undefined,instantKill),1,7,testBody('Foreign giant',9,[4],10));
  const g=simulate([a,b],42,0,true,1);
  assert.equal(modalLast(g).lands,1);
  assert.ok(modalLast(g,1).graveyard.includes('Foreign giant'));
  assert.ok(!modalLast(g).graveyard.includes('Foreign giant'));
  assert.equal(g.stats[0].deaths,1);
});
test('Mass return Living Death exchanges only the original creature cards and sacrifices tokens',()=>{
  const a=tombSeat(0,fastReturn(exchangeDead),testBody('Returned',8,[],8),plainsLand);
  const b=opening(1,undefined,goblinMaker);
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[1].sacrifices,2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.deepEqual(modalLast(g).board,['1 × Returned']);
  assert.ok(modalLast(g).graveyard.includes(millStart.name));
  assert.ok(modalLast(g).graveyard.includes('Plains'));
  assert.ok(modalLast(g,1).graveyard.includes(goblinMaker.name));
  assert.equal(modalLast(g,1).creatures,0);
  assert.deepEqual(modalLast(g).exile,[]);
});
test('Mass return Living Death places the other player’s creatures under their own control',()=>{
  const a=tombSeat(0,fastReturn(exchangeDead),testBody('My return',7,[],7));
  const b=tombSeat(1,undefined,{...testBody('Their return',2,[],2),text:'defender'});
  const g=simulate([a,b],42,0,true,2);
  assert.ok(modalLast(g,0).board.includes('1 × My return'));
  assert.ok(modalLast(g,1).board.includes('1 × Their return'));
  assert.equal(g.stats[0].spells,2);
});
test('Mass return Rise takes every graveyard and simultaneous watchers see earlier entries',()=>{
  const a=tombSeat(0,fastReturn(realms),testBody('First',4,[],3));
  const b=tombSeat(1,undefined,testBody('Second',5,[],4),witness('Soul Warden'));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(modalLast(g).life,42);
  assert.equal(g.stats[0].recovered,3);
  assert.equal(g.stats[0].spells,2);
  assert.ok(modalLast(g).board.includes('1 × Second'));
  assert.equal(modalLast(g,1).creatures,1);
});

import {animateDead,animateText} from '../src/playtest/zones.ts';
// These check the rules, so every seat keeps the pilots' older, simpler habits. How they play now is tested in tactics.test.ts.
const simulate: typeof played = (seats, ...rest) => played(seats.map((s) => ({ plain: true, ...s })), ...rest);
const deathAura=piece({...cards[0],name:animateDead,type:'Enchantment — Aura',text:animateText,mana:'{1}{B}',mv:2,colors:4});
const buriedGiant={...testBody('Dormant giant',7,[],8),text:'shroud|indestructible'};
test('Animate Dead needs a graveyard target and never enchants a creature already in play',()=>{
  assert.equal(deathAura.proxy,false);
  assert.equal(deathAura.printedColors,4);
  assert.ok(fixture(animateDead,'{1}{B}',2,'Enchantment — Aura',animateText+' Draw a card.').proxy);
  const g=runLibrary(coloredOpening(0,swampLand,undefined,deathAura,earlyOrcs),2);
  assert.equal(g.stats[0].auras,0);
  assert.equal(g.stats[0].spells,1);
});
test('Animate Dead borrows a shrouded creature, reducing its power by one',()=>{
  const a=coloredOpening(0,swampLand,undefined,deathAura);
  const b=tombSeat(1,undefined,buriedGiant);
  const g=simulate([a,b],42,0,true,2);
  assert.equal(modalLast(g).power,7);
  assert.deepEqual(modalLast(g).auras,[animateDead+' → Dormant giant']);
  assert.equal(g.stats[0].recovered,1);
  assert.ok(!modalLast(g,1).graveyard.includes(buriedGiant.name));
});
test('Animate Dead leaving sacrifices an indestructible creature to its original graveyard',()=>{
  const a=coloredOpening(0,swampLand,undefined,deathAura);
  const b=tombSeat(1,fixture('Disenchant','{1}{W}',2,'Instant','Destroy target artifact or enchantment.'),buriedGiant);
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(modalLast(g).creatures,0);
  assert.ok(modalLast(g).graveyard.includes(animateDead));
  assert.ok(modalLast(g,1).graveyard.includes(buriedGiant.name));
  assert.ok(!modalLast(g).graveyard.includes(buriedGiant.name));
});
test('Animate Dead cannot stay attached through protection from black',()=>{
  const a=tombSeat(0,fastReturn(deathAura),{...buriedGiant,immune:4});
  const g=runLibrary(a,2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.ok(modalLast(g).graveyard.includes(animateDead));
  assert.ok(modalLast(g).graveyard.includes(buriedGiant.name));
});
test('Borrowed cards double strike grants two separate Ragavan permissions',()=>{
  const a=coloredOpening(0,redLand,undefined,{...pilferer,text:'double strike'});
  const b=position(opening(1,undefined),1,8,testBody('First hit',1,[2]));
  position(b,1,9,testBody('Second hit',1,[4]));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.stats[0].spells,3);
  assert.equal(modalLast(g).creatures,3);
  assert.equal(modalLast(g,1).life,36);
});
test('Borrowed cards a countered spell goes to its owner and consumes the permission',()=>{
  const a=coloredOpening(0,redLand,undefined,pilferer);
  const b=position(opening(1,undefined,quick('Negate')),1,8,fixture('Prize','{U}',1,'Sorcery','Draw two cards.'));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].draws,1);
  assert.ok(modalLast(g,1).graveyard.includes('Prize'));
  assert.ok(modalLast(g,1).graveyard.includes('Negate'));
  assert.ok(!modalLast(g,1).exile.includes('Prize'));
});
test('Borrowed cards dash never returns a Ragavan that died earlier',()=>{
  const a=position(coloredOpening(0,redLand,undefined),0,7,{...pilferer,p:4});
  const g=battle(a,2,{...instantKill,instant:true});
  assert.ok(modalLast(g).graveyard.includes(ragavan));
  assert.ok(!eventsOf(g).some(x=>x.includes('to hand after dash')));
});
test('Mass return Rise keeps ownership when a later board wipe kills the borrowed creatures',()=>{
  const a=tombSeat(0,fastReturn(realms),testBody('Home',7,[],8));
  const b=tombSeat(1,{...wrath,cost:2},testBody('Away',8,[],9));
  const g=simulate([a,b],42,0,true,2);
  assert.ok(modalLast(g).graveyard.includes('Home'));
  assert.ok(modalLast(g,1).graveyard.includes('Away'));
  assert.ok(!modalLast(g).graveyard.includes('Away'));
  assert.equal(modalLast(g).creatures,0);
});
test('Mass return Living Death bypasses indestructible and resolves death and entry triggers',()=>{
  const a=tombSeat(0,fastReturn(exchangeDead),{...goblinMaker,p:7});
  const b=opening(1,undefined,{...deathFuel,text:'indestructible'});
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[1].sacrifices,1);
  assert.equal(g.stats[1].tokens,1);
  assert.equal(g.stats[0].tokens,1);
  assert.ok(modalLast(g,1).graveyard.includes(deathFuel.name));
});

const doubleCard=piece({...cards[0],name:spark,mana:'{3}{U}',mv:4,type:'Creature — Illusion',power:'0',toughness:'0',text:sparkText,colors:2});
const metamorph=piece({...cards[0],name:mimic,mana:'{3}{U/P}',mv:4,type:'Artifact Creature — Phyrexian Shapeshifter',power:'0',toughness:'0',text:mimicText,colors:2});
const glass=fixture(mirror,'{2}{R}',3,'Artifact',mirrorText,8);
const groveCopy=fixture(woodland,'',0,'Land',woodlandText,16);
const copyModel={...testBody('Model',1,[],4),legendary:true,proxy:false};
test('Copies require complete text and preserve printed costs and types',()=>{
  assert.deepEqual([doubleCard,metamorph,glass,groveCopy].map(c=>[c.proxy,c.kind,c.needs]),[
    [false,'body',[2]],[false,'body',[2]],[false,'rock',[8]],[false,'land',[]]]);
  assert.equal(groveCopy.entry,'check');
  assert.ok(fixture(mirror,'{2}{R}',3,'Artifact',mirrorText+' Draw a card.').proxy);
  assert.ok(fixture(woodland,'',0,'Land',woodlandText+' Draw a card.').proxy);
  const model={...copyModel,cmd:true,stamp:32,stored:{plus:2,durable:true}};
  const first=asCopy(doubleCard,model);
  const second=asCopy(metamorph,first);
  assert.deepEqual([first.legendary,first.cmd,first.stored,first.stamp],[false,false,undefined,undefined]);
  assert.deepEqual([second.artifact,second.legendary,second.front],[true,false,metamorph]);
});
test('Copies Spark Double enters with one counter and keeps the original commander',()=>{
  const a=coloredOpening(0,dual,copyModel,doubleCard);
  const g=runLibrary(a,4);
  assert.ok(modalLast(g).board.includes('2 × Model'));
  assert.deepEqual(modalLast(g).counters,['Model · 1 × +1/+1']);
  assert.equal(modalLast(g).power,9);
  assert.deepEqual(runLibrary(a,4),g);
});
test('Copies Spark Double will not copy an opposing creature',()=>{
  const g=simulate([coloredOpening(0,dual,undefined,doubleCard),opening(1,copyModel)],42,0,true,5);
  assert.equal(modalLast(g).creatures,0);
  assert.ok(!eventsOf(g).some(x=>x.includes(spark)));
});
test('Copies Spark Double starts a second planeswalker with extra loyalty',()=>{
  const g=runLibrary(coloredOpening(0,{...dual,colors:3},undefined,walkerSpell(jace),doubleCard),4);
  assert.equal(modalLast(g).walkers.length,2);
  assert.ok(modalLast(g).walkers.every(w=>w.startsWith(jace)));
});
test('Copies Metamorph pays life when blue is unavailable and dies as its physical card',()=>{
  const g=simulate([opening(0,undefined,metamorph),opening(1,copyModel,wrath)],42,0,true,4,false,true);
  assert.ok(eventsOf(g).includes('A pays 2 life for Phyrexian Metamorph.'));
  assert.ok(g.frames.some(f=>f.table[0].board.includes('1 × Model')));
  assert.deepEqual(modalLast(g).graveyard,[mimic]);
});
test('Copies Metamorph can enter as a mana artifact without creature entry',()=>{
  const g=runLibrary(opening(0,undefined,fixture('Sol Ring','{1}',1,'Artifact'),metamorph),2);
  assert.equal(modalLast(g).board.filter(x=>x.startsWith('Sol Ring')).length,2);
  assert.equal(modalLast(g).creatures,0);
});
test('Copies Mirror attacks immediately and becomes a tapped mana source',()=>{
  const g=runLibrary(coloredOpening(0,redLand,undefined,{...copyModel,legendary:false},glass),3);
  assert.equal(modalLast(g,1).life,28);
  assert.ok(modalLast(g).board.includes('Cursed Mirror · tapped'));
  assert.equal(modalLast(g).creatures,1);
  assert.equal(modalLast(g).graveyard.length,0);
});
test('Copies Mirror can enter without a creature',()=>{
  const g=runLibrary(coloredOpening(0,redLand,undefined,glass),3);
  assert.ok(modalLast(g).board.includes('Cursed Mirror · untapped'));
});
test('Copies Woodland counts distinct types and copies without another entry',()=>{
  const body={...millStart,artifact:true,p:5,t:5};
  const sorcery=wrath;
  assert.ok(delirium([body,sorcery,forestLand]));
  assert.ok(!delirium([body,sorcery,sorcery]));
  const a=tombSeat(0,groveCopy,body,sorcery,forestLand);
  position(a,0,3,{...copyModel,cost:20});
  a.library=a.library.map(c=>c===plainsLand?{...forestLand,colors:17}:c);
  const g=runLibrary(a,6);
  const activations=g.frames.filter(f=>f.event.includes('activates '+woodland));
  assert.deepEqual(activations.map(f=>f.round),[5,6]);
  assert.equal(modalLast(g).graveyard.length,3);
  assert.equal(modalLast(g).lands,6);
  assert.equal(modalLast(g).creatures,1);
});
test('Copies cannot choose another card returning in the same Living Death',()=>{
  const g=runLibrary(tombSeat(0,fastReturn(exchangeDead),copyModel,doubleCard),2);
  assert.deepEqual(modalLast(g).board,['1 × Model']);
  assert.ok(modalLast(g).graveyard.includes(spark));
  assert.ok(!eventsOf(g).some(x=>x.includes('copies Model')));
});
test('Copies Mirror triggers copied entry abilities and reverts untapped when unable to attack',()=>{
  const a=coloredOpening(0,redLand,undefined,glass);
  const b=opening(1,undefined,{...goblinMaker,needs:[],p:4,t:4,text:'defender'});
  const g=simulate([a,b],42,0,true,3);
  assert.ok(g.stats[0].tokens>0);
  assert.ok(modalLast(g).board.includes('Cursed Mirror · untapped'));
});
test('Copies Metamorph can spend blue mana instead of life',()=>{
  const a=coloredOpening(0,dual,undefined,metamorph);
  const b=opening(1,undefined,{...copyModel,cost:3,text:'defender'});
  const g=simulate([a,b],42,0,true,4);
  assert.ok(modalLast(g).board.includes('1 × Model'));
  assert.equal(modalLast(g).life,40);
});
test('Copies Rebirth finds the physical card and chooses again after removal',()=>{
  const a=opening(0,undefined,{...metamorph,cost:1,needs:[]},modalCard('Malakir Rebirth'));
  const b=opening(1,undefined,{...copyModel,text:'defender'},{...modalCard('Fell the Profane'),cost:2});
  const g=simulate([a,b],42,0,true,2);
  assert.equal(g.stats[0].deaths,1);
  assert.equal(eventsOf(g).filter(x=>x.includes('copies Model')).length,2);
  assert.ok(modalLast(g).board.includes('1 × Model'));
  assert.deepEqual(modalLast(g).graveyard,['Malakir Rebirth']);
});

const sagaLand=piece({...cards[0],name:saga,layout:'saga',type:"Enchantment Land — Urza's Saga",mana:'',mv:0,colors:0,text:sagaText});
const krakenCard=piece({...cards[0],name:horror,type:'Creature — Kraken Horror',power:'7',toughness:'8',mana:'{5}{U}{U}',mv:7,colors:2,text:horrorText});
const rogueCard=piece({...cards[0],name:voidwalker,type:'Creature — Dauthi Rogue',power:'3',toughness:'2',mana:'{B}{B}',mv:2,colors:4,text:voidText});
const modeSpell=fixture(malfunction,'{1}{R}',2,'Instant',malfunctionText);
const gateSpell=fixture(breach,'{1}{R}',2,'Enchantment',breachText);
const fastRogue={...rogueCard,cost:1,needs:[1]};
const fastHorror={...krakenCard,cost:1,needs:[1]};
const sagaSeat=()=>position(opening(0,undefined,sagaLand),0,3,{...copyModel,cost:30});
test('Specialists match complete Oracle instructions and reject modified texts',()=>{
  for(const x of [sagaLand,krakenCard,rogueCard,modeSpell,gateSpell]) assert.equal(x.proxy,false,x.name);
  assert.equal(rogueCard.text,'shadow');
  assert.equal(sagaLand.colors,32);
  { const changed=fixture(malfunction,'{1}{R}',2,'Instant',malfunctionText+' Draw a card.'); assert.ok(changed.proxy || nearly.has(malfunction), 'a changed text is not the specialist'); }
  assert.ok(fixture(breach,'{1}{R}',2,'Enchantment',breachText+' Sing a song.').proxy);
  assert.ok(piece({...cards[0],layout:'saga',name:saga,type:"Enchantment Land — Urza's Saga",text:sagaText+' Draw a card.'}).proxy);
});
test('Specialists Saga advances after draw, finds Sol Ring and sacrifices once',()=>{
  const a=position(sagaSeat(),0,35,fixture('Sol Ring','{1}',1,'Artifact'));
  const g=runLibrary(a,3);
  assert.equal(eventsOf(g).filter(x=>x.includes('reaches chapter')).length,3);
  assert.ok(eventsOf(g).includes("A finds Sol Ring with Urza's Saga."));
  assert.ok(modalLast(g).graveyard.includes(saga));
  assert.equal(modalLast(g).lands,2);
  assert.equal(g.stats[0].searched,1);
});
test('Specialists Saga makes scaling Constructs and ignores artifacts with X costs',()=>{
  const a=sagaSeat();
  position(a,0,1,fixture('Sol Ring','{1}',1,'Artifact'));
  position(a,0,40,fixture('Everflowing Chalice','{X}',0,'Artifact'));
  const g=runLibrary(a,3);
  assert.ok(modalLast(g).board.includes('2 × Construct'));
  assert.equal(modalLast(g).power,6);
  assert.ok(!eventsOf(g).some(x=>x.includes('finds Everflowing')));
});
test('Specialists shadow evades ordinary blockers and cannot block ordinary creatures',()=>{
  const g=simulate([opening(0,undefined,fastRogue),opening(1,undefined,blocker)],42,0,true,2);
  assert.equal(modalLast(g,1).life,37);
  const h=simulate([opening(0,undefined,testBody('Runner',1,[],3)),opening(1,undefined,fastRogue)],42,0,true,2);
  assert.equal(modalLast(h,1).life,37);
});
test('Specialists Voidwalker replaces milling and spends a marked card for free',()=>{
  const buried={...copyModel,name:'Borrowed',cost:8,needs:[16,16]};
  const b=tombSeat(1,undefined,buried,plainsLand,plainsLand);
  const g=simulate([opening(0,undefined,fastRogue),b],42,0,true,2);
  assert.deepEqual(modalLast(g,1).graveyard,[]);
  assert.deepEqual(modalLast(g,1).exile,['Plains','Plains']);
  assert.ok(modalLast(g).board.includes('1 × Borrowed'));
  assert.deepEqual(modalLast(g).graveyard,[voidwalker]);
});
test('Specialists simultaneous destruction replaces enemy deaths but leaves tokens dying',()=>{
  const a=opening(0,undefined,fastRogue,{...wrath,cost:2});
  const b=opening(1,undefined,{...goblinMaker,p:12});
  const g=simulate([a,b],42,0,true,2);
  assert.ok(modalLast(g,1).exile.includes(goblinMaker.name));
  assert.equal(g.stats[1].deaths,1);
  assert.equal(g.stats[0].deaths,1);
});
test('Specialists Malfunction can remove an artifact',()=>{
  const g=simulate([coloredOpening(0,redLand,undefined,modeSpell),opening(1,undefined,fixture('Sol Ring','{1}',1,'Artifact'))],42,0,true,2);
  assert.deepEqual(modalLast(g,1).graveyard,['Sol Ring']);
});
test('Specialists Malfunction prevents two blocks for one turn',()=>{
  const a=coloredOpening(0,redLand,undefined,{...copyModel,legendary:false},modeSpell);
  const b=opening(1,undefined,blocker,{...blocker,name:'Another wall',cost:0,needs:[]});
  const g=simulate([a,b],42,0,true,3);
  assert.equal(modalLast(g,1).life,36);
  assert.ok(eventsOf(g).some(x=>x.includes('prevents') && x.includes(' and ')));
});
test('Specialists Malfunction redirects a single-target counter',()=>{
  const a=opening(0,undefined,{...modeSpell,cost:0,needs:[]},{...copyModel,cost:2});
  const g=simulate([a,opening(1,undefined,quick('Counterspell'))],42,0,true,2);
  assert.ok(eventsOf(g).some(x=>x.includes('redirects Counterspell to '+malfunction)));
  assert.equal(modalLast(g).creatures,1);
});
test('Specialists Hullbreaker cannot be countered and returns a nonland on the next cast',()=>{
  const a=opening(0,undefined,{...fastHorror,cost:2},testBody('Follow up',3,[]));
  const b=opening(1,undefined,blocker,quick('Counterspell'));
  const g=simulate([a,b],42,0,true,3);
  assert.ok(eventsOf(g).includes(horror+' cannot be countered.'));
  assert.ok(eventsOf(g).includes(horror+' returns B’s Wall.'));
  assert.ok(eventsOf(g).some(x=>x.includes('counters A’s Follow up')));
});
test('Specialists Hullbreaker uses an instant to return an uncounterable spell',()=>{
  const a=opening(0,undefined,fastHorror,{...quick('Inspiration'),cost:0,needs:[]});
  const b=opening(1,undefined,{...wrath,name:'Supreme Verdict',cost:1,needs:[]});
  const g=simulate([a,b],42,0,true,1);
  assert.ok(eventsOf(g).includes(horror+' returns Supreme Verdict from the stack to hand.'));
  assert.equal(modalLast(g).creatures,1);
});
test('Specialists Breach escapes a card for mana plus three others and sacrifices at end step',()=>{
  const a=tombSeat(0,{...gateSpell,needs:[1]},copyModel,plainsLand,plainsLand);
  position(a,0,0,{...millStart,p:8,text:'defender'});
  const b=opening(1,undefined,{...wrath,cost:2});
  const g=simulate([a,b],42,0,true,3);
  assert.ok(eventsOf(g).some(x=>x.includes('casts Model from the graveyard with '+breach)));
  assert.equal(modalLast(g).exile.length,3);
  assert.deepEqual(modalLast(g).graveyard,[millStart.name,'Plains','Plains',breach]);
  assert.ok(modalLast(g).board.includes('1 × Model'));
});
test('Specialists Breach waits for spare mana and a counter does not refund escape fuel',()=>{
  const a=tombSeat(0,{...gateSpell,needs:[1]},plainsLand,{...copyModel,cost:2},plainsLand);
  position(a,0,0,{...millStart,cost:2,p:8,text:'defender'});
  const b=position(opening(1,undefined,{...wrath,cost:2}),1,9,quick('Essence Scatter'));
  const g=simulate([a,b],42,0,true,4);
  assert.equal(g.frames.find(f=>f.event.includes('casts Underworld Breach'))?.round,4);
  assert.ok(eventsOf(g).some(x=>x.includes('counters A’s Model')));
  assert.equal(modalLast(g).exile.length,3);
  assert.ok(modalLast(g).graveyard.includes('Model'));
  assert.ok(modalLast(g).graveyard.includes(breach));
});
test('Specialists Voidwalker replaces a resolved sorcery and a hand-size discard',()=>{
  const g=simulate([opening(0,undefined,fastRogue),opening(1,undefined,fixture('Divination','{W}',1,'Sorcery'))],42,0,true,1);
  assert.deepEqual(modalLast(g,1).exile,['Divination','Unused']);
  assert.deepEqual(modalLast(g,1).graveyard,[]);
  assert.ok(eventsOf(g).some(x=>x.includes('Divination with a void counter')));
});
test('Specialists Voidwalker can spend an available land play on a marked land',()=>{
  const a=opening(0,undefined,fastRogue);
  position(a,0,3,{...copyModel,cost:30});
  position(a,0,4,{...copyModel,cost:30});
  position(a,0,7,{...copyModel,cost:30});
  position(a,0,8,{...copyModel,cost:30});
  const b=tombSeat(1,undefined,redLand,redLand,redLand);
  const g=simulate([a,b],42,0,true,3);
  assert.equal(modalLast(g).lands,3);
  assert.equal(modalLast(g,1).exile.length,2);
  assert.ok(modalLast(g).graveyard.includes(voidwalker));
});
test('Specialists Hullbreaker flashes in on an opponent’s turn',()=>{
  const b=opening(0,undefined,fixture('Divination','{W}',1,'Sorcery'));
  const g=simulate([b,opening(1,undefined,{...fastHorror,cost:0,needs:[]})],42,0,true,1);
  assert.ok(eventsOf(g).includes('B casts Hullbreaker Horror with flash.'));
  assert.ok(modalLast(g,1).board.includes('1 × Hullbreaker Horror'));
});

const rankedLandCases:[string,string,number,string][]=[
  ["Bonders' Enclave", "Land", 32, "{T}: Add {C}.\n{3}, {T}: Draw a card. Activate only if you control a creature with power 4 or greater."],
  ["Nesting Grounds", "Land", 32, "{T}: Add {C}.\n{1}, {T}: Move a counter from target permanent you control onto a second target permanent. Activate only as a sorcery."],
  ["Maze of Ith", "Land", 0, "{T}: Untap target attacking creature. Prevent all combat damage that would be dealt to and dealt by that creature this turn."],
  ["Minamo, School at Water's Edge", "Legendary Land", 2, "{T}: Add {U}.\n{U}, {T}: Untap target legendary permanent."],
  ["Access Tunnel", "Land", 32, "{T}: Add {C}.\n{3}, {T}: Target creature with power 3 or less can't be blocked this turn."],
  ["Vernal Fen", "Land — Swamp Forest", 20, "({T}: Add {B} or {G}.)\nThis land enters tapped unless you control two or more basic lands."],
  ["Shizo, Death's Storehouse", "Legendary Land", 4, "{T}: Add {B}.\n{B}, {T}: Target legendary creature gains fear until end of turn. (It can't be blocked except by artifact creatures and/or black creatures.)"],
  ["Starting Town", "Land — Town", 63, "This land enters tapped unless it's your first, second, or third turn of the game.\n{T}: Add {C}.\n{T}, Pay 1 life: Add one mana of any color."],
  ["Riveteers Overlook", "Land", 0, "When this land enters, sacrifice it. When you do, search your library for a basic Swamp, Mountain, or Forest card, put it onto the battlefield tapped, then shuffle and you gain 1 life."],
  ["Mortuary Mire", "Land", 4, "This land enters tapped.\nWhen this land enters, you may put target creature card from your graveyard on top of your library.\n{T}: Add {B}."],
  ["Castle Ardenvale", "Land", 1, "This land enters tapped unless you control a Plains.\n{T}: Add {W}.\n{2}{W}{W}, {T}: Create a 1/1 white Human creature token."],
  ["Forbidden Orchard", "Land", 31, "{T}: Add one mana of any color.\nWhenever you tap this land for mana, target opponent creates a 1/1 colorless Spirit creature token."],
  ["Oran-Rief, the Vastwood", "Land", 16, "This land enters tapped.\n{T}: Add {G}.\n{T}: Put a +1/+1 counter on each green creature that entered this turn."],
  ["Escape Tunnel", "Land", 0, "{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.\n{T}, Sacrifice this land: Target creature with power 2 or less can't be blocked this turn."],
  ["Castle Locthwain", "Land", 4, "This land enters tapped unless you control a Swamp.\n{T}: Add {B}.\n{1}{B}{B}, {T}: Draw a card, then you lose life equal to the number of cards in your hand."],
  ["Radiant Summit", "Land — Mountain Plains", 9, "({T}: Add {R} or {W}.)\nThis land enters tapped unless you control two or more basic lands."],
  ["Urza's Tower", "Land — Urza's Tower", 32, "{T}: Add {C}. If you control an Urza's Mine and an Urza's Power-Plant, add {C}{C}{C} instead."],
  ["Witch's Cottage", "Land — Swamp", 4, "({T}: Add {B}.)\nThis land enters tapped unless you control three or more other Swamps.\nWhen this land enters untapped, you may put target creature card from your graveyard on top of your library."],
  ["Urza's Mine", "Land — Urza's Mine", 32, "{T}: Add {C}. If you control an Urza's Power-Plant and an Urza's Tower, add {C}{C} instead."],
  ["Lotus Field", "Land", 31, "Hexproof\nThis land enters tapped.\nWhen this land enters, sacrifice two lands.\n{T}: Add three mana of any one color."],
  ["Urza's Power Plant", "Land — Urza's Power-Plant", 32, "{T}: Add {C}. If you control an Urza's Mine and an Urza's Tower, add {C}{C} instead."],
  ["Cephalid Coliseum", "Land", 2, "{T}: Add {U}. This land deals 1 damage to you.\nThreshold — {U}, {T}, Sacrifice this land: Target player draws three cards, then discards three cards. Activate only if there are seven or more cards in your graveyard."],
  ["Forgotten Cave", "Land", 8, "This land enters tapped.\n{T}: Add {R}.\nCycling {R} ({R}, Discard this card: Draw a card.)"],
  ["Emeria, the Sky Ruin", "Land", 1, "This land enters tapped.\nAt the beginning of your upkeep, if you control seven or more Plains, you may return target creature card from your graveyard to the battlefield.\n{T}: Add {W}."],
  ["Fiery Islet", "Land", 10, "{T}, Pay 1 life: Add {U} or {R}.\n{1}, {T}, Sacrifice this land: Draw a card."],
  ["Fountainport", "Land", 32, "{T}: Add {C}.\n{2}, {T}, Sacrifice a token: Draw a card.\n{3}, {T}, Pay 1 life: Create a 1/1 blue Fish creature token.\n{4}, {T}: Create a Treasure token."],
  ["Sokenzan, Crucible of Defiance", "Legendary Land", 8, "{T}: Add {R}.\nChannel — {3}{R}, Discard this card: Create two 1/1 colorless Spirit creature tokens. They gain haste until end of turn. This ability costs {1} less to activate for each legendary creature you control."],
  ["Cabaretti Courtyard", "Land", 0, "When this land enters, sacrifice it. When you do, search your library for a basic Mountain, Forest, or Plains card, put it onto the battlefield tapped, then shuffle and you gain 1 life."],
  ["Abandoned Air Temple", "Land", 1, "This land enters tapped unless you control a basic land.\n{T}: Add {W}.\n{3}{W}, {T}: Put a +1/+1 counter on each creature you control."],
  ["Blighted Woodland", "Land", 32, "{T}: Add {C}.\n{3}{G}, {T}, Sacrifice this land: Search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle."],
];
const rankedCard=([name,type,produces,text]:typeof rankedLandCases[number],suffix='')=>
  piece({...cards[0],name,type,mv:0,mana:'',colors:0,produces,text:text+suffix});
const rankedByName=(name:string)=>rankedCard(rankedLandCases.find(([n])=>n===name)!);
function rankedSeat(name:string,basic=plainsLand,...spells:Piece[]) {
  const a=coloredOpening(0,basic,undefined,rankedByName(name),...spells);
  return position(a,0,3,{...copyModel,cost:30});
}
test('Ranked lands check complete instructions, printed colors and mana output',()=>{
  for(const row of rankedLandCases) {
    const c=rankedCard(row);
    assert.deepEqual([c.kind,c.proxy,c.printedColors,c.colors],['land',false,0,row[2]],c.name);
    assert.ok(unhandled(rankedCard(row,' Draw a card.')),c.name);
  }
});
test('Ranked lands each distinct Urza piece is needed for seven mana',()=>{
  for(const third of ["Urza's Power Plant","Urza's Tower"]) {
    const a=opening(0,testBody('Seven',7,[32]),...["Urza's Mine","Urza's Tower",third].map(rankedByName));
    for(let i=3;i<6;i++) position(a,0,i,{...copyModel,cost:30});
    const g=runLibrary(a,3);
    assert.equal(modalLast(g).creatures,Number(third.endsWith('Plant')));
    assert.deepEqual(runLibrary(a,3),g);
  }
});
test('Ranked lands district searches require a matching basic, gain life even on a miss and shuffle',()=>{
  for(const [name,base,found] of [['Riveteers Overlook',plainsLand,false],['Riveteers Overlook',forestLand,true],
    ['Cabaretti Courtyard',plainsLand,true]] as const) {
    const g=runLibrary(rankedSeat(name,base,testBody('One',1,[])),1);
    assert.equal(modalLast(g).life,41);
    assert.equal(modalLast(g).lands,Number(found));
    assert.equal(modalLast(g).creatures,0);
    assert.deepEqual(modalLast(g).graveyard,[name]);
  }
});
test('Ranked lands Starting Town pays for colors but not colorless',()=>{
  for(const pip of [2,32]) {
    const g=runLibrary(rankedSeat('Starting Town',plainsLand,testBody('Pilot',1,[pip])));
    assert.equal(modalLast(g).life,pip===2?39:40);
    assert.equal(modalLast(g).creatures,1);
  }
});
test('Ranked lands Lotus Field sacrifices two and only makes one color per tap',()=>{
  for(const needs of [[2,2,2],[2,4,8]]) {
    const g=runLibrary(rankedSeat('Lotus Field',plainsLand,testBody('Lotus pilot',3,needs)),4);
    assert.equal(g.stats[0].sacrifices,2);
    assert.equal(modalLast(g).lands,2);
    assert.equal(modalLast(g).creatures,Number(needs[1]===2));
  }
});
test('Ranked lands Orchard gives an opponent a Spirit only when spent',()=>{
  const a=rankedSeat('Forbidden Orchard',plainsLand,testBody('Visitor',1,[8]));
  const g=runLibrary(a);
  assert.deepEqual(g.frames.find(f=>f.event.includes('Spirit from Forbidden Orchard'))!.table[1].board,['1 × Spirit']);
  assert.equal(modalLast(runLibrary(rankedSeat('Forbidden Orchard')),1).creatures,0);
});
test('Ranked lands draw by power, paid life or sacrifice with spare mana',()=>{
  const a=runLibrary(rankedSeat("Bonders' Enclave",plainsLand,copyModel),4);
  assert.ok(eventsOf(a).includes("A draws with Bonders' Enclave."));
  assert.ok(!eventsOf(runLibrary(rankedSeat("Bonders' Enclave"),4)).includes("A draws with Bonders' Enclave."));
  const b=runLibrary(rankedSeat('Castle Locthwain',swampLand),4);
  const drawFrame=b.frames.find(f=>f.event.includes('draws with Castle Locthwain'))!;
  assert.equal(drawFrame.table[0].life,40-drawFrame.table[0].hand);
  const d=runLibrary(rankedSeat('Fiery Islet',plainsLand,testBody('Red',1,[8])),5);
  assert.equal(modalLast(d).life,39);
  assert.deepEqual(modalLast(d).graveyard,['Fiery Islet']);
  assert.equal(modalLast(d).lands,4);
});
test('Ranked lands cycling spends the matching pip and does not use a land play',()=>{
  for(const base of [plainsLand,redLand]) {
    const a=coloredOpening(0,base,undefined);
    position(a,0,12,rankedByName('Forgotten Cave'));
    const g=runLibrary(a,7);
    assert.equal(eventsOf(g).some(x=>x.includes('cycles Forgotten Cave')),base===redLand);
    assert.equal(modalLast(g).lands,7);
  }
});
test('Ranked lands two tapped basics from Blighted Woodland count as separate lands',()=>{
  const g=runLibrary(rankedSeat('Blighted Woodland',forestLand),5);
  assert.equal(modalLast(g).lands,6);
  assert.deepEqual(modalLast(g).graveyard,['Blighted Woodland']);
});
test('Ranked lands Sokenzan channels discounted Spirits that attack immediately',()=>{
  const g=runLibrary(rankedSeat('Sokenzan, Crucible of Defiance',redLand,copyModel),3);
  assert.ok(eventsOf(g).some(e=>e.includes('channels Sokenzan') && e.includes('3 mana')));
  assert.ok(modalLast(g).board.includes('2 × Spirit'));
  assert.equal(modalLast(g,1).life,30);
});
test('Ranked lands Castle Ardenvale and Fountainport create different bodies',()=>{
  const g=runLibrary(rankedSeat('Castle Ardenvale'),5);
  assert.ok(modalLast(g).board.includes('1 × Human'));
  const h=runLibrary(rankedSeat('Fountainport'),4);
  assert.ok(modalLast(h).board.includes('1 × Fish'));
  assert.equal(modalLast(h).life,39);
});
test('Ranked lands Maze of Ith prevents both sides of combat without producing mana',()=>{
  const b=position(opening(1,undefined,rankedByName('Maze of Ith'),testBody('Too early',1,[])),1,3,{...copyModel,cost:30});
  const g=simulate([opening(0,undefined,copyModel),b],42,0,true,2);
  assert.ok(!g.frames.some(f=>f.round===1 && f.event.includes('casts Too early')));
  assert.ok(eventsOf(g).some(x=>x.includes('untaps Model with Maze of Ith')));
  assert.equal(modalLast(g,1).life,40);
});
test('Ranked lands Shizo grants fear for combat and respects black and artifact blockers',()=>{
  for(const protection of [{},{black:true},{artifact:true}]) {
    const a=rankedSeat("Shizo, Death's Storehouse",swampLand,copyModel);
    const g=simulate([a,opening(1,undefined,{...blocker,...protection})],42,0,true,2);
    assert.ok(eventsOf(g).some(x=>x.includes('uses Shizo')));
    assert.equal(modalLast(g,1).life,Object.keys(protection).length?40:36);
  }
});
test('Ranked lands Minamo untaps a legend without removing it from combat',()=>{
  const a=rankedSeat("Minamo, School at Water's Edge",{...plainsLand,colors:2},copyModel);
  const g=runLibrary(a,2);
  assert.ok(eventsOf(g).some(x=>x.includes('untaps attacking Model with Minamo')));
  assert.equal(modalLast(g,1).life,36);
});
test('Ranked lands Access Tunnel checks power and Escape Tunnel can sacrifice for evasion',()=>{
  for(const [name,size,n] of [['Access Tunnel',3,4],['Access Tunnel',4,4],['Escape Tunnel',2,2]] as const) {
    const a=rankedSeat(name,plainsLand,testBody('Runner',1,[1],size));
    const g=simulate([a,opening(1,undefined,blocker)],42,0,true,n);
    assert.equal(modalLast(g,1).life,size===4?40:40-size,name);
    assert.equal(modalLast(g).graveyard.includes(name),name==='Escape Tunnel');
  }
});
test('Ranked lands Oran-Rief only grows green creatures from the current turn',()=>{
  const a=position(rankedSeat('Oran-Rief, the Vastwood'),0,7,{...copyModel,needs:[1],printedColors:16});
  const g=runLibrary(a,3);
  assert.deepEqual(modalLast(g).counters,['Model · 1 × +1/+1']);
  const b=position(rankedSeat('Oran-Rief, the Vastwood'),0,7,{...copyModel,needs:[1],printedColors:1});
  assert.deepEqual(modalLast(runLibrary(b,3)).counters,[]);
});
test('Ranked lands Abandoned Air Temple grows the whole team',()=>{
  const g=runLibrary(rankedSeat('Abandoned Air Temple',plainsLand,goblinMaker),5);
  assert.equal(modalLast(g).counters.length,2);
});
test('Ranked lands Mortuary Mire recovers a creature and Cottage requires three Swamps',()=>{
  for(const name of ['Mortuary Mire',"Witch's Cottage"]) {
    const a=tombSeat(0,undefined,copyModel);
    position(a,0,11,rankedByName(name));
    a.library=a.library.map(x=>x===plainsLand?{...swampLand,colors:5}:x);
    const g=runLibrary(a,7);
    assert.ok(eventsOf(g).some(x=>x.includes('puts Model on top with '+name)),name);
    assert.ok(modalLast(g).board.includes('1 × Model'));
  }
});
test('Ranked lands Emeria reanimates at upkeep only after the seventh Plains',()=>{
  const a=tombSeat(0,undefined,copyModel);
  position(a,0,11,rankedByName('Emeria, the Sky Ruin'));
  const g=runLibrary(a,9);
  assert.equal(g.frames.find(f=>f.event.includes('Emeria, the Sky Ruin · returns'))?.round,9);
  assert.ok(modalLast(g).board.includes('1 × Model'));
});
test('Ranked lands Nesting Grounds moves a counter from a new body to a ready attacker',()=>{
  const a=rankedSeat('Nesting Grounds',plainsLand,testBody('Good-Fortune Unicorn',1,[]));
  position(a,0,9,{...copyModel,needs:[1]});
  const g=runLibrary(a,4);
  assert.ok(eventsOf(g).some(x=>x.includes('moves a +1/+1 counter from Model')));
  assert.deepEqual(modalLast(g).counters,['Good-Fortune Unicorn · 1 × +1/+1']);
});
test('Ranked lands Coliseum needs threshold and pays its own damage for blue',()=>{
  const a=rankedSeat('Cephalid Coliseum',{...plainsLand,colors:2},...Array(2).fill({...millStart,needs:[2]}));
  position(a,0,2,{...millStart,needs:[2]});
  position(a,0,3,{...millStart,needs:[2]});
  const g=runLibrary(a,4);
  assert.ok(eventsOf(g).some(x=>x.includes('draws three and discards three with Cephalid Coliseum')));
  assert.ok(modalLast(g).graveyard.includes('Cephalid Coliseum'));
  assert.ok(modalLast(g).life<40);
});

const manaCases=[
  {"name": "Relic of Legends", "type": "Artifact", "text": "{T}: Add one mana of any color.\nTap an untapped legendary creature you control: Add one mana of any color.", "mana": "{3}", "mv": 3, "colors": 0, "produces": 31},
  {"name": "Ignoble Hierarch", "type": "Creature — Goblin Shaman", "text": "Exalted (Whenever a creature you control attacks alone, that creature gets +1/+1 until end of turn.)\n{T}: Add {B}, {R}, or {G}.", "mana": "{G}", "mv": 1, "colors": 16, "power": "0", "toughness": "1", "produces": 28},
  {"name": "Burnished Hart", "type": "Artifact Creature — Elk", "text": "{3}, Sacrifice this creature: Search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle.", "mana": "{3}", "mv": 3, "colors": 0, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Springleaf Drum", "type": "Artifact", "text": "{T}, Tap an untapped creature you control: Add one mana of any color.", "mana": "{1}", "mv": 1, "colors": 0, "produces": 31},
  {"name": "Cryptolith Rite", "type": "Enchantment", "text": "Creatures you control have \"{T}: Add one mana of any color.\"", "mana": "{1}{G}", "mv": 2, "colors": 16, "produces": 31},
  {"name": "Incubation Druid", "type": "Creature — Elf Druid", "text": "{T}: Add one mana of any type that a land you control could produce. If this creature has a +1/+1 counter on it, add three mana of that type instead.\n{3}{G}{G}: Adapt 3. (If this creature has no +1/+1 counters on it, put three +1/+1 counters on it.)", "mana": "{1}{G}", "mv": 2, "colors": 16, "power": "0", "toughness": "2", "produces": 31},
  {"name": "Pyretic Ritual", "type": "Instant", "text": "Add {R}{R}{R}.", "mana": "{1}{R}", "mv": 2, "colors": 8, "produces": 8},
  {"name": "Midnight Clock", "type": "Artifact", "text": "{T}: Add {U}.\n{2}{U}: Put an hour counter on this artifact.\nAt the beginning of each upkeep, put an hour counter on this artifact.\nWhen the twelfth hour counter is put on this artifact, shuffle your hand and graveyard into your library, then draw seven cards. Exile this artifact.", "mana": "{2}{U}", "mv": 3, "colors": 2, "produces": 2},
  {"name": "Black Market", "type": "Enchantment", "text": "Whenever a creature dies, put a charge counter on this enchantment.\nAt the beginning of your first main phase, add {B} for each charge counter on this enchantment.", "mana": "{3}{B}{B}", "mv": 5, "colors": 4, "produces": 4},
  {"name": "Sanctum Weaver", "type": "Enchantment Creature — Dryad", "text": "{T}: Add X mana of any one color, where X is the number of enchantments you control.", "mana": "{1}{G}", "mv": 2, "colors": 16, "power": "0", "toughness": "2", "produces": 31},
  {"name": "Seize the Spoils", "type": "Sorcery", "text": "As an additional cost to cast this spell, discard a card.\nDraw two cards and create a Treasure token. (It's an artifact with \"{T}, Sacrifice this token: Add one mana of any color.\")", "mana": "{2}{R}", "mv": 3, "colors": 8, "produces": 31},
  {"name": "Palladium Myr", "type": "Artifact Creature — Myr", "text": "{T}: Add {C}{C}.", "mana": "{3}", "mv": 3, "colors": 0, "power": "2", "toughness": "2", "produces": 32},
  {"name": "Elvish Spirit Guide", "type": "Creature — Elf Spirit", "text": "Exile this card from your hand: Add {G}.", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "2", "toughness": "2", "produces": 16},
  {"name": "Elves of Deep Shadow", "type": "Creature — Elf Druid", "text": "{T}: Add {B}. This creature deals 1 damage to you.", "mana": "{G}", "mv": 1, "colors": 16, "power": "1", "toughness": "1", "produces": 4},
  {"name": "Noble Hierarch", "type": "Creature — Human Druid", "text": "Exalted (Whenever a creature you control attacks alone, that creature gets +1/+1 until end of turn.)\n{T}: Add {G}, {W}, or {U}.", "mana": "{G}", "mv": 1, "colors": 16, "power": "0", "toughness": "1", "produces": 19},
  {"name": "Springbloom Druid", "type": "Creature — Elf Druid", "text": "When this creature enters, you may sacrifice a land. If you do, search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle.", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Gilded Goose", "type": "Creature — Bird", "text": "Flying\nWhen this creature enters, create a Food token. (It's an artifact with \"{2}, {T}, Sacrifice this token: You gain 3 life.\")\n{1}{G}, {T}: Create a Food token.\n{T}, Sacrifice a Food: Add one mana of any color.", "mana": "{G}", "mv": 1, "colors": 16, "power": "0", "toughness": "2", "produces": 31},
  {"name": "Gyre Sage", "type": "Creature — Elf Druid", "text": "Evolve (Whenever a creature you control enters, if that creature has greater power or toughness than this creature, put a +1/+1 counter on this creature.)\n{T}: Add {G} for each +1/+1 counter on this creature.", "mana": "{1}{G}", "mv": 2, "colors": 16, "power": "1", "toughness": "2", "produces": 16},
  {"name": "Shared Roots", "type": "Sorcery — Lesson", "text": "Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.", "mana": "{1}{G}", "mv": 2, "colors": 16, "produces": 0},
  {"name": "Kodama of the West Tree", "type": "Legendary Creature — Spirit", "text": "Reach\nModified creatures you control have trample. (Equipment, Auras you control, and counters are modifications.)\nWhenever a modified creature you control deals combat damage to a player, search your library for a basic land card, put it onto the battlefield tapped, then shuffle.", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "3", "toughness": "3", "produces": 0},
  {"name": "Rishkar, Peema Renegade", "type": "Legendary Creature — Elf Druid", "text": "When Rishkar enters, put a +1/+1 counter on each of up to two target creatures.\nEach creature you control with a counter on it has \"{T}: Add {G}.\"", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "2", "toughness": "2", "produces": 16},
  {"name": "Strike It Rich", "type": "Sorcery", "text": "Create a Treasure token. (It's an artifact with \"{T}, Sacrifice this token: Add one mana of any color.\")\nFlashback {2}{R} (You may cast this card from your graveyard for its flashback cost. Then exile it.)", "mana": "{R}", "mv": 1, "colors": 8, "produces": 31},
  {"name": "Devoted Druid", "type": "Creature — Elf Druid", "text": "{T}: Add {G}.\nPut a -1/-1 counter on this creature: Untap this creature.", "mana": "{1}{G}", "mv": 2, "colors": 16, "power": "0", "toughness": "2", "produces": 16},
];
const manaFixture=(name:string)=>piece({...cards[0],...manaCases.find(c=>c.name===name)!,keywords:[]});
const manaSeat=(...spells:Piece[])=>coloredOpening(0,forestLand,undefined,...spells);
const castAt=(g:GameForModal,name:string)=>g.frames.find(f=>f.event.startsWith('A casts '+name+'.'))?.round;
test('Mana expansion checks all printed costs, colors and full instructions',()=>{
  for(const row of manaCases) {
    const c=manaFixture(row.name);
    assert.deepEqual([c.proxy,c.cost,c.printedColors],[false,row.mv,row.colors],row.name);
    assert.ok(unhandled(piece({...cards[0],...row,keywords:[],text:row.text+' Draw a card.'})),row.name);
  }
});
test('Mana expansion Hierarch color choices and exalted apply on a solo attack',()=>{
  for(const [name,pip] of [['Noble Hierarch',2],['Ignoble Hierarch',4]] as const) {
    const g=runLibrary(manaSeat(manaFixture(name),testBody('Solo',3,[pip],2)),3);
    assert.equal(castAt(g,'Solo'),2);
    assert.equal(modalLast(g,1).life,37);
    assert.ok(eventsOf(g).some(x=>x.includes('from exalted')));
  }
});
test('Mana expansion Deep Shadow deals damage only on a tap',()=>{
  const elf=manaFixture('Elves of Deep Shadow');
  assert.equal(modalLast(runLibrary(manaSeat(elf),2)).life,40);
  const g=runLibrary(manaSeat(elf,testBody('Dark',3,[4])),2);
  assert.equal(castAt(g,'Dark'),2);
  assert.equal(modalLast(g).life,39);
});
test('Mana expansion Elvish Spirit Guide pays a missing green from hand exactly once',()=>{
  const a=opening(0,undefined,manaFixture('Elvish Spirit Guide'),testBody('Green',2,[16]));
  const g=runLibrary(a,2);
  assert.equal(castAt(g,'Green'),1);
  assert.deepEqual(modalLast(g).exile,['Elvish Spirit Guide']);
});
test('Mana expansion Pyretic Ritual pays for a follow-up only when useful',()=>{
  const ritual=manaFixture('Pyretic Ritual');
  const a=coloredOpening(0,redLand,undefined,ritual,testBody('Haste',3,[8,8,8]));
  assert.equal(castAt(runLibrary(a,2),'Haste'),2);
  assert.deepEqual(modalLast(runLibrary(coloredOpening(0,redLand,undefined,ritual),2)).graveyard,[]);
});
test('Mana expansion lands from Hart, Springbloom and Roots use the right sacrifice',()=>{
  for(const [name,n,lands,sacrifices] of [['Shared Roots',2,3,0],['Springbloom Druid',3,4,1],['Burnished Hart',4,6,1]] as const) {
    const g=runLibrary(manaSeat(manaFixture(name)),n);
    assert.equal(modalLast(g).lands,lands,name);
    assert.equal(g.stats[0].sacrifices,sacrifices,name);
  }
});
test('Mana expansion Palladium and Devoted Druid cannot tap on entry',()=>{
  const g=runLibrary(manaSeat(manaFixture('Palladium Myr'),testBody('Six',6,[32,32])),4);
  assert.equal(castAt(g,'Six'),4);
  const h=runLibrary(manaSeat(manaFixture('Devoted Druid'),testBody('Five',5,[16])),3);
  assert.equal(castAt(h,'Five'),3);
  assert.deepEqual(modalLast(h).counters,['Devoted Druid · 1 × −1/−1']);
});
test('Mana expansion Gyre Sage checks power or toughness and taps for its counters',()=>{
  const a=manaSeat(manaFixture('Gyre Sage'),testBody('Evolver',3,[16],4),testBody('Five',5,[]));
  const g=runLibrary(a,4);
  assert.equal(castAt(g,'Five'),4);
  assert.ok(eventsOf(g).some(x=>x.includes('evolves Gyre Sage')));
});
test('Mana expansion Incubation Druid adapts then makes only available land types',()=>{
  for(const pip of [16,2]) {
    const g=runLibrary(manaSeat(manaFixture('Incubation Druid'),testBody('Eight',8,[pip])),5);
    assert.ok(eventsOf(g).includes('A adapts Incubation Druid.'));
    assert.equal(castAt(g,'Eight'),pip===16?5:undefined);
  }
});
test('Mana expansion Sanctum Weaver counts itself and chooses one color',()=>{
  for(const needs of [[2,2],[2,4]]) {
    const g=runLibrary(manaSeat(manaFixture('Sanctum Weaver'),fixture('Hardened Scales','{G}',1),testBody('Five',5,needs)),3);
    assert.equal(castAt(g,'Five'),needs[1]===2?3:undefined);
  }
});
test('Mana expansion Drum taps a new creature exactly once',()=>{
  const g=runLibrary(manaSeat(manaFixture('Springleaf Drum'),{...copyModel,cost:0},testBody('Blue',1,[2])),1);
  assert.equal(castAt(g,'Blue'),1);
  assert.ok(eventsOf(g).includes('A taps Model with Springleaf Drum.'));
  const h=runLibrary(manaSeat(manaFixture('Springleaf Drum'),{...copyModel,cost:0},testBody('Blue',2,[2])),1);
  assert.equal(castAt(h,'Blue'),undefined);
});
test('Mana expansion Relic uses the legendary creature separately from its own tap',()=>{
  const a=manaSeat(manaFixture('Relic of Legends'),{...copyModel,cost:0},testBody('Two',2,[2,2]));
  assert.equal(castAt(runLibrary(a,3),'Two'),3);
});
test('Mana expansion Cryptolith Rite grants one tap and respects summoning sickness',()=>{
  const a=manaSeat(manaFixture('Cryptolith Rite'),{...copyModel,cost:0},testBody('Four',4,[4]));
  assert.equal(castAt(runLibrary(a,3),'Four'),3);
});
test('Mana expansion Gilded Goose spends a real Food, then makes a replacement',()=>{
  const g=runLibrary(manaSeat(manaFixture('Gilded Goose'),testBody('Blue',3,[2])),3);
  assert.equal(castAt(g,'Blue'),2);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].tokens,2);
  assert.ok(modalLast(g).board.includes('Food'));
});
test('Mana expansion Strike It Rich uses flashback and Seize discards for one Treasure',()=>{
  const g=runLibrary(coloredOpening(0,redLand,undefined,manaFixture('Strike It Rich')),3);
  assert.ok(eventsOf(g).some(x=>x.includes('Strike It Rich from the graveyard with flashback')));
  assert.deepEqual(modalLast(g).exile,['Strike It Rich']);
  assert.equal(g.stats[0].tokens,2);
  const h=runLibrary(coloredOpening(0,redLand,undefined,manaFixture('Seize the Spoils')),3);
  assert.equal(h.stats[0].tokens,1);
  assert.ok(eventsOf(h).some(x=>x.includes('discards') && x.includes('Seize the Spoils')));
});
test('Mana expansion Rishkar grants green to countered bodies without bypassing summoning sickness',()=>{
  const a=manaSeat(copyModel,manaFixture('Rishkar, Peema Renegade'),testBody('Six',6,[16,16]));
  const g=runLibrary(a,4);
  assert.equal(castAt(g,'Six'),4);
  assert.deepEqual(modalLast(g).counters,['Model · 1 × +1/+1','Rishkar, Peema Renegade · 1 × +1/+1']);
});
test('Mana expansion Kodama only grants trample and a search to a modified attacker',()=>{
  const k=manaFixture('Kodama of the West Tree');
  assert.equal(k.text,'reach');
  const a=manaSeat(k,{...copyModel,cost:2},manaFixture('Rishkar, Peema Renegade'));
  const g=runLibrary(a,4);
  assert.equal(g.stats[0].searched,1);
  assert.equal(modalLast(g).lands,5);
  assert.ok(eventsOf(g).some(x=>x.includes('searches with Kodama')));
});
test('Mana expansion Black Market sees simultaneous deaths and waits for the next main phase',()=>{
  const market={...manaFixture('Black Market'),cost:1,needs:[1]};
  const a=opening(0,undefined,market,{...goblinMaker,cost:2,p:9},testBody('Five',5,[4,4]));
  const b=opening(1,undefined,{...wrath,cost:2});
  const g=simulate([a,b],42,0,true,3);
  assert.equal(g.stats[0].deaths,2);
  assert.ok(eventsOf(g).includes('A adds 2 black mana with Black Market.'));
  assert.equal(castAt(g,'Five'),3);
});
test('Mana expansion Midnight Clock counts opposing upkeeps and exiles itself exactly once',()=>{
  const a=coloredOpening(0,dual,undefined,manaFixture('Midnight Clock'));
  const g=runLibrary(a,10);
  const ticks=g.frames.filter(f=>f.event.includes('hour counters on Midnight Clock'));
  assert.ok(ticks.some(f=>f.active===1));
  assert.equal(ticks.length,12);
  const refill=g.frames.filter(f=>f.event.includes('draws seven and exiles Midnight Clock'));
  assert.equal(refill.length,1);
  assert.equal(refill[0].table[0].hand,7);
  assert.deepEqual(modalLast(g).exile,['Midnight Clock']);
});
test('Mana expansion keyword mana creatures distinguish choices from multiple mana',()=>{
  const make=(text:string)=>piece({...cards[0],name:'Mana test',type:'Creature — Elf',power:'1',toughness:'2',colors:16,mana:'{G}',mv:1,text});
  const fixed=make('Reach\n{T}: Add {G}{G}.');
  assert.equal(fixed.proxy,false);
  assert.equal(fixed.text,'reach');
  assert.equal(castAt(runLibrary(manaSeat(fixed,testBody('Four',4,[])),2),'Four'),2);
  const choice=make('Flying\n{T}: Add {W} or {U}.');
  assert.equal(castAt(runLibrary(manaSeat(choice,testBody('Four',4,[])),2),'Four'),undefined);
  assert.ok(make('Reach\n{T}: Add {G}{G}. Spend this mana only to cast striped spells.').proxy);
});
test('Mana expansion Clock ignores a countered casting and Goose works with Manufactor',()=>{
  const a=coloredOpening(0,dual,undefined,manaFixture('Midnight Clock'));
  const g=simulate([a,opening(1,undefined,quick('Counterspell'))],42,0,true,4);
  assert.deepEqual(modalLast(g).graveyard,['Midnight Clock']);
  assert.ok(!eventsOf(g).some(x=>x.includes('hour counters on Midnight Clock')));
  const h=runLibrary(position(manaSeat({...maker,cost:0}),0,7,manaFixture('Gilded Goose')),2);
  assert.equal(h.stats[0].tokens,3);
  assert.ok(modalLast(h).board.includes('Food'));
  assert.ok(modalLast(h).board.includes('Clue'));
});

const drawCases=[
  {"name": "Read the Bones", "type": "Sorcery", "text": "Scry 2, then draw two cards. You lose 2 life. (To scry 2, look at the top two cards of your library, then put any number of them on the bottom and the rest on top in any order.)", "mana": "{2}{B}", "mv": 3, "colors": 4, "produces": 0},
  {"name": "Elemental Bond", "type": "Enchantment", "text": "Whenever a creature you control with power 3 or greater enters, draw a card.", "mana": "{2}{G}", "mv": 3, "colors": 16, "produces": 0},
  {"name": "Scrawling Crawler", "type": "Artifact Creature — Phyrexian Construct", "text": "At the beginning of your upkeep, each player draws a card.\nWhenever an opponent draws a card, that player loses 1 life.", "mana": "{3}", "mv": 3, "colors": 0, "power": "3", "toughness": "2", "produces": 0},
  {"name": "Mulldrifter", "type": "Creature — Elemental", "text": "Flying\nWhen this creature enters, draw two cards.\nEvoke {2}{U} (You may cast this spell for its evoke cost. If you do, it's sacrificed when it enters.)", "mana": "{4}{U}", "mv": 5, "colors": 2, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Tribute to the World Tree", "type": "Enchantment", "text": "Whenever a creature you control enters, draw a card if its power is 3 or greater. Otherwise, put two +1/+1 counters on it.", "mana": "{G}{G}{G}", "mv": 3, "colors": 16, "produces": 0},
  {"name": "Distant Melody", "type": "Sorcery", "text": "Choose a creature type. Draw a card for each permanent you control of that type.", "mana": "{3}{U}", "mv": 4, "colors": 2, "produces": 0},
  {"name": "Mentor of the Meek", "type": "Creature — Human Soldier", "text": "Whenever another creature you control with power 2 or less enters, you may pay {1}. If you do, draw a card.", "mana": "{2}{W}", "mv": 3, "colors": 1, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Thought Monitor", "type": "Artifact Creature — Construct", "text": "Affinity for artifacts (This spell costs {1} less to cast for each artifact you control.)\nFlying\nWhen this creature enters, draw two cards.", "mana": "{6}{U}", "mv": 7, "colors": 2, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Howling Mine", "type": "Artifact", "text": "At the beginning of each player's draw step, if this artifact is untapped, that player draws an additional card.", "mana": "{2}", "mv": 2, "colors": 0, "produces": 0},
  {"name": "Tocasia's Welcome", "type": "Enchantment", "text": "Whenever one or more creatures you control with mana value 3 or less enter, draw a card. This ability triggers only once each turn.", "mana": "{2}{W}", "mv": 3, "colors": 1, "produces": 0},
  {"name": "Thoughtcast", "type": "Sorcery", "text": "Affinity for artifacts (This spell costs {1} less to cast for each artifact you control.)\nDraw two cards.", "mana": "{4}{U}", "mv": 5, "colors": 2, "produces": 0},
  {"name": "Temur Ascendancy", "type": "Enchantment", "text": "Creatures you control have haste.\nWhenever a creature you control with power 4 or greater enters, you may draw a card.", "mana": "{G}{U}{R}", "mv": 3, "colors": 26, "produces": 0},
  {"name": "Reconnaissance Mission", "type": "Enchantment", "text": "Whenever a creature you control deals combat damage to a player, you may draw a card.\nCycling {2} ({2}, Discard this card: Draw a card.)", "mana": "{2}{U}{U}", "mv": 4, "colors": 2, "produces": 0},
  {"name": "Archmage of Runes", "type": "Creature — Giant Wizard", "text": "Instant and sorcery spells you cast cost {1} less to cast.\nWhenever you cast an instant or sorcery spell, draw a card.", "mana": "{3}{U}{U}", "mv": 5, "colors": 2, "power": "3", "toughness": "6", "produces": 0},
  {"name": "Cut a Deal", "type": "Sorcery", "text": "Each opponent draws a card, then you draw a card for each opponent who drew a card this way.", "mana": "{2}{W}", "mv": 3, "colors": 1, "produces": 0},
  {"name": "Tezzeret's Gambit", "type": "Sorcery", "text": "({U/P} can be paid with either {U} or 2 life.)\nDraw two cards, then proliferate. (Choose any number of permanents and/or players, then give each another counter of each kind already there.)", "mana": "{3}{U/P}", "mv": 4, "colors": 2, "produces": 0},
];
const drawFixture=(name:string)=>piece({...cards[0],...drawCases.find(c=>c.name===name)!,keywords:[]});
const drawSeat=(...spells:Piece[])=>coloredOpening(0,{...plainsLand,colors:31},undefined,...spells);
const drawEvents=(g:GameForModal,s:string)=>eventsOf(g).filter(e=>e.includes(s)).length;
test('Draw expansion requires the entire printed instruction and preserves the cost',()=>{
  for(const row of drawCases) {
    const c=drawFixture(row.name);
    assert.deepEqual([c.proxy,c.cost],[false,row.mv],row.name);
    assert.ok(unhandled(piece({...cards[0],...row,keywords:[],text:row.text+' Draw a card.'})),row.name);
  }
  assert.equal(drawFixture('Reconnaissance Mission').cycle?.cost,2);
});
test('Draw expansion Mulldrifter evokes once or stays when fully paid',()=>{
  const c=drawFixture('Mulldrifter');
  const g=runLibrary(drawSeat(c),3);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(g.stats[0].draws,4);
  assert.ok(modalLast(g).graveyard.includes(c.name));
  const h=runLibrary(position(drawSeat(),0,10,c),5);
  assert.equal(h.stats[0].sacrifices,0);
  assert.equal(modalLast(h).creatures,1);
  assert.equal(h.stats[0].draws,6);
});
test('Draw expansion Read the Bones and Gambit draw two with different life costs',()=>{
  const g=runLibrary(drawSeat(drawFixture('Read the Bones')),3);
  assert.equal(drawEvents(g,'scries 2 with Read the Bones'),1);
  assert.deepEqual([g.stats[0].draws,modalLast(g).life],[4,38]);
  const c=drawFixture("Tezzeret's Gambit");
  const h=runLibrary(opening(0,undefined,c),3);
  assert.deepEqual([h.stats[0].draws,h.stats[0].proliferations,modalLast(h).life],[4,1,38]);
  const j=runLibrary(position(drawSeat(),0,9,c),4);
  assert.deepEqual([j.stats[0].proliferations,modalLast(j).life],[1,40]);
});
test('Draw expansion affinity counts artifacts, keeps the blue pip and preserves mana value',()=>{
  for(const [name,n] of [['Thought Monitor',6],['Thoughtcast',4]] as const) {
    const a=drawSeat(drawFixture('Howling Mine'),drawFixture(name));
    assert.equal(castAt(runLibrary(a,n),name),n);
    assert.equal(castAt(runLibrary(opening(0,undefined,drawFixture('Howling Mine'),drawFixture(name)),8),name),undefined);
  }
});
test('Draw expansion Howling Mine includes other players and Scrawling Crawler punishes their draws',()=>{
  const g=runLibrary(drawSeat(drawFixture('Howling Mine')),3);
  assert.deepEqual(g.stats.map(s=>s.draws),[3,5]);
  const h=runLibrary(drawSeat(drawFixture('Scrawling Crawler')),4);
  assert.equal(drawEvents(h,'each player draw with Scrawling Crawler'),1);
  assert.deepEqual(h.stats.map(s=>s.draws),[4,5]);
  assert.equal(h.stats[0].drained,3);
});
test('Draw expansion Cut a Deal gives each opponent one and the caster three',()=>{
  const a=drawSeat(drawFixture('Cut a Deal'));
  const g=simulate([a,blank,blank,blank],42,0,true,3);
  assert.deepEqual(g.stats.map(s=>s.draws),[6,4,4,4]);
});
test('Draw expansion entry thresholds, haste and once per turn limits',()=>{
  const big=testBody('Giant',4,[],4);
  for(const name of ['Elemental Bond','Temur Ascendancy','Tribute to the World Tree']) {
    const g=runLibrary(drawSeat(drawFixture(name),big),4);
    assert.equal(g.stats[0].draws,4,name);
    assert.equal(modalLast(g,1).life,name==='Temur Ascendancy'?36:40,name);
  }
  const small=testBody('Small',1,[],1);
  const g=runLibrary(position(drawSeat(drawFixture('Tribute to the World Tree')),0,9,small),4);
  assert.equal(drawEvents(g,'puts 2 counters on Small'),1);
  const a=position(drawSeat(drawFixture("Tocasia's Welcome")),0,9,fixture('Goblin Instigator','{1}{R}',2,'Creature — Goblin Rogue'));
  assert.equal(drawEvents(runLibrary(a,4),"draws with Tocasia's Welcome"),1);
});
test('Draw expansion Mentor needs spare mana and ignores its own arrival',()=>{
  for(const cost of [3,4]) {
    const a=position(drawSeat(drawFixture('Mentor of the Meek')),0,9,testBody('Small',cost,[],2));
    assert.equal(drawEvents(runLibrary(a,4),'pays 1 to draw with Mentor'),Number(cost===3));
  }
});
test('Draw expansion Archmage reduces a spell and draws on cast',()=>{
  const a=position(drawSeat(drawFixture('Archmage of Runes')),0,11,fixture('Seven mana spell','{5}{U}{U}',7,'Sorcery','Draw three cards.'));
  const g=runLibrary(a,6);
  assert.equal(drawEvents(g,'draws with Archmage of Runes'),1);
  assert.equal(g.stats[0].draws,9);
});
test('Draw expansion Distant Melody counts the largest tribe and Mission counts each hit',()=>{
  for(const name of ['Distant Melody','Reconnaissance Mission']) {
    const body={...testBody('Elf',1,[]),subtypes:['Elf','Druid']};
    const g=runLibrary(drawSeat(body,{...body,subtypes:['Elf']},drawFixture(name)),4);
    assert.equal(g.stats[0].draws,5,name);
  }
});
test('Draw expansion a hasty Voidwalker does not loop the same mass return',()=>{
  const a=drawSeat(fastRogue,{...drawFixture('Temur Ascendancy'),cost:1,needs:[1]});
  const b=tombSeat(1,undefined,realms,plainsLand,plainsLand);
  const g=simulate([a,b],42,0,true,2);
  assert.equal(drawEvents(g,'casts Rise of the Dark Realms from exile'),1);
  assert.ok(modalLast(g,1).exile.includes(riseRealms));
  assert.equal(modalLast(g).creatures,1);
});

const searchCases=[
  {"name": "Unwinding Clock", "type": "Artifact", "text": "Untap all artifacts you control during each other player's untap step.", "mana": "{4}", "mv": 4, "colors": 0, "produces": 0},
  {"name": "Ramunap Excavator", "type": "Creature — Snake Cleric", "text": "You may play lands from your graveyard.", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "2", "toughness": "3", "produces": 0},
  {"name": "Imperial Seal", "type": "Sorcery", "text": "Search your library for a card, then shuffle and put that card on top. You lose 2 life.", "mana": "{B}", "mv": 1, "colors": 4, "produces": 0},
  {"name": "Icetill Explorer", "type": "Creature — Insect Scout", "text": "You may play an additional land on each of your turns.\nYou may play lands from your graveyard.\nLandfall — Whenever a land you control enters, mill a card.", "mana": "{2}{G}{G}", "mv": 4, "colors": 16, "power": "2", "toughness": "4", "produces": 0},
  {"name": "Goblin Anarchomancer", "type": "Creature — Goblin Shaman", "text": "Each spell you cast that's red or green costs {1} less to cast.", "mana": "{R}{G}", "mv": 2, "colors": 24, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Crucible of Worlds", "type": "Artifact", "text": "You may play lands from your graveyard.", "mana": "{3}", "mv": 3, "colors": 0, "produces": 0},
  {"name": "Aftermath Analyst", "type": "Creature — Elf Detective", "text": "When this creature enters, mill three cards. (Put the top three cards of your library into your graveyard.)\n{3}{G}, Sacrifice this creature: Return all land cards from your graveyard to the battlefield tapped.", "mana": "{1}{G}", "mv": 2, "colors": 16, "power": "1", "toughness": "3", "produces": 0},
  {"name": "Open the Armory", "type": "Sorcery", "text": "Search your library for an Aura or Equipment card, reveal it, put it into your hand, then shuffle.", "mana": "{1}{W}", "mv": 2, "colors": 1, "produces": 0},
  {"name": "Knight of the White Orchid", "type": "Creature — Human Knight", "text": "First strike\nWhen this creature enters, if an opponent controls more lands than you, you may search your library for a Plains card, put it onto the battlefield, then shuffle.", "mana": "{W}{W}", "mv": 2, "colors": 1, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Wood Elves", "type": "Creature — Elf Scout", "text": "When this creature enters, search your library for a Forest card, put that card onto the battlefield, then shuffle.", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Dramatic Reversal", "type": "Instant", "text": "Untap all nonland permanents you control.", "mana": "{1}{U}", "mv": 2, "colors": 2, "produces": 0},
  {"name": "Goblin Electromancer", "type": "Creature — Goblin Wizard", "text": "Instant and sorcery spells you cast cost {1} less to cast.", "mana": "{U}{R}", "mv": 2, "colors": 10, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Imperial Recruiter", "type": "Creature — Human Advisor", "text": "When this creature enters, search your library for a creature card with power 2 or less, reveal it, put it into your hand, then shuffle.", "mana": "{2}{R}", "mv": 3, "colors": 8, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Idyllic Tutor", "type": "Sorcery", "text": "Search your library for an enchantment card, reveal it, put it into your hand, then shuffle.", "mana": "{2}{W}", "mv": 3, "colors": 1, "produces": 0},
  {"name": "Eladamri's Call", "type": "Instant", "text": "Search your library for a creature card, reveal that card, put it into your hand, then shuffle.", "mana": "{G}{W}", "mv": 2, "colors": 17, "produces": 0},
  {"name": "Splendid Reclamation", "type": "Sorcery", "text": "Return all land cards from your graveyard to the battlefield tapped.", "mana": "{3}{G}", "mv": 4, "colors": 16, "produces": 0},
  {"name": "Peregrine Drake", "type": "Creature — Drake", "text": "Flying\nWhen this creature enters, untap up to five lands.", "mana": "{4}{U}", "mv": 5, "colors": 2, "power": "2", "toughness": "3", "produces": 0},
  {"name": "Solve the Equation", "type": "Sorcery", "text": "Search your library for an instant or sorcery card, reveal it, put it into your hand, then shuffle.", "mana": "{2}{U}", "mv": 3, "colors": 2, "produces": 0},
  {"name": "Wilderness Reclamation", "type": "Enchantment", "text": "At the beginning of your end step, untap all lands you control.", "mana": "{3}{G}", "mv": 4, "colors": 16, "produces": 0},
  {"name": "Burgeoning", "type": "Enchantment", "text": "Whenever an opponent plays a land, you may put a land card from your hand onto the battlefield.", "mana": "{G}", "mv": 1, "colors": 16, "produces": 0},
];
const searchFixture=(name:string)=>piece({...cards[0],...searchCases.find(c=>c.name===name)!,keywords:[]});
test('Search expansion matches whole printed rules and preserves combat abilities',()=>{
  for(const row of searchCases) {
    const c=searchFixture(row.name);
    assert.deepEqual([c.proxy,c.cost],[false,row.mv],row.name);
    assert.ok(unhandled(piece({...cards[0],...row,keywords:[],text:row.text+' Draw a card.'})),row.name);
  }
  assert.equal(searchFixture('Knight of the White Orchid').text,'first strike');
  assert.equal(searchFixture('Peregrine Drake').text,'flying');
});
test('Search expansion tutors enforce type and power restrictions even with no matches',()=>{
  const gear=fixture('Sword','{4}',4,'Artifact — Equipment');
  const aura=fixture('Blessing','{1}',1,'Enchantment — Aura');
  for(const [name,yes,no] of [
    ['Imperial Recruiter',{...giant,p:2},{...one,p:3}],
    ["Eladamri's Call",giant,raise],
    ['Open the Armory',gear,spareRing],
    ['Open the Armory',aura,searchFixture('Burgeoning')],
    ['Idyllic Tutor',aura,gear],
    ['Solve the Equation',raise,giant],
    ['Solve the Equation',spiral,plainsLand]
  ] as const) {
    const p=graveFixture(), c=searchFixture(name);
    p.library=[no,yes];
    assert.deepEqual(searchLibrary(p,c,6),[yes.name],name);
    assert.deepEqual(p.hand,[yes]);
    assert.deepEqual(searchLibrary(p,c,6),[],name);
    assert.deepEqual(p.library,[no]);
  }
});
test('Search expansion Imperial Seal costs life and leaves the selected card on top',()=>{
  const c=searchFixture('Imperial Seal'), p=graveFixture();
  const found=searchLibrary(p,c,5);
  assert.deepEqual(found,[p.library[0].name]);
  assert.equal(p.hand.length,0);
  const g=runLibrary(drawSeat(c));
  assert.equal(modalLast(g).life,38);
  assert.equal(g.stats[0].searched,1);
});
test('Search expansion Wood Elves finds a typed nonbasic Forest and leaves it ready',()=>{
  const a=position(drawSeat(searchFixture('Wood Elves')),0,30,fixture('Typed Forest','',0,'Land — Forest'));
  const g=runLibrary(position(a,0,8,testBody('Late',1,[16])),3);
  assert.equal(modalLast(g).lands,4);
  assert.equal(castAt(g,'Late'),3);
});
test('Search expansion Knight checks opposing land counts',()=>{
  const a=opening(0,undefined,searchFixture('Knight of the White Orchid'));
  assert.equal(modalLast(runLibrary(a,2)).lands,2);
  const b=opening(1,undefined,{...exploration,needs:[1]});
  const g=simulate([a,b],42,1,true,2);
  assert.equal(modalLast(g).lands,3);
});
test('Search expansion graveyard play permissions consume normal land plays',()=>{
  for(const name of ['Crucible of Worlds','Ramunap Excavator','Icetill Explorer']) {
    const a=drawSeat(millStart,searchFixture(name));
    const g=runLibrary(a,4);
    const extra=name==='Icetill Explorer';
    assert.equal(modalLast(g).lands,extra?5:4,name);
    assert.equal(drawEvents(g,'from the graveyard.'),1,name);
    assert.equal(drawEvents(g,'mills 1 with Icetill Explorer'),Number(extra));
  }
});
test('Search expansion Analyst and Reclamation return the group tapped, leaving nonlands behind',()=>{
  for(const name of ['Aftermath Analyst','Splendid Reclamation']) {
    const analyst=name==='Aftermath Analyst';
    const a=drawSeat(searchFixture(name),...(analyst?[]:[millStart]));
    position(a,0,analyst?8:7,giant);
    const g=runLibrary(a,4);
    assert.equal(modalLast(g).lands,6,name);
    assert.equal(g.stats[0].recovered,2);
    assert.equal(g.stats[0].sacrifices,Number(analyst));
    assert.ok(modalLast(g).graveyard.includes(giant.name));
    assert.equal(drawEvents(g,' · tapped.'),2);
  }
});
test('Search expansion Burgeoning responds to a play but not a land put in by Growth Spiral',()=>{
  const b=coloredOpening(1,{...plainsLand,colors:31},undefined,spiral);
  const g=simulate([drawSeat(searchFixture('Burgeoning')),b],42,0,true,2);
  assert.equal(drawEvents(g,'puts into play with Burgeoning'),2);
  assert.equal(modalLast(g).lands,4);
  assert.equal(modalLast(g,1).lands,3);
});
test('Search expansion Drake refreshes five lands and Wilderness Reclamation waits for the end step',()=>{
  const a=drawSeat(searchFixture('Peregrine Drake'),testBody('Follow up',5,[]));
  const g=runLibrary(a,5);
  assert.equal(drawEvents(g,'untaps 5 lands with Peregrine Drake'),1);
  assert.equal(castAt(g,'Follow up'),5);
  const h=runLibrary(drawSeat(searchFixture('Wilderness Reclamation'),testBody('Other',4,[])),4);
  assert.equal(drawEvents(h,'untaps 4 lands with Wilderness Reclamation'),1);
  assert.equal(castAt(h,'Other'),undefined);
});
test('Search expansion Clock untaps artifacts on the opposing turn and Reversal during the main phase',()=>{
  const a=drawSeat(spareRing,searchFixture('Unwinding Clock'));
  const g=runLibrary(a,3);
  const tick=g.frames.find(f=>f.event.includes('untaps artifacts with Unwinding Clock'));
  assert.equal(tick?.active,1);
  assert.ok(tick?.table[0].board.includes('Sol Ring · untapped'));
  const h=runLibrary(position(drawSeat(spareRing,searchFixture('Dramatic Reversal')),0,8,testBody('Three',3,[])),3);
  const reset=h.frames.find(f=>f.event.includes('untaps nonland permanents'));
  assert.ok(reset?.table[0].board.includes('Sol Ring · untapped'));
});
test('Search expansion Goblins reduce generic costs once for each matching ability',()=>{
  const board=['Goblin Anarchomancer','Goblin Electromancer'].map(name=>({card:searchFixture(name),equipment:[]}));
  const p={board,artifacts:[],walkers:[],sources:[],treasures:0,loose:[]};
  assert.equal(discounted(p,{...giant,printedColors:24}),5);
  assert.equal(discounted(p,{...raise,cost:5,printedColors:24}),3);
  assert.equal(discounted(p,{...raise,cost:5,printedColors:2}),4);
  assert.equal(discounted(p,{...raise,cost:2,needs:[8,16],printedColors:24}),2);
});
test('Search expansion recovered fetch lands enter tapped without searching',()=>{
  const a=drawSeat(millStart,searchFixture('Splendid Reclamation'));
  position(a,0,7,vista);
  const g=runLibrary(a,4);
  assert.equal(g.stats[0].recovered,3);
  assert.equal(g.stats[0].searched,0);
  assert.equal(modalLast(g).life,40);
  assert.equal(modalLast(g).lands,7);
  assert.equal(drawEvents(g,'Prismatic Vista · tapped'),1);
  const h=runLibrary(a,5);
  assert.equal(h.stats[0].searched,1);
  assert.equal(modalLast(h).life,39);
  assert.equal(modalLast(h).lands,8);
  assert.equal(drawEvents(h,'activates recovered Prismatic Vista'),1);
});

const creatureCases=[
  {"name": "Felidar Retreat", "type": "Enchantment", "text": "Landfall — Whenever a land you control enters, choose one —\n• Create a 2/2 white Cat Beast creature token.\n• Put a +1/+1 counter on each creature you control. Those creatures gain vigilance until end of turn.", "mana": "{3}{W}", "mv": 4, "colors": 1, "produces": 0},
  {"name": "Cathars' Crusade", "type": "Enchantment", "text": "Whenever a creature you control enters, put a +1/+1 counter on each creature you control.", "mana": "{3}{W}{W}", "mv": 5, "colors": 1, "produces": 0},
  {"name": "Champion of Lambholt", "type": "Creature — Human Warrior", "text": "Creatures with power less than this creature's power can't block creatures you control.\nWhenever another creature you control enters, put a +1/+1 counter on this creature.", "mana": "{1}{G}{G}", "mv": 3, "colors": 16, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Bitterblossom", "type": "Kindred Enchantment — Faerie", "text": "At the beginning of your upkeep, you lose 1 life and create a 1/1 black Faerie Rogue creature token with flying.", "mana": "{1}{B}", "mv": 2, "colors": 4, "produces": 0},
  {"name": "Ophiomancer", "type": "Creature — Human Shaman", "text": "At the beginning of each upkeep, if you control no Snakes, create a 1/1 black Snake creature token with deathtouch.", "mana": "{2}{B}", "mv": 3, "colors": 4, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Elas il-Kor, Sadistic Pilgrim", "type": "Legendary Creature — Phyrexian Kor Cleric", "text": "Deathtouch\nWhenever another creature you control enters, you gain 1 life.\nWhenever another creature you control dies, each opponent loses 1 life.", "mana": "{W}{B}", "mv": 2, "colors": 5, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Goreclaw, Terror of Qal Sisma", "type": "Legendary Creature — Bear", "text": "Creature spells you cast with power 4 or greater cost {2} less to cast.\nWhenever Goreclaw attacks, each creature you control with power 4 or greater gets +1/+1 and gains trample until end of turn.", "mana": "{3}{G}", "mv": 4, "colors": 16, "power": "4", "toughness": "3", "produces": 0},
  {"name": "Bontu's Monument", "type": "Legendary Artifact", "text": "Black creature spells you cast cost {1} less to cast.\nWhenever you cast a creature spell, each opponent loses 1 life and you gain 1 life.", "mana": "{3}", "mv": 3, "colors": 0, "produces": 0},
  {"name": "Intangible Virtue", "type": "Enchantment", "text": "Creature tokens you control get +1/+1 and have vigilance.", "mana": "{1}{W}", "mv": 2, "colors": 1, "produces": 0},
  {"name": "Shared Animosity", "type": "Enchantment", "text": "Whenever a creature you control attacks, it gets +1/+0 until end of turn for each other attacking creature that shares a creature type with it.", "mana": "{2}{R}", "mv": 3, "colors": 8, "produces": 0},
  {"name": "Changeling Outcast", "type": "Creature — Shapeshifter", "text": "Changeling (This card is every creature type.)\nThis creature can't block and can't be blocked.", "mana": "{B}", "mv": 1, "colors": 4, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Mossborn Hydra", "type": "Creature — Elemental Hydra", "text": "Trample (This creature can deal excess combat damage to the player or planeswalker it's attacking.)\nThis creature enters with a +1/+1 counter on it.\nLandfall — Whenever a land you control enters, double the number of +1/+1 counters on this creature.", "mana": "{2}{G}", "mv": 3, "colors": 16, "power": "0", "toughness": "0", "produces": 0},
  {"name": "Loyal Apprentice", "type": "Creature — Human Artificer", "text": "Haste\nLieutenant — At the beginning of combat on your turn, if you control your commander, create a 1/1 colorless Thopter artifact creature token with flying. That token gains haste until end of turn.", "mana": "{1}{R}", "mv": 2, "colors": 8, "power": "2", "toughness": "1", "produces": 0},
  {"name": "Rising of the Day", "type": "Enchantment", "text": "Creatures you control have haste.\nLegendary creatures you control get +1/+0.", "mana": "{2}{R}", "mv": 3, "colors": 8, "produces": 0},
  {"name": "Xorn", "type": "Creature — Elemental", "text": "If you would create one or more Treasure tokens, instead create those tokens plus an additional Treasure token.", "mana": "{2}{R}", "mv": 3, "colors": 8, "power": "3", "toughness": "2", "produces": 0},
  {"name": "Warleader's Call", "type": "Enchantment", "text": "Creatures you control get +1/+1.\nWhenever a creature you control enters, this enchantment deals 1 damage to each opponent.", "mana": "{1}{R}{W}", "mv": 3, "colors": 9, "produces": 0},
  {"name": "Thopter Spy Network", "type": "Enchantment", "text": "At the beginning of your upkeep, if you control an artifact, create a 1/1 colorless Thopter artifact creature token with flying.\nWhenever one or more artifact creatures you control deal combat damage to a player, draw a card.", "mana": "{2}{U}{U}", "mv": 4, "colors": 2, "produces": 0},
  {"name": "Old Gnawbone", "type": "Legendary Creature — Dragon", "text": "Flying\nWhenever a creature you control deals combat damage to a player, create that many Treasure tokens.", "mana": "{5}{G}{G}", "mv": 7, "colors": 16, "power": "7", "toughness": "7", "produces": 0},
  {"name": "Taurean Mauler", "type": "Creature — Shapeshifter", "text": "Changeling (This card is every creature type.)\nWhenever an opponent casts a spell, you may put a +1/+1 counter on this creature.", "mana": "{2}{R}", "mv": 3, "colors": 8, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Stormcatch Mentor", "type": "Creature — Otter Wizard", "text": "Haste\nProwess (Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn.)\nInstant and sorcery spells you cast cost {1} less to cast.", "mana": "{U}{R}", "mv": 2, "colors": 10, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Inexorable Tide", "type": "Enchantment", "text": "Whenever you cast a spell, proliferate. (Choose any number of permanents and/or players, then give each another counter of each kind already there.)", "mana": "{3}{U}{U}", "mv": 5, "colors": 2, "produces": 0},
  {"name": "Monologue Tax", "type": "Enchantment", "text": "Whenever an opponent casts their second spell each turn, you create a Treasure token.", "mana": "{2}{W}", "mv": 3, "colors": 1, "produces": 0},
  {"name": "Steel Overseer", "type": "Artifact Creature — Construct", "text": "{T}: Put a +1/+1 counter on each artifact creature you control.", "mana": "{2}", "mv": 2, "colors": 0, "power": "1", "toughness": "1", "produces": 0},
];
const creatureFixture=(name:string)=>piece({...cards[0],...creatureCases.find(c=>c.name===name)!,keywords:[]});
const earlyCreature=(name:string,cost=1)=>({...creatureFixture(name),cost,needs:[]});
test('Creature expansion requires complete text and distinguishes artifact types',()=>{
  for(const row of creatureCases) {
    const c=creatureFixture(row.name);
    assert.deepEqual([c.proxy,c.cost,c.artifact],[false,row.mv,row.type.includes('Artifact')],row.name);
    assert.equal(c.kind,row.type.includes('Creature')?'body':c.artifact?'engine':'enchantment',c.name);
    assert.ok(unhandled(piece({...cards[0],...row,keywords:[],text:row.text+' Draw a card.'})),row.name);
  }
});
test('Creature expansion Crusade sees both Soldiers for each arrival',()=>{
  const a=drawSeat(earlyCreature("Cathars' Crusade"),quick('Raise the Alarm',2));
  const g=runLibrary(a,2);
  assert.deepEqual([g.stats[0].tokens,modalLast(g).power],[2,6]);
});
test('Creature expansion Retreat builds two Cats before growing the team and Hydra doubles each land',()=>{
  const g=runLibrary(drawSeat(earlyCreature('Felidar Retreat')),4);
  assert.equal(modalLast(g).power,6);
  assert.equal(drawEvents(g,'creates a Cat Beast'),2);
  assert.equal(drawEvents(g,'gives counters and vigilance'),1);
  const h=runLibrary(drawSeat(creatureFixture('Mossborn Hydra')),5);
  assert.equal(modalLast(h).power,4);
  assert.equal(drawEvents(h,'doubles counters on Mossborn Hydra'),2);
});
test('Creature expansion Bitterblossom costs life and Virtue boosts only tokens',()=>{
  const g=runLibrary(drawSeat(earlyCreature('Bitterblossom'),creatureFixture('Intangible Virtue'),testBody('Other',3,[])),3);
  assert.deepEqual([modalLast(g).life,modalLast(g).power,g.stats[0].tokens],[38,5,2]);
});
test('Creature expansion Ophiomancer checks every upkeep including changelings',()=>{
  const g=runLibrary(drawSeat(creatureFixture('Ophiomancer')),4);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(g.frames.find(f=>f.event.includes('creates a Snake'))?.active,1);
  const h=runLibrary(drawSeat(creatureFixture('Changeling Outcast'),creatureFixture('Ophiomancer')),4);
  assert.equal(h.stats[0].tokens,0);
});
test('Creature expansion Elas gains on other arrivals and drains on simultaneous deaths',()=>{
  const a=drawSeat({...creatureFixture('Elas il-Kor, Sadistic Pilgrim'),p:5},quick('Raise the Alarm',3));
  const g=simulate([a,opening(1,undefined,wrath)],42,0,true,4);
  assert.equal(modalLast(g).life,42);
  assert.equal(g.stats[0].drained,2);
});
test('Creature expansion Bontu discounts only black bodies and drains for any creature cast',()=>{
  const body={...testBody('Black body',3,[4]),black:true};
  const g=runLibrary(drawSeat(earlyCreature("Bontu's Monument"),body,testBody('White body',3,[1])),3);
  assert.equal(castAt(g,'Black body'),2);
  assert.equal(castAt(g,'White body'),3);
  assert.equal(modalLast(g).life,42);
  assert.equal(g.stats[0].drained,2);
});
test('Creature expansion Champion excludes smaller blockers and Outcast bypasses large ones',()=>{
  const b=opening(1,undefined,{...blocker,p:1});
  const g=simulate([drawSeat(earlyCreature('Champion of Lambholt'),testBody('Ally',2,[])),b],42,0,true,2);
  assert.equal(g.stats[0].damage,2);
  const h=simulate([drawSeat(creatureFixture('Changeling Outcast')),b],42,0,true,2);
  assert.equal(h.stats[0].damage,1);
});
test('Creature expansion Shared Animosity counts each related attacker once',()=>{
  const elf={...testBody('Elf',1,[]),subtypes:['Elf','Druid']};
  const a=drawSeat(elf,creatureFixture('Changeling Outcast'),creatureFixture('Shared Animosity'));
  const g=runLibrary(a,3);
  assert.equal(g.stats[0].damage,5);
});
test('Creature expansion Goreclaw discounts four power and boosts itself when attacking',()=>{
  const a=drawSeat(creatureFixture('Goreclaw, Terror of Qal Sisma'),testBody('Big',7,[],4));
  const g=runLibrary(a,5);
  assert.equal(castAt(g,'Big'),5);
  assert.equal(g.stats[0].damage,5);
});
test('Creature expansion Rising grants haste and gives extra power only to legends',()=>{
  const g=runLibrary(drawSeat(earlyCreature('Rising of the Day'),{...testBody('Legend',2,[],2),legendary:true}),2);
  assert.equal(g.stats[0].damage,3);
});
test('Creature expansion Warleader deals damage separately from its team bonus',()=>{
  const g=runLibrary(drawSeat(earlyCreature("Warleader's Call"),quick('Raise the Alarm',2)),2);
  assert.equal(modalLast(g).power,4);
  assert.equal(modalLast(g,1).life,38);
});
test('Creature expansion Loyal Apprentice needs a commander and creates a hasty Thopter',()=>{
  const c=creatureFixture('Loyal Apprentice');
  const a=coloredOpening(0,{...plainsLand,colors:31},blocker,c);
  const g=runLibrary(a,2);
  assert.equal(g.stats[0].tokens,1);
  assert.equal(g.stats[0].damage,3);
  assert.equal(runLibrary(drawSeat(c),2).stats[0].tokens,0);
});
test('Creature expansion Gnawbone and Xorn add one Treasure per creature damage event',()=>{
  const g=runLibrary(drawSeat(earlyCreature('Xorn'),earlyCreature('Old Gnawbone',2)),3);
  assert.equal(g.stats[0].tokens,g.stats[0].damage+3);
  assert.equal(drawEvents(g,'Treasures with Old Gnawbone'),3);
});
test('Creature expansion Spy Network draws once for two unblocked artifact attackers',()=>{
  const ally={...testBody('Myr',1,[]),artifact:true};
  const g=runLibrary(drawSeat(ally,{...ally},creatureFixture('Thopter Spy Network')),5);
  assert.equal(drawEvents(g,'draws with Thopter Spy Network'),2);
  assert.equal(g.stats[0].tokens,1);
});
test('Creature expansion Steel Overseer grows itself and artifact allies only',()=>{
  const g=runLibrary(drawSeat({...testBody('Myr',1,[]),artifact:true},creatureFixture('Steel Overseer'),testBody('Bear',3,[])),3);
  assert.equal(drawEvents(g,'taps Steel Overseer'),1);
  assert.equal(modalLast(g).power,5);
});
test('Creature expansion Mauler grows for each opposing spell and Monologue Tax sees only the second',()=>{
  const a=drawSeat(earlyCreature('Taurean Mauler'),earlyCreature('Monologue Tax',2));
  const b=opening(1,undefined,spareRing,testBody('First',2,[]),testBody('Second',2,[]));
  const g=simulate([a,b],42,0,true,2);
  assert.equal(modalLast(g).power,5);
  assert.equal(g.stats[0].tokens,0);
  const h=simulate([drawSeat(earlyCreature('Monologue Tax')),b],42,0,true,2);
  assert.equal(h.stats[0].tokens,1);
});
test('Creature expansion Stormcatch discounts spells and gains prowess while Tide proliferates',()=>{
  const g=runLibrary(drawSeat(creatureFixture('Stormcatch Mentor'),quick('Raise the Alarm',4)),3);
  assert.equal(g.stats[0].tokens,2);
  assert.equal(g.stats[0].damage,3);
  const h=runLibrary(drawSeat(earlyCreature('Inexorable Tide'),testBody('Next',2,[])),2);
  assert.equal(h.stats[0].proliferations,1);
});
test('Creature expansion Xorn adds only a Treasure when Manufactor replaces Food',()=>{
  const a=drawSeat(earlyCreature('Xorn'),{...maker,cost:2});
  position(a,0,8,manaFixture('Gilded Goose'));
  const g=runLibrary(a,3);
  assert.equal(g.stats[0].tokens,4);
  assert.equal(drawEvents(g,'creates 2 Treasures with Gilded Goose'),1);
});

const removalCases=[
  {"name": "Mortify", "type": "Instant", "text": "Destroy target creature or enchantment.", "mana": "{1}{W}{B}", "mv": 3, "colors": 5, "produces": 0},
  {"name": "Snuff Out", "type": "Instant", "text": "If you control a Swamp, you may pay 4 life rather than pay this spell's mana cost.\nDestroy target nonblack creature. It can't be regenerated.", "mana": "{3}{B}", "mv": 4, "colors": 4, "produces": 0},
  {"name": "Plaguecrafter", "type": "Creature — Human Shaman", "text": "When this creature enters, each player sacrifices a creature or planeswalker of their choice. Each player who can't discards a card.", "mana": "{2}{B}", "mv": 3, "colors": 4, "power": "3", "toughness": "2", "produces": 0},
  {"name": "Ruinous Ultimatum", "type": "Sorcery", "text": "Destroy all nonland permanents your opponents control.", "mana": "{R}{R}{W}{W}{W}{B}{B}", "mv": 7, "colors": 13, "produces": 0},
  {"name": "Kindred Dominance", "type": "Sorcery", "text": "Choose a creature type. Destroy all creatures that aren't of the chosen type.", "mana": "{5}{B}{B}", "mv": 7, "colors": 4, "produces": 0},
  {"name": "Chain Reaction", "type": "Sorcery", "text": "Chain Reaction deals X damage to each creature, where X is the number of creatures on the battlefield.", "mana": "{2}{R}{R}", "mv": 4, "colors": 8, "produces": 0},
  {"name": "Void Rend", "type": "Instant", "text": "This spell can't be countered.\nDestroy target nonland permanent.", "mana": "{W}{U}{B}", "mv": 3, "colors": 7, "produces": 0},
  {"name": "Vanquish the Horde", "type": "Sorcery", "text": "This spell costs {1} less to cast for each creature on the battlefield.\nDestroy all creatures.", "mana": "{6}{W}{W}", "mv": 8, "colors": 1, "produces": 0},
  {"name": "Abrupt Decay", "type": "Instant", "text": "This spell can't be countered.\nDestroy target nonland permanent with mana value 3 or less.", "mana": "{B}{G}", "mv": 2, "colors": 20, "produces": 0},
  {"name": "Fleshbag Marauder", "type": "Creature — Zombie Warrior", "text": "When this creature enters, each player sacrifices a creature of their choice.", "mana": "{2}{B}", "mv": 3, "colors": 4, "power": "3", "toughness": "1", "produces": 0},
  {"name": "Bitter Triumph", "type": "Instant", "text": "As an additional cost to cast this spell, discard a card or pay 3 life.\nDestroy target creature or planeswalker.", "mana": "{1}{B}", "mv": 2, "colors": 4, "produces": 0},
  {"name": "Meteor Golem", "type": "Artifact Creature — Golem", "text": "When this creature enters, destroy target nonland permanent an opponent controls.", "mana": "{7}", "mv": 7, "colors": 0, "power": "3", "toughness": "3", "produces": 0},
  {"name": "Dismember", "type": "Instant", "text": "({B/P} can be paid with either {B} or 2 life.)\nTarget creature gets -5/-5 until end of turn.", "mana": "{1}{B/P}{B/P}", "mv": 3, "colors": 4, "produces": 0},
  {"name": "Tragic Slip", "type": "Instant", "text": "Target creature gets -1/-1 until end of turn.\nMorbid — That creature gets -13/-13 until end of turn instead if a creature died this turn.", "mana": "{B}", "mv": 1, "colors": 4, "produces": 0},
  {"name": "Resculpt", "type": "Instant", "text": "Exile target artifact or creature. Its controller creates a 4/4 blue and red Elemental creature token.", "mana": "{1}{U}", "mv": 2, "colors": 2, "produces": 0},
  {"name": "Dispel", "type": "Instant", "text": "Counter target instant spell.", "mana": "{U}", "mv": 1, "colors": 2, "produces": 0},
  {"name": "Defile", "type": "Instant", "text": "Target creature gets -1/-1 until end of turn for each Swamp you control.", "mana": "{B}", "mv": 1, "colors": 4, "produces": 0},
  {"name": "Fumigate", "type": "Sorcery", "text": "Destroy all creatures. You gain 1 life for each creature destroyed this way.", "mana": "{3}{W}{W}", "mv": 5, "colors": 1, "produces": 0},
  {"name": "Selfless Spirit", "type": "Creature — Spirit Cleric", "text": "Flying\nSacrifice this creature: Creatures you control gain indestructible until end of turn.", "mana": "{1}{W}", "mv": 2, "colors": 1, "power": "2", "toughness": "1", "produces": 0},
];
const removalFixture=(name:string)=>piece({...cards[0],...removalCases.find(c=>c.name===name)!,keywords:[]});
const removalWall={...blocker,name:'Test wall',p:10,t:3,black:false};
const removalGame=(a:Seat,b:Seat,n:number)=>simulate([a,b],42,0,true,n);
test('Removal expansion recognizes printed costs, types and full instructions',()=>{
  for(const row of removalCases) {
    const c=removalFixture(row.name);
    assert.deepEqual([c.proxy,c.cost,c.instant],[false,row.mv,row.type==='Instant'],row.name);
    assert.ok(unhandled(piece({...cards[0],...row,keywords:[],text:row.text+' Draw a card.'})),row.name);
  }
  assert.deepEqual(removalFixture('Dismember').needs,[4,4]);
});
test('Removal expansion Void Rend and Abrupt Decay ignore counters, Decay respects mana value',()=>{
  for(const name of ['Void Rend','Abrupt Decay']) {
    const g=removalGame(drawSeat(removalFixture(name)),opening(1,undefined,removalWall,freeCounter),3);
    assert.equal(modalLast(g,1).creatures,0,name);
    assert.equal(g.stats[1].responses,0);
  }
  const h=removalGame(drawSeat(removalFixture('Abrupt Decay')),opening(1,undefined,{...removalWall,cost:4}),5);
  assert.equal(modalLast(h,1).creatures,1);
});
test('Removal expansion Mortify and Meteor Golem distinguish enchantments and artifacts',()=>{
  for(const name of ['Mortify','Meteor Golem']) {
    const a=drawSeat({...removalFixture(name),cost:3,needs:[]});
    const g=removalGame(a,opening(1,undefined,spareRing,lives),3);
    assert.ok(modalLast(g,1).graveyard.includes(lives.name));
    const h=removalGame(a,opening(1,undefined,spareRing),3);
    assert.equal(modalLast(h,1).graveyard.includes(spareRing.name),name==='Meteor Golem');
    assert.equal(modalLast(h,1).lands,3);
  }
});
test('Removal expansion Resculpt exiles indestructible creatures and replaces them with a 4/4',()=>{
  const g=removalGame(drawSeat(removalFixture('Resculpt')),opening(1,undefined,{...removalWall,text:'indestructible|defender'}),2);
  assert.deepEqual(modalLast(g,1).exile,['Test wall']);
  assert.equal(modalLast(g,1).power,4);
  assert.equal(g.stats[1].deaths,0);
});
test('Removal expansion Dismember spends zero, two or four life and bypasses indestructible',()=>{
  for(const turn of [1,2,3]) {
    const c=removalFixture('Dismember');
    const a=coloredOpening(0,swampLand,undefined,...(turn===1?[c]:[]));
    if(turn>1) position(a,0,turn+6,c);
    const b=opening(1,undefined,{...removalWall,text:'indestructible|defender'});
    const g=simulate([a,b],42,1,true,turn);
    assert.equal(modalLast(g,1).creatures,0);
    assert.equal(modalLast(g).life,40-2*(3-turn));
  }
});
test('Removal expansion Defile counts Swamps and Snuff Out needs a Swamp to pay life',()=>{
  const swampSeat=(name:string)=>coloredOpening(0,swampLand,undefined,removalFixture(name));
  const b=opening(1,undefined,removalWall);
  const g=removalGame(swampSeat('Defile'),b,3);
  assert.equal(castAt(g,'Defile'),3);
  const h=removalGame(swampSeat('Snuff Out'),b,2);
  assert.equal(modalLast(h).life,36);
  assert.equal(modalLast(h,1).creatures,0);
  assert.equal(modalLast(removalGame(drawSeat(removalFixture('Snuff Out')),b,2),1).creatures,1);
  assert.equal(modalLast(removalGame(swampSeat('Snuff Out'),opening(1,undefined,{...removalWall,black:true}),4),1).creatures,1);
});
test('Removal expansion Bitter Triumph discards even when countered',()=>{
  const g=removalGame(drawSeat(removalFixture('Bitter Triumph')),opening(1,undefined,removalWall,freeCounter),2);
  assert.equal(drawEvents(g,'for Bitter Triumph'),1);
  assert.equal(modalLast(g,1).creatures,1);
  assert.equal(modalLast(g).graveyard.length,2);
});
test('Removal expansion Dispel counters instants only',()=>{
  for(const spell of [quick('Raise the Alarm',2),{...wrath,cost:2}]) {
    const a=drawSeat(removalFixture('Dispel'),removalWall);
    const g=removalGame(a,opening(1,undefined,spell),2);
    assert.equal(g.stats[0].responses,Number(spell.instant));
    assert.equal(modalLast(g).creatures,Number(spell.instant));
  }
});
test('Removal expansion Plaguecrafter makes a player without permanents discard',()=>{
  const g=runLibrary(drawSeat(removalFixture('Plaguecrafter')),3);
  assert.equal(g.stats[0].sacrifices,1);
  assert.equal(drawEvents(g,'B discards for Plaguecrafter'),1);
});
test('Removal expansion Fleshbag accepts tokens and enables morbid for Tragic Slip',()=>{
  const a=drawSeat({...removalFixture('Fleshbag Marauder'),cost:2,needs:[]},removalFixture('Tragic Slip'));
  const b=opening(1,undefined,testBody('Small',1,[]),{...removalWall,text:'indestructible|defender'});
  const g=removalGame(position(drawSeat(removalFixture('Tragic Slip')),0,8,{...removalFixture('Fleshbag Marauder'),cost:2,needs:[]}),b,3);
  assert.equal(g.stats[1].sacrifices,1);
  assert.equal(drawEvents(g,'−13/−13'),1);
  const h=removalGame(drawSeat(removalFixture('Fleshbag Marauder')),opening(1,undefined,quick('Raise the Alarm')),3);
  assert.equal(modalLast(h,1).creatures,1);
  assert.equal(drawEvents(removalGame(a,opening(1,undefined,removalWall),3),'−13/−13'),0);
});
test('Removal expansion Fumigate counts only destroyed creatures and Selfless Spirit protects allies',()=>{
  const a=drawSeat(removalFixture('Fumigate'));
  for(const save of [false,true]) {
    const b=opening(1,undefined,removalWall,...(save?[removalFixture('Selfless Spirit')]:[]));
    const g=removalGame(a,b,5);
    assert.equal(modalLast(g).life+g.stats[1].damage,save?40:41);
    assert.equal(modalLast(g,1).creatures,Number(save));
    assert.equal(g.stats[1].sacrifices,Number(save));
  }
});
test('Removal expansion Chain Reaction scales with the battlefield and Vanquish costs less',()=>{
  const b=opening(1,undefined,removalWall,quick('Raise the Alarm',2));
  const g=removalGame(drawSeat(removalFixture('Chain Reaction')),b,4);
  assert.equal(modalLast(g,1).creatures,0);
  assert.equal(drawEvents(g,'3 damage to each creature'),1);
  const h=removalGame(drawSeat(removalFixture('Vanquish the Horde')),b,5);
  assert.equal(castAt(h,'Vanquish the Horde'),5);
});
test('Removal expansion Kindred Dominance preserves the chosen type on both sides',()=>{
  const a=drawSeat(removalFixture('Kindred Dominance'),{...oneWhite(),text:'defender'});
  const b=opening(1,undefined,{...removalWall,subtypes:['Giant']},{...oneWhite(),text:'defender'});
  const g=removalGame(a,b,7);
  assert.equal(modalLast(g).creatures,1);
  assert.equal(modalLast(g,1).creatures,1);
});
test('Removal expansion Ultimatum leaves lands and friendly permanents in play',()=>{
  const g=removalGame(drawSeat(removalFixture('Ruinous Ultimatum'),spareRing),opening(1,undefined,removalWall,spareRing,lives),7);
  assert.equal(modalLast(g,1).lands,7);
  assert.equal(modalLast(g,1).creatures,0);
  assert.equal(modalLast(g,1).graveyard.length,3);
  assert.ok(modalLast(g).board.some(x=>x.includes('Sol Ring')));
});
test('Removal expansion Ultimatum lets Bastion see creatures lost at the same time',()=>{
  const a=drawSeat({...removalFixture('Ruinous Ultimatum'),cost:3,needs:[]});
  const g=removalGame(a,opening(1,undefined,bastion,removalWall),3);
  assert.equal(g.stats[1].drained,2);
  assert.equal(modalLast(g,1).creatures,0);
  assert.ok(modalLast(g,1).graveyard.includes(bastion.name));
});

const gearCases=[
  {"name": "Heraldic Banner", "type": "Artifact", "text": "As this artifact enters, choose a color.\nCreatures you control of the chosen color get +1/+0.\n{T}: Add one mana of the chosen color.", "mana": "{3}", "mv": 3, "colors": 0, "produces": 31},
  {"name": "Brotherhood Regalia", "type": "Artifact — Equipment", "text": "Equipped creature has ward {2}, is an Assassin in addition to its other types, and can't be blocked.\nEquip legendary creature {1}\nEquip {3} ({3}: Attach to target creature you control. Equip only as a sorcery.)", "mana": "{2}", "mv": 2, "colors": 0, "produces": 0},
  {"name": "Puresteel Paladin", "type": "Creature — Human Knight", "text": "Whenever an Equipment you control enters, you may draw a card.\nMetalcraft — Equipment you control have equip {0} as long as you control three or more artifacts.", "mana": "{W}{W}", "mv": 2, "colors": 1, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Trailblazer's Boots", "type": "Artifact — Equipment", "text": "Equipped creature has nonbasic landwalk. (It can't be blocked as long as defending player controls a nonbasic land.)\nEquip {2}", "mana": "{2}", "mv": 2, "colors": 0, "produces": 0},
  {"name": "Hammer of Nazahn", "type": "Legendary Artifact — Equipment", "text": "Whenever Hammer of Nazahn or another Equipment you control enters, you may attach that Equipment to target creature you control.\nEquipped creature gets +2/+0 and has indestructible.\nEquip {4}", "mana": "{4}", "mv": 4, "colors": 0, "produces": 0},
  {"name": "Champion's Helm", "type": "Artifact — Equipment", "text": "Equipped creature gets +2/+2.\nAs long as equipped creature is legendary, it has hexproof. (It can't be the target of spells or abilities your opponents control.)\nEquip {1}", "mana": "{3}", "mv": 3, "colors": 0, "produces": 0},
  {"name": "Aqueous Form", "type": "Enchantment — Aura", "text": "Enchant creature\nEnchanted creature can't be blocked.\nWhenever enchanted creature attacks, scry 1. (Look at the top card of your library. You may put that card on the bottom.)", "mana": "{U}", "mv": 1, "colors": 2, "produces": 0},
  {"name": "Buster Sword", "type": "Artifact — Equipment", "text": "Equipped creature gets +3/+2.\nWhenever equipped creature deals combat damage to a player, draw a card, then you may cast a spell from your hand with mana value less than or equal to that damage without paying its mana cost.\nEquip {2}", "mana": "{3}", "mv": 3, "colors": 0, "produces": 0},
  {"name": "The Reaver Cleaver", "type": "Legendary Artifact — Equipment", "text": "Equipped creature gets +1/+1 and has trample and \"Whenever this creature deals combat damage to a player or planeswalker, create that many Treasure tokens.\"\nEquip {3}", "mana": "{2}{R}", "mv": 3, "colors": 8, "produces": 0},
  {"name": "Sword of Feast and Famine", "type": "Artifact — Equipment", "text": "Equipped creature gets +2/+2 and has protection from black and from green.\nWhenever equipped creature deals combat damage to a player, that player discards a card and you untap all lands you control.\nEquip {2}", "mana": "{3}", "mv": 3, "colors": 0, "produces": 0},
  {"name": "Sword of Hearth and Home", "type": "Artifact — Equipment", "text": "Equipped creature gets +2/+2 and has protection from green and from white.\nWhenever equipped creature deals combat damage to a player, exile up to one target creature you own, then search your library for a basic land card. Put both cards onto the battlefield under your control, then shuffle.\nEquip {2}", "mana": "{3}", "mv": 3, "colors": 0, "produces": 0},
  {"name": "Bear Umbra", "type": "Enchantment — Aura", "text": "Enchant creature\nEnchanted creature gets +2/+2 and has \"Whenever this creature attacks, untap all lands you control.\"\nUmbra armor (If enchanted creature would be destroyed, instead remove all damage from it and destroy this Aura.)", "mana": "{2}{G}{G}", "mv": 4, "colors": 16, "produces": 0},
  {"name": "Mask of Memory", "type": "Artifact — Equipment", "text": "Whenever equipped creature deals combat damage to a player, you may draw two cards. If you do, discard a card.\nEquip {1} ({1}: Attach to target creature you control. Equip only as a sorcery.)", "mana": "{2}", "mv": 2, "colors": 0, "produces": 0},
  {"name": "Excalibur, Sword of Eden", "type": "Legendary Artifact — Equipment", "text": "This spell costs {X} less to cast, where X is the total mana value of historic permanents you control. (Artifacts, legendaries, and Sagas are historic.)\nEquipped creature gets +10/+0 and has vigilance.\nEquip legendary creature {2}", "mana": "{12}", "mv": 12, "colors": 0, "produces": 0},
  {"name": "Flowering of the White Tree", "type": "Legendary Enchantment", "text": "Legendary creatures you control get +2/+1 and have ward {1}.\nNonlegendary creatures you control get +1/+1.", "mana": "{W}{W}", "mv": 2, "colors": 1, "produces": 0},
];
const gearFixture=(name:string)=>piece({...cards[0],...gearCases.find(c=>c.name===name)!,keywords:[]});
const gearHost={...carrier('',2,4),legendary:true,printedColors:1};
const earlyGear=(name:string)=>({...gearFixture(name),cost:0,needs:[]});
test('Gear expansion checks complete printed text and keeps equip costs separate',()=>{
  for(const row of gearCases) {
    const c=gearFixture(row.name);
    assert.deepEqual([c.proxy,c.cost],[false,row.mv],row.name);
    assert.equal(!!c.kit,row.type.includes('Equipment'),row.name);
    assert.equal(!!c.aura,row.type.includes('Aura'),row.name);
    assert.ok(piece({...cards[0],...row,keywords:[],text:row.text+' Howl at the moon.'}).proxy,row.name);
  }
  assert.equal(gearFixture('The Reaver Cleaver').kit?.cost,3);
  assert.equal(gearFixture('Excalibur, Sword of Eden').kit?.cost,2);
});
test('Gear expansion Regalia gives legendary equip, ward and unblockable',()=>{
  const a=drawSeat({...gearHost,p:4},gearFixture('Brotherhood Regalia'));
  const b=opening(1,undefined,blocker,quick('Swords to Plowshares',3));
  const g=removalGame(a,b,3);
  assert.equal(drawEvents(g,'with Brotherhood Regalia for 1 mana'),1);
  assert.equal(drawEvents(g,'counters Swords to Plowshares with ward'),1);
  assert.equal(g.stats[0].damage,4);
});
test('Gear expansion Flowering buffs both types but wards only legends',()=>{
  for(const legendary of [true,false]) {
    const a=drawSeat({...gearHost,legendary,p:3},gearFixture('Flowering of the White Tree'));
    const g=removalGame(a,opening(1,undefined,quick('Swords to Plowshares',2)),2);
    assert.equal(g.stats[0].damage,legendary?5:4);
    assert.equal(modalLast(g).creatures,Number(legendary));
  }
});
test('Gear expansion Helm grants hexproof only to legendary creatures',()=>{
  for(const legendary of [true,false]) {
    const a=drawSeat({...gearHost,legendary},earlyGear("Champion's Helm"));
    const g=removalGame(a,opening(1,undefined,quick('Swords to Plowshares',2)),2);
    assert.equal(modalLast(g).creatures,Number(legendary));
    assert.equal(g.stats[0].damage,4);
  }
});
test('Gear expansion Boots check the defending player for a nonbasic land',()=>{
  for(const nonbasic of [true,false]) {
    const a=drawSeat(gearHost,earlyGear("Trailblazer's Boots"));
    const b=coloredOpening(1,{...plainsLand,basic:!nonbasic},undefined,blocker);
    const g=removalGame(a,b,2);
    assert.equal(g.stats[0].damage,nonbasic?2:0);
  }
});
test('Gear expansion two Auras can share one creature and Bear Umbra absorbs destruction',()=>{
  const a=drawSeat(gearHost,gearFixture('Aqueous Form'),gearFixture('Bear Umbra'));
  const g=removalGame(a,opening(1,undefined,blocker,quick('Murder',4)),4);
  assert.equal(drawEvents(g,'scries 1 with Aqueous Form'),3);
  assert.equal(drawEvents(g,'untaps 4 lands with Bear Umbra'),1);
  assert.equal(modalLast(g).creatures,1);
  assert.deepEqual(modalLast(g).graveyard,['Bear Umbra']);
  assert.equal(g.stats[0].damage,8);
});
test('Gear expansion Hammer attaches itself and later equipment for free',()=>{
  const a=position(drawSeat(gearHost,gearFixture('Hammer of Nazahn')),0,10,gearFixture("Champion's Helm"));
  const g=runLibrary(a,5);
  assert.equal(drawEvents(g,'with Hammer of Nazahn.'),2);
  assert.equal(modalLast(g).power,6);
  assert.equal(g.stats[0].attachments,2);
});
test('Gear expansion Puresteel draws for Equipment and grants free equip at metalcraft',()=>{
  const a=drawSeat(gearFixture('Puresteel Paladin'),spareRing);
  position(a,0,8,gearFixture('The Reaver Cleaver'));
  position(a,0,9,gearFixture('Mask of Memory'));
  const g=runLibrary(a,3);
  assert.equal(drawEvents(g,'draws 1 with Puresteel Paladin'),2);
  assert.ok(drawEvents(g,'for 0 mana.')>0);
});
test('Gear expansion Mask draws two and discards once for each strike',()=>{
  const g=runLibrary(drawSeat({...gearHost,text:'double strike'},earlyGear('Mask of Memory')),2);
  assert.equal(drawEvents(g,'draws two and discards one with Mask of Memory'),2);
  assert.equal(g.stats[0].draws,5);
  assert.equal(modalLast(g).graveyard.length,2);
});
test('Gear expansion Cleaver rewards trample damage through a blocker',()=>{
  const a=drawSeat({...gearHost,p:5},earlyGear('The Reaver Cleaver'));
  const g=removalGame(a,opening(1,undefined,{...blocker,t:2,text:'defender|indestructible'}),3);
  assert.equal(g.stats[0].tokens,4);
  assert.equal(drawEvents(g,'4 Treasures with The Reaver Cleaver'),1);
});
test('Gear expansion Feast protects from green blockers and untaps lands after discard',()=>{
  const a=drawSeat(gearHost,earlyGear('Sword of Feast and Famine'));
  const g=removalGame(a,opening(1,undefined,{...blocker,printedColors:16}),2);
  assert.equal(g.stats[0].damage,4);
  assert.equal(drawEvents(g,'untaps 2 lands with Sword of Feast and Famine'),1);
  assert.equal(modalLast(g,1).graveyard.length,1);
});
test('Gear expansion Hearth finds a basic and returns an owned Visionary',()=>{
  const vision=fixture('Elvish Visionary','{G}',1,'Creature — Elf');
  const a=drawSeat({...gearHost,p:5,cost:0,needs:[]},earlyGear('Sword of Hearth and Home'),vision);
  const g=runLibrary(a,2);
  assert.equal(drawEvents(g,'returns Elvish Visionary with Sword of Hearth and Home'),1);
  assert.equal(modalLast(g).lands,3);
  assert.equal(g.stats[0].draws,3);
});
test('Gear expansion Buster Sword uses dealt damage as the free cast limit',()=>{
  for(const cost of [5,6]) {
    const a=drawSeat(gearHost,earlyGear('Buster Sword'),testBody('Reward',cost,[]));
    const g=runLibrary(a,2);
    assert.equal(drawEvents(g,'casts Reward without paying its mana cost with Buster Sword'),Number(cost===5));
    assert.equal(g.stats[0].draws,2);
  }
});
test('Gear expansion Heraldic Banner chooses one color for both mana and power',()=>{
  const a=manaSeat({...gearHost,needs:[16],printedColors:2},gearFixture('Heraldic Banner'),testBody('Blue',1,[2]));
  const g=runLibrary(a,3);
  assert.equal(drawEvents(g,'chooses blue for Heraldic Banner'),1);
  assert.equal(castAt(g,'Blue'),3);
  assert.equal(g.stats[0].damage,5);
});
test('Gear expansion Excalibur counts historic permanents once and needs a legendary wearer',()=>{
  for(const legendary of [true,false]) {
    const a=drawSeat({...gearHost,legendary,cost:4,artifact:true},gearFixture('Excalibur, Sword of Eden'));
    const g=runLibrary(a,9);
    assert.equal(castAt(g,'Excalibur, Sword of Eden'),8);
    assert.equal(g.stats[0].attachments,Number(legendary));
  }
});

const watcherCases=[
  {"name": "Teferi's Ageless Insight", "type": "Legendary Enchantment", "text": "If you would draw a card except the first one you draw in each of your draw steps, draw two cards instead.", "mana": "{2}{U}{U}", "mv": 4, "colors": 2, "produces": 0},
  {"name": "Ancient Copper Dragon", "type": "Creature — Elder Dragon", "text": "Flying\nWhenever this creature deals combat damage to a player, roll a d20. You create a number of Treasure tokens equal to the result.", "mana": "{4}{R}{R}", "mv": 6, "colors": 8, "power": "6", "toughness": "5", "produces": 0},
  {"name": "Consecrated Sphinx", "type": "Creature — Sphinx", "text": "Flying\nWhenever an opponent draws a card, you may draw two cards.", "mana": "{4}{U}{U}", "mv": 6, "colors": 2, "power": "4", "toughness": "6", "produces": 0},
  {"name": "Warstorm Surge", "type": "Enchantment", "text": "Whenever a creature you control enters, it deals damage equal to its power to any target.", "mana": "{5}{R}", "mv": 6, "colors": 8, "produces": 0},
  {"name": "Wonder", "type": "Creature — Incarnation", "text": "Flying\nAs long as this card is in your graveyard and you control an Island, creatures you control have flying.", "mana": "{3}{U}", "mv": 4, "colors": 2, "power": "2", "toughness": "2", "produces": 0},
  {"name": "Alhammarret's Archive", "type": "Legendary Artifact", "text": "If you would gain life, you gain twice that much life instead.\nIf you would draw a card except the first one you draw in each of your draw steps, draw two cards instead.", "mana": "{5}", "mv": 5, "colors": 0, "produces": 0},
  {"name": "Bastion Protector", "type": "Creature — Human Soldier", "text": "Commander creatures you control get +2/+2 and have indestructible.", "mana": "{2}{W}", "mv": 3, "colors": 1, "power": "3", "toughness": "3", "produces": 0},
  {"name": "Mangara, the Diplomat", "type": "Legendary Creature — Human Cleric", "text": "Lifelink\nWhenever an opponent attacks with creatures, if two or more of those creatures are attacking you and/or planeswalkers you control, draw a card.\nWhenever an opponent casts their second spell each turn, draw a card.", "mana": "{3}{W}", "mv": 4, "colors": 1, "power": "2", "toughness": "4", "produces": 0},
  {"name": "Teleportation Circle", "type": "Enchantment", "text": "At the beginning of your end step, exile up to one target artifact or creature you control, then return that card to the battlefield under its owner's control.", "mana": "{3}{W}", "mv": 4, "colors": 1, "produces": 0},
  {"name": "Cruel Celebrant", "type": "Creature — Vampire", "text": "Whenever this creature or another creature or planeswalker you control dies, each opponent loses 1 life and you gain 1 life.", "mana": "{W}{B}", "mv": 2, "colors": 5, "power": "1", "toughness": "2", "produces": 0},
  {"name": "Crashing Drawbridge", "type": "Artifact Creature — Wall", "text": "Defender\n{T}: Creatures you control gain haste until end of turn.", "mana": "{2}", "mv": 2, "colors": 0, "power": "0", "toughness": "4", "produces": 0},
  {"name": "Chasm Skulker", "type": "Creature — Squid Horror", "text": "Whenever you draw a card, put a +1/+1 counter on this creature.\nWhen this creature dies, create X 1/1 blue Squid creature tokens with islandwalk, where X is the number of +1/+1 counters on this creature. (They can't be blocked as long as defending player controls an Island.)", "mana": "{2}{U}", "mv": 3, "colors": 2, "power": "1", "toughness": "1", "produces": 0},
  {"name": "Eidolon of Blossoms", "type": "Enchantment Creature — Spirit", "text": "Constellation — Whenever this creature or another enchantment you control enters, draw a card.", "mana": "{2}{G}{G}", "mv": 4, "colors": 16, "power": "2", "toughness": "2", "produces": 0},
];
const watchFixture=(name:string,cost=0)=>({...piece({...cards[0],...watcherCases.find(c=>c.name===name)!,keywords:[]}),cost,needs:[]});
test('Draw and combat triggers require matching printed rules',()=>{
  for(const row of watcherCases) {
    const c=piece({...cards[0],...row,keywords:[]});
    assert.deepEqual([c.proxy,c.cost],[false,row.mv],row.name);
    assert.ok(unhandled(piece({...cards[0],...row,keywords:[],text:row.text+' Draw a card.'})),row.name);
  }
  assert.equal(watchFixture('Bastion Protector').text,'');
  assert.equal(watchFixture('Crashing Drawbridge').text,'defender');
});
test('Draw multipliers stack on Visionary but exempt the draw step and double lifelink once',()=>{
  const a=drawSeat(watchFixture("Teferi's Ageless Insight"),watchFixture("Alhammarret's Archive"),
    {...witness('Elvish Visionary',2),text:'lifelink'});
  const g=removalGame(a,blank,4);
  assert.equal(g.stats[0].draws,7);
  assert.equal(g.frames.at(-1)!.table[0].life,48);
});
test('Draw multipliers count each replacement draw in a simultaneous wheel',()=>{
  const a=drawSeat(watchFixture("Teferi's Ageless Insight"),fortune,watchFixture('Chasm Skulker'));
  const g=removalGame(a,blank,3);
  const frame=g.frames.find(f=>f.event.includes('casts Wheel of Fortune'))!;
  assert.deepEqual(frame.table.map(t=>t.hand),[14,7]);
  assert.equal(drawEvents(g,'puts 14 counters on Chasm Skulker'),1);
});
test('Consecrated Sphinx takes two cards for each opposing draw',()=>{
  const g=removalGame(drawSeat(watchFixture('Consecrated Sphinx')),blank,3);
  assert.equal(drawEvents(g,'chooses to draw with Consecrated Sphinx'),3);
  assert.equal(g.stats[0].draws,8);
});
test('Opposing Sphinxes stop optional draws before either library empties',()=>{
  const s=watchFixture('Consecrated Sphinx');
  const g=removalGame(drawSeat(s),opening(1,undefined,s),2);
  assert.ok(g.stats.every(s=>s.draws>70));
  assert.ok(g.frames.at(-1)!.table.every(t=>t.left>0));
});
test('Ancient Copper Dragon rolls a seeded d20 per hit and makes that many Treasures',()=>{
  const g=removalGame(drawSeat(watchFixture('Ancient Copper Dragon')),blank,3);
  const rolls=eventsOf(g).filter(e=>e.includes('rolls ')).map(e=>Number(e.split(' ')[2]));
  assert.deepEqual(rolls,[12,3]);
  for(const n of rolls) assert.equal(drawEvents(g,'creates '+n+' Treasures with Ancient Copper Dragon'),1);
});
test('Warstorm Surge uses the entering creature as the lifelink damage source',()=>{
  const g=removalGame(drawSeat(watchFixture('Warstorm Surge'),{...carrier('lifelink',4),cost:2}),blank,2);
  assert.equal(drawEvents(g,'deals 4 damage to B with Warstorm Surge'),1);
  assert.deepEqual(g.frames.at(-1)!.table.map(t=>t.life),[44,36]);
});
test('Bastion Protector saves the commander from Wrath and its bonus ends on death',()=>{
  const a=opening(0,{...knight,cmd:true},watchFixture('Bastion Protector'));
  const g=removalGame(a,opening(1,undefined,quick('Wrath of God',2)),3);
  assert.equal(g.stats[0].damage,9);
  assert.deepEqual(g.frames.at(-1)!.table[0].board,['1 × '+knight.name]);
});
test('Mangara watches opposing second spells and attacks by multiple creatures',()=>{
  const a=drawSeat(watchFixture('Mangara, the Diplomat'));
  const b=opening(1,undefined,{...blocker,cost:0,needs:[]},carrier(''),carrier(''));
  const g=removalGame(a,b,3);
  assert.equal(drawEvents(g,'Diplomat · second spell'),1);
  assert.equal(drawEvents(g,'Diplomat · multiple attackers'),1);
  assert.equal(g.stats[0].draws,4);
});
test('Teleportation Circle reuses an owned creature at each end step',()=>{
  const g=removalGame(drawSeat(watchFixture('Teleportation Circle'),witness('Elvish Visionary')),blank,3);
  assert.equal(drawEvents(g,'returns Elvish Visionary with Teleportation Circle'),3);
  assert.equal(g.stats[0].draws,6);
});
test('Cruel Celebrant sees its own death alongside another creature',()=>{
  const a=drawSeat(watchFixture('Cruel Celebrant'),carrier('',7));
  const g=removalGame(a,opening(1,undefined,quick('Wrath of God',2)),2);
  assert.equal(g.stats[0].drained,2);
  assert.equal(g.frames.at(-1)!.table[0].life,42);
});
test('Crashing Drawbridge waits a turn before granting haste',()=>{
  const a=drawSeat(watchFixture('Crashing Drawbridge'),carrier('',4),{...carrier('',5),cost:2});
  const g=removalGame(a,blank,2);
  assert.equal(g.stats[0].damage,9);
  assert.equal(g.frames.find(f=>f.event.includes('grants haste with Crashing Drawbridge'))!.round,2);
});
test('Chasm Skulker uses its last counter count and its Squid has islandwalk',()=>{
  for(const typed of [1,2]) {
    const a=drawSeat(watchFixture('Chasm Skulker'),carrier('',5));
    const b=coloredOpening(1,{...plainsLand,typed},undefined,quick('Wrath of God',2),{...blocker,cost:3});
    const g=removalGame(a,b,4);
    assert.equal(g.stats[0].tokens,1);
    assert.equal(g.stats[0].damage,typed===2?9:8);
  }
});
test('Wonder needs both an Island and the graveyard to grant flying',()=>{
  for(const typed of [1,2]) {
    const a=coloredOpening(0,{...plainsLand,typed},undefined,watchFixture('Wonder'),carrier('',7),{...carrier('',3),cost:3});
    const g=removalGame(a,opening(1,undefined,quick('Wrath of God',2),{...blocker,cost:3}),4);
    assert.equal(g.stats[0].damage,typed===2?12:9);
  }
});
test('Eidolon of Blossoms sees itself and a later enchantment',()=>{
  const g=removalGame(drawSeat(watchFixture('Eidolon of Blossoms'),watchFixture('Teleportation Circle',2)),blank,2);
  assert.equal(drawEvents(g,'draws with Eidolon of Blossoms'),2);
  assert.equal(g.stats[0].draws,3);
});
test('Teleportation Circle resets The One Ring without casting it again',()=>{
  const a=drawSeat(watchFixture('Teleportation Circle'),{...oneRing,cost:1});
  const g=removalGame(a,blank,3);
  assert.equal(drawEvents(g,'returns The One Ring with Teleportation Circle'),3);
  assert.equal(drawEvents(g,'casts The One Ring'),1);
  assert.equal(g.frames.at(-1)!.table[0].life,40);
});
