# 012 · Vim Commander — AI players

Implement Phase 0 AI in the live game after 011. Read the applicable AGENTS.md files, prompts 007–011 where relevant, docs/commands.md and the active code. Run the game, trace a human order from input to simulation and private reply, and briefly state your implementation plan. Preserve unrelated work. Leave Git writes and deployment to me.

**The experience to test** — I set up four fleets, give each to an AI and resume. I can sit back and watch a complete deathmatch. I switch to Ozzel mid-command, watch a typo and correction, see the order appear in chat and watch the ship act. I switch to Picard and find another commander already busy. I can take over, give orders and hand control back without interrupting the battle.

The milestone proves that AI can operate the full gameplay command system and win battles using a simple aggressive strategy. Keep ship statistics, combat, movement and balance unchanged. Fast kills and uneven win rates are useful observations. Leave strategy refinement for later.

## 1. Player controls and observation

- Give each player a persistent control mode. Default new slots and older saves to Human. Show a brain for Human and a robot for AI next to each name in Game Setup and the communication header. Clicking the icon toggles that player's mode independently of selection, placement and viewing. Provide keyboard access, visible focus, accessible names and tooltips explaining the mode and action.
- Keep a permanent row of player tabs above communication, including in direct channels. Show all enabled players in stable slot order, with player colors, a clear active state and unread alert indicators. Hide disabled slots. Keep eliminated crews and their history accessible. Support the normal four slots and preserve access to legacy overflow players. Allow for a future fifth Events tab narrating the whole battle. Leave that tab and narration out of 012.
- Clicking a name switches perspective immediately. Preserve the existing Player command for humans. Observers can switch tabs, inspect the map, pause, resume, adjust speed and use game administration even when every player is AI. Viewing a crew never changes its decisions, timing, direct channel, drafts or outstanding alerts.
- Human means only the human issues gameplay commands. AI means only that player's AI issues them. Make the watched AI's input read-only. Prevent human typing, paste, shortcuts, map orders, suggestion clicks, alert replies and other input paths from interfering. Enforce authority at submission too.
- Human → AI protects any unfinished human draft and its context separately. AI → Human immediately cancels unfinished AI input and pending AI submissions, restores the human's draft without submitting it and returns input control. Revalidate stale references. Switching modes leaves committed orders, queues, groups and history intact. Guard against duplicate submissions during rapid switches.
- Prepare for Hybrid by keeping draft ownership explicit and allowing AI work to yield to a human. Future Hybrid will use a combined brain/robot icon. Once a human begins editing, AI must wait until the human submits or clears the draft. No timeout or AI replacement of human input. Defer Hybrid behavior and its selectable UI.

## 2. One commander per player

Use the live sandbox, crews, contacts, command parser and simulation clock. The older simulation in src/simulation/tick.ts and its AI do not establish that the current game works. Keep existing experiments working.

- Separate perception, strategy, command generation and execution. Keep decisions and timed input deterministic and DOM-free. The UI displays the watched player's actual progress. Never drive gameplay by dispatching browser keystrokes or switching the global viewer to an AI crew.
- Give each commander a player-scoped view of exactly what a human could learn, including own status, groups, queues, reports, alerts, map, contacts and sensor readings. Read this information directly without mandatory status queries. Use that crew's S, G, C and A numbers. Exclude hidden enemy state, private orders, unfinished commands and future outcomes.
- Each player has one serial input for the entire fleet. All AI players operate concurrently, including offscreen. Each decision produces an intent, then a legal command and timed editing actions. Only actual submission can issue orders. Share human parsing, validation, ownership, queue semantics, history, chat, alerts and effects. Bind every action to its issuer. Never mutate ships directly from AI logic.
- Support every gameplay command and nested option, even when Phase 0 rarely uses it. Inventory the live command tree against docs/commands.md. Cover navigation, weapons, targeting and focus, components where supported, groups, management, priorities, queues, batches, status, help, contacts, direct channels, aliases and alert replies. Test shortcuts, prefixes, full forms and editing operations. Keep strategy independent of spelling.
- AI may only play its own fleet. Exclude player switching or renaming, control modes, setup, playback controls, save/load and other administration. Apply this boundary after expansion and to every batch member. Preserve valid gameplay uses of shared keys.

## 3. Typing is part of gameplay

- Spend simulation time thinking, typing, correcting and submitting. No instant command insertion or early execution. Use normal Tab completion, Space, Backspace, Escape, Enter and Shift+Enter semantics. Show input, suggestions, previews, assistant guidance, map highlights, submitted orders and crew responses just as for human play. Respect existing input settings. Show the current partial draft immediately when switching in.
- Start with one shared configurable profile. Suggested defaults in game time are 300–900 ms before a command, 60–140 ms per character, occasional 50–250 ms token pauses, 60% compact, 30% mixed and 10% expanded forms where applicable. About 5% of commands include a plausible typo corrected with Backspace before submission. Vary timing naturally. Cosmetic errors must never change the intended action.
- Use seeded randomness with independent streams per player for decisions and typing. Keep rendering and reply animations out of gameplay timing. Playback speed scales typing with the battle. Pause freezes AI thinking, typing and submission completely. Resume from the same point without catch-up. While paused, neither humans nor AI may issue or queue new gameplay orders. Keep observation, setup, mode switching and resume available. Preserve drafts without automatic submission on resume.
- Process due actions in a documented stable order on the simulation timeline, including when a single frame spans several deadlines. Recheck intent before submission. If a ship, target, route or alert becomes invalid, visibly abandon the obsolete draft and reconsider. Avoid repeated invalid submissions.
- Put tunable defaults in configuration/, validate them in src/config.ts and test them. Snapshot settings at launch. Persist modes, seed, random stream positions, decision state, drafts, typing progress and remaining delays across reload and game-file round trips. Respect existing save compatibility and versioning. Restart resets AI progress for the starting layout. New Game clears prior battle state. Revalidate after setup edits, elimination or disabling a player.

## 4. Phase 0 — Destroy all enemy ships

Use individual ship orders. Prove group capability separately. No retreat, personality profiles, difficulty levels, learning or advanced fleet tactics.

1. Resolve blocking alerts and failures. Give every operational ship attention. Avoid starving idle ships while one ship keeps finding shots.
2. Take clear shots when possible. Check the first object on the firing ray and avoid knowingly firing through allies. Use available charge aggressively and allow automatic refill.
3. Assign each idle ship its nearest enemy. Break ties by visible weakness where known, then stable identity. Keep viable targets instead of constantly changing orders.
4. Pursue using Follow and Fire where appropriate. It combines persistent pursuit with **one** shot. Issue subsequent fire orders as charge and alignment permit. Check pending shots and existing navigation before ordering again.
5. On destruction, loss, obstruction or prolonged lack of progress, reassess. Answer alerts, detour, reposition or select another viable enemy. Bound retries and avoid redundant orders, endless chasing and repeated failures.
6. Stop issuing combat orders when eliminated or no enemies remain. Stay quiet on empty or single-fleet maps. Recognize actual victory when a contested battle leaves one surviving fleet and distinguish mutual destruction. Never award victory on timeout. Keep the final battlefield and histories available.

## 5. Lightweight decision inspector

Provide an optional read-only developer view, off by default and separate from crew chat. Show the watched commander, strategy, objective, each ship's target and activity, current decision, brief reason based on visible facts, planned command and typing or recovery state. For example, “S1 has 18 charge and a clear shot at C3.” Keep it inexpensive. Opening it must have no effect on play.

## 6. Headless deathmatches and reproducibility

Add a documented command such as `npm run ai:simulate -- --matches 100 --seed 42` using scripts/ and the same live simulation, command execution, strategy and typing timeline as the browser. Run without DOM, rendering or real-time waits. Support replaying a single scenario and seed. Record the initial layout, settings or reproducible references, rules version and per-match seed.

Report completed matches, wins by player, draws, stalls and timeouts, game duration, commands issued and rejected, shots, damage, ships destroyed, friendly fire and inactivity. Include reproducible failure cases and observable reasons for stalls. Bound each run in game time. Compare ordered commands, simulation timestamps, events and outcomes for identical inputs across repeated runs, frame sizes, playback speeds and observed crews. Verify a save/load continuation against uninterrupted play.

## 7. Acceptance and verification

- Add deterministic capability tests mapping every gameplay command family and nested action to a meaningful result through the AI input path. Include collisions, shorthand and expanded equivalents, edits, queued orders, direct channels, invalidation, private crew isolation and rejected administrative actions.
- Exercise clear and distant duels, asteroid detours, friendly obstruction, 2 vs 1, 2 vs 2, four-way combat, target destruction mid-command, damaged ships and empty maps. Verify pursuit, repeated fire, reassignment, recovery, integer energy accounting and real victories. Demonstrate at least one completed four-AI deathmatch. Investigate stalls without tuning ship statistics to force results.
- Run a seeded batch and record the command, results and limitations in docs/. Treat balance as observational. Update README.md and docs/commands.md for controls, settings, restrictions, replay and inspector usage.
- Verify the built game in a browser with all four AIs running. Inspect the header at desktop and narrower supported sizes. Test keyboard-only use, mid-command switching, visible corrections, private chat, paused order blocking for both modes, resume without a burst, speed changes, takeover, protected draft restoration, setup edits, restart, old saves and reload during typing. Watch a match through its conclusion.
- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run browser` on the build, plus the new headless runner. Preserve existing human gameplay.

Leave the game running for manual testing. Return the verified local URL, a short spectator playtest, a reproducible deathmatch seed, verification results and any remaining limitations.
