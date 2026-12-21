import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Card, CardDB } from '../src/core/cards.ts';
import { generate, plans, prepare, type Seat } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';
import { trial, summary, schedule } from '../src/playtest/lab.ts';

// Small, deterministic catalogue. No network or downloaded card bulk required.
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
  const catalogue=sampleDB();
  const list={name:'Test elves',cards:[{board:'command' as const,oid:catalogue.byName('Lathril, Blade of the Elves')!.oid,qty:1},
    {board:'main' as const,oid:catalogue.byName('Forest')!.oid,qty:99}]};
  const before=structuredClone(list);
  const seat=prepare(catalogue,list).seat!;
  assert.equal(seat.gaps.length,0);
  const stranded=simulate([seat,seat],73);
  assert.equal(stranded.winner,null);
  assert.equal(stranded.stats[0].cast,0);
  assert.ok(stranded.stats[0].blocked>0);
  const mixed=prepare(catalogue,{...list,cards:[list.cards[0],{...list.cards[1],qty:49},{...list.cards[1],oid:catalogue.byName('Swamp')!.oid,qty:50}]}).seat!;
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
  assert.equal(make('Flying\nWhenever this creature attacks, draw a card.').proxy,true);
  assert.equal(make('First strike','{G/P}').proxy,true);
  assert.equal(make('{T}: Add {G}.').colors,16);
});

test('Singleton generation at every bracket uses exactly 100 cards with no substitutions',()=>{
  const fixture=[...cards];
  for(const [i,plan] of plans.slice(3).entries()) {
    const green=i===0,color=green?16:8;
    const add=(name:string,type:string,identity=color,mv=2,text='')=>{
      fixture.push({...cards[0],name,oid:name,type,identity,colors:identity,mv,mana:mv?(green?'{1}{G}':'{1}{R}'):'',text,produces:0});
    };
    add(plan.leader,green?'Legendary Creature — Elf Noble':'Legendary Creature — Goblin Warrior',green?20:8,4,green?'Menace':'');
    add(plan.land,'Basic Land — '+plan.land,color,0);
    for(let k=0;k<90;k++) add('Fixture '+i+'-'+k,'Creature — '+(green?'Elf':'Goblin'),color,2+k%5);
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
    const elves=seat(3,b,i), goblins=seat(4,b,i);
    if(i===0) {
      const game=simulate([elves,goblins],b);
      assert.ok(game.stats.some(s=>s.cast));
      activated ||= game.frames.some(f=>f.event.includes("activates Krenko"));
    }
  }
  assert.ok(activated);
});
