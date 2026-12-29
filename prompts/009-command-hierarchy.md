# 009 · Space Commander — Command hierarchy

Restructure the Command Panel for ships and groups in the working sandbox after 008. Run the application, inspect the active command paths, briefly state your approach and proceed through Phase A. Leave the game running for manual testing and stop.

**The experience to test:** I type `S1` and see a short list of systems. I type `N` and see navigation actions. I choose Travel and plot a route with the keypad. While the ship travels, I type `S1WF` and choose a contact. I can inspect navigation with `S1NQ` and the laser with `S1WQ`. I can use the same commands with G1 without learning a second hierarchy.

Read the applicable AGENTS.md files, docs/commands.md, prompts 006–008 and the actual parser, suggestions, input, help, queues, alerts and persistence code. This milestone supersedes conflicting command spellings and shortcuts. Preserve the continuous sandbox, existing saves, human control, ownership, movement, facing, laser timing and damage. Preserve unrelated work and leave Git writes and deployment to me.

# Phase A — Playable implementation and functional verification

## 1. Organize commands by system

Use the nouns **Navigation**, **Weapons** and **Management** everywhere. Use verbs for actions. After a ship or group address, show these choices in order, omitting unavailable actions. Keep alerts in Command Details with direct access by alert ID.

| Second level | Shortcut | Next level |
| --- | --- | --- |
| Status | S | Keep the existing default status when submitting an address alone. |
| Navigation | N | Travel, Follow, Patrol, Stop, Resume, Queue, Recalculate route where supported |
| Weapons | W | Fire, Charge, Discharge, Queue |
| Management | M | Ship or group management actions below |
| Follow and Fire | FF | Target and Power |
| Help | H | Guide for the current selection |

Keep **Follow and Fire** as the one combined order outside the systems. It issues Follow and one Fire independently. Follow continues after the shot. Leave continuous attack, AI commands, tactics, Follow and Destroy, component targeting and self-destruct for later milestones.

- Apply the same structure to IDs, named addresses and eligible multi-selections. Keep Player, Contact, XO, Group List, Alert, Execute and the hex display modifier at the root. Preserve standalone `E`, `H`, `GL`, `XO`, `S1!` and `G1!`.
- A system alone opens its choices. Enter on `S1N`, `S1W` or `G1M` must never submit a default action, clear the draft or consume simulation time. A partial selection such as `S1F` suggests Follow and Fire.
- Keep case-insensitive compact and expanded entry, ordinary token separators, explicit shortcut priority and unique prefixes **within the selected level**. Use one shared description of the hierarchy for parsing, suggestions, keycaps and the guide. Keep free-form names and numeric IDs intact.

## 2. Navigation

**Travel is the former Move action. Require Travel for typed movement.** No implicit Travel after a ship ID, group ID or Navigation. The extra letter keeps direction tokens distinct from systems and actions.

| Input | Meaning |
| --- | --- |
| `S1NTE3` | S1 Navigation Travel East 3 |
| `S1NTNE3` | Travel northeast three hexes |
| `S1NTN3`, `S1NTS3`, `S1NTW` | Travel north three, south three or west one |
| `S1NTH42`, `S1NT42` | Travel to H42 |
| `S1NTShip3` | Travel to S3’s current location |
| `G1NTC3`, `S1NTO2` | Travel to a contact or asteroid location |
| `S1NFC33` | Follow contact C33 |
| `G1NPH12H34` | Patrol H12 and H34 |
| `S1NS`, `G1NR` | Stop or resume navigation only |
| `G1NRc` | Recalculate route. R always means Resume, even when unavailable. |
| `S1NQ`, `G1NQ` | Inspect the navigation queue |

Inside Travel, **S followed by a number means South and distance**. Require the explicit Ship token for a numbered ship destination. Offer `Ship3` in completion and insert it when clicking S3. Follow and Fire still accept `S3` because those actions have no south-distance argument. Preserve the original travel and tracking differences between targeting a location and following an object.

Keep keyboard plotting fast. From a selected ship, Navigation or Travel, the existing arrow and numpad gestures insert the canonical Navigation Travel path automatically. Preserve multi-leg routes, undo, opposite-direction retracing, blocked and lethal step checks, projected queue endpoints and urgent plotting from the current position. Keep Patrol waypoint pinning with Space. Preserve history recall and text editing outside plotting. Never treat a direction inside a weapon target or name as a movement order.

## 3. Weapons

| Input | Meaning |
| --- | --- |
| `S1WFC3PM` | S1 Weapons Fire C3 Power Maximum |
| `S1WFC3P50%`, `G1WFO2P30` | Fire using a percentage or an exact amount per emitter |
| `S1WFNEP30`, `S1WFH42P30` | Aim along a ray or through a hex |
| `S1WCP100`, `G1WCP50%`, `S1WCPM` | Charge without selecting a target |
| `S1WFC3` | Fire stored charge at C3 |
| `S1WD`, `G1WD` | Discharge immediately and hold remaining weapon work |
| `S1WQ`, `G1WQ` | Inspect the weapon queue |
| `S1FFC3P30` | Follow and Fire at C3 once |

Keep the 008 energy and firing rules. **Standalone Charge** is the one new weapon action. Use the existing weapon queue, energy store and charging rate. Show actual free energy, stored charge and progress. Navigation continues independently. Charge has no target, never turns the ship to aim and never fires by itself.

- Treat the requested amount as a total. Transfer only the missing points. Evaluate percentages and Maximum when work starts. Maximum can add all free energy above the configured reserve. Preview the actual additional cost. Reject a total below the existing charge. Never duplicate stored points or silently discard them.
- When Charge finishes, retain the store, complete that queue entry and let the next weapon order use it. If the queue is empty, hold the store until explicitly used or discharged. Preserve stationary recovery and the vulnerability of stored energy. Show the store even with an empty queue.
- Fire without Power requires stored energy or a preceding queued Charge. Revalidate at execution. An empty weapon never defaults to maximum. Explicit Fire tops up to the requested total, then fires the entire store once after aiming and firing preparation. Keep FF’s explicit Power parameter.
- Standalone Charge cannot consume the last free point. Reject that request and explain how to issue an explicit sacrificial Fire order. Preserve the separate 008 confirmation before a lethal shot. Cancelling unfinished charging or discharging returns energy immediately. Deleting a future order leaves the active store alone.
- Persist completed standalone charge, partial progress and queued dependencies. Validate and version incompatible state changes. Migrate 008 saves without changing existing shot amounts, deadlines, ownership or approvals.

## 4. Management

| Input | Meaning |
| --- | --- |
| `S1MN Red Falcon` | Ship Management Name |
| `S1ML` | Leave group membership under existing rules |
| `G1MAS1S2` | Create or extend G1 with S1 and S2 |
| `G1MAA` | Add all live ships in this crew |
| `G1MRS2` | Remove S2 from G1 |
| `G1MCG2` | Combine G2 into G1. Preserve Retain and Clear choices. |
| `G1MD` | Disband G1 |
| `G1MN Blue Wing` | Group Management Name |

A new group number must still lead to Management → Add. Preserve group creation from selected ships, optional naming during creation, named groups, overlapping membership and joint movement. Support `S1S2G1MA`, `G1G2NTE3` and `G1G2MC` with the existing ownership and deduplication rules. Keep destructive actions explicit. Discharge and Disband must never share a path.

## 5. Queue controls, alerts and migration

Use the same queue grammar inside both systems. Support inspection, Next, numeric positions, Execute and Delete. Examples include `S1NQ2`, `S1NQ2E`, `S1NQ2D`, `S1NQN`, `G1WQ2D` and `G1WQN`. Show NQ1 and WQ1 consistently in status, previews, map labels and captain replies. Keep group priority, held orders, personal backlogs, urgent replacements, committed movement and After group orders, Now then rejoin and Leave group choices. Preserve comma-separated batches and trailing Execute.

- Keep alert replies scoped to the live alert. For example, `A1N` may still mean Find way, `A1F` can mean Follow or Find way, and `A1Y` can approve a specific sacrifice. Preserve sender-qualified replies and cross-crew isolation. Changing the hierarchy must never answer an alert implicitly.
- Retire old flat action shortcuts from suggestions and normal parsing. For obsolete input, show the replacement without executing it. In particular `S1NE3`, `S1NS3`, `S1FiC3P30`, `S1QW` and `G1Di` must not silently change meaning. Never fall back to Status or execute part of an invalid batch.
- Guard real collisions. Old `S1MN3` meant Move North 3. Require a separator before a numeric name or the expanded Name action to avoid silently renaming the ship. Keep compact alphabetic names. Review other collisions against the 008 reference and document the chosen disambiguation.
- Preserve private command histories and historical chat. Do not replay text to rebuild live orders. Translate unambiguous old history entries on recall or show a migration hint. Block ambiguous recalled commands until the player edits or explicitly replaces them. Keep already accepted simulation orders and pending replies intact.

## 6. Command Panel and documentation

Show only the appropriate next level as the player types. Keep the expanded path in Command Preview, literal shortcut keycaps in Suggestions and effects, warnings and alert badges in Command Details. Preserve Tab, Shift+Tab, Space, Enter, Escape, mouse targeting, keyboard focus, draft editing and player switching. Never hide a selection behind a long parameter list. Avoid redesigning unrelated panels.

Update docs/commands.md throughout, including the ambiguity and compatibility tables. Include a compact old-to-new reference. Update README, XO Help, contextual help, status output, suggested replies, captain examples, placement and plotting hints and any other active instructions. Keep historical prompts intact. Use exact local IDs, map colors and natural crew acknowledgements.

## 7. Functional checks and manual handoff

Add deterministic parser, simulation, persistence and browser tests. Update existing tests to use canonical paths while retaining regression coverage for previous behavior. Use isolated browser storage and preserve my saves.

| Check | Expected observation |
| --- | --- |
| Discoverability | Compare S1 and G1. Enter each system, cycle both directions, accept a choice, backspace and switch systems. No accidental submissions. |
| Directions | Try all eight Travel directions. Distinguish S1S, S1NS, S1NTS3 and S1NTShip3. Verify typed, clicked and keypad destinations agree. |
| Concurrent work | Patrol while charging, inspect both queues, stop navigation, resume and fire stored energy once. Queue edits affect only the addressed system. |
| Energy | From 400, charge to 100, then fire at 130. Only 30 more points charge. With no other costs or recovery, 270 remain. Discharging a held 100 instead restores 400. |
| Safety | Reject empty Fire without Power, lethal standalone Charge, invalid batches, foreign commands, stale approvals and ambiguous old movement or naming shortcuts. |
| Groups | Create, name, add, remove, combine and disband. Exercise overlapping groups, group weapons, joint travel and a temporary personal assignment. |
| Migration | Load 008 progress during pursuit and charging. Inspect both queues, switch crews with private A1 replies, recall old commands, reload and restart. No duplicated or redirected work. |

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run browser` on the build. Inspect the running Command Panel and finish a keyboard-only journey. Fix regressions.

**Stop after a manually playable Phase A.** Start `npm run dev`, verify the printed IPv4 URL and confirm that the game actually runs in Chromium. Leave the server running. Return the URL, restart command, checks, limitations and a short ship and group playtest using reachable IDs. Wait for my feedback.

# Phase B — Deferred until explicit approval

After my manual playtest and approval, revisit typing speed, discoverability, shortcut friction and the experience of charging before choosing a target. Do not start Phase B or introduce autonomous tactical commands without my approval.
