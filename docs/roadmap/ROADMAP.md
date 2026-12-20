> Where this stands is in TASKS.csv and ACCEPTANCE.csv. One thing here is out of date: the app has three tabs, not five, at the owner's request. Decks are a section of Collection, and scanning is part of Search & add.

# MTG Archive

## Development roadmap for Claude

19 December 2026   /   iPhone first   /   Eight phases   /   main at 17b1015

> Start with recovery and clear destinations. Then teach Archive which physical copies are available. Use that answer everywhere a player builds, lends or trades. Finish with the same collection on a larger screen.

### Delivery order

Phase | Owner outcome | Scope
--- | --- | ---
01  Recovery | Undo yesterday’s edit and know where a backup lives. | Large
02  Adding cards | Know exactly what a scan or import will change. | Medium
03  Organisation | Find one tagged copy and pick cards in shelf order. | Medium
04  Physical decks | Build, lend and dismantle without counting a copy twice. | Large
05  Deck advice | Find playable lists and legal swaps from available cards. | Medium
06  Trading | Compare a private wishlist with a friend’s live offers. | Large
07  Offline use | Take chosen decks to a venue without reception. | Medium
08  Desktop companion | Organise, compare and edit the same data in a browser. | Large


### How Claude should use this plan
Work in order, one releasable change at a time. Begin each phase by comparing the current branch with the pinned source. If a workflow already passes its acceptance cases, retain it and record evidence. If only a failure path is missing, change that path first.
Medium means coordinated changes in an existing workflow. Large means new persistent state, a trust boundary or a major layout. These are planning estimates. Split large phases into the numbered increments below.

### First assignment
Run the current suite, reproduce the recovery and scan cases on disposable data, and begin 01.1. Keep existing cards readable throughout. The design files illustrate outcomes with fictional collections. They are not screenshots of the live service.
---

# What already exists

## Six commits beyond review 8
The pinned source is 17b1015a0ff9ec34cf7dc45eb19caf6822e933b6. The earlier review covered 92a3de5. The first three commits reached 713ad04. Three more changed the adding workflow and Safari styling. Keep the following work.

Area | Evidence in the repository | Decision
--- | --- | ---
Import and restore | test/recover.test.ts covers names resembling headings, blank lines, notes, deck references, foil goals and set filters. | Retain these tests. Reopen an old finding only with a failing example.
Adding cards | src/ui/add.tsx shares Dest, DestSelect, AddCardsSheet, addOne and homeFor. Scan.tsx supports a deck and optional logging. | Keep all three input routes. Fix stale destinations in 02.
Physical storage | core/places.ts, ui/locate.tsx and ui/dividers.tsx support 4, 9 or 12 pockets, page sides, filling and boxes. | Add picking and private metadata. Keep the existing page view.
Search and goals | core/query.ts, phrase.ts, rule.ts and goals.ts support roles, saved rules, Smart Binders, variants and finishes. | Extend the query evaluator. Reuse goal rows for trade needs.
Decks | core/allocate.ts handles exact and substitute printings within one deck. suggest.ts, formats.ts and power.ts provide advice and checks. | Extend availability across decks. Keep legality independent of ownership.
Protection | store/merge.ts, safety.ts, ui/backup.ts and core/restore.ts support conflicts, safety copies and backup comparison. | Add durable history. Retain the existing restore engine.
Sharing | ui/share-sheet.tsx, screens/SharedPage.tsx and supabase/schema.sql support revocable, paged links. | Verify deployment. Add a narrower offer view.
Offline and layout | src/sw.js caps the general image cache around 1,500. styles.css already adapts at 760 px and constrains main to 960 px. | Add selected art and a wide workspace.

Paths in this guide start at src/ unless they name the repository root, test/, docs/, public/, supabase/ or .github/. Keep today’s paper catalogue, Stats, optional Value and Commander tools intact.
---

# Rules for every release

## Protect the owner’s existing collection

### Separate three kinds of information
Owned quantities belong to Entry stacks. A decklist describes desired cards. A reservation describes which owned copies are temporarily in use. A search, goal, trade draft or suggested deck must never create inventory.
A card’s home is its existing binder and Place. Its current use can be a deck, loan or trade hold. Show both when they differ. A missing home means “Needs a location”. Do not invent a new shelf or move cards behind the owner’s back.

### Migration checklist
1. Before editing the model, capture a version 1 backup fixture with two same-name binders, two prints of one card, a partial stack, a saved deck search, a foil goal, an unresolved conflict and an owed entry. Verify a clean restore first.
2. Add readers before writers. Update store/types.ts, store/store.ts, merge.ts, cloud.ts, core/exporters.ts and restore.ts together. Check references during partial restore, including newly assigned IDs. Keep old imports readable. Reject unsupported future backups without writing.
3. supabase/schema.sql restricts record kinds and caps each payload below 400,000 bytes. Migrate the database before sending new kinds. Test a stale phone against new records. Block incompatible writes and explain how to refresh. Never silently discard new fields.
4. Use reversible additions and feature switches. Rehearse disabling new writes while preserving read access and export. Keep personal fields out of all public responses by default. Test with separate users and a signed-out visitor.

### Evidence for each merge
Run npm ci, npm run typecheck and npm test in a clean checkout. Use the existing .github/workflows/ci.yml jobs for Postgres, browser checks and relevant real-card tests. Extend test/e2e.mjs and docs/iphone-checklist.md. Record skipped checks, example input, before and after counts, and migration results.

> A green unit suite cannot prove that Safari, a camera or a real account works. Keep features that depend on unverified infrastructure off while shipping independently tested local improvements.
---

# 01  Recovery and sync

## Large   /   Start here   /   Settings and deck history
An accidental edit should be reversible after the undo message disappears. A collector changing phones should be able to tell a device copy, a remote save and a verified file apart.

### Instructions for Claude

01.1  Surface status. Reuse Settings.tsx, pendingCount, store/store.ts and ui/backup.ts. Show local save state, queued changes, last acknowledged sync and last verified file separately. A session alone cannot justify “saved in your account”. Offer Save, Check and Restore from one panel.

01.2  Keep short-term history. Preserve store/safety.ts and its three protected copies. Add an account-scoped local journal of user actions with operation ID, time, affected IDs and before/after changes. Group a scan or import as one action. Write journal and item changes atomically in IndexedDB. Propose 30 days or a bounded space allowance, whichever runs out first. Display actual coverage.

01.3  Restore forward. Reuse the existing compare and merge logic. Show a field-level preview, resolve later edits and save the reversal as a fresh operation. Include Recently Deleted and named deck versions. Keep device history separate from account sync. Purge scoped history when removing account data from the device.

01.4  Rehearse cloud setup. Use a disposable Supabase project, test the existing schema and permitted redirect URLs, then verify password recovery, guest transfer, first sync and two phones. Keep real account activation separate. Offer dated external file reminders until independently restorable remote snapshots have been demonstrated.

### Release checks

- Disconnect after signing in. Edit a deck. Show “Saved here · Sync pending” until acknowledged.
- Restore yesterday’s deck after editing a note today. Keep or explicitly resolve the note. Reload and undo the restore.
- Fill storage mid-write. Report failure, preserve the previous state and allow export. Another account cannot see the journal.
> Disable journal writes on failure. Preserve existing safety copies and regular backups. Never describe local history as phone-loss protection.
---

# 02  Safer scans and imports

## Medium   /   Requires 01.1   /   Search & add, Scan and Import
Keep the new Add Cards sheet. A user who means “put these in my decklist” should never acquire an extra physical copy by accident.

### Instructions for Claude

02.1  Guard the destination. In ui/add.tsx readDest currently falls back to Collection for a deleted target. In screens/Scan.tsx around lines 209–227 a missing deck makes !deckOf(s) true in the inventory filter. Preserve the intended ID. Distinguish “no preference” from “target vanished”. Revalidate at commit and park affected rows until reassigned.

02.2  Show the net effect. Use the existing tray, printing checks and “Also log” option. Summarise by destination with separate deck and inventory deltas. Make logging deliberate per batch, particularly after a previous session used it. For mixed batches, split groups when intent differs. Do not change the original printing on a low-confidence guess.

02.3  Protect unfinished scans. scan/tray.ts catches localStorage failures and retains rows in memory. Surface “Keep this screen open” and retry. Snapshot language, condition and logging intent with each group. Use an operation receipt to prevent replay after a crash between saved() and clearing the tray.

02.4  Add a comparison mode to Import.tsx. Keep current parsers, fingerprints and pocket checks. Offer Add quantities or Compare with existing. Match exact printing, finish, language, condition and mapped destination. Sum repeated rows before comparing. Show ambiguity. Never lower counts automatically or treat a changed filename as new stock.

### Release checks

- Scan 48 copies. Commit 46 and leave two uncertain. Close and reopen. Only the two remain pending.
- Delete the destination deck elsewhere. Accepting the tray creates zero inventory until reassigned.
- For a deck-only scan, deck +1 and owned +0. With logging on, both +1. Undo reverses both once.
- Compare the same four-copy file twice. The second proposed addition is zero. Keep explicit additive import available.
> Run sleeved, foil, dark and same-art reprints on a real phone. Measure wrong automatic printings separately from requests for confirmation.
---

# 03  Tags and physical picking

## Medium   /   Requires safe partial-stack edits   /   Collection
A collector should be able to tag one of three identical copies, find it through a Smart Binder and walk directly to its pocket.

### Instructions for Claude

03.1  Add private tags. Give tags stable IDs and editable labels. Reference them from Entry stacks. A partial edit must split via the existing quantity and move accounting. Include tag membership in stack equivalence. Preserve history, place and finish. Merge independent tag changes by ID. Resolve conflicting renames visibly.

03.2  Extend existing search. Add a tag condition to core/query.ts, filter chips and saved Rule handling. Keep role, purpose and otag meanings intact. Store stable IDs for saved conditions. A removed tag should make a saved search request repair rather than match everything. Support bulk apply and remove with a count preview.

03.3  Build a pick list from any selected result or missing deck line. Sort by binder order, page, side and pocket, or box and divider. Use onPage, whereText and the existing locator. Put unknown locations last. Checking off a row is progress only. Any physical change needs a separate confirmation.

03.4  Add an optional shelf label to Binder. Keep the existing layouts. Offer the next free pocket using actual occupancy and recheck before saving. Private shelf data and tags belong in full backups. Exclude them from default shares and third-party files.

### Release checks

- Tag one of three cards in pocket 6. Search finds one tagged and two untagged. Total owned stays three.
- Rename the tag and binder. The Smart Binder still finds the same copy after backup and restore.
- Combine two boxes with one name and a binder with both page sides. Pick order stays predictable. Unplaced cards stay visible.
> Use design 03. Reuse the current binder art. A tag such as “Available for trade” never grants public visibility.
---

# 04  Physical decks and loans

## Large   /   Requires 01–03   /   The shared availability calculation
Today allocate() covers one list at a time. store/store.ts counts all non-maybe deck lines in inDecks, and query.ts uses that total for is:spare. A draft can affect spare counts even though it has no physical cards.

### Instructions for Claude

04.1  Add a pure availability calculation. For each stack, subtract active deck reservations, outstanding loans and explicit trade holds exactly once. Clamp display at zero and surface any excess as a conflict. Exclude disputed copies from recommendations and offers. Credit a deck’s own held copies once when checking that same deck.

04.2  Add an allocation record with stable ID, source entry ID, quantity, purpose, target ID, line ID where relevant, state and operation ID. Give deck lines durable IDs before linking. Keep the home on Entry. Prevent edits that strand holds. Retarget them explicitly when splitting, merging, restoring or moving stacks.

04.3  Default old lists to unreserved. Use Draft, Assembling, Assembled and Archived. Let players confirm existing built decks in bulk after preview. Reserve only picked copies. Include command, main and side, exclude maybe. Dismantle by location, resolve missing homes and release on confirmation. Keep the list.

04.4  Add a loan with private borrower alias, date, optional due date and return action. Reuse holds. Two offline claims can compete. Keep both intents, mark the stack unavailable and ask who gets it. Require server validation for a confirmed shared hold. Add is:available separately and keep older saved is:spare searches stable.

### Release checks

- Three owned, one loan, one deck reservation gives one free. A second deck takes it. Dismantling that deck restores one. Returning the loan restores two.
- Two devices claim one copy offline. No extra card appears. Both show the same conflict after syncing. Resolution survives retry.
- Archive a deck with a deleted home binder. Prompt for a destination. Never create a replacement copy.
> If holds cannot be verified, disable new commitments and mark availability unknown. Keep ordinary deck editing and export usable.
---

# 05  What can I build?

## Medium   /   Requires 04   /   Decks and collection insights
Show which saved or imported lists are ready today. Explain which cards are missing and whether an owned alternative would work.

### Instructions for Claude

05.1  Start with the owner’s lists. Reuse core/allocate.ts, formats.ts and resolve.ts. Calculate a row for each deck with legal status, required copies, filled copies, substitutions and shortages. Check lists independently by default. For “Build together”, consume from one shared pool in user-selected order and expose conflicts.

05.2  Separate readiness from legality. Validate deck completeness, board sizes, copy limits, commander pairing and identity, bans and restrictions. Unknown card data should block “Ready”. Prefer exact printings. Allow other editions with explicit labels. Offer a strict printing switch for collectors.

05.3  Add “Find a replacement” to a missing line. Reuse suggest.ts roles, themes and requirements. Temporarily remove the original, score replacements, then validate the resulting list. Explain a concrete trade-off such as higher cost or a narrower target. Keep Owned, Missing and All. Add Available. For 60-card formats emphasise curve and playset needs ahead of Commander popularity.

05.4  Add a small Collection summary linking to existing filtered screens. Show buildable lists, nearly complete goals and unplaced copies. Compute on demand from the same data. Defer external templates until a maintained and permitted source is available.

### Release checks

- Show a complete legal 100-card list separately from an 86-card draft, even if every listed card is owned.
- Two lists each need the same single free copy. Each can pass independently. Together, one must be short.
- For a 60-card list, a fifth ordinary copy cannot appear as a legal swap. For Commander, exclude off-colour choices.
- Opening a suggestion or comparing decks changes neither inventory nor reservations.
> Keep today’s suggestion screen if the new ranking is slow or uncertain. Show the cause of each shortage instead of inventing a match percentage.
---

# 06  Private trade matching

## Large   /   Requires verified cloud and 04   /   Sharing
Let a friend open a live offer while the owner chooses exactly which copies are visible. Compare privately against existing Goals.

### Instructions for Claude

06.1  Verify the current path. Test ui/share-sheet.tsx, screens/SharedPage.tsx and get_share against a disposable project. Check owner and visitor views, link deletion and more than 2,000 rows. Existing collection responses include binder names, condition, language and dates. Show the real visitor preview before creating any link.

06.2  Add a distinct offer scope to existing shares. Require explicit inclusion and quantity. A private tag may preselect candidates. It cannot publish them. Return only agreed card identity, printing, finish and free offered quantity. Make language and condition opt-in. Omit owner IDs, home details, notes, tags, timestamps, full stock counts and borrower data.

06.3  Compare on the viewer’s device with core/goals.ts. Match by name or printing and requested finish. Calculate the smaller of outstanding need and free offered copies. Consume each offered copy once, prioritising stricter requests. Show near matches separately. Keep saved drafts private and clearly dated.

06.4  Add link expiry and revocation on every page request, including subsequent pages. Bound requests and test throttling. Keep public data out of offline caches. Before confirming any hold, recheck the server’s current quantity atomically. An offer is never an inventory transfer. Leave friend accounts, messages and automatic swaps outside this release.

### Release checks

- Alice shares one foil. Bob can match it without sending his wishlist. A nonfoil does not satisfy a foil-only goal. No private fields appear in the response.
- Alice lends the copy. Refresh shows zero offered. Revoke the link between pages. The next page is denied.
- A missing server leaves file export and local comparison available. No control claims a link is live.
> Disable the new offer scope independently. Keep existing link management available so people can revoke links. Explain that revocation cannot erase an earlier download.
---

# 07  Offline decks and scale

## Medium   /   Requires the shared data model   /   Settings and decks
Before leaving home, a player should know whether the deck, card text and selected images will be available without reception.

### Instructions for Claude

07.1  Extend ui/offline.ts and Settings.tsx. Keep existing app, catalogue and scanner checks. Add per-deck “Save artwork” with an estimated size, network choice, cancel, retry and remove. Confirm provider rules before bulk retrieval. Never start by downloading the whole catalogue.

07.2  Store an account-scoped manifest of selected printing faces and image versions. Separate intentionally retained images from the rolling cache in sw.js. Reuse identical assets, including shared basic lands. Count actual cached files rather than copies. Verify both faces where needed. Recheck after eviction or a database refresh.

07.3  Protect collection writes first. Stop art downloads on storage pressure, preserve text and allow removal of art alone. Drop private manifests at account removal and clear unreferenced assets. Exclude linked visitor content. Use a readable name, set, number and rules fallback.

07.4  Create a reproducible 10,000-entry dataset with duplicate names, split locations, 100 lists and overlapping holds. Profile cold launch, search, buildability, pick list and restore on the owner’s iPhone. Record device and build. Cache derived results by revision, window long lists when measured and keep selection stable by ID.

### Release checks

- Interrupt at 94 of 100 unique images. Restart. Only six need retry. Clear one cache entry and verify the indicator drops.
- Launch from the Home Screen in airplane mode. Open a double-faced card, add one copy and reconnect. Count increases once.
- Proposed target after warm-up is under 300 ms for the 95th percentile of 30 ordinary searches on the recorded device. Compare with baseline before promising it.
> If image retention fails, show “Card text available” and keep normal operations working. Never clear inventory to make room for artwork.
---

# 08  Desktop companion

## Final phase   /   Large   /   Browser workspace for the same account
Build a wide layout inside the current React application. Keep the same GitHub Pages URL, routes, IndexedDB store, cloud identity, legality checks and undo operations. A second application would create two places to fix each rule.

### Instructions for Claude

08.1  Add a responsive shell in main.tsx and styles.css. Preserve the five phone tabs below 800 px. From 800 to 1119 px show the main view and inspector with collapsible navigation. From 1120 px use the supplied three-column layout. Retain access to Scan, Settings and all routes at every width.

08.2  Start with read-only parity. Put pinned binders, Smart Binders and decks on the left. Show sortable collection results or a deck in the centre. Keep the selected printing, home, availability and activity on the right. Use the URL for selection where safe. Preserve filters, scroll and focus across resizing and browser Back.

08.3  Add range selection, bulk tags, move previews, deck comparison and printable pick lists. Route drag-and-drop through the same commands as Move and Add. Distinguish “add to list” from “reserve copies”. Provide keyboard equivalents, Escape to cancel and a visible action menu.

08.4  Prove device handoff. Scan on iPhone, wait for acknowledgement, then open on desktop. Edit offline on both, reconnect in both orders and resolve one conflict. Show pending edits per device. Offer verified file transfer when cloud is disabled and never label that path live sync.

### Release checks

- Verify 800, 1024, 1120 and 1440 px, 200% zoom and keyboard-only operation. Narrow back to 390 px without losing a pending choice.
- Select 100 of 10,000 rows, move them once and undo. Totals, homes and selection agree on both devices after sync.
- Test Safari and a Chromium browser on desktop plus the iPhone Home Screen. Capture matching card and deck totals.
> Release behind a layout switch. Return to the existing responsive shell on failure. No data migration should be necessary to disable the desktop view.
---

# What to leave out

## Research priorities and deliberate exclusions
The strongest opportunities are reducing double entry, remembering where cards belong, recovering from errors and building from free copies. The earlier ManaBox research is qualitative. Requests show real tasks, not measured market share or proof that a competing feature remains absent.

Proposal | Decision | Trigger for reconsideration
--- | --- | ---
Another search or scanner | Keep the existing purpose search, syntax, text reader, artwork comparison and review tray. | A labelled real-phone sample identifies a specific failure or missing query.
More pocket sizes and QR labels | Keep current page sizes. Try printable pick lists first. | An actual binder or storage workflow cannot be represented.
Sealed products | Defer. If selected, keep sealed units outside Entry and never count unopened cards as playable. | Owner has sealed inventory and verified product data. Opening a known list should use Import preview.
Moxfield or Archidekt live sync | Improve file comparison first. Keep current import and export choices distinct. | A supported API, authorisation model and repeat-safe conflict rules are confirmed.
Friends and messaging | Begin with read-only trade offers and local comparisons. | Playgroups need ongoing permissions beyond expiring links.
Game-night tools | Keep existing deck analysis and Stats. Defer life totals, match history and game logs. | Observed repeat use during play justifies added navigation.
Additional art | Reuse the existing illustrated covers, wordmark and emblem. | A new category needs a visual identity that the present assets cannot express.


### Design instructions
Use the seven phone designs and desktop reference in design/. The HTML walkthrough shows primary actions with sample data. Keep controls native, use the current light and dark tokens and preserve the Safari select constraints. The small labels in the drawings are visual hierarchy references. In production allow text expansion, 44 px targets, visible focus and non-colour cues.
Do not paste a whole mockup into the interface. Bind the real components to the existing store. Include empty, loading, pending, unavailable and failure states. The companion is the final delivery phase.
---

# Evidence and handoff

## What was checked   /   19 December 2026
The source comparison used GitHub’s commit and file APIs and a local review copy. Changed files were checked by Git blob ID. Check and Publish both reported success at the pinned commit. I ran the local test/*.test.ts suite under Node 24 with a stand-in for the unused React store hook. All 167 tests passed. This checks core logic, not mounted components.
The repository’s public/config.json has empty Supabase settings. That does not independently establish production configuration. I did not verify a real Supabase account, a physical phone or camera, live iPhone performance or the deployed site during this planning pass. Account setup and current deployment must be checked before enabling remote flows.
The new screen layouts have been visually inspected as vector renders. A Node harness exercised the eight sample actions and their return states. The browser executable was unavailable for local rendering. Browser interaction, accessibility and hardware checks remain part of implementation.

### Source links

Source | Link
--- | ---
Pinned source | https://github.com/M0998001/MTG-Archive/tree/17b1015a0ff9ec34cf7dc45eb19caf6822e933b6
Changes since review 8 | https://github.com/M0998001/MTG-Archive/compare/92a3de5...17b1015
Check run | https://github.com/M0998001/MTG-Archive/actions/runs/50572975247
Publish run | https://github.com/M0998001/MTG-Archive/actions/runs/50573571013
01 • Changing phones | https://www.reddit.com/r/ManaBoxApp/comments/1w8fneq/got_a_new_phone_and_manabox_info_didnt_transfer/
01 • Deck history | https://www.reddit.com/r/ManaBoxApp/comments/1psn1wz/suggested_feature_change_log_for_decks/
02 • Wrong printings | https://www.reddit.com/r/ManaBoxApp/comments/1v9u3ih/just_started_using_manabox_doesnt_seem_to_get_any/
02 • Repeated imports | https://www.reddit.com/r/magicTCG/comments/1vmvv2x/keeping_moxfield_collection_up_to_date/
03 • Physical labels | https://www.reddit.com/r/ManaBoxApp/comments/1vgmu92/tags_in_collections/
04 • Return to binder | https://www.reddit.com/r/ManaBoxApp/comments/1r7mbhw/track_which_binder_a_card_came_from/
05 • Deck workflows | https://www.reddit.com/r/mtg/comments/1ud8jyh/what_do_current_mtg_collectiondeckbuilding_apps/
06 • Share collections | https://www.reddit.com/r/ManaBoxApp/comments/1t1b30t/how_to_share_collections/
07 • Offline images | https://www.reddit.com/r/ManaBoxApp/comments/1y8hsqi/deck_view_features/
08 • Desktop preview | https://www.reddit.com/r/ManaBoxApp/comments/1ycsdvp/sneak_peek_search_syntax_in_the_upcoming_manabox/
Scope • Sealed products | https://www.reddit.com/r/ManaBoxApp/comments/1ylfv55/explore_the_new_update/
