// The dungeons a player can venture into. In the Veils of Fear a player may lose 2 life instead of a card; here it's always the card.
import { effectsOf } from './reader.ts';

/** Rooms, what they do, and the rooms after them. */
const rooms=(...l:[string,string,number[]][])=>l.map(([name,says,to])=>({name,does:effectsOf(says)!,to}));
let built:Record<string,ReturnType<typeof rooms>>|undefined;
export const dungeons=()=>built??={
  'Lost Mine of Phandelver':rooms(['Cave Entrance','Scry 1.',[1,2]],['Goblin Lair','Create a 1/1 red Goblin creature token.',[3,4]],['Mine Tunnels','Create a Treasure token.',[4,5]],['Storeroom','Put a +1/+1 counter on target creature.',[6]],['Dark Pool','Each opponent loses 1 life and you gain 1 life.',[6]],['Fungi Cavern','Until your next turn, target creature gets -4/-0.',[6]],['Temple of Dumathoin','Draw a card.',[]]),
  'Tomb of Annihilation':rooms(['Trapped Entry','Each player loses 1 life.',[1,2]],['Veils of Fear','Each player discards a card.',[3]],['Oubliette','Discard a card.',[4]],['Sandfall Cell','Each player loses 2 life.',[4]],['Cradle of the Death God','Create a 4/4 black Horror creature token with deathtouch.',[]]),
  'Dungeon of the Mad Mage':rooms(['Yawning Portal','You gain 1 life.',[1]],['Dungeon Level','Scry 1.',[2,3]],['Goblin Bazaar','Create a Treasure token.',[4]],['Twisted Caverns','Scry 1.',[4]],['Lost Level','Scry 2.',[5,6]],['Runestone Caverns','Exile the top two cards of your library. You may play them this turn.',[7]],['Muiral\'s Graveyard','Create two 1/1 black Skeleton creature tokens.',[7]],['Deep Mines','Scry 3.',[8]],['Mad Wizard\'s Lair','Draw three cards.',[]]),
  Undercity:rooms(['Secret Entrance','Search your library for a basic land card, reveal it, put it into your hand, then shuffle.',[1,2]],['Forge','Put two +1/+1 counters on target creature.',[3,4]],['Lost Well','Scry 2.',[4,5]],['Trap!','Target opponent loses 5 life.',[6]],['Arena','Goad target creature an opponent controls.',[6,7]],['Stash','Create a Treasure token.',[7]],['Archives','Draw a card.',[8]],['Catacombs','Create a 4/1 black Skeleton creature token with menace.',[8]],['Throne of the Dead Three','Reveal the top ten cards of your library. Put a creature card from among them onto the battlefield. Then shuffle the rest into your library.',[]]),
};
