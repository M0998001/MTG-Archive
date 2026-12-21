# Commander Playtest preview

Open Playtest in the bottom tabs or desktop rail. Pick a saved Commander list or a sample for A. Choose a saved deck or generated strategy and bracket for each remaining seat. Use the disclosure below a deck to check its exact contents before simulating. No login is needed. Playtest reads lists and deck versions without writing to the collection.

## What to try

- Choose one table to watch an automated game. Skip to the report, review an elimination or scrub through the log. Pausing the replay changes only what you see.
- Select 10, 50 or 100 games for a fixed table with rotating starts. Compare the current list with a saved version or another list using the same opponent decks and shuffle seeds. Only pairs with two completed outcomes count. A zero observed difference does not prove equivalence.
- Select Gauntlet for ten head-to-head games against each opponent or Tournament for ten per pairing. Each player starts five games per matchup. Replay seat labels refer to that duel.
- Returning to setup retains the lineup while the screen is mounted. Leaving Playtest discards the session. Pause and resume a batch before navigating away.

## Limits

This is a small local model. It does not implement the full Magic rules. The pilots are scripted and lack negotiation, general priority decisions, multiple blockers per attacker, and complex combo planning. Selected counters respond to spells. Instant removal normally waits for a main phase. Commander returns and blockers are automatic. Mana availability is tracked with coloured sources and generic mana for the supported mono-colour pool. Off-turn decisions use the budget left unspent. Cards without dedicated implementations are disclosed before play. Simplified mode pools colours, substitutes coarse effects or ignores unsupported abilities. Treat all such results as illustrations. No bracket is calibrated to real tables. The goal is to compare behaviour under controlled conditions.

Generated lists use three repeated-card exceptions, Hare Apparent, Rat Colony and Persistent Petitioners. The generator changes the mana base, support cards and share of the central card. It checks format legality and Archive’s bracket floor. It does not consult a live combo database or guarantee tournament strength. Generated decks require the full card catalogue. The small app development fixture lacks those cards.

A worker bundled into the offline shell runs the games. Each game ends after at most 60 rounds. Timed-out games have no winner. No run history, account data or card art is sent to a simulation service.

## Developer checks

Run the existing typecheck, build and tests. The Playtest tests exercise the generator with fixed fixtures, the sample card catalogue, identical pairs, counterspells and table sizes. The browser walkthrough in test/e2e.mjs imports a sample Commander list and exercises the worker and report. Before public release, run that walkthrough in Chrome and WebKit, verify the full catalogue on device, and test a Home Screen launch offline. Inspect memory, responsive labels and VoiceOver with a four-seat replay. Keep card handlers and tests together when expanding the supported pool.
