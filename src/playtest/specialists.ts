import type { Card } from '../core/cards.ts';

export const saga="Urza's Saga", horror='Hullbreaker Horror', breach='Underworld Breach',
  malfunction='Untimely Malfunction', voidwalker='Dauthi Voidwalker';
export const sagaText=`I — This Saga gains "{T}: Add {C}."
II — This Saga gains "{2}, {T}: Create a 0/0 colorless Construct artifact creature token with 'This token gets +1/+1 for each artifact you control.'"
III — Search your library for an artifact card with mana cost {0} or {1}, put it onto the battlefield, then shuffle.`;
export const horrorText=`Flash
This spell can't be countered.
Whenever you cast a spell, choose up to one —
• Return target spell you don't control to its owner's hand.
• Return target nonland permanent to its owner's hand.`;
export const breachText=`Each nonland card in your graveyard has escape. The escape cost is equal to the card's mana cost plus exile three other cards from your graveyard.
At the beginning of the end step, sacrifice this enchantment.`;
export const malfunctionText=`Choose one —
• Destroy target artifact.
• Change the target of target spell or ability with a single target.
• One or two target creatures can't block this turn.`;
export const voidText=`Shadow
If a card would be put into an opponent's graveyard from anywhere, instead exile it with a void counter on it.
{T}, Sacrifice this creature: Choose an exiled card an opponent owns with a void counter on it. You may play it this turn without paying its mana cost.`;

export function specialist(c:Card,raw:string) {
  const same=(text:string)=>raw.replace(/\s+/g,' ')===text.replace(/\s+/g,' ');
  if(c.name===saga && c.layout==='saga' && c.type==="Enchantment Land — Urza's Saga" && same(sagaText)) return 'land';
  if(c.layout!=='normal') return;
  if(c.name===malfunction && c.type==='Instant' && c.mana==='{1}{R}' && same(malfunctionText)) return 'shatter';
  if(c.name===breach && c.type==='Enchantment' && c.mana==='{1}{R}' && same(breachText)) return 'enchantment';
  if(c.name===horror && c.type==='Creature — Kraken Horror' && c.mana==='{5}{U}{U}' && c.power==='7' && c.toughness==='8' && same(horrorText)) return 'body';
  if(c.name===voidwalker && c.type==='Creature — Dauthi Rogue' && c.mana==='{B}{B}' && c.power==='3' && c.toughness==='2' && same(voidText)) return 'body';
}
