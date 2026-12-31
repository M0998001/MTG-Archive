# Commander Playtest preview

Open Playtest in the bottom tabs or desktop rail. Pick a saved Commander list or a sample for A. Choose a saved deck or generated strategy and bracket for each remaining seat. Use the disclosure below a deck to check its exact contents before simulating. No login is needed. Playtest reads lists and deck versions without writing to the collection.

## What to try

- Choose one table to watch an automated game. It opens as a full-screen table that plays itself with the real cards, described below. Leave the table for the report, an elimination or the event log. Pausing changes only what you see.
- Select 10, 50 or 100 games for a fixed table with rotating starts. Compare the current list with a saved version or another list using the same opponent decks and shuffle seeds. Only pairs with two completed outcomes count. A zero observed difference does not prove equivalence.
- Select Gauntlet for ten head-to-head games against each opponent or Tournament for ten per pairing. Each player starts five games per matchup. Replay seat labels refer to that duel.
- Returning to setup retains the lineup while the screen is mounted. Leaving Playtest discards the session. Pause and resume a batch before navigating away.

- Try Zombie revival against Empty libraries. Open Graveyard and Exile in the replay and step through turns to see how milling can help a Zombie deck.

## Watching a game

`src/playtest/film.ts` records a game as it's simulated: each beat (a turn, draw, land, spell, attack, block, damage or other event) says what happened and holds every card's place at that moment. Recording never changes a game. `src/screens/Watch.tsx` plays the beats back. It is a recording of a finished simulation, so nothing can be changed while it plays.

- A spell shows large in the middle, then moves to the battlefield or graveyard. Draws, deaths and returns move too. Tapped cards tilt and dim. Attackers and blockers step forward, with arrows to what they attack, block or target, and attackers strike when damage is dealt. Lands and other mana sources tap and glow before the spell they pay for appears. Damage shows as a number on the creature or player, and what dies flares before it goes to the graveyard. The mana isn't matched to a color on screen.
- Seat A sits at the bottom with its hand open. Opponents' hands are face down until the eye button is pressed. With three or four players every side is on screen at once, and turns go clockwise from the bottom left. The grid button switches to a close-up of two sides, where the upper seat follows the action, both seats change when two opponents fight, and tapping a player's life at the top holds the view on them. When a player loses, everything they own leaves the game in every zone, cards of other players' that they controlled are exiled, and cards their permanents were holding in exile come back.
- Pictures are the printings chosen in the deck, and matching tokens where one exists. Without a connection, cards that were never downloaded are drawn with their name and text.
- Identical lands, and identical tokens, share one pile with a count. Rows overlap when they're crowded. Tap any card to pause and read it, or a graveyard to look through it.
- The controls play, pause, step, jump a turn, play at ½×, 1× or 2× and scrub. The speed is remembered on the device. On a large screen, what has happened so far stands beside the table, and pointing at a card shows it at reading size. A device set to reduce motion opens paused and doesn't animate.
- Sound is off until the speaker button is pressed, and that choice is remembered on the device. `src/ui/sounds.ts` makes the sounds itself, so nothing is downloaded.
- Missed land drops are in the event log but not in the film.
- A film stops at 6,000 beats. The report still covers the whole game.

## Mana for certain spells, new hands and costs

- “Spend this mana only to cast creature spells” and similar lines are followed for spells: Ancient Ziggurat, Eldrazi Temple, Mishra's Workshop, Somberwald Sage. Where the text also allows abilities, the pilot doesn't use it for them. Mana “in any combination of colors” is taken as one color.
- Timetwister and Echo of Eons shuffle hands and graveyards away before drawing seven. Winds of Change and Tolarian Winds draw as many as went. A pilot counts at most two lands in hand as worth keeping.
- Costs can ask for a creature card to be discarded (Survival of the Fittest), a kind of creature to be tapped (Cryptbreaker, Azami) or a card to be milled.
- Where a card says to choose a creature type once, the pilot picks the type that gives it the most.

## Commanders and the graveyard

- Muldrotha casts one permanent card of each type a turn from the graveyard and can play lands from there. With more than one land play in a turn, more than one can come from the graveyard. Six discards a basic land first for retrace. Emry's choice is one the lands could pay for, for that turn only.
- Meren and other cards that give experience counters keep a count for the player. Tergrid takes what opponents sacrifice or discard after it reaches the graveyard. Feldon's copy lasts until the end step.
- K'rrik pays life for black mana in spells only when lands can't, and never below 15 life. Abilities are always paid with mana.
- Giada, Renata and similar add their counters as a creature enters. Mikaeus gives undying to creatures that are on the battlefield with him, and destroys Humans that deal combat damage to his controller. Damage from abilities doesn't count.
- “If this is the second time this ability has resolved this turn” is counted for each permanent.
- Decayed Zombies can't block, and one that attacks is sacrificed at the end step, not at the end of combat.
- The Ring goes to the strongest creature that can attack, and stays with it until it leaves. It isn't treated as legendary. Loot, blockers and life follow at the second, third and fourth temptation. The blocker is sacrificed when combat ends.
- Urza taps artifacts such as Constructs, Clues and Food for blue. Mana rocks keep making their own mana. Etali, Primal Conqueror's pilot casts every card it can.
- The Gitrog Monster keeps going while its pilot has lands to sacrifice. Every way a land can reach a graveyard counts.
- Moraug's extra combats come after the normal one, with creatures untapped. Talion always chooses 2. Uro is always sacrificed, because pilots don't use escape. Phelia only exiles opponents' permanents. Glissa takes +1/+1 or loyalty counters and nothing else.
- **Copy simplified cards from all my decks** puts every saved Commander deck's simplifications on the clipboard.

## Lands that fight, curses, crimes and dungeons

- Creature lands, keyrunes and monuments wake up just before combat, when there's mana to spare and the attack looks worth making. They go back to being lands or artifacts at the end of the turn, and the card itself goes to the graveyard if they die. Nothing wakes up to block. Earthbend prefers a basic land and adds to the same one until it has six counters.
- Auras and Equipment give anything their text can spell out: sizes that change, ward, protection, whole abilities in quotation marks. An Aura that only harms goes on an opponent's best creature and stays its caster's card. Taking control of a creature ends when the Aura goes. Auras that could go on any permanent always go on a creature. A Curse goes on the opponent who looks strongest.
- A modal counterspell is kept for a spell until there's mana for both, then used for its other modes. Creatures with flash that counter a spell wait the same way. Abilities on the battlefield can counter a spell too, though one that costs the permanent itself is saved for spells that cost three or more. Abilities can never be countered, so a card that offers both only counters spells.
- Instants and abilities that need an attacking or blocking creature are used after attackers or blockers are declared. Regeneration and damage prevention are used when something would die, and free prevention abilities also take the edge off combat damage. Circles of Protection work on combat damage only.
- “Discard this card:” abilities such as bloodrush, channel and landcycling-like searches are used from the hand when the card isn't worth waiting for.
- Creatures borrowed until end of turn come back in the end step. “Until your next turn” on a keyword lasts until the end of the turn here.
- Targeting an opponent, their things or their graveyard is a crime. Descend, revolt, void, hellbent, coven and the other conditions of that sort are checked as they're needed.
- Pilots venture through the three dungeons and the Undercity, choosing rooms one at a time. In the Veils of Fear everybody discards instead of choosing.
- Blood, Map, Junk, Lander, Mutagen, Powerstone and Incubator tokens work as printed.
- Cards exiled from an opponent's library can be played for the time the card says, with mana of any color.

## Extra costs, cards that switch on, copies and answers

- Kicker, multikicker, buyback, entwine, escalate, replicate, offspring, squad, bargain, casualty, spree and tiered costs are paid when what they add is worth it and there's mana left. A sentence that ends in “instead” replaces the one before it.
- Unearth, embalm, eternalize, encore and scavenge are used from the graveyard. Flashback with a cost other than mana isn't.
- Mana abilities can cost life, counters, energy, cards from the library, another creature's tap or a sacrifice. Only tokens nobody would miss are given up for mana. Mana abilities are never used just to change a color.
- Levelers, cases, Spacecraft, Planets, Infinity Stones and “max speed” cards gain their later lines when they've earned them. Stations are charged by creatures that can't attack, or after combat, and one creature stays back to block.
- A Room is always cast from its cheaper half, and the other door is opened later. A Room put onto the battlefield without being cast comes in with that same half open.
- Pilots answer removal with hexproof, indestructible, blinking, phasing, “return it if it dies” and counterspells that ask what's being targeted. Those cards wait for that. A shield counter stops one destruction.
- Copies of a spell are made only of the pilot's own spells. Creatures that copy a spell as they enter are cast like any other creature.
- “Which colors were spent” is worked out from the lands and artifacts that paid, in the way that's best for the caster.
- Searching can depend on what was sacrificed, take cards with different names or up to a total mana value, split them between places, let an opponent choose some, or go through an opponent's library. The opponent always sends the best cards to the graveyard.
- When a card lets an opponent pay, discard or sacrifice to avoid something, they never do. They take the damage, or let the cards be drawn.
- “If it's a Human” looks at whatever the sentence before it chose or moved.
- Blood Moon and Magus of the Moon change what mana nonbasic lands make. Their other abilities still work. While somebody can't lose, damage still counts, and they lose as soon as nothing keeps them from it.
- Artifacts and enchantments can be copied as tokens, but never a legendary one or a land.
- Eminence works from the command zone. Cards that can be cast from the graveyard are cast like any other when there's mana.
- “Third from the top” for the God-Eternals is optional, and never chosen.
- Suspended cards wait in exile with a counter coming off each upkeep. Only cards without a mana cost, and spells that exile themselves with time counters, are played this way. Any other card with suspend is simply cast.
- Manifested cards are 2/2s until the pilot can pay to turn them up.
- Prototype and web-slinging are never used, and nothing is tapped to help with waterbending. The pilots pay the full cost.
- A Siege's side is chosen by what it would do at that moment. A copy that says “except its name is …” keeps the name of what it copied.
- Lands that copy lands only copy one that makes more mana, or more colors, and never a legendary one.
- Whenever a card reveals or looks for “any number”, it's all of them.
- Damage divided between targets goes to whatever it can kill, the best creature first, and then to the weakest opponent.
- “Doesn't deal combat damage this turn, instead …” is only chosen when it's worth more than the damage.
- “Until your next turn” haste on creatures that weren't cast from the hand lasts until the end of the turn.
- Boast is used after attacking, once a turn.
- Myriad copies attack the other opponents and leave after combat. Firebending mana is never spent.
- Cards that could be cast face down are always cast face up, bands are never formed, and one creature never blocks two attackers. Abilities that only change a color, a creature type or a land type are never used.
- When a cost says to discard at random, the pilot chooses.
- “Defending player controls an Island” has to be true of every opponent.
- A spell with one additional cost or another is cast for whichever one costs the pilot least. A spell whose text says it costs less for something is only offered at that price while it's true.
- Roles are Auras that only one of can stay on a creature for each player. The pilot puts good ones on its own creatures and Cursed ones on other people's.
- With Rest in Peace or Leyline of the Void out, creatures that would die are exiled, so nothing that watches for a death sees one.
- Creatures like Brawn work from the graveyard while what they ask for is in play.
- Disturb puts the other side straight onto the battlefield from the graveyard. It isn't counted as a spell being cast.
- Snow costs need that many untapped snow lands. Which lands then pay for it isn't checked.
- “Your opponents can't cast spells this turn” also stops creatures with flash when a card only names noncreature spells.
- Nobody accepts a tempting offer. Background abilities work while their controller has a commander in play.
- A creature that comes back as a Zombie or Vampire “in addition to its other types” keeps only its own types.
- A spell that counters a spell or an ability only ever counters spells.
- An Aura on a land adds its mana to that land. If it gives the land an ability to tap for, using it costs one mana, once a turn, instead of tapping that land. Shroud, hexproof and a new color or type on a land are left out.
- A creature that an Aura turns into a land or an artifact stays where it is. It can't attack, block or be destroyed, and whoever controls it can still use the ability it was given.
- Abilities given for a turn, or by a permanent to a whole group, work like abilities of the creature itself. If an Equipment gives an ability that names the Equipment, the card isn't played.
- Mounts are saddled by creatures that couldn't attack anyway, when there are any. Soulbond pairs with the best creature that's free. An opponent pays tribute when that hurts them less.
- Haunting goes to an opponent's frailest creature. An airbent card can be cast for two mana, but still needs its colors. A card is crafted with something from the graveyard before anything on the table.
- “When you control no Islands”, and other lines like it, are checked at every upkeep and end step, not at every moment.
- Hexproof from every color, or from one-color or many-color spells, counts as hexproof. Hexproof from one color stops spells of that color. Hexproof from abilities is left out.
- Mutate is never paid for, so nothing that happens on mutating does. “Only if” permission to cast something at instant speed is never used.
- Ward that asks for a creature takes whatever that player misses least, and ward that asks for blight costs life. A Gold token is a Treasure.
- X in “unless its controller pays {X}” is all the mana the pilot has left.
- “To you this turn” prevention stops all combat damage, creatures included.
- Permanents that add “one of each of those kinds of counters” only add +1/+1 counters. Reconnaissance gives vigilance, and Beseech the Mirror is never bargained.
- When two creatures or life totals are exchanged, it's always the pilot's worst for an opponent's best.
- “Deal damage to your opponents” on a group of creatures is only noticed when it's combat damage.
- A card put second or third from the top of a library goes on top of it.
- “Attach target Equipment” moves an Equipment nobody is wearing, or one from a creature that can't attack, to the best creature. It never moves an Aura.
- Permission to cast something as though it had flash isn't used.
- Showing a card to “behold” or “reveal” something from the hand is always done when there's one to show, since it costs nothing.
- Teamwork taps the creatures that couldn't have attacked first, and only when what it adds is worth it.
- “Sacrifice any number of” gives up tokens and small things first, and stops when the next one is worth more than what it buys.
- Control “for as long as you control” something ends when that thing leaves, and the creature goes home.
- “With a counter on it” means a +1/+1 or -1/-1 counter. “Destroyed this way” counts indestructible creatures too.
- An ability that costs less to use for each of something is offered at that price.
- Creatures with reconfigure attach themselves to a better attacker before combat and become creatures again when nobody carries them. Equip costs paid with life, cards or sacrifices are used to move Equipment once a turn at most.
- When only so many permanents may untap, the pilot wakes its strongest creatures first. Limits on attacking are charged for each attacker, like Propaganda.
- A creature put to sleep, taken or protected "for as long as you control" something is let go the moment that thing leaves.
- Cards that count what was destroyed, exiled, discarded or milled "this way" look at exactly those cards.
- "Choose any player" and "target player" usually mean the pilot itself for something good and an opponent for something bad. Gifts to an opponent are only made with what the pilot would miss least, and often not at all.
- Land creature tokens tap for mana but don't count as lands. A card copied from "an artifact, creature or land" is always a creature.
- The restriction to one color of mana for X is not enforced. Abilities that only turn one kind of mana into another are never used, because the pilot plans around its own colors instead.
- Milling a card "you may play this turn" exiles it instead.
- Choosing a color for a permanent picks whichever color its player has the most cards of.
- Cards that give other cards in hand or in the graveyard a new way to be cast, such as miracle or escape, are still marked as unsupported when that is what they are for.

## Named counters, sacrifice and free spells

- Quest, charge, oil and other counters with a name of their own are kept for each permanent, start over when it comes back, and can be counted, spent or waited for: Beastmaster Ascension, Door of Destinies, Wishclaw Talisman.
- “When this leaves the battlefield” works for every kind of permanent. Nothing cares about phasing.
- Omniscience makes spells in hand free, except those with X. Necropotence stops at 8 life or seven cards. Ad Nauseam stops at 12 life. Opponents always turn down tempting offers.
- Fog abilities on the battlefield, such as Spore Frog's, are held until an attack would be deadly or take most of a player's life.
- Terror of the Peaks also taxes abilities that target it, not only spells. A tuck to the bottom “in a random order” isn't shuffled.
- Alternative costs that say “you may … rather than pay” are never used, with a few exceptions handled by name.

## Graveyard rules

Each player has a separate graveyard and exile zone. Pilots choose to return commanders to the command zone. Gisa and Geralf mill four on entry and allow one Zombie cast from the graveyard each turn. Gravecrawler can use its own permission. Victimize needs two targets and a sacrifice. Pilots use their own graveyard for Reanimate and prioritize creatures for Entomb. Tutors choose from eligible cards when the search resolves, shuffle and move the selection to the specified destination. These decisions are automated and can miss stronger plays.

## Tutors, extra costs and recovery lands

Diabolic Intent sacrifices a creature before opponents can counter it. Harrow and Crop Rotation likewise sacrifice a land when cast. A countered search leaves the sacrifice paid. Harrow finds up to two basics, while Crop Rotation can put any land onto the battlefield and uses its normal entry rules. Expedition Map puts a land in hand. Land Tax looks for an opponent with more lands during upkeep and can put up to three basics in hand.

Fabricate searches only for artifacts. Gamble adds the chosen card to the hand before picking a random discard, so the pilot can lose the card it just found. The game seed controls that choice. Pilots rank search candidates by card properties and current mana needs. The hidden order does not affect their ranking.

Buried Ruin sacrifices itself to return an artifact to hand. Academy Ruins and Hall of Heliod’s Generosity put an artifact or enchantment respectively on top of the library. Mystic Sanctuary needs three other Islands to enter untapped, and only an untapped entry can return an instant or sorcery to the top. Moving a card out of a graveyard can trigger Tormod. Anger grants haste from the graveyard while its controller has a Mountain.

## Sacrifice and drain

Try Ayara against Zombie revival. Check the game report for deaths, sacrifices and total life drained across opponents. Sacrificed creatures count as deaths. Tokens can die and trigger abilities without leaving a card in the graveyard. Exile and returning a creature to hand do not count as deaths.

Combat damage and board wipes capture observers before simultaneous deaths. Blood Artist and Falkenrath Noble target the lowest-life opponent, while Zulaport Cutthroat drains every rival for friendly deaths. The pilot saves key creatures, pays Village Rites and Corrupted Conviction before counters, and uses Ayara and Carrion Feeder selectively before combat. Trigger order is fixed. Outside the Gravecrawler line, pilots do not explore sacrifice loops or respond to removal with activations.

Phyrexian Tower and Warren Soultrader look for an expendable creature when the extra mana can fund a spell. Tower taps for either one colorless mana or two black mana with a sacrifice. Soultrader pays one life and sacrifices another creature to make a Treasure. High Market trades a spare creature for life. Goblin Bombardment favors lethal damage and vulnerable opposing creatures. Accursed Marauder makes each player sacrifice a nontoken creature simultaneously, even if the Marauder must sacrifice itself. The pilot makes these choices at selected points and can miss better targets or sacrifice sequences.

## Tokens and creature triggers

Parallel Lives, Anointed Procession and Doubling Season each double the tokens their controller creates. Two of them turn Raise the Alarm into eight Soldiers. The replay counts each creature and Treasure created. Mirkwood Bats causes life loss for creation and sacrifice, including spending a Treasure. A destroyed creature token counts for Bastion of Remembrance but does not cause a sacrifice trigger.

The pilot adds Hardened Scales and Conclave Mentor bonuses before applying Branching Evolution and Doubling Season. Doubling Season also changes starting loyalty, burden counters and age counters. The pilot pays the printed loyalty activation cost.

Scute Swarm counts lands as each entry resolves. Copies wait for the next land. The pilot lets the fetch land trigger resolve before searching. Field of the Dead counts distinct land names, including its own. Avenger of Zendikar makes one Plant per land before multipliers and grows Plants on later land entries. The 250-creature safety limit still ends a game as incomplete if more creatures would enter.

Authority of the Consuls taps opposing creatures on entry. Lotho checks every player’s second spell each turn. Craterhoof Behemoth counts creatures when its trigger resolves, while Overwhelming Stampede uses the greatest power. Shamanic Revelation checks for power four or greater after the draw. Replays group repeated triggers and use a fixed resolution order, so simultaneous effects can differ from a tabletop game.

## Equipment

Try Armored knight against Goblin uprising. Expand Equipment on a replay seat to see attached and loose pieces. The report counts each attachment and all player combat damage dealt by equipped creatures, including their base power. It does not estimate the damage added by Equipment alone.

Pilots use the main phase to equip loose pieces and prefer commanders. Balan can move all Equipment at once without targeting, including through shroud. Balan gains double strike with two or more pieces attached. Other pilots generally leave Equipment on its current wearer until it leaves play. Skullclamp can be reused with fresh mana. Shatter and Smelt can target destructible artifacts, including attached Equipment. The pilot does not search every equip sequence or move Equipment during combat.

## Auras and enchantments

Try Aura mastery against Armored knight. Expand Auras during a replay to see each enchanted creature. The report counts both cast and directly attached Auras, plus saves from umbra armor. Light-Paws searches only after a cast Aura enters. The pilot checks mana value and names already controlled, then favors protection and umbra armor. Placement from the library does not cast another spell. Danitha reduces the cost to cast a spell without changing its mana value.

Auras normally go to the graveyard when their wearer leaves play. Rancor returns to hand. Umbra armor can replace destruction, including lethal damage, but cannot prevent sacrifice, exile or zero toughness. Disenchant can remove an Aura, an enchantment or an artifact. Pilots play their Auras during the main phase, even if a card offers another timing option. They use a fixed trigger order and cannot anticipate every response.

## Choosing modes

Step through the log to see the choices for Farewell and Austere Command before the counterspell window. The pilot scores each legal combination against visible permanents and graveyard sizes, subtracting its own losses and counting a permanent only once. It skips a sweep with no positive score. This estimate can miss the future value of graveyard cards, attachments and death triggers. The selected modes resolve in printed order. Damn compares a single creature for two black mana with overload for two generic and two white mana.

Abrade keeps its damage or artifact mode through redirection. Putrefy can destroy either an artifact or a creature. Reclamation Sage makes its choice on entry. Dispatch counts artifacts again after payment and responses. The pilot uses its tap effect to clear a blocker and reserves the combat response for metalcraft. Red Elemental Blast checks for a blue target. Pyroblast can be redirected to a nonblue target and resolve without effect.

Return of the Wildspeaker favors the temporary boost with at least two ready non-Human attackers. Otherwise it looks at the greatest non-Human power for the draw mode. Inspiring Call can protect creatures with positive +1/+1 counters in response to destruction or lethal damage. Pilots also consider casting it proactively with two or more qualifying creatures.

## Instant responses

Open Review responses in the game report to jump to an instant or counterspell. Step forward to see what resolved. The response count includes countered spells. The protection count records resolved protection spells. An attacker only counts as stopped if it actually leaves combat through removal.

Pilots plan combat in `src/playtest/tactics.ts`. An attack is tried out against the blocks the defender would make, and scored by the damage that gets through, the creatures each side loses, and what everyone could hit back with. Creatures are added and held back one at a time until nothing improves. Blocks take good trades first, then two creatures against one big attacker, and creatures are thrown away only when the damage would be fatal. Hands are kept with two to five lands (counting lands on the back of spells), and two landers only with two cheap cards they can pay for. Burn isn't aimed at a player until they're low. With two or more opponents, pilots count what all of them could hit back with, are more careful still when they're ahead, and don't chase a few points of damage. Creatures the first player could stop go for somebody else if that's worth it. When somebody could soon win the race, the mana for a card such as Teferi's Protection, a fog or an overloaded Cyclonic Rift is set aside first, and a board wipe is cast even if it's a poor trade. Measured over about 12,000 games on 24 decks, this wins about 1 more game in 100 at a table of four and 2 more at a table of three. Ganging up on whoever is ahead, holding counterspells longer, spending more on the commander and playing card draw sooner were all tried, and none of them won more. `plain: true` on a seat brings back the older pilots, which is how the new ones were measured: they win about 53 of 100 duels against them with the same decks, and about 29 of 100 four-player games where 25 would be even.

Pilots can reserve untapped mana for a response instead of playing a low-priority spell. They consider protection against targeted removal and board wipes, one targeted removal attempt after attackers are declared, then damage prevention and protective combat tricks after blocks. Temporary effects expire each turn. Permanent +1/+1 counters remain. The pilot only sees its own hand and public information.

Watch the hand, life total and exile zone when a pilot casts Force of Will, Force of Negation or Mental Misstep. Pilots prefer available mana. Otherwise they can exile another blue card for a Force, pay the required life for Force of Will or Mental Misstep, and only use Force of Negation's alternate cost on another player's turn. The first eligible blue card is chosen in hand order. A spell countered by Force of Negation goes to exile.

Dovin's Veto and Supreme Verdict skip opposing counterspells. A pilot with a commander in play can still use Flawless Maneuver for free to protect creatures from destruction. It cannot save them from exile or Aetherize. Aetherize returns attackers after attack triggers and before blocks.

Target selection checks permanent types for Terminate, Go for the Throat, Withering Torment, Bedevil and Nature's Claim. Despark checks mana value. Anguished Unmaking and Stroke of Midnight exclude lands. If the target becomes illegal, the pilot skips the entire effect, including life changes or the Human token. If a legal target becomes indestructible, effects such as Infernal Grasp's life loss still apply.

These are selected decision points. Targeted exchanges are limited to the affected pair. Combat estimates can miss first strike and damage assignment details. Protection spells are used defensively on creatures, including those that could also target other permanents. Pilots may spend reserved mana on higher priorities. They do not model every priority pass, alternate target or response chain.

## Alternate wins and repeatable combos

Try Life and victory for Linden, Felidar Sovereign, Test of Endurance and Approach of the Second Sun. Life checks occur at the start of upkeep. Approach must resolve from hand after an earlier cast. The game report and Playtest Lab identify these wins separately.

In brackets 4 and 5, Zombie revival includes Thassa’s Oracle, Demonic Consultation and Laboratory Maniac. The pilot tries to leave black mana for Consultation above the Oracle trigger. It uses Consultation to empty its library, never for a general search. A failed Consultation still leaves the Oracle devotion check. Laboratory Maniac replaces an attempted empty draw.

At the same brackets, Sacrifice and drain includes Phyrexian Altar and Gravecrawler. The pilot needs another Zombie and a drain effect. Each repetition pays for a real recast, with opportunities for counters or artifact removal. The pilot stops repeating if opponents no longer lose life overall. A 200-sacrifice limit per seat leaves further loops incomplete. Altar also uses small tokens for missing mana. These are selected strategies, not a general solver. The simulator cannot model every response to an upkeep or triggered ability.

## Poison and planeswalkers

Try Poison and proliferation against Life and victory. Atraxa uses a four-color mana base. Poison appears beside life and ten poison counters eliminate a player. Infect damage adds poison instead of life loss. Toxic adds a fixed amount alongside damage. Infect and wither leave −1/−1 counters on creatures. Opposing +1/+1 and −1/−1 counters cancel. Each replay records the counters at that moment.

Proliferation increases existing poison on opponents, friendly loyalty and +1/+1 counters, and opposing −1/−1 counters. The pilot does not add the first counter this way. The report counts poison given across all opponents. A poison win in the Lab means the final opposing player lost to poison.

Jace Beleren and Ajani, Caller of the Pride have loyalty costs, once-per-turn activations, and ultimate abilities. Pilots can attack a planeswalker with the entire attack or remove it with Hero’s Downfall. They do not split attacks between defenders. Other planeswalkers work when all their abilities can be read from their text. Other types of counters still need individual support.

## Cards played from their text

The most played cards and the supported combos have handling written for them. Every other card goes to `reader.ts`, which turns its printed text into abilities: when they happen, what they cost, what they do and to what. `interpreter.ts` then plays those through the same functions as the hand-written cards, so removal can be answered, tokens double and draws count.

- A line is understood completely or not at all. One unread line keeps the card on the simplifications list, with that line quoted. The rest of the card still works if it's a creature, an artifact or an enchantment. An instant, a sorcery, a planeswalker, an Equipment or an Aura with an unread line isn't played from its text.
- Some optional extras are always declined: enlist, conspire, demonstrate, provoke, assist, splice and similar. Cards with cycling are cycled early, when they cost more than the pilot can pay soon. Unleash always takes the counter. Riot always takes the counter, and backup always goes on the creature itself. Flash permission is accepted but the pilot casts in its own main phase.
- The pilot values an effect before choosing a mode, a target, X or an activation, and skips anything that wouldn't help it. Ordinary "target" effects must have a target.
- Triggers are found when something happens and resolve one after another, starting with whoever's turn it is. A chain longer than 250, or 4,000 triggers in a turn, ends the game as incomplete.
- A card that transforms uses both faces, and counts as understood only if both are. Day and night follow the number of spells cast each turn. The other half of an Adventure, split or modal card is covered below.
- A god becomes a creature when devotion is high enough and stops when it isn't. Vehicles are crewed at the start of the pilot's own combat, by creatures that would hit for less, and rest again before the next turn.
- Extra turns stop after five in a row, and extra combats after twenty in a turn. Effects for "the beginning of the next end step" wait for the end of the turn they were made in.
- A copied spell resolves before the original and chooses its own targets. Only the pilot's own spells are copied, not an opponent's.
- A goaded creature attacks somebody other than whoever goaded it when it can. "Attacks each combat if able" is followed too.
- Doubled or added damage applies to combat and to cards played from their text, and to burn from the hand-written cards. Life loss is never doubled.
- Classes gain levels with spare mana, emblems last for the rest of the game, and creatures with "sacrifice this: add mana" are spent only after everything else. The second main phase is played only in games where a card played from its text has something to trigger.
- "Until your next turn" is read only where it means goading.
- A prepared creature casts its spell once, for the usual cost.
- Bushido, flanking, rampage, afflict and other effects of blocking happen once blocks are set. Limits on who can block whom are followed.
- Cumulative upkeep is paid up to four times. Cards that must be paid for each upkeep are kept while the pilot can afford it.
- Heroic and similar triggers notice spells, not abilities, and not every kind of spell.
- When an opponent separates cards into piles, they make the better pile as poor as they can and the pilot takes it. In a vote for Clues or Treasures, the pilot votes for Treasure and everybody else for Clues.
- A spell that gains flashback is cast in the second main phase, if there's mana left. An added beginning phase untaps, runs the upkeep and draws. Creature types that change in play aren't tracked.
- Pilots value milling opponents, and more when it would empty a library.
- Regeneration is paid for when the creature would be destroyed. Effects that forbid regenerating are ignored.
- Not read: most prevented damage, mana that can only be spent on some things, the Ring, dungeons, votes, battles, Rooms, Cases, spree, hideaway and copying an opponent's spell.

`test/playtest-reader.test.ts` covers this with made-up cards. `node test/playtest-health.mjs --texts`, after `npm run cards`, counts cards understood in the real catalog, plays the four reference decks against each other and lists the commonest wordings still unread.

## Known combos

A pilot playing a saved deck is given the combos Commander Spellbook lists that are complete in that deck (`lines.ts`). Only those that need nothing besides their own cards and end the game are kept: damage, life loss, turns, hasty tokens or winning outright. Endless mana counts when the deck has something to spend it on, such as Walking Ballista or Exsanguinate.

The pilot tries one when every card is in play or in hand, permanents that tap are ready, and the mana covers casting what's missing plus the mana Commander Spellbook says the combo needs. Pieces are cast like any other card. Rivals can counter them and use instant removal on them. If nothing stops it the game ends there. The steps of the combo aren't played out, so a rule or permanent that would break it can be missed. Pilots tutor for the last piece, keep instants and sorceries that belong to a nearly finished combo, and don't look for anything that isn't on the list. Without the list, which is downloaded once and kept for offline use, they only know the combos with rules of their own. Generated opponents have none.

## Attacking and blocking

A creature attacks if nothing that can block it would eat it for free, or if enough attack together that the damage is worth the losses. Pilots grow bolder each round so games finish. They choose a kill first, then whoever is weakest after the damage that should get through, and never someone with protection from everything. Blocks need to survive or trade fairly until the defender is close to dying. Combat tricks, future turns and politics aren't considered.

## Limits

The pilots automate a limited set of rules. Coverage counts show which cards have recognized rules, including repeated copies. They do not guarantee correct timing or interactions. Pilots send each attack at one opponent, use two blockers against menace, and can answer attacks before damage. Negotiation, general priority decisions, arbitrary loops and complex combos remain outside the model. Unsupported cards are listed by name before the user opts into substitutions. The app never edits the underlying lists.

Mana payments match individual colored, colorless and hybrid symbols to available sources. Unspent floating mana expires at phase boundaries. Supported sources include basic lands, fetch lands, shock lands, check lands, fast lands, slow lands, multiplayer lands, Command Tower, Arcane Signet, Sol Ring and selected creatures. Combat includes two damage steps when needed, menace, trample, deathtouch, lifelink and commander damage. Token and tribal abilities include Lathril, both supported Krenkos, Elf and Goblin lords and spell triggers from Alela. Aesi and Tatyova reward land drops. Toski rewards combat damage. Pilots can pay for Rhystic Study and Smothering Tithe when sufficient mana remains.

Poison and proliferation, Life and victory, Aura mastery, Armored knight, Sacrifice and drain, Zombie revival, Elf alliance and Goblin uprising use singleton creature pools. Rabbit swarm, Rat pack and Empty libraries use printed exceptions to copy limits. Brackets influence construction. The generator checks Commander legality and Archive’s bracket floor but cannot guarantee competitive strength. A game stops without a winner if a player would exceed 250 creatures.

A worker bundled into the offline shell runs the games. Each game ends after at most 60 rounds. Timed-out games have no winner. No run history, account data or card art is sent to a simulation service.

## Developer checks

Run the existing typecheck, build and tests. The Playtest tests exercise the generator with fixed fixtures, the sample card catalog, identical pairs, counterspells and table sizes. The browser walkthrough in test/e2e.mjs imports a sample Commander list and exercises the worker and report. Before public release, run that walkthrough in Chrome and WebKit, verify the full catalog on device, and test a Home Screen launch offline. Inspect memory, responsive labels and VoiceOver with a four-seat replay. Keep card handlers and tests together when expanding the supported pool.

## Saved deck coverage

The real catalog check prints the number of distinct Commander-legal cards handled without a fallback, ordered by positive Scryfall EDHREC rank. It also counts recognized slots in the four reference lists. These measure recognition only. They cannot establish correct gameplay, deck strength or coverage of an individual collection.

Guild Signets consume a mana before producing two separate colors. The planner tries a bounded number of activation paths and may miss an optimal sequence. Talismans and pain lands offer colorless mana without a life cost. Pilots conservatively avoid lethal mana payments. They cash in Mind Stone and Commander's Sphere when low on cards with six lands. Path of Ancestry checks a shared commander subtype on direct payments. Mana filtered through a Signet is not tracked for that trigger.

Pilots declare attackers against one player or planeswalker. Creatures that enter attacking can reach additional opponents. Tymna counts distinct opponents dealt combat damage during the turn. Kraum counts each opponent's casts per turn, including responses. Mana Drain pays out in the next simulated main phase. Pilots use flexible removal on creatures, planeswalkers, artifacts and enchantments and do not pursue land destruction. Heroic Intervention protects creatures in the modeled response windows. The simulator does not implement all priority windows or arbitrary card interactions.

## Draw taxes and interaction

Each caster has a separate first-noncreature flag reset on every turn, including opponents' turns. Responses count even if countered. Esper Sentinel uses its current power, and Mystic Remora asks for four mana on each opposing noncreature cast. Pilots reserve mana for follow-up plays when considering a tax. They try to pay the first two Remora upkeeps and generally keep two sources in reserve afterward. Proliferation can increase opposing age counters. A returning Remora starts fresh.

Arcane Denial schedules its draws at the next actual upkeep. Deadly Rollick checks for a commander on the battlefield. Toxic Deluge chooses a life payment by weighing the creatures lost on each side, pays before responses, and applies a temporary penalty only to creatures present at resolution. These policies use the existing automated response windows. Trigger ordering and payment decisions are heuristic.

## Overload and Chaos Warp

Pilots consider the normal cost and overload cost separately for Cyclonic Rift and Vandalblast. They favor overload when several opposing objects are present or targeting would fail. They can also cast Rift during the existing combat response window. The cast mode is locked before counters. An overload checks all opponents again when it resolves. Rift moves attached Auras and Equipment with the rest of the affected board. Vandalblast includes destructible artifact lands and respects indestructible permanents. Tokens cease to exist after leaving the battlefield.

Chaos Warp pilots prioritize opposing nonland threats. They do not deliberately target their own cards or lands. Commanders return to the command zone and the owner still shuffles. A revealed instant or sorcery stays on top. Supported permanents enter directly without a cast, using the simulator's normal entry handling. Unsupported cards retain their existing approximations. The engine assumes each player owns the permanents they control.

## The One Ring

A resolved cast protects the player until their next turn starts, even if the Ring leaves. Chaos Warp can put it into play without that protection. The replay board shows protection separately from the Ring's burden count and tapped state. Look for the upkeep loss before the draw step and for a fresh count after a bounce and recast.

Attacks and attack triggers still happen. Protection prevents damage to the player, including commander damage, infect and damage from pain lands. Blockers and planeswalkers can still take damage. Pilots skip protected players when choosing targets. Untargeted life loss, life payments, and effects that give poison directly still apply.

Pilots tap the Ring in their main phase, adding a counter before drawing. They avoid drawing past an empty library unless Laboratory Maniac is present. They keep the newest Ring under the legend rule and proliferate existing burdens on opposing Rings. These choices can lead to lethal upkeep loss. Pilots do not plan an end-step activation or respond to removal by tapping the Ring.

## Drawing and choosing cards

Brainstorm draws three and puts two cards from the pilot's whole hand on top of its library. The pilot puts the preferred redraw first. A later search shuffles those cards normally. The replay reports the action without revealing the returned cards.

Faithless Looting and Frantic Search draw two and discard two into the graveyard. Look for the discarded names in the replay and inspect the graveyard before a reanimation spell. Pilots can cast Faithless Looting from there for two generic and one red mana. A flashback cast goes to exile on resolution or when countered. Frantic Search untaps up to three of the pilot's tapped lands, favoring higher mana output. Mana rocks stay tapped.

Pilots cast these spells in their main phase. They try to keep enough lands for the first five land drops, favor affordable plays, and can discard a creature for a reanimation spell in hand. Ties follow hand order. Pilots skip draws that would exceed the library unless they control Laboratory Maniac. They do not plan around a future shuffle or hold an instant specifically for an opponent's end step.

## Land plays and mana choices

Explore draws a card and adds one land play for the current turn. Exploration and Azusa add one and two plays respectively while in play. These permissions stack with Aesi. Growth Spiral draws first and can put a land directly onto the battlefield without spending a land play. The replay labels that placement separately. Rampaging Baloths makes a 4/4 Beast for each land entry, including both Prismatic Vista and the basic it finds.

Pilots avoid opening hands whose only lands must return a land, subject to the mulligan limit. A land like Simic Growth Chamber enters tapped and returns a land, including itself if necessary. The pilot prefers a tapped land or a basic, and can float mana from a ready basic before returning it. The two colors from a single activation stay distinct. Skycloud Expanse and similar filters need a separate mana input.

Verge and Tainted lands check the current basic land types. Reflecting Pool considers possible mana types even when the pilot cannot pay the other land’s activation cost. Spire of Industry needs an artifact and one life for colored mana. Gaea’s Cradle counts creatures when the pilot plans a payment.

With spare mana, the pilot can pay two, tap and sacrifice Scavenger Grounds to exile all graveyards, including the sacrificed land. It waits for a rival with at least two cards in their graveyard and more cards there than the pilot. The pilot uses graveyard size to estimate value and does not reserve the activation for a specific opposing spell.

## Land abilities and changing mana

Urborg, Tomb of Yawgmoth and Yavimaya, Cradle of Growth add Swamp and Forest respectively to lands on the battlefield for every player. They can help check lands enter untapped. They do not change cards in libraries. Chromatic Lantern taps for one mana of any color and gives that option only to its controller's lands. It adds no basic land types. These effects are recalculated as sources leave. A land such as Ancient Tomb uses one tap for either its regular output or a granted color.

With spare mana, pilots pay two, tap Myriad Landscape and sacrifice it to find up to two basic lands sharing a land type. They enter tapped. A pilot can also find one basic. Before blocks, a pilot can spend four and tap Rogue's Passage to let a blockable attacker through. Neither land can tap for mana to pay for its own activation.

Pilots prefer playing other lands before Boseiju, Who Endures or Otawara, Soaring City. They try channel in their own main phase when they can pay and see a useful opposing target. Each legendary creature reduces the generic part by one. Discarding the land pays part of the cost. Channel does not count as casting a spell. Boseiju lets the affected player look for a land with a basic land type, including a typed nonbasic. Otawara can return an indestructible permanent of an eligible type. Pilots do not plan defensive bounces of their own permanents.

## Large creatures and interaction

Garruk's Uprising grants trample while in play. It draws once on entry if the controller has a creature with power at least four, then for each qualifying creature as it enters. Power includes static bonuses before triggered counters. As elsewhere in the engine, simultaneous entries and triggers may be processed in sequence.

Feed the Swarm pilots avoid visibly lethal life loss. A countered spell or a target that becomes illegal costs no life. An otherwise legal target that gains indestructible still costs its mana value in life.

Deflecting Swat can be cast for free with a commander on the battlefield or paid for normally. The replay shows the response and the new target if it resolves. The pilot checks the original controller's targeting restrictions again after responses. Supported opportunities include targeted creature removal, burn aimed at players, Feed the Swarm, channel, Rogue's Passage, and a direct counter that can legally target Swat. Overloaded spells have no target to change. This is a selection of response windows. It does not simulate arbitrary stack priority, every triggered ability, or changing several targets at once. Protection of a noncreature is modeled for the current exchange.

## Life gain and group draws

Watch the hand and life columns through a wheel. Sheoldred, the Apocalypse gains two life for each friendly draw and costs opponents two for each of theirs. Psychosis Crawler uses its controller’s current hand size. A temporary empty hand during a wheel does not kill it. Faerie Mastermind counts the second card each opponent draws each turn, including cards drawn outside that opponent’s turn. Pilots cast it in their own main phase. With spare mana they can activate it for a group draw or use Geier Reach Sanitarium to draw and discard.

Gray Merchant of Asphodel counts black symbols on permanents, including itself. Exsanguinate chooses the largest payable positive X while keeping both black symbols. Each gains the combined life lost across opponents. Vito and Sanguine Bond target an eligible opponent with the lowest life. The pilot can spend five mana before combat to give its team lifelink. Ohran Frostfang grants deathtouch to attackers and draws for each creature that hits a player.

Aetherflux Reservoir counts spells cast earlier in the turn. The pilot spends 50 life only when it has more than 50 and can eliminate an eligible opponent. Idol of Oblivion favors drawing after token creation and otherwise considers its eight-mana sacrifice. The Great Henge reduces its cost using the greatest friendly power, gains life when tapped for mana, and rewards nontoken creatures. As elsewhere, repeated triggers can be grouped and the simulator uses a fixed order for simultaneous effects.

## Library selection, lands and group draws

Ponder ranks the top three cards, then shuffles if all the cards it sees look poor. Preordain can put either or both cards on the bottom. Opt, Consider, Path of Ancestry, Temples and typed surveil lands use the same selection policy. The pilot looks only at the permitted cards, favors early land drops and may surveil a creature for reanimation. A fetch or search finishes shuffling before the land's selection trigger. Replays show counts for private choices and show names when cards are actually revealed or moved to a public zone.

Temples, surveil lands and the supported cycling duals and Triomes enter tapped. Pilots cycle spare cycling lands with five lands in play, and can use Ash Barrens to find a basic land of a missing color and put it in hand. Cycling uses mana and discards the land without casting a spell. Reveal lands such as Frostboil Snarl require a matching printed land type in hand to enter untapped. These are main-phase decisions and can miss better sequencing.

Wheel of Fortune and Windfall discard all hands first. Each player then draws in turn order starting with the active player. Wheel of Fortune draws seven per player. Windfall uses the largest number discarded during resolution. The pilot estimates the gain from public hand sizes. The replay records discarded hand sizes and the new hand counts. Smothering Tithe checks each draw after the group refills.

Big Score, Unexpected Windfall and Thrill of Possibility require a discard up front. Demand Answers can sacrifice an artifact instead. Deadly Dispute needs an artifact or creature. Mana planning excludes consumed Treasures and Lotus Petal from the available sacrifices. A counterspell leaves paid costs in place and prevents both the draw and any new Treasures.

The real-card job lists gaps for ranks 101 through 500 in addition to the top 100. Check the ranked lists and the four reference decks separately when evaluating future changes.

## Mana rocks, discounts and rituals

Replay boards show mana rocks and whether they are tapped. Mana Vault skips the normal untap, tries to pay four in upkeep and deals one damage if it remains tapped at the draw step. Pilots spend spare mana near the end of their main phase to recharge Basalt Monolith or Grim Monolith. Thran Dynamo produces three colorless. Gilded Lotus chooses one color per activation, including leftover mana. Pilots can sacrifice Hedron Archive for cards when low on options, use Wayfarer's Bauble to fetch a tapped basic and pay War Room's life cost based on commander color identity.

Mox Amber checks the colors of legendary creatures and planeswalkers in play. Mox Opal counts artifacts, including itself, attached Equipment and Treasures. Chrome Mox exiles a colored nonland, nonartifact card on entry, favoring expensive cards. Mox Diamond needs a land discard to enter. Pilots normally hold these last two until they have a suitable card. Countering either spell prevents its entry choice.

Medallions, Foundry Inspector and Etherium Sculptor reduce generic mana while keeping required symbols and printed mana value intact. The planner considers a ritual when its output can fund a follow-up play. Cabal Ritual checks the graveyard before the spell gets there. Rite of Flame counts all graveyards. Mana Geyser counts opposing tapped lands. Culling the Weak sacrifices before the counter window.

## Treasures, sacrifices and recurring draws

Pilots choose Treasure for Tireless Provisioner and prefer a missing color for Lotus Cobra. Storm-Kiln Artist and Archmage Emeritus trigger on an instant or sorcery cast even if countered. The Artist gains power from artifacts. Spell copying remains outside these cast triggers. Guardian Project checks other creature names in play and in the graveyard. Welcoming Vampire checks entry power before triggered counters. Impact Tremors includes tokens and respects player protection.

Pitiless Plunderer counts other friendly creatures that die, including tokens in the same wipe. Morbid Opportunist also sees opposing creatures die. Both it and Welcoming Vampire track one draw per permanent per turn. Viscera Seer can sacrifice an expendable creature to scry. Ashnod's Altar and Skirk Prospector try a single sacrifice to fund a play with the correct mana. These policies may miss chains of sacrifices, better choices of mana color and unusual timing windows. They do not model arbitrary infinite loops.

## Creature types and restricted mana

The pilot chooses a type when each relevant permanent enters. The replay records that choice. Each printed creature subtype scores one point per card in the starting library, four per commander, and three per card in hand or creature on the battlefield. Ties go alphabetically, with Human as the fallback. The pilot cannot see the order of future draws.

Cavern of Souls, Unclaimed Territory and Secluded Courtyard can pay colored costs for matching creatures. Courtyard can also help pay supported activated abilities of matching creatures. Cavern and Delighted Halfling protect spells only when their restricted mana is spent. Three Tree City can spend two other mana to unlock a spell with a single color. The pilot tries ordinary payments first and can miss a better sequence.

Herald's Horn puts a matching upkeep reveal in hand and discounts its controller's spells. Urza's Incubator also discounts opponents' matching spells. Ghalta, Primal Hunger uses total power. These discounts preserve colored requirements. Patchwork Banner and Vanquisher's Banner boost matching creatures while present. Vanquisher's Banner draws on cast even if the spell is countered. Kindred Discovery draws on entry and attack.

Maskwood Nexus grants every creature type for supported interactions and can make a changeling with spare mana. Rhythm of the Wild protects creature spells and grants riot to nontoken creatures. The pilot favors haste for untapped creatures that lack it on its turn and takes a counter otherwise, including for defenders.

## Attack costs and defensive permanents

The replay shows what the pilot paid to attack, which defenses limited the attack, and when it held back. Ghostly Prison, Propaganda, Windborn Muse and Collective Restraint tax attacks against the player. Baird, Steward of Argive and Sphere of Safety also cover that player's planeswalkers. Costs add up per attacker. Collective Restraint counts distinct basic land types, and Sphere counts current enchantments including itself, Auras and enchantment creatures.

Crawlspace caps attacks against its controller at two. Silent Arbiter allows only one attacker and one blocker across the table, so a creature with menace can get through. Hissing Miasma triggers for attacks on the player. Blood Reckoning and Revenge of Ravens also trigger for attacks on their planeswalkers. Blockers and fogs cannot undo the resulting life loss.

The pilot still sends a group at one target. It considers the strongest creatures first, favors the largest affordable group, then prefers lower life loss and lower mana costs. It can use mana creatures held back and avoids predictable lethal attack triggers. It does not plan a split attack, reserve mana during the main phase for a later tax, or search every combination of creatures and blockers.

## Protection spells and board wipes

The pilot checks the threat before spending a response. Hexproof helps against opposing targeted removal. Indestructible can stop destruction or lethal damage, but creatures can still be exiled by Farewell, returned by an overloaded Cyclonic Rift or reduced to zero toughness by Toxic Deluge. The replay distinguishes a promised gift from the actual draw. Dawn's Truce can give hexproof without a gift against a targeted spell. Against a wipe the pilot promises the opponent a card for indestructible, and that draw happens only if the response resolves.

Heroic Intervention, Boros Charm and a gifted Dawn's Truce can save noncreature permanents from destruction, including overloaded Vandalblast. The effect applies to the permanents present at resolution and expires at the turn boundary. Rootborn Defenses populates before granting indestructible. Unbreakable Formation adds counters and vigilance when used proactively in the main phase. Your Temple Is Under Attack can instead give both players two cards. Boros Charm can finish a player or planeswalker with four damage or give an unblocked attacker double strike.

Gaea's Gift and Take Up the Shield add counters. Loran's Escape and Sheltering Light scry after resolution. Withstand Death grants indestructible to one creature. The pilot usually picks one protection response per threatened board, prioritizing a team effect against a wipe. It does not search every possible response sequence or preemptively protect against every future threat.

## Phasing and temporary exile

Teferi's Protection phases out all of the pilot's permanents, including lands, and locks its life total while granting protection from everything until its next turn. Clever Concealment can use convoke to phase out threatened nonland permanents. An untapped creature can convoke even on its first turn, and cannot also supply mana for the spell. Slip Out the Back gives a creature a counter before phasing it out. The pilot can also use it to stop a lethal attacker.

Phased permanents return before untapping. Tokens, counters, Auras and Equipment stay with them. The replay marks phasing separately from exile. No creature dies or enters again when it phases.

Ghostway and Eerie Interlude return exiled creature cards at the next end step. Ghostway also exiles tokens, which cannot return. The pilot leaves tokens out of Eerie Interlude. Commanders in temporary exile wait for the return effect. A returning creature starts fresh, drops its attachments and can trigger entry abilities again.

Cloudshift, Ephemerate, Essence Flux, Justiciar's Portal and Blur return the creature immediately. The pilot uses them to dodge targeted removal or reuse selected entry abilities, including card draws. Immediate returns cannot dodge a pending board wipe. Ephemerate can be cast again from exile at the next upkeep if it resolved from hand and a target is available.

The pilot uses preset priorities for responses, convoke payments and rebound targets. It can miss better sequences. Multiple returning creatures are processed in a fixed order, so simultaneous entry triggers can differ from a tabletop game.

## Mana from devotion, permanents and filter lands

Cabal Coffers spends two mana from other sources and counts Swamps, including lands made into Swamps by Urborg. Cabal Stronghold spends three and counts only basic Swamps. Nykthos, Shrine to Nyx spends two and chooses one color based on devotion. Hybrid symbols count once for each relevant color. Serra's Sanctum counts enchantments, including attached Auras. Three Tree City now uses the same payment planner for spells and responses.

The ten hybrid filter lands can tap for colorless or use one mana of either matching color to produce a pair. For example, Cascade Bluffs can spend blue or red and produce two blue, one of each, or two red. The replay shows paid activations. The pilot checks ordinary taps first, tries to preserve colors needed by the spell and limits its search through chained activations. It can miss an optimal sequence.

Bloom Tender and Faeburrow Elder produce one mana per distinct color among permanents, including colored tokens. Elder also gets +1/+1 per color. Karametra's Acolyte uses green devotion and Circle of Dreams Druid counts creatures. Marwyn, the Nurturer grows as other Elves enter and produces green mana equal to her power. Kami of Whispered Hopes increases +1/+1 counter placement on creatures and produces its power in one color. Unused mana retains its color until the phase ends.

## Land Auras and utility lands

Wild Growth and Wolfwillow Haven add one green when the enchanted land taps for mana. Overgrowth adds two. Fertile Ground supplies a color as needed. Utopia Sprawl requires a Forest and chooses one color when it enters, favoring missing colors in hand. A land can carry several Auras. Their extra mana can pay for the same spell or remain available during the phase, even when Cavern of Souls spends its own mana on a creature of the chosen type. Auras go to the graveyard when their land leaves play or becomes an illegal attachment.

Dryad of the Ilysian Grove grants its controller an extra land play and gives their lands all five basic land types. Losing the Dryad can cause Utopia Sprawl to fall off. Seedborn Muse untaps permanents during opponents’ untap steps. A newly cast creature still needs haste to use its tap ability before its controller’s next turn.

After blocks, Kessig Wolf Run can give an attacker trample and +X/+0. Vault of the Archangel can give attacking or defending creatures deathtouch and lifelink. Minas Tirith checks for a legendary creature when entering and can draw after its controller declares at least two attackers. Karn’s Bastion proliferates when the pilot sees useful counters, including poison on an opponent.

The pilot uses the following thresholds to decide when to trade resources. These are strategy choices and can miss better plays.

- With at least four lands, the pilot can pay {4}{G} and sacrifice Wolfwillow Haven for a Wolf. With at least five lands, it can sacrifice Treasure Vault for X Treasures when it can pay for X of at least two.
- Inventors’ Fair checks for three artifacts for its upkeep life gain and its search. The pilot favors the most expensive supported artifact with mana value at most two above its land count.
- Urza’s Cave puts the searched land onto the battlefield tapped. The pilot prefers nonbasics and skips fetch lands, bounce lands and duplicate legendary lands.

## Combat triggers

Unnatural Growth doubles the current power and toughness of its controller’s creatures at the beginning of each combat, including opponents’ combats. The bonus expires at the end of the turn. Creatures that enter later miss that combat’s bonus.

Sword of the Animist costs two to equip, grants +1/+1 and can find a tapped basic land when its wearer attacks. The land triggers landfall even if a blocker stops the attacker. Military Intelligence draws once for declaring at least two attackers. Raid Bombardment checks power at declaration and damages the player or planeswalker being attacked. Accorder Paladin, Goblin Wardriver and Honored Crop-Captain each give the other attackers +1/+0 after that check.

Coastal Piracy and Bident of Thassa reward each creature dealing combat damage to a player. Double strike can earn two draws. Edric, Spymaster of Trest rewards the attacking player when the player hit is an opponent of Edric’s controller. The pilot takes optional draws up to the number of cards left in the library.

The pilot spends {1}{U} and taps Bident when it sees a potential attacker the opponent would normally hold back or an enchantment that punishes attacks. Forced attacks still respect defenders, summoning sickness and attack limits. The simulator chooses a single defending player or planeswalker for the group and can decline to pay attack taxes.

## Spells and abilities during other players’ turns

The pilot can cast Silence in its main phase before an affordable follow-up spell or an attack. Opponents can counter Silence itself. Once it resolves, they cannot cast spells for the rest of the turn. The pilot does not cast Silence during an opponent’s upkeep.

Grand Abolisher, Myrel, Kutzil, Voice of Victory and Dragonlord Dromoka stop opponents from casting spells during their controller’s turn. Conqueror’s Flail does so only while attached. Its bonus counts distinct colors among its controller’s permanents. Grand Abolisher and Myrel also stop opponents from activating abilities of artifacts, creatures and enchantments, including mana abilities. Ordinary lands can still activate. These restrictions leave triggered abilities intact.

Dosan the Falling Leaf restricts everyone to casting spells on their own turns. City of Solitude applies the same restriction to spells and activated abilities. Dragonlord Dromoka itself cannot be countered. Gaea’s Herald makes every player’s creature spells uncounterable once it is on the battlefield.

Kutzil draws once per combat damage step if at least one creature with power above its base power hits a player. Myrel counts Soldiers on attack and creates colorless Soldier artifact creatures that do not join the attack. Voice of Victory mobilizes two tapped red Warriors against the same defender. They enter attacking after declaration triggers and attack taxes. The pilot sacrifices the surviving mobilized Warriors together at the end step.

## Opening lands, commander tax and land removal

After mulligans, a player who is not starting can begin with Gemstone Caverns in play by exiling another card from their opening hand. The pilot prefers an unused card or a spare land. Only this battlefield instance produces any color. Playing it normally gives colorless mana.

The pilot prioritizes Command Beacon when a commander in the command zone has accrued tax. It sacrifices Beacon when the other sources can pay for a cast from hand. That cast preserves commander identity and neither pays nor increases command tax. Mistrise Village enters tapped unless its controller already has a Mountain or Forest. The pilot can tap Village and spend a separate blue mana before a main-phase spell to prevent counters. It checks for a possible opponent response using public hand sizes and can spend mana even when no opponent has a counter.

Entish Restoration sacrifices a land when it resolves. It finds up to two tapped basics, or three if the controller has a creature with power at least four after the sacrifice. Harrow and Crop Rotation still sacrifice a land as an additional casting cost.

The pilot uses spare mana for land removal, favors nonbasics and skips indestructible targets. Strip Mine and Ghost Quarter can hit basic lands. Wasteland and Tectonic Edge require a nonbasic, and Edge waits until an opponent controls four lands. Ghost Quarter lets the targeted land’s controller search for a replacement basic. Demolition Field gives that choice to both involved players. Field of Ruin has everyone search. If the target gains hexproof in response, the sacrificed land stays in the graveyard and no one searches.

## Counter payments, storm and redirection

The pilot pays for Force Spike, Quench, Mana Leak or Spell Pierce when it can keep the targeted spell on the stack. Spell Pierce requires a noncreature spell. Lofty Denial checks for flying at resolution and asks for four mana with a flier or one without. Spell Snare checks mana value two, including X on the stack. Discounts and commander tax do not change mana value.

Flusterstorm targets instants and sorceries. The simulator counts previous spells cast by all seats this turn. The pilot points all storm copies at the same spell and pays for the group only when it can cover every surviving copy and the original. Countering the original leaves the copies in place. Copies add no cast triggers or cards to the graveyard.

The pilot prefers an available alternative to Pact of Negation. It estimates whether it can pay {3}{U}{U} after untapping, excluding floating mana. Only a resolved Pact creates an upkeep payment. Losing mana sources before the next upkeep can lose the game.

Bolt Bend and Redirect Lightning use the existing redirection windows for single targets, including removal, burn and counters. Bolt Bend costs three less with a creature of power four or greater. Redirect Lightning prefers paying two extra mana and otherwise spends five life if it can survive. A counter does not refund that cost. Only Deflecting Swat gets the free cast for controlling a commander.

Snap untaps up to two of the caster’s lands after a successful bounce. A countered Snap or an illegal target leaves the lands tapped.

## Returning permanents and repeating entry effects

Sun Titan can return a permanent with mana value three or less when it enters or attacks. Sevinne’s Reclamation uses the same limit. The pilot ranks eligible cards by stats and mana value, skipping Auras without a suitable host. A land enters without using a land play and triggers landfall. Equipment returns unattached. Returning a permanent this way does not count as casting it.

The pilot can cast Sevinne’s Reclamation from the graveyard for {4}{W}. After a successful return it can choose a second eligible permanent for the copy. The copy does not count as another cast. A countered flashback creates no copy and the physical spell goes to exile. Recommission returns an artifact or creature with mana value three or less. A returning creature gets its counter before entry power checks, including Garruk’s Uprising.

Takenuma, Abandoned Mire can tap for black or channel from hand. Channel costs {3}{B} with one less generic mana per legendary creature. The pilot mills three before choosing a creature or planeswalker to return to hand, so a newly milled card can qualify. It favors another land play over using Takenuma as a land when it has alternatives.

Treasure Hunter can recover an artifact on entry. Auramancer and Monk Idealist recover enchantments. Myr Retriever and Junk Diver can recover another artifact when they die. All five return the card to hand.

Loran of the Third Path can destroy an opposing artifact or enchantment on entry. After combat the pilot may tap a ready Loran so both players draw, choosing a targetable opponent with the largest hand. At its controller’s end step, Conjurer’s Closet can blink a creature with a useful entry ability, including a commander. The pilot avoids tokens, creatures with counters and creatures carrying attachments.

## Modal double-faced lands

The pilot can choose either side of all ten Pathway pairs from hand. It weighs missing colors and existing sources, and the chosen face stays fixed on the battlefield. A spell with a supported land back can help keep a starting hand. The pilot usually saves the spell when it has another land, favors a missing color for an imminent cast, and pays three life for an untapped back when above eight life and able to pay. Growth Spiral and library searches see only the front. A land back leaving the battlefield reverts to the original card.

The supported spell fronts include the following groups.

- Sink into Stupor returns a spell or an opposing nonland permanent. Returning a spell can work even when it cannot be countered. Jwari Disruption asks for one mana. Fell the Profane can destroy a creature or planeswalker. Hagra Mauling costs one less if any opponent has no basic lands.
- Malakir Rebirth can bring a dying creature back tapped. Revitalizing Repast grants a counter and temporary indestructibility. Beyeen Veil reduces opposing power after blocks. Makindi Stampede gives the team +2/+2.
- Bala Ged Recovery retrieves a card. Silundi Vision looks at six for an instant or sorcery. Waterlogged Teachings finds an instant or a card with flash. Valakut Awakening puts spare cards on the bottom before drawing. Sea Gate Restoration removes the hand limit for the rest of the game.
- Emeria’s Call creates two Angel Warriors and protects existing non-Angels until the next turn. Zof Consumption takes four life from each opponent and gains four once.
- Tangled Florahedron supplies green mana. Kazandu Mammoth grows with landfall. Umara Wizard gains flying on instant and sorcery casts. Akoum Warrior has trample. Skyclave Cleric gains life, Witch Enchanter destroys an opposing artifact or enchantment, and Disciple of Freyalise can sacrifice another creature for life and cards.

## Mana, counters and modal choices

Black Market Connections chooses Treasure at the start of the first main phase, adding a card and a Shapeshifter when life and library size allow. Forgotten Ancient grows on spells from any seat and can move counters to an evasive ally or commander during upkeep. Everflowing Chalice spends available pairs of mana on multikicker and can gain charge counters through proliferation.

The pilot uses Simian Spirit Guide from hand for a main-phase cast it could otherwise miss, or casts the creature. Rakdos Charm chooses one mode before resolution, favoring lethal creature damage, artifact removal, graveyard exile, then favorable creature damage. These are pilot priorities. The simulator does not explore every possible sequence of land plays, response windows or modes.

## Creature tokens, copies and equipment

The simulator reads complete, simple instructions to create a fixed number of creature tokens on a spell, entry, death, attack or upkeep. It preserves supported keywords, artifact status, creature types, colors, tapped status, power and toughness. A matching keyword on the token does not give that ability to the creature making it. Simple Equipment with a fixed stat bonus or supported keywords and a generic equip cost uses the same combat and attachment rules as named pieces. Extra instructions require separate support.

- Mondrak, Glory Dominus doubles creature tokens and Treasure. In response to destruction or lethal damage, the pilot can sacrifice two other small creatures, Treasures or cheap loose Equipment and pay mana or life for an indestructible counter.
- Adeline, Resplendent Cathar counts the team for power. Her Humans enter tapped and attacking each opponent. Separate defenders block their groups in sequence. The simulation resolves the primary group first, so a death or a new effect can influence later groups in the same combat.
- Helm of the Host copies printed characteristics and entry effects at the beginning of combat. The copies gain haste, stay in play and carry neither legendary status nor commander identity. Mithril Coat can attach to a legendary creature on entry, including in a defensive flash window. Shadowspear can strip hexproof and indestructible from opposing permanents before main-phase removal or combat.
- Reality Shift exiles a creature and manifests the top card of its controller’s library. The hidden card is a colorless 2/2. It leaves play as the original card. The pilot can pay the printed mana cost to turn a supported creature face up during its main phase without casting it or repeating entry abilities.
- Rishkar’s Expertise checks the greatest power on resolution and can cast one eligible card from hand, including a newly drawn card. The pilot skips variable costs, overload choices and unsupported cards for that free cast. Chandra’s Ignition uses the chosen creature as its damage source, including lifelink, deathtouch, infect and wither. This damage does not count toward the commander combat damage limit.

## Mana abilities and moving counters

- Bender’s Waterskin untaps on each opponent’s untap step. Selvala, Heart of the Wilds requires a green payment and a tap before producing mana in any combination of colors. When another creature enters with strictly greater power than every other creature, its controller can draw.
- Fanatic of Rhonas supplies four green with ferocious and one otherwise. The pilot can spend spare mana to eternalize it as a 4/4 black Zombie copy. Enduring Vitality grants a rainbow tap ability to ready creatures and can return as a noncreature enchantment after dying. A creature with several tap abilities still provides only one activation.
- Eiganjo, Seat of the Empire can be played for white mana or discarded to channel for four damage to an attacker or blocker. Legendary creatures reduce only the generic part of the cost. The pilot favors targets it can kill.
- Walking Ballista pays twice the chosen X before reductions. Its counters are present for entry checks. The pilot can spend spare mana on counters, then use counters before combat for lethal damage, creature removal or planeswalkers. It does not search every possible instant-speed activation window.
- The Ozolith records the simulator’s net signed power and toughness counters and indestructible counter status when a creature leaves. It can move the stored counters at the start of combat. This representation cannot distinguish separate piles of opposing counters or multiple indestructible counters.

## Simple Auras and fixed effects

The pilot can attach a friendly Aura with fixed positive bonuses, supported keywords, umbra armor or an accompanying entry draw. These effects also work with Light-Paws searches. The simulator recognizes simple fixed amounts of life gain, opponent life loss and card draw on spells and supported entry, death, attack and upkeep triggers. Additional conditions or costs require separate rules.

## Playing from the library and exile

The pilot tracks temporary permission on each exiled card. Unused cards remain in exile when the permission expires. A land played from exile or the library uses a land play. Spells cast this way trigger cast abilities and can be countered. They do not count as casts from hand.

- Jeska’s Will can target the opponent with the largest hand for red mana, exile three cards for this turn, or choose both with a commander in play. Professional Face-Breaker makes Treasure once per opponent hit in each combat damage step. The pilot may trade one Treasure per main phase for access to the top card that turn.
- Mosswort Bridge hides one of four cards and puts the rest on the bottom in random order. The pilot can tap the Bridge and pay green with ten total creature power to play its linked card. It saves the land play when the hidden card is a land.
- Mystic Forge permits artifact and colorless spells at their normal costs. Its tap ability pays one life to exile a card blocking the next cast. Bolas’s Citadel allows land plays and uses life to pay for spells from the top. The pilot may sacrifice ten nonland permanents to finish an opponent.
- Sensei’s Divining Top orders up to three cards without shuffling. The pilot can draw and put the Top back, limiting that exchange to once per physical copy per turn even if it is recast. Sylvan Library considers only cards actually drawn that turn. The pilot pays four life per useful card it chooses to keep while above sixteen life, returning the others to the top.

The simulator considers these plays in its normal main phase. It skips variable costs and some alternative-cost choices when casting for free, and does not search postcombat or opposing-turn lines from exile. The catalog also recognizes complete instructions for fixed scry, surveil, top-card selection, combat draws, temporary exile and cycling. Cycling discards from hand as an ability. Typecycling searches for the specified land type and can find a nonbasic land with that type.

### Color protection and combat tricks

Protection checks the colors of the source for targeting, blocking, combat damage and attachments. Granting protection can send an Aura to the graveyard. A colorless source can still target through protection from all colors, and protection alone does not prevent a destroy-all effect.

- Mother of Runes can defend a creature or help it past a blocker. Commander’s Plate uses the deck’s commander color identity. Plaza of Heroes can pay for legendary spells, produce colors of legendary permanents in play or exile itself to protect a legendary creature.
- The pilot uses Akroma’s Will to attack or defend and chooses both modes when it controls a commander as it casts the spell. It uses Veil of Summer against counters and blue or black interaction. Hexing Squelcher protects spells on the stack and charges ward for targeted creature removal.
- Finale of Devastation spends available mana on X after reserving two green. The pilot ranks eligible creatures in the library and graveyard by size and mana value, with a bonus for Craterhoof Behemoth. At X of ten or more, the new arrival shares the team boost and haste.

The pilot normally casts fixed combat boosts before attacking and can hold a trick to save a blocker. It chooses one color from a multicolored threat and does not explore every possible response window or order of play. The catalog accepts complete supported boost and keyword instructions, including some untap and draw riders.

### Treasure, Clues, Food and Arena of Glory

Academy Manufactor replaces each supported Treasure event once per copy. One copy makes a matching number of Clues and Food alongside the Treasure. Each additional copy triples all three counts. The pilot still chooses Treasure with Tireless Provisioner. After casting spells it uses spare mana for Clues first, then Food below 40 life. It avoids spending Treasure or painful mana on these activations. Tokens disappear when they leave play. Extremely large replacement events above 10,000 sets stop the game as incomplete.

Goldspan Dragon makes a Treasure on attack and when targeted by a spell, including a spell that gets countered. Each Treasure can pay two mana of one color while the Dragon is present, regardless of when it was created. Removing the Dragon ends this bonus.

Arena of Glory checks for a Mountain before entering. The pilot normally taps it for red and prefers exertion for a creature without haste or defender when it can pay a separate red mana. Only a creature paid for with that output gains haste for the turn. Unused red can fund another spell in the same phase. The next controller untap skips the exerted land. The pilot does not deliberately exert for noncreature spells.

### Panharmonicon

Each Panharmonicon adds one resolution of eligible entry triggers on permanents controlled by the same player, including a Soul Warden watching another player's creature. The simulator resolves a supported creature's own entry effects separately from watchers such as Impact Tremors. For example, Goblin Instigator creates two Goblins with one Panharmonicon. The Instigator and those two tokens cause six Tremors triggers altogether. An artifact land can also repeat landfall. Casting a spell, replacing token creation, choosing a creature type as something enters, and putting a permanent onto the battlefield happen only once. Welcoming Vampire retains its once-per-turn limit. The pilot resolves effects in a fixed order and chooses targets as effects resolve.

### Roaming Throne and creature triggers

The pilot chooses a type from the deck, with extra weight for cards in hand, commanders and creatures in play. Roaming Throne gains that type while on the battlefield. Each Throne adds a trigger for another matching creature. For example, one Throne naming Goblin and one Panharmonicon make Goblin Instigator create three tokens. Neither effect repeats a cast or an activated ability. Once-per-turn limits still apply. Simultaneous deaths use the creatures and types present immediately before the event. A targeted answer pays ward after paying its own cost. A board wipe bypasses ward.

Orcish Bowmasters can flash in before supported draw spells and wheels when mana is available. The pilot otherwise casts it during its own main phase. Each opposing draw counts except the normal draw at the start of the draw step. The pilot prefers lethal damage, then a vulnerable creature, then the weakest available opponent. It grows the first Army it controls, making a black Orc Army when needed. When token creation doubles, only one Army receives counters. Pilots resolve triggers in a fixed order and do not explore every response window or possible target.

### End-step sacrifices and graveyard events

Braids, Arisen Nightmare favors tokens and low-value permanents. The pilot can decline to sacrifice and keeps commanders. Opponents decide separately based on the types of the offered permanent, the value of their matching permanents and their life total. Each opponent who declines loses two life and gives the controller one draw.

Syr Konrad, the Grim counts other creatures dying, including tokens, separately from creature cards milled, discarded, countered or otherwise put into graveyards from outside play. A creature card leaving the controller's graveyard also counts. The pilot uses spare mana including one black to mill each player while it has more than three cards left in its library, avoiding Treasures and painful mana for that activation.

### Ragavan and Etali

Ragavan, Nimble Pilferer creates a Treasure and exiles a card from the damaged player's library for each combat hit. The pilot tries to cast those cards in the following main phase using available mana, including Treasures. Normal colored costs still apply. Unused permissions expire at the end of the turn. With an open attack and enough mana, the pilot can pay dash, including commander tax when applicable. Only the same creature still in play returns at the end step. The pilot chooses the command zone for a returning commander.

Etali, Primal Storm triggers on attack, even if it is blocked. Each remaining player exiles the top card before any casts. The pilot tries eligible spells in seat order without paying their mana costs and pays required additional costs. It resolves one spell at a time and skips choices outside the free-cast pilot's repertoire, including variable-cost spells. Both effects leave lands and declined cards in exile. A borrowed spell or permanent goes back to its owner's zone when countered, destroyed, exiled or returned to hand.

### Returning creatures from graveyards

Animate Dead chooses a creature card from any graveyard, favoring high mana value and large bodies. The creature gets −1/−0. If the Aura leaves while that creature remains, the pilot sacrifices it even through indestructible. The link ends when the creature changes zones.

Living Death sets aside the creatures already in each graveyard before everyone sacrifices their creatures. Only the set-aside cards return under their owners' control. Rise of the Dark Realms puts creatures from every graveyard under the caster's control. The pilot favors Living Death when the expected change in creature power helps its side and casts Rise when there are creatures to recover. Returning creatures are placed together before entry triggers resolve. Pilots use a fixed trigger order and do not evaluate every possible ordering.

### Copying permanents

Spark Double chooses one of its controller’s creatures or planeswalkers. The copy loses legendary and starts with one extra +1/+1 or loyalty counter. Phyrexian Metamorph can choose a creature or a supported artifact on either side, including mana sources, Equipment and engines. It remains an artifact. The pilot prefers blue mana and can pay two life when short. Copies use printed or copied characteristics and leave counters, damage, Equipment and commander status with the original.

Cursed Mirror can enter as a creature with haste, including its entry abilities, then return to producing red mana at cleanup. The replay shows whether it stayed tapped. Shifting Woodland checks for a Forest on entry. With four card types in the graveyard, the pilot spends spare mana on a creature it can attack with, keeping the land untapped to activate and leaving the card in the graveyard. This change skips entry triggers. Both temporary effects expire without a death.

The pilot ranks supported choices by mana value and creature size, avoids duplicate legends and skips proxies. Woodland focuses on creatures, skips Roaming Throne and waits until the land has started a turn under its control. It does not try noncreature combos or activate in response. Metamorph skips resource tokens and unusual artifacts outside the supported permanent types. These choices limit the lines a replay explores.

### Saga chapters, responses and casting from other zones

- Urza’s Saga enters with its mana chapter. After the draw step it can gain its Construct ability, then search for a supported artifact whose printed cost is exactly {0} or {1}. The pilot can make a final Construct before the search. The replay tracks lore, the search and the sacrifice. Construct size follows the controller’s artifact count.
- Untimely Malfunction uses the artifact removal and single-target redirection rules. The attacking pilot can instead stop up to two blockers for the turn. Redirection uses the same response windows as Deflecting Swat.
- Hullbreaker Horror can enter with flash and resists counters. The pilot returns an opposing nonland permanent on a later cast and can hold an instant that draws two cards to return an opposing spell from the stack. It skips friendly bounce loops.
- Dauthi Voidwalker restricts blocking through shadow. Opposing cards headed to the graveyard go to exile with void counters. Tokens still die. The pilot can sacrifice a ready Voidwalker for a supported high-value spell or an available land play. It tries to use the card immediately and skips most situational responses.
- Underworld Breach gives the pilot another way to cast supported nonlands during its main phase. It waits for an affordable follow-up, pays mana and exiles three other cards for each escape, then sacrifices the enchantment at the end step. The pilot favors low-cost fuel, keeps selected targets where possible and skips variable-cost and alternate-mode lines. It does not plan combo sequences.

### Utility lands and mana choices

- Urza’s Mine, Tower and Power Plant check for all three subtypes when mana is needed. Lotus Field sacrifices two lands and makes three mana of one color. Starting Town checks the player’s turn number. The pilot prefers free colorless mana when it can avoid paying life. Forbidden Orchard gives a Spirit to the weakest eligible opponent when tapped for mana.
- The New Capenna sacrifice lands search for a matching basic and gain a life even on a miss. Blighted Woodland can find two basics. The pilot uses Escape Tunnel to fix mana unless it can help a small attacker through. Cycling lands such as Forgotten Cave keep early land drops. The pilot cycles with five lands in play and can cash in a land such as Fiery Islet for a card.
- Castle Locthwain counts the hand after drawing. Bonders’ Enclave checks current power. Cephalid Coliseum targets its controller at threshold. Mortuary Mire and Witch’s Cottage put a creature on top. Emeria checks for seven Plains at upkeep.
- Castle Ardenvale and Fountainport can make creatures. Fountainport prefers trading a small tapped or summoning-sick creature token for a card, then making a Fish or Treasure. Sokenzan can channel for two Spirits with temporary haste. Oran-Rief checks green creatures on every seat that entered this turn. Abandoned Air Temple grows the pilot’s team.
- Nesting Grounds moves creature power counters. Minamo untaps a legendary creature for combat or defense. These pilots skip other permanent types. Access Tunnel checks power on activation. Shizo grants fear for the turn. Maze of Ith protects against an attacker after blocks and leaves attack triggers intact. Utility lands share their tap with mana production, so a pilot that spends the mana earlier can miss a later activation.

### Creature mana, rituals and stored counters

- The pilot normally waits for a creature to be ready before tapping it for mana. Springleaf Drum and Relic of Legends can tap a creature that just entered. Each Drum gets a separate untapped creature, preferring one without a mana ability. Cryptolith Rite and Rishkar grant mana abilities that still require readiness.
- The Hierarchs reward attacking alone. Elves of Deep Shadow can deal damage to its controller, and Devoted Druid can take a −1/−1 counter for an extra tap when it can survive. Gyre Sage checks power and toughness again for each evolve trigger. Incubation Druid adapts with spare mana and uses types available from lands. Sanctum Weaver counts itself and makes one color per tap. Palladium Myr produces two colorless mana.
- Gilded Goose creates Food, can spend a Food for mana and can make another with spare mana. Academy Manufactor applies to those creation events. The pilot may spend a Food on life before it needs the mana.
- Burnished Hart, Springbloom Druid and Shared Roots find tapped basics. Springbloom waits for two available basics before sacrificing a land. Kodama of the West Tree grants trample to modified attackers and searches on each player hit.
- Elvish Spirit Guide and Pyretic Ritual look for an affordable follow-up. Seize the Spoils discards on cast. Strike It Rich supports flashback. Black Market counts deaths across the table and supplies mana in its controller’s first main phase. Midnight Clock advances each upkeep, can take spare mana and refills the hand at twelve counters.

## Drawing cards in multiplayer

- Read the Bones scries before drawing. Tezzeret’s Gambit prefers blue mana and can pay two life when needed. Cut a Deal counts opponents who drew successfully. Distant Melody chooses the most common creature type on the pilot’s battlefield.
- Thoughtcast and Thought Monitor count artifacts for affinity. Archmage of Runes discounts instants and sorceries and draws on cast, even if the spell is countered. The pilot prefers to keep Mulldrifter when it can afford the full cost. Otherwise it can evoke it, draw and sacrifice it.
- Elemental Bond and Temur Ascendancy check power as a creature enters. Tribute to the World Tree checks again as its trigger resolves. Mentor of the Meek spends available mana for small creatures. Each Tocasia’s Welcome draws at most once each turn.
- Howling Mine checks whether it is untapped. Scrawling Crawler draws for the table on its controller’s upkeep and charges opponents life on their draws. Reconnaissance Mission rewards each creature that hits a player and can also be cycled.
- Temur Ascendancy grants haste. To avoid repeating a voluntary loop, the pilot uses Dauthi Voidwalker on the same card at most once per turn, even if it gains another void counter.

## Searching, replaying lands and untapping

- Imperial Seal puts the chosen card on top and costs two life. Idyllic Tutor, Eladamri’s Call, Solve the Equation and Open the Armory search for their respective card types. Imperial Recruiter uses the simulator’s printed power estimate for creatures with variable power.
- Wood Elves can find a nonbasic Forest. Knight of the White Orchid checks for an opponent with more lands before finding a Plains. Burgeoning responds to an opponent playing a land, including a play from the graveyard. Lands put into play by a search or Growth Spiral do not trigger it.
- Crucible of Worlds and Ramunap Excavator let the pilot spend an available land play on a land in the graveyard. Icetill Explorer also grants an extra play and mills on landfall. The pilot favors replaying a land when other choices score similarly.
- Aftermath Analyst mills three cards. With four spare mana and a land to recover, the pilot can sacrifice it. Both Analyst and Splendid Reclamation return the lands together tapped before resolving landfall. The pilot waits for recovered fetch lands to untap before using them.
- Goblin Anarchomancer and Goblin Electromancer reduce generic costs. Peregrine Drake untaps up to five lands. The pilot uses Dramatic Reversal in a main phase when a nonland permanent is tapped. Unwinding Clock refreshes artifacts during opposing untap steps, and Wilderness Reclamation refreshes lands at the controller’s end step.

## Creature tokens, counters and combat

- Bitterblossom makes flying Faerie Rogues and costs life. Ophiomancer checks for Snakes on every upkeep, including creatures with changeling. Loyal Apprentice needs a commander in play to make a hasty Thopter. Thopter Spy Network checks for an artifact at upkeep and draws once per player hit in each combat damage step.
- Felidar Retreat makes Cats until the pilot controls two creatures, then gives counters and vigilance. Cathars’ Crusade sees the whole group when multiple tokens arrive together. Mossborn Hydra doubles its counters on landfall. Steel Overseer taps before attacks when ready. Inexorable Tide proliferates on cast.
- Intangible Virtue improves creature tokens. Warleader’s Call boosts the team and deals damage on creature entry. Rising of the Day grants haste and extra power to legends. Goreclaw discounts creatures with at least four power and helps large creatures trample when it attacks.
- Champion of Lambholt excludes smaller blockers. Shared Animosity counts each related attacker once even when several types match. Changeling Outcast cannot block or be blocked. Taurean Mauler grows on opposing spells. Stormcatch Mentor gains prowess and discounts instants and sorceries.
- Elas il-Kor rewards other creatures entering and drains opponents when they die. Bontu’s Monument discounts black creatures and drains on any creature cast. Monologue Tax rewards an opponent’s second spell each turn. Old Gnawbone creates Treasure separately for each creature that deals combat damage to a player, so Xorn adds one per event.

## Removal and protection

- Mortify handles creatures and enchantments. Void Rend and Abrupt Decay bypass counters and ward, but still need legal targets. Decay checks mana value. Meteor Golem destroys an opposing nonland permanent on entry. Resculpt exiles an artifact or creature and gives its controller a 4/4 Elemental. Dispel counters only instants.
- The pilot prefers mana for Snuff Out and Dismember. It can pay life when short on mana. Snuff Out needs a Swamp for that option and cannot target black creatures. Bitter Triumph discards a spare card when available, otherwise it costs three life. The additional cost is paid before responses.
- Defile counts Swamps. Tragic Slip checks for a creature death during the current turn. The pilot uses toughness reduction when it expects a kill, including against indestructible creatures. Fleshbag Marauder accepts tokens, and Plaguecrafter also allows planeswalkers before requiring a discard.
- Selfless Spirit can sacrifice itself to protect other creatures from destruction or lethal damage. Fumigate counts creatures actually destroyed. Chain Reaction counts all creatures for damage, and Vanquish the Horde retains both white mana requirements after discounts.
- Kindred Dominance weighs the creatures each type would spare on both sides. Ruinous Ultimatum destroys opposing nonland permanents and lets death triggers see the simultaneous losses.

## Equipment and attack triggers

- Puresteel Paladin draws on Equipment entry and enables free equips with metalcraft. Hammer of Nazahn can attach Equipment as it enters. Historic permanents reduce the cost of Excalibur, Sword of Eden.
- Brotherhood Regalia grants ward and makes its wearer an Assassin. Champion's Helm and Flowering of the White Tree check legendary status for hexproof and ward respectively. Heraldic Banner favors colors among creatures in play, then considers the hand and commander.
- Bear Umbra untaps lands and Aqueous Form scries on attack. Trailblazer's Boots checks the defending player's nonbasic lands. The Reaver Cleaver makes Treasures equal to combat damage dealt to a player or planeswalker.
- On a hit, the pilot uses Mask of Memory only if at least one card will remain in the library after drawing two. Buster Sword can cast a supported eligible spell within the damage limit. Sword of Feast and Famine forces a discard and untaps lands. Sword of Hearth and Home searches for a basic land and favors blinking an owned creature with a useful entry trigger.

## Draw replacements and battlefield triggers

- Teferi's Ageless Insight and Alhammarret's Archive multiply extra draws, including cards drawn when everyone replaces their hand. The first card in each draw step is exempt. Archive also doubles life gain, including lifelink. The pilot declines Consecrated Sphinx draws that would leave fewer than two cards in the library.
- Mangara watches for each opponent's second spell and for multiple attackers sent at its controller or a planeswalker they control. Eidolon of Blossoms counts its own entry. Chasm Skulker gains counters per draw and leaves blue Squids with islandwalk when it dies.
- The pilot uses Teleportation Circle on an owned creature with a useful entry trigger or to clear burden counters from The One Ring. Returning the Ring does not grant protection. Warstorm Surge targets the weakest available opponent and uses the entering creature as the damage source.
- Ancient Copper Dragon rolls a seeded d20 on each combat hit to a player. Crashing Drawbridge grants haste before combat when it can help a new attacker. Wonder grants flying from the graveyard while its controller has an Island. Bastion Protector checks commander status, and Cruel Celebrant sees friendly creature and planeswalker deaths.
- Mana that may only be spent on certain spells or abilities is only offered for those. It isn't used on a cost with {X} chosen as an ability is activated.
- Strive spells always have one target. The Marches, and spells that let creatures be tapped to make them cheaper, are cast for their full cost.
- X that is paid with life, discarded cards or cards from a graveyard is as much as the pilot can spare: a third of its life, up to four cards while keeping one, or the whole graveyard.
- A creature that says it can't be activated too often without being sacrificed is simply stopped one short of that.
- An opponent's creature that's told to block does so if it legally can. One that "can't block this creature" can't block at all that turn.
- "You're dealt damage" sees combat and burn, not life lost some other way, and an opponent that "was dealt damage" is any that lost life.
- "Defending player controls" on an attack restriction has to be true of every opponent.
- When a cost says to tap artifacts or creatures, only creatures are tapped.
- Costs of {W}{U}{B}{R}{G} instead of a mana cost are paid whenever a spell would cost more than five.
- A turn with more than six thousand things to notice ends the game as incomplete, so no game can hang.
- "All damage dealt to you is dealt to this instead" and "prevent 1 of that damage" work for combat and for burn. Pariah goes on one of the pilot's own creatures.
- Galvanic Discharge pays just enough energy to destroy something, and nothing if it can't.
- Radiation mills at the start of a player's main phase, then costs a life and a counter for each card that isn't a land. "The chosen player" is an opponent.
- Charge counters go on the pilot's own artifact that already keeps some.
- Copying an activated or triggered ability happens as the pilot uses one that's worth the extra mana. A few very plain upkeep and entry abilities (draw, gain or lose a number) can't be copied or countered this way.
- Countering an activated or triggered ability happens when it's worth clearly more than the answer. As one mode of several on a modal spell, it's never the mode chosen.
- Mirage Mirror, lands and spells that make copies of "an artifact or creature" choose creatures. A creature only becomes a copy of something clearly better than itself.
- Yawgmoth's Will puts what wasn't played back into the graveyard at the end of the turn, and exiles what went there since.
- A copied enchantment or planeswalker token isn't made by cards that copy "that permanent".
- Spells that change a target use their mana cost, not their alternative cost. The ones that also change abilities change spells only.
- Mana filters that turn one mana into one of another color once a turn aren't used. Color changes are made when a card says so, but the pilot has no reason to cast a spell that does only that.
- Regenerating an artifact works on artifact creatures. A token that should enter blocking just enters.
- "Choose a creature type" for a one-off effect picks the type the pilot has the most creatures of. "First strike, vigilance, and lifelink: choose two" is always first strike and lifelink.
- "Half your starting life total" is 20. "One or more counters" on a permanent, where something doubles or adds to them, means +1/+1 counters on creatures.
- Creatures that hit with their toughness attack and block with it in mind.

### Shown to whoever picks the deck

Cards read by leaving part of the text out, or by doing it a simpler way, are listed under the deck as "Played with a shortcut". The list is worked out from how much of a card's wording the newest layer of rules drops. Older shortcuts are only written down on this page.

### Shortcuts in the eighth layer

- Heartstone only helps the pilot's own creatures. Oubliette exiles until it leaves. Unsubstantiate returns creatures only. A role model always gets a +1/+1 counter. Vastwood Hydra puts all its counters on one creature.
- An unusual discount ("costs less if…") that isn't understood is ignored, so the spell costs its full price. Permission to cast something as though it had flash is ignored in the same way.
- Abilities the pilot has no use for are read and never used: banding, changing a card's text, color or land type, filtering mana, exchanging a life total with a power.
- Battles are protected by the opponent who is worst defended, and go away if that player loses.
- "Target player" on an effect that hurts picks an opponent; on one that helps, the pilot. "Each player may" is taken when it helps the pilot.
- Votes and choices given to opponents have one fixed outcome, the likeliest one: Tyrant's Choice is always 4 life, Truth or Consequences is three cards and 3 damage, Seize the Spotlight is always fortune, and Fact or Fiction style piles are split evenly.
- Tyrant bids of life, Choose-a-number cards and dice without a use for the exact number become a middling amount.
- Effects that exile a hand or a card until something leaves, and cast something out of an opponent's hand, become a discard where the rest isn't understood.
- Angel's Grace stops the pilot's life from changing. Inkshield and Arachnogenesis stop all combat damage. Other one-sided fogs do as well.
- Vraska's −2 exiles and gives a Treasure. Ugin's Spirit draws when it leaves. Skrelv gives protection from a color. Serra's Emissary always picks creatures. Tezzeret's emblem only animates artifact creatures. Tasigur returns a random card.
- Goblin Charbelcher, Primal Surge, Standstill, Desecration Demon, Baneful Omen and Chalice of the Void do exactly what they say. Desecration Demon's opponents only pay with small creatures.
- Abilities that take any number of +1/+1 counters off a creature take all of them, and only when there are at least two.
- Wild Pair finds a creature that costs 3 or less instead of one with the same total size.

### Popular cards and commanders with shortcuts

Several hundred popular cards, most of them commanders, were added by reading their main ability and leaving out or simplifying a smaller one. The deck screen lists every one of these. The usual ways it's done:

- X that depends on something the reader can't measure becomes a typical number: for example a cost or a size worked out from something in the middle of a spell.
- "You may play that card for as long as…" conditions become this turn, or the end of the next one. Paying life for a spell instead of mana becomes paying mana.
- Melding, melding partners, companions, "read ahead", plotting discounts and similar extras are left out.
- Commanders that copy or reward each opponent or each player choose the outcome that's right with one opponent.
- Eminence that triggers as creatures attack only works from the battlefield.
- Not every choice on Kozilek's Command is used.
- Feather returns the spell at the next end step as written.
- Dice, Bobbleheads and d20 tables that aren't understood use a middling result.
- The least popular commanders are the loosest. Many of them do their main job on a simpler trigger or with a typical number, and leave out a second ability completely. Partner-style extras, "exiled with" piles, extra upkeeps, votes, clashes, guesses and copies of permanent spells are the parts most often simplified. A few examples: Sokrates draws a card for each side instead of preventing damage, and Obosh adds 2 damage instead of doubling it.
- Bello, Bard of the Brambles leaves mana rocks alone, so the pilot keeps its mana. Valgavoth casts at most two cards a turn from opponents' exile, paying life, and doesn't play lands that way. Jinnie Fay makes Cats before combat and Dogs otherwise, and only in place of small tokens.
- Counters can't be stopped from going on things, melding isn't supported because the card data doesn't include the finished cards, abilities that only change a card's type or an opponent's hexproof are left out, and Paradox-style extra upkeeps aren't supported.

### What the most popular shortcuts do now

About forty of the most played cards that used to be approximated now do what they say: Laelia, Malcolm, Gix, Ulamog the Defiler, Plargg and Nassari, both Kefkas, Fandaniel, Abdel Adrian, Zada, Lord of the Nazgûl, Sephiroth, Florian, Neheb, Locke, Old Stickfingers, Kellan the Kid, Zara, Roxanne, Tibalt's Trickery, Commandeer, Desertion, Terastodon, Valakut Exploration, Ancient Brass Dragon, Hit the Mother Lode, Improvisation Capstone, Volatile Stormdrake, Mizzix's Mastery, Hostage Taker, Hurl Through Hell, Abstruse Appropriation, Replicating Ring and Nissa, Who Shakes the World. What's left to the pilot is how it chooses:

- Plargg's opponent takes away the best spell. Fandaniel's opponents give up a creature only when the life loss would be 6 or more, or fatal.
- Gix discards cards the hand can spare. Volatile Stormdrake swaps only for something better than itself.

About 340 more were made exact on December 25, 2026, half of them commanders. Among them: Mechanized Production, Necromancy, Dance of the Dead, Expropriate, Villainous Wealth, Mimic Vat, Astral Dragon, Lim-Dûl's Vault, Aminatou's Augury, Avatar's Wrath, Wedding Ring, Tragic Arrogance, Selective Obliteration, Reins of Power, Tasha, Balor, Consuming Tide, Mirri, Mari, Gonti, Breena, Hazel, Yedora, Slicer, Yes Man, Golbez, Faramir, Oona, Kotis, Maralen, Zurzoth, Lonis, Satya, Yusri, Azula, Keranos, Etrata, Yisan, Osgir, Geth, Davros, Kain, Arna, Jon Irenicus, Sothera, Displaced Dinosaurs, Karn, Scion of Urza, Quintorius Kand, Dream Harvest and Make an Example. Each has its own rule in `deed()` in `interpreter.ts`, reached from the card's words in `refrains.ts`. Three things work for every card that says them:

- A card that can begin the game on the battlefield does, when it's in the opening hand. The Chancellors that do something at the first upkeep do that too.
- "No more than one (or two) creatures can attack" and "can block" are limits, not a price.
- "Your life total becomes" changes the life of the player it names.

What the pilot decides for itself on these cards:

- Votes and choices made by opponents are simple. With Expropriate an opponent votes for time only when its best permanent is worth more than an extra turn. With Ensnared by the Mara an opponent above 18 life takes the damage.
- "May" effects that would hurt are skipped: Lim-Dûl's Vault stops at 12 life paid, G'raha Tia keeps 8 life, and Slicer turns into a car when there's only one opponent.
- Cards with several prices (Tifa's and Cloud's Limit Breaks) use the dearest one there's mana for.
- Extraplanar Lens counts any land with the basic type, not only lands with the same name. It's still listed as a shortcut.

Later on December 25 about 380 more followed, most of them commanders. Among them: Mycosynth Gardens, The Darkness Crystal, Agatha's Soul Cauldron, Ugin the Ineffable, The Skullspore Nexus, Port Razer, Lazotep Quarry, Thorin, Jacob Frye, Blitzwing, Zedruu, Quintorius Loremaster, Strago and Relm, Narset Enlightened Master, Emissary Green, Volo, Yidris, Vaevictis, Neriv, Iroh Tea Master, Brenard, Zenos, Bumi, Terra, Garnet, Arwen, Goldberry, Shredder, Toralf, Olivia, Valki, Hofri, Kethis, Lobelia, Frodo, Black Panther, Niko, Inalla, Arahbo, Winota, Altaïr, Vren, Medomai, Cecil, five Myojin, Missy, Winter, Sarulf, Mysterio, Mathas, Obzedat, Leonardo da Vinci, Megatron, Lorcan, Zimone, Queen Kayla, God-Eternal Kefnet, Kathril and Edea. Popular cards that aren't commanders include Screaming Nemesis, Turnabout, Mnemonic Deluge, Surge to Victory, Cloudstone Curio, Orzhov Advokist, Court of Vantress, Worldwalker Helm, Master Biomancer, Lux Artillery, Reckoner Bankbuster, Mechtitan Core and Norn's Decree.

These work for every card that says them:

- A card that names a kind of permanent that isn't a creature (Equipment, Aura, Saga, Vehicle, Desert, Gate) sees every one of them. Until this change it only saw the ones that were creatures, or whose name was the kind, so "Whenever an Equipment you control enters" did nothing.
- "Eminence" at the beginning of combat, and when a creature enters, works from the command zone.
- "Whenever a player loses the game", "is dealt excess noncombat damage", "you draw your first card each turn" and "the first ability of a creature you activate" are noticed.
- "If you would create one or more Treasure tokens, create an additional one" and an attack that costs mana for each counter on the attacker are rules, not triggers.

What the pilot decides for itself on these cards:

- A choice made once, as a card enters, is always the one that suits the pilot: Mirrodin Besieged makes Myr, and Tiller Engine untaps the land. Cloudstone Curio returns at most one permanent a turn.
- Guesses (Gollum, The Seventh Doctor) are an even chance. With Círdan everybody votes for themselves about four times in five.
- When an opponent may draw a card in exchange for peace (The Second Doctor, Willie Lumpkin), it does when its creatures aren't much of a threat. The ones it has then don't attack that player on its next turn.
- Damage "divided as you choose" can all go to one target. An ability that is only useful in answer to an opponent, such as making a creature indestructible, is used on the pilot's own turn if at all.
- An effect that lets the pilot cast "from among" cards in a graveyard this turn moves them to exile for the turn, and puts back what wasn't cast.

That evening about 290 more followed, some 250 of them commanders. Among them: Asmodeus, Starscream, Serra Paragon, Conduit of Worlds, Carth, Hawkeye, Fated Firepower, Kiora, Acererak, Skullbriar, Garth One-Eye, Karona, Garland, Alaundo, Obosh, Rukarumel, Maralen, Evelyn, Volrath, Merieke, The Rani, Taskmaster, The Mimeoplasm, Liesa, Dargo, Ivy, Taigam, Zilortha, Master of Cruelties, Phyrexian Vindicator, Reflector Mage, Sludge Monster, Out of the Tombs, Haunted One, Doomsday, Isareth, Darigaaz, Ashling, Shang-Chi, Olinda, Niv-Mizzet Reborn and Kylox.

Later that evening about 410 more followed, some 270 of them commanders. Among them: The Golden Throne, Omo, Eluge, Shelob, Sen Triplets, Kira, Esix, Neera, Mr. House, Pramikon, Reed Richards, Kadena, Yarus, Lazav, Magar, Codie, Intet, Gorex, Saruman of Many Colors, Preston Garvey, The Fantastic Four, Lady Loki, Stangg, Halfdane, Hazezon Tamar, Pako and Haldan, Sol'Kanar, Kotose, Livio, Mardu Siegebreaker, Possibility Storm, Leyline of the Guildpact, Solemnity, Unbound Flourishing, Currency Converter, Ugin's Labyrinth, Mazemind Tome, Dino DNA and Oblivion Stone.

These came with rules that hold for the whole table: being the nearest opponent matters under Pramikon, landwalk can be switched off or on for everybody, a creature can be protected from every mana value but one, a color can be every color, permanents can count as artifacts or enchantments, tokens can turn into copies of something else as they arrive, counters can be forbidden, and a card can come back as an artifact that isn't a creature anymore.

A few choices belong to the pilot and are made simply: a creature spell with flash is still cast in its own main phase unless it counters something, a card name or a color is chosen from what has been seen, an opponent dividing cards gives the pile that looks worse, and an exchange of text boxes is never made.

On the afternoon of December 25 another 200 or so followed. Among them: Knowledge Pool, Memory Jar, Lich and the cards like it, Transcendence, Phyrexian Unlife, Undead Alchemist, Kaho, Zirilan, Georgiou, Warp World, Emergent Ultimatum, Paradoxical Outcome, Xanathar, Grothama, Ketramose, The War Doctor, The Tenth Doctor, Nissa, Worldsoul Speaker, Falco Spara, Iroh, Avatar Aang, Imodane, Taii Wakeen, Leori, Ulalek, Verrak, Ashnod the Uncaring, Firebender Ascension, Aboleth Spawn, Delay, Mirrorform and Finale of Promise.

They brought more rules for the whole table: some cards let a player go on at 0 life or less, cards going to exile are noticed wherever they came from, time counters on suspended cards can be hurried along, spells can be paid for with energy or with a counter off a creature, and an ability can be copied because of what was paid for it.

About 90 more came that evening: Out of Time, Hive Mind, Nine Lives, Temporal Extortion, Confusion in the Ranks, Role Reversal, Polymorph, Divergent Transformations, Danse Macabre, Soulfire Eruption, Fall of the First Civilization, Cyclone Summoner, Curse of Unbinding, Sin Prodder, Protection Racket, Comet, Stellar Pup, Aether Refinery, Izzet Generatorium, Myr Welder, Transcendent Dragon, Smirking Spelljacker, Liliana, the Last Hope, Kamahl's Will, Legion's Initiative and Ugin's Nexus among them. Creatures can phase out for as long as a card stays, and a card can have what the cards exiled with it could do.

Later that evening about 250 more came, 40 of them commanders: Tyvar, Yurlok, The Red Terror, Matoc, Chorus of the Conclave, Coram, Mairsil, Kurkesh, Captain Kirk, Q, Itazura, Ultima, Ojer Axonil, Firesong and Sunspeaker, Flamewar, Cyclonus, Mila and Kai Winn among them. The backs of some 55 two-sided cards work now where only the front did. Other cards: Tangle Wire, Thieves' Auction, Scrambleverse, Pox Plague, Tombstone Stairwell, Panoptic Mirror, Prototype Portal, Mass Polymorph, Conflux, Second Sunrise, Spelltwine, Azor's Elocutors, Angel's Trumpet, Harsh Mercy, The Creation of Avacyn and Wizard's Spellbook.

Unspent mana can hurt, damage remembers what dealt it, and a crafted card remembers what it was made from. Cards that waterbend for {X} pay with mana only, never by tapping artifacts and creatures.

Christmas night brought about 250 more, 61 of them commanders. The seven pairs of cards that meld do so now: Gisela and Bruna, Graf Rats and Midnight Scavengers, Hanweir, Mishra, Titania, Urza, and Vanille and Fang. The card list only has the halves, so what they make is written out in `melds.ts`, and both halves go where the whole goes. Creatures can step in front of damage (Opal-Eye, Razia, Hazduhr, Daughter of Autumn, Avacyn, Kurbis), and Dralnu and Sekki pay for it in their own way. That choice is made as the damage would land, when it saves something worth more.

Later that night another 270 or so followed, most of them popular. Gideon, Kaito and Grand Master of Flowers get up and fight. Vehicles remember who crewed them (Golden Argosy, Mindlink Mech, Mighty Servant of Leuk-o, Subterranean Schooner). Instants and sorceries can be used from the graveyard when they say so, or answer something cast while they lie there (Ugin's Binding, Kozilek's Return, Gollum's Bite). Planeswalkers notice being hurt (Chandra, Fire Artisan and Vraska the Unseen). Assimilating and hone counters work, and so do the votes on Tyrant's Choice, Bite of the Black Rose and Sail into the West. Ashaya and Toph turn creatures and artifacts into lands, Spellskite takes what was meant for something else, and Treasure Nabber borrows what an opponent taps. A search for rules that no longer matched any card turned up nine that had quietly stopped working after the wording was tidied, among them Spider-Verse, Fin Fang Foom and Loki Laufeyson. They work again.

Past midnight about 180 more were done, including the last shortcuts among the 2,000 most played cards. Angel's Grace is cast when an attack would end the game, and the next lethal damage leaves its owner at 1. The Aetherspark attaches to a creature, can't be attacked while it's there, and grows with that creature's combat damage. Sundial of the Infinite and Obeka end the turn just before anything borrowed for it has to go, and Obeka can cut an opponent's turn short before combat. Counterspells that cost less, or more, against some spells pay the right amount (Mystical Dispute, Wash Away, Brush Off, Not of This World). The second half of a split card can have an X in its cost, and the spells that prepared creatures cast can too. Cards come back from the graveyard for their own price (Vengevine, Scrapheap Scrounger, Ichorid, Nether Shadow), and Umbilicus asks for 2 life first.

Also: Koh, Loki, Orvar, Feather, Riku, Zevlor, Absorbing Man, Glissa Sunseeker, Rubinia, Tetzimoc, Emrakul, Edgar, Selenia, Jandor, Pox, Nissa Worldwaker, Koth, Wrath of the Skies, Sanctum Prelate, Archon of Valor's Reach, Omen Machine, Magister of Worth, Pandemonium, Goblin Charbelcher, Indomitable Creativity, Moment of Reckoning, Ashiok, Wild Pair and Rally the Ancestors.

Before dawn on the 26th about 330 more were done. Among the 5,000 most played cards only Teyo, Geometric Tactician, Repulsive Mutation, Wyll's Reversal and Expansion // Explosion still take a shortcut, and sixteen more commanders read exactly. Selfless Squire is flashed in when an attack would hurt and grows by the damage it stops. Swift Reconfiguration turns an opposing creature into a Vehicle that needs crew 5, and gives it back when it leaves. Hazel's Brewmaster lets Foods use the abilities of the creatures it exiled. "Waterbend" is paid for with idle creatures and artifacts. Plan, time and coin counters are counted one by one (Regenerations Restored, Claim the Kingdom, Glorious Purpose, Wishing Well). Bids, votes, dice and coin flips really happen (Illicit Auction, Pain's Reward, Vault 11, Goblin Assassin, Valiant Endeavor). Leonin Arbiter asks {2} for a search, Ugin's Nexus stops extra turns, and Sanctum Lurker keeps planeswalkers at 0 loyalty.

One mistake was found and mended on the way: eight cards that deal damage by a rule of their own (Arena, Grothama, Ravaging Blaze and others) said so in the log but left the creature unharmed. They now deal it, with protection, shields and "whenever this is dealt damage" taken into account.

On the morning of the 26th about 160 more were done, and going through what the engine never did turned up faults that touched many cards at once. "Creature or Vehicle", "artifact or Dragon" and the like used to ask for both, so about 60 cards (Magda, Skullport Merchant, Circuitous Route) found or hit almost nothing; now either one counts. Creatures that are Sagas ("Summon: ...") tell their chapters and are sacrificed after the last. Extra combats from spells cast after the first one happen. The legend rule is enforced. Harmful effects on "each creature target player controls" aim at an opponent. An ability that costs only a tap is used even for 1 damage. "Artifact, enchantment, or creature with power 4 or greater" hits artifacts. The count of cards with shortcuts is also stricter now: a card whose rewrite loses any number counts as a shortcut, which added about 100 that had been missed; about half of those were then done properly.

Around noon on the 26th the count of shortcuts was made much stricter: a card now counts if its rewrite drops two words of substance or any number, where it used to take four words. Under that count the version before had 14 shortcuts in the top 2,000 and 98 in the top 5,000, not 0 and 3. About 150 cards (plus some 85 with morph) were then done properly. "When this creature is turned face up" had been left out on purpose for about 100 morph, megamorph and disguise cards without being counted; it now happens, and the pilots play such creatures face down when it pays (17 cards that counter, copy or redirect a spell as they turn up still don't do that part, and are counted). Hydro-Man, Arixmethes and Arvinox stop being creatures when they should. Uba Mask, Ward of Bones, Painter's Servant, Immerwolf, Fluctuator, Disruptor Flute and Equipment with a minimum work as rules. Attractions, and cards that no format allows, come last.

In the afternoon of the 26th day and night became something every card can see: they turn over by the usual rule whenever anything on the table cares, some cards turn them by hand, and ten cards act when it happens instead of at their controller's upkeep. A spell remembers what paid for it (which creatures, which snow lands, which artifact), so Inga and Esika, Blood on the Snow and Shadow the Hedgehog look at the real payment. Mana can come from taking -1/-1 counters off or from exiling cards out of the graveyard, and lands can make only the colors shown by Gates, buried legends or the cards they exiled. A card can end the turn: nothing more is cast at sorcery speed and there's no combat. Damage can be doubled to one player until a turn comes round again. About 210 more cards play by their printed text, over a hundred of them commanders. Still simplified, and counted as such: spells that cost less for an extra payment (bargain, behold, offering) often ignore the discount.

That evening the last of the 5,000 most popular cards stopped being a shortcut, by the program's own count, which only notices words and numbers that go missing. Combat learned to charge for blocks, to turn prevented damage into tokens, and to remember what each creature is blocking. Return the Favor changes the target of a spell aimed at its controller. An X spell on the far half of a split card now keeps its X; before, it was paid for and did nothing. Which creatures died this turn is now remembered at every table. Before, that only worked while something on the battlefield cared about creatures dying, so some 35 cards that bring back what died this turn often found nothing. Offering costs, copies of activated abilities by Return the Favor and wishes from outside the game are choices the pilots always decline.

Later on the 26th most of what was left in the 5,000 to 15,000 band was done, about 330 cards. New rules that several cards share: time travel moves the counters on suspended cards; every vote is remembered, so cards that care who voted for what can act; losing a coin flip, a die landing on its highest side, a Saga gaining a chapter, a permanent turning over and a creature tapped for teamwork are things a card can wait for; a creature lying face down can be turned up to counter a spell; a spell can be made cheaper by giving something up as it's cast (bargain, offering, +1/+1 counters); a foretold or madness card can choose its own X; mana can be kept for turning cards face up, for costs with {X} or for one kind of ability; and nobody can lose while Abyssal Persecutor stands. Karn Liberated really restarts the game. Still approximate: Attractions and stickers aren't played, and pilots skip some options that seldom matter (changing a color or a creature type, undoing an attack, taking back their own stolen permanents).

The evening of the 26th did about 200 more cards. Creatures that can block more than one attacker now do, and share their damage among what they block. New rules that several cards share: lands, enchantments and artifacts can all be creatures at once; a fog can leave out some creatures, and a creature can take the damage meant for everyone else; a land can become an Island for as long as something says so; a card can care about the most damage one source has dealt this turn, about cards going into a library, and about scrying; upkeeps can be skipped; damage can be paid out of a library. The color a card asks for as the deck is made or as it enters is the one the deck has most of. Before casting one of those fogs, a pilot adds up what each creature would do.

The 27th fixed a gap that ran across many cards: ward is now paid whenever an ability points at a creature, not only when a spell does, and an ability that can't pay is countered. About 150 more cards play as written. New shared rules: a creature can have protection from every opponent (it can't be targeted, blocked or damaged by their things); a permanent can work "for as long as it remains tapped", and the pilot then never untaps it, so the hold lasts until the permanent leaves; a creature or player can be protected from one color for a turn; damage to a player can be halved, paid out of a library or graveyard, or traded for life; tokens made for an opponent can go to somebody else; lands can make only one color for a turn; a planeswalker being attacked can be noticed; a clash that is won counts; and a modal spell with one mode nobody here can read is played with its other modes and marked as simplified, instead of being left out. Negative printed power is read.

Later on the 27th, about ninety more one-off cards in the 15,000s and 16,000s were read for real: Words of Wind and Worship, Noetic Scales, Doom Foretold, Liliana's last ability, Drain Life, Vanish into Memory (the creature comes back at the next upkeep and the caster discards), Broadcast Takeover, Weird Harvest, Treasure Hunt, Swans of Bryn Argoll (damage becomes cards), Spirit of Resistance, Purity, Battletide Alchemist and Pyromancer's Gauntlet (all applied inside the damage step), among others. Mentor's Guidance only scries and draws; its copy is not made yet.

On the 28th every card in that last batch was watched, not only a dozen, and
that found eight that were wrong. Noetic Scales, Doom Foretold, Wick's Patrol,
Seasoned Cryomancer and Auratouched Mage never used their new rules, because
the pattern didn't match the card's real wording, so the old simplification ran
instead. (They were still counted as simplified.) Swans of Bryn Argoll only
worked outside combat, Words of Wind could return itself, and Answered Prayers
said nothing. All are fixed. Patterns are now built from each card's own text,
and a check lists any rule that no card uses. About eighty more cards were
read, among them Chains of Mephistopheles, Zur's Weirding, Storage Matrix,
Konda's Banner, Spirit-Sister's Call, Infernal Tutor, The Rack and Emrakul's
Evangel.

From the night of the 28th, cards with an effect nobody else has live in a
table of their own. `scripts/swaps.txt` says which lines of a card are swapped
for which entry, `scripts/swap.py` builds `src/playtest/swaps.ts` from it and
the card's exact text, and `src/playtest/oneoffs.ts` holds the entries, one
short piece of code each. If a card's text is ever reworded, the swap no longer
matches and the older reading is used. Every new entry is watched in a few
games as it's added. Some only matter in a spot that never came up in those
games, so they have been read and type-checked but not seen.

By the end of that night the table held just over 3,000 cards. Cards whose only unread
line is about drafting ("as you draft a card") are played without it, as if
they were never drafted.

Some choices worth knowing about. Wishes find nothing, because there's no
sideboard in these games. Prevention spells are used against an attack, not
against burn. A few triggers that the engine has no moment for ("whenever a
land becomes tapped", "whenever you gain life, instead…") are settled at the
end of the turn, with the same result.

On the evening of the 28th the last 428 cards were read. Many of them needed a
rule that several cards share, and those live in `src/playtest/encores.ts`:

- **Banding** and "bands with other". The app used to pass over these lines
  without doing anything and without saying so, which was a mistake. Creatures
  now attack as a band and are blocked as a group, and the player with the band
  divides the damage, when attacking and when blocking.
- **Choosing new targets** for a spell on its way, on either side.
- **Spell damage that is prevented, moved or turned back** on whoever cast it.
- **Copying a spell** as it's cast, or onto other creatures it could be aimed at.
- **Changing a color, a creature type or a word** on a card.
- **Crafting**, turning the order of play around, taxes on attacking, stopping
  regeneration, exiling an opening hand with Serum Powder, and mana that can
  only be spent on some spells.

By the program's own count no card is played with a shortcut or left blank any
more, apart from the ones named under "What still isn't played". That count
notices words and numbers that go missing. It can't tell whether a pilot uses a
card well, or whether an entry has a mistake in it. All 428 were played in
games without errors, but roughly a hundred of the new entries wait for a spot
that never came up there, so they have been read and type-checked, not seen.

Pilots seldom use cards that only change a color or a word, and never use a few
abilities that would rarely be right. When a card gives an opponent an optional
choice, some pilots always say no.

Where a card asks for a choice (a name, a color, a pile, a vote), the pilot
makes it, and says so in the log. Mentor's Guidance now copies itself.

Three limits to know about. Verrak and Ashnod copy an ability only after it has happened once. Ranar goes by whose turn it is when a permanent is exiled. Vexing Puzzlebox rolls its die or taps for mana to spend at once, and Hex Parasite always pays mana, not life.

These work for every card that says them:

- "When you cycle this card" happens. Until this change the pilot cycled the card and nothing more, though the app said the card was fully played. Cards that cycle for {X}, like Shark Typhoon, can be cycled too.
- "Escapes with counters", "split second" (nothing can counter it) and "can't be blocked by more than one creature" were passed over in the same way, and now count.
- A creature that may assign its damage as though it weren't blocked does so, unless the blocker is worth more.
- Casting from the graveyard can take life, lands or other cards, and can be limited to what went there this turn.
- Creatures can have an extra type because of something else in play, wherever the card is.
- "If a source would deal excess damage", "you become the monarch", "an opponent gains control of a permanent from you" and "drawing with an empty library" are noticed.

More that the pilot decides for itself: Squall chooses his own power, votes at the council go against whoever called it, Doomsday is only cast with a card that wins from an empty library, dredge and read ahead are never used, and "any number" is what looks worth it at the time.

### Cards nobody plays much

The cards beyond the most popular ten thousand used to be the loosest in the
app, and were matched by their wording to something close. Since the 28th they
play by their printed text like the rest. If a card's wording is ever changed,
the older, looser reading is used until it's read again, and a deck then names
it under **Played with a shortcut** or **Stand-ins**.

Things done the same way for many cards:

- An Aura on a land, an artifact or a planeswalker is an ordinary enchantment with its effect on its own. A land that would become a creature is a creature token instead.
- A creature whose size can't be worked out has a fixed, typical size. A cost or effect with {X} in an unusual place uses a typical number.
- "From outside the game" finds nothing, because there is no sideboard.
- A double-faced card whose other side can't be read stays on its front side.
- The drafting line on a draft card does nothing in a game, so leaving it out loses nothing.

### What still isn't played

About sixty cards out of the whole catalog, left for last on purpose. They are named under "Simplifications":

- Attractions, which live in a deck of their own, and the cards that open or visit them.
- Stickers, and the cards whose name has a blank to put one on.

### Other ways to play a card

These are paid for and used like any other choice: dash, blitz, evoke (with mana or by exiling a card), warp, spectacle, surge, prowl, freerunning, madness, foretell, plot, miracle, escape, jump-start, retrace, harmonize, mayhem, ninjutsu, sneak, prototype, impending, rebound, morph, megamorph, disguise and web-slinging. Cards that give one of these to other cards work too.

- The pilot plays a card normally when it can, and uses another way when it can't, or when that way is clearly better. Foretell and plot are only used on cards it can't cast this turn.
- Ninjas come in when an attacker isn't blocked, for as much mana as is left at that point. The attacker returned is the one that costs least to lose.
- A creature cast with impending is asleep for the right number of turns, using stun counters.

### The rest of a card

One card can be several things, and the pilot now chooses between them:

- **Adventures** are cast first when they do something useful, even if the creature could be cast instead. The creature then follows from exile.
- **Split cards** are cast as whichever half does more, or the half there's mana for. A half with aftermath is cast from the graveyard later.
- **Modal double-faced cards** can be played as either face from the hand. From the command zone it's always the front.
- **Overload, cleave and awaken** are paid when there's mana for them and the result is better.
- **Gifts** are promised when what the pilot gets is worth more than what the opponent does.
- **Bestow** puts the card on the best creature that can attack. It becomes a creature when that one leaves.
- **Mutate** makes one creature with the better size of the two and everything both can do. Both cards leave together. The number of times it has mutated isn't counted.
- **Emerge** sacrifices the least useful creature. **Devour** eats small creatures with nothing to say, and never tokens bigger than 2 power. **Cipher** goes on the creature most likely to get through. **Transmute**, **outlast** and **reinforce** are ordinary abilities.
- Pithing Needle and similar cards name the opposing permanent in play with the most activated abilities, and nothing if there isn't one.

A half or face that can't be read isn't used, and the card is listed as played with a shortcut. The other side with {X} in its cost isn't used either, and neither is a counterspell on an Adventure or in a second half.

### Searches and stolen turns

- Aven Mindcensor, Stranglehold, Ashiok, Leonin Arbiter, Mindlock Orb and Shadow of Doubt stop or shrink searches. Nobody pays Leonin Arbiter's cost.
- Opposition Agent takes cards that would go to the searching player's hand. Lands put straight onto the battlefield aren't taken.
- A player whose turn is controlled casts nothing and plays nothing. With three or more players, their creatures attack someone other than the player in control. Emrakul's extra turn afterwards does happen.
- Deflecting Palm and similar cards stop the biggest attacker and send its damage back.

Ramp spells such as Rampant Growth and Cultivate used to find their land without
counting as a search, so cards that watch for searching missed them. They count
now, once each.

## Watching the pilots

On the 28th, sixteen realistic Commander decks were played against each other
and the games were read turn by turn, looking for things no person would do.
What changed:

- Attackers split up. Only as many as it takes go for a planeswalker, and when
  one player is as good as dead the rest go for somebody else, all in one combat.
- A commander with four or more in tax waits when two or three cards from the
  hand would do more.
- Tokens aren't thrown away for a scry or a point of life unless something
  gains from it. Four-mana removal isn't spent on a 1/1.
- Board wipes compare what everybody would lose. Rituals and Past in Flames
  wait for something to spend them on.
- At a table of three or four, small burn waits for a creature, a planeswalker
  or a kill. A player with several planeswalkers counts as a threat.
- Removal goes around an active Mother of Runes or Giver of Runes.
- Optional draws stop when the library is thin, and a deck that draws for every
  card it plays slows down in time.
- A player can fill the table (250 creatures) and the game goes on.
- Generic costs are paid with the mana the hand needs least, so a tax no longer
  taps somebody's only Forest.
- The same card isn't cast over and over when nothing comes of it.

Rules that were wrong and are fixed: "mana value X or less" on effects that hit
everything (Pernicious Deed, Ratchet Bomb, Ugin), cards exiled "until the end of
your next turn" (Prosper, Light Up the Stage), and cards that return themselves
from the graveyard untapped.

A second round that day used eight more decks (tokens, artifacts, Zombies,
Auras, mill, big creatures, politics, counters) and a count of every card, turn
by turn, in a few hundred random games. Fixed:

- Equipment knocked off a creature (Disarm, Fulgent Distraction and the like)
  left the game. It now lies unattached on the battlefield.
- A creature used up twice for one cost could take another creature with it.
- Damage "divided as you choose" on an attack (Inferno Titan) also hit the
  creature dealing it when it was aimed at a player.
- What an ability is going to sacrifice isn't burned first to pay its mana.
- Counters aren't taken from creatures that would die without them.
- Cards that watch for lands are cast before the land. X spells that make things
  wait for a bigger X, and convoke, improvise and delve make X bigger.
- Sylvan Library, Glimmervoid, Gilded Goose and "tap target creature" are used
  with more sense.
- On the watch screen, a land or artifact that is a creature for now is shown
  once, and copies of artifacts are marked as tokens.

Then four new decks (Gishath, Kaalia, Meren, Niv-Mizzet) were pasted into the
published app and watched on its own screen. That turned up:

- Removal is weighed against what it would hit. Beast Within or Chaos Warp no
  longer goes on a mana rock or a token while there's a good creature to cast.
- A creature given protection in response survives an ability of that color.
- Whatever gains from every spell (Talrand, Guttersnipe) comes down first.
- First-strike damage reads as damage, not "No damage gets through."
- Nobody attacks into protection from everything (Teferi's Protection) for no
  reason, and Akroma's Will waits for creatures worth it.
- Marauding Raptor and Polyraptor set each other off for ever and nobody can stop
  them. Pilots avoid it, and if it happens the game is called a draw.

On the 29th the pilots were measured instead of watched. New pilots played old
ones with the same decks and the same shuffles, each deck going to each side in
turn, so only the choices differed. The decks were random two-color piles of
real cards. What changed:

- Creatures are cast before most other things for the same mana, and mana rocks
  and ramp come first only in the first three turns. This was nearly all of the
  gain.
- With one opponent left, attacks accept more trades and a little more risk.
- Removal looks at what a creature does, not only its power: how close a
  commander is to 21 damage, what it's carrying, whether it just comes back, and
  how well its owner is doing.
- Counterspells aren't spent on one-mana spells (two-mana ones at a bigger
  table).
- Lands that enter tapped go down when the mana isn't needed that turn.
- Mystic Remora is let go once it takes more than a third of the mana.

Two players: the new pilots won 55% of 1,999 games on shuffles not used for
tuning (give or take 1.6). Four players: 25.6% of 1,997, where 25% is even, so no
gain that can be told from luck. Bigger tables are still the place to look.

Tried and dropped, because they won no more or won less: working out the best set
of spells for the turn's mana, stricter and looser mulligans, racing by counting
turns to a win, scoring creatures by their size and abilities, and going harder
for whoever is ahead or nearly dead.

These are still rules of thumb. Nobody plans two turns ahead, bluffs, or makes deals.
