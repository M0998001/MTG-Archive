import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importAny } from '../src/core/importers.ts';
import { sampleDB } from './sample.ts';

const db = sampleDB();
/** Each card as "qty name set number finish board". */
const read = (text: string) => { const r = importAny(db, text); return { ...r, cards: r.rows.map((x) => [x.qty, x.print?.card.name.split(' // ')[0] ?? `?? ${x.raw}`, x.match === 'exact' && x.print ? `${x.print.set.code} ${x.print.number}` : '', x.finish === 'nonfoil' ? '' : x.finish, x.board ?? ''].filter((v) => v !== '').join(' ')) }; };
const bolt = 'Lightning Bolt m10 146';

test('Moxfield: tags may have spaces, and finishes come before them', () => {
  const r = read('1 Lathril, Blade of the Elves (FDN) 242 *F*\n\n4 Lightning Bolt (M10) 146 *F* #Removal #Card Draw #!Burn Spells\n1 Sol Ring (CMR) 472 #Ramp\n\nSIDEBOARD:\n1 Lightning Bolt (M10) 146');
  assert.deepEqual(r.cards, ['1 Lathril, Blade of the Elves fdn 242 foil main', `4 ${bolt} foil main`, '1 Sol Ring cmr 472 main', `1 ${bolt} side`]);
});
test('Archidekt: categories say which board, and color labels are ignored', () => {
  const r = read('1x Lathril, Blade of the Elves (fdn) 242 [Commander{top}]\n1x Sol Ring (cmr) 472 [Ramp] ^Have,#37d67a^\n1x Lightning Bolt (m10) 146 *F* [Maybeboard{noDeck}{noPrice},Removal] ^Want To Get,#f47373^\n1x Lightning Bolt (m10) 146 [Sideboard]');
  assert.deepEqual(r.cards, ['1 Lathril, Blade of the Elves fdn 242 command', '1 Sol Ring cmr 472 main', `1 ${bolt} foil maybe`, `1 ${bolt} side`]);
});
test('TappedOut: its own marks for the commander and foils', () => {
  const r = read('1x Lathril, Blade of the Elves (FDN) *CMDR*\n1x Sol Ring (CMR:472)\n4x Lightning Bolt (M10) *F* *NM*\n1x Lightning Bolt *f-etch*');
  assert.deepEqual(r.cards.slice(0, 3), ['1 Lathril, Blade of the Elves fdn 242 command', '1 Sol Ring cmr 472 main', `4 ${bolt} foil main`]);
  assert.equal(r.rows[3].print?.card.name, 'Lightning Bolt');
});
test('Deckstats: the printing first, and the commander in a comment', () => {
  const r = read('//Commander\n1 [FDN#242] Lathril, Blade of the Elves # !Commander\n\n//Main\n1 [CMR#472] Sol Ring\n4 [M10] Lightning Bolt # burn\n\n//Sideboard\nSB: 2 [M10#146] Lightning Bolt\n\n//Maybeboard\n1 Forest');
  assert.deepEqual(r.cards.slice(0, 4), ['1 Lathril, Blade of the Elves fdn 242 command', '1 Sol Ring cmr 472 main', `4 ${bolt} main`, `2 ${bolt} side`]); assert.equal(r.rows[4].board, 'maybe');
});
test('MTGGoldfish and MythicHub: the set in square brackets at the end', () => {
  assert.deepEqual(read('4 Lightning Bolt <146> [M10] (F)\n1 Sol Ring <borderless> [CMR]\n\n1 Lightning Bolt [M10]').cards, [`4 ${bolt} foil main`, '1 Sol Ring cmr 472 main', `1 ${bolt} main`]);
  assert.deepEqual(read('== COMMANDER ==\n1 Lathril, Blade of the Elves [FDN] #242 foil\n== MAINBOARD ==\n4 Lightning Bolt [M10] #146\n== SIDEBOARD ==\n1 Sol Ring [CMR] #472').cards, ['1 Lathril, Blade of the Elves fdn 242 foil command', `4 ${bolt} main`, '1 Sol Ring cmr 472 side']);
});
test('XMage, Magic Online and Cockatrice deck files', () => {
  const x = read('NAME:Elves\n1 [CMR:472] Sol Ring\nSB: 2 [M10:146] Lightning Bolt\nLAYOUT MAIN:(1,2)(NONE,false,50)|([CMR:472])');
  assert.deepEqual([x.deckName, x.cards], ['Elves', ['1 Sol Ring cmr 472 main', `2 ${bolt} side`]]);
  const dek = read('<?xml version="1.0" encoding="utf-8"?>\n<Deck xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n  <NetDeckID>0</NetDeckID>\n  <Cards CatID="1" Quantity="4" Sideboard="false" Name="Lightning Bolt" Annotation="0" />\n  <Cards CatID="2" Quantity="1" Sideboard="true" Name="Lathril, Blade of the Elves" Annotation="0" />\n</Deck>');
  assert.deepEqual([dek.format, dek.rows.map((r) => [r.qty, r.print?.card.name, r.board])], ['deck file', [[4, 'Lightning Bolt', 'main'], [1, 'Lathril, Blade of the Elves', 'side']]]);
  const cod = read('<?xml version="1.0"?>\n<cockatrice_deck version="1">\n <deckname>Fire &amp; Ice</deckname>\n <zone name="main">\n  <card number="4" name="Lightning Bolt" setShortName="M10" collectorNumber="146"/>\n </zone>\n <zone name="side"><card number="1" name="Sol Ring"/></zone>\n <zone name="tokens"><card number="1" name="Elf Warrior"/></zone>\n</cockatrice_deck>');
  assert.deepEqual([cod.deckName, cod.cards[0], cod.rows.length, cod.rows[1].board], ['Fire & Ice', `4 ${bolt} main`, 2, 'side']);
});
test('headings of any style, tokens, and split names with one slash', () => {
  const r = read('--- Commander ---\n1 Lathril, Blade of the Elves\nMana Rocks (1)\n1 Sol Ring\n~~Lands~~\n30 Forest\nRemoval:\n1 Sample Rebirth/Sample Mire\n1 A-Lightning Bolt\nTOKENS:\n3 Elf Warrior\nSideboard (1)\n1 Sample Beast / Sample Roar');
  assert.deepEqual(r.rows.map((x) => [x.print?.card.name.split(' // ')[0], x.board]), [['Lathril, Blade of the Elves', 'command'], ['Sol Ring', 'main'], ['Forest', 'main'], ['Sample Rebirth', 'main'], ['Lightning Bolt', 'main'], ['Sample Beast', 'side']]);
  assert.deepEqual(r.aside.map((x) => x.raw), ['Mana Rocks (1)', 'Removal:', 'TOKENS:', '3 Elf Warrior']);
});
test('a spreadsheet of a deck keeps its boards', () => {
  assert.deepEqual(read('Board,Qty,Name,Printing,Foil,Commander\nmain,1,"Lathril, Blade of the Elves",FDN,,True\nmain,4,Lightning Bolt,M10,,\nside,1,Sol Ring,CMR,,\nmaybe,1,Forest,,,').rows.map((r) => r.board), ['command', 'main', 'side', 'maybe']);
  assert.deepEqual(read('Quantity,Name,Categories\n1,"Lathril, Blade of the Elves",Commander\n1,Sol Ring,"Ramp,Maybeboard"\n4,Forest,Land').rows.map((r) => r.board), ['command', 'maybe', 'main']);
});
test('a commander nobody named is found by its place, and only then', () => {
  const rest = '1 Sol Ring\n98 Forest', lead = (t: string) => [read(t).lead, read(t).rows.filter((r) => r.board === 'command').length];
  assert.deepEqual(lead(`1 Lathril, Blade of the Elves\n${rest}`), ['Lathril, Blade of the Elves', 1]);
  assert.deepEqual(lead(`${rest}\n\n1 Lathril, Blade of the Elves`), ['Lathril, Blade of the Elves', 1]);
  // Alphabetical, off-color, or not 100 cards: nothing is guessed.
  assert.deepEqual(lead('98 Forest\n1 Lathril, Blade of the Elves\n1 Sol Ring'), [undefined, 0]);
  assert.deepEqual(lead('1 Lathril, Blade of the Elves\n1 Lightning Bolt\n98 Forest'), [undefined, 0]);
  assert.deepEqual(lead('1 Lathril, Blade of the Elves\n1 Sol Ring\n58 Forest'), [undefined, 0]);
});
