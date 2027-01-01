Original prompt: Read bootstrap.md carefully and execute the project bootstrap according to its instructions. Review the requirements and architecture before implementation. Identify potential contradictions or significant design risks, then proceed through the implementation stages. Follow the applicable AGENTS.md instructions.

- [x] Foundation and picking
- [x] Simulation and scenario fixtures
- [x] AI and unattended matches
- [x] Playback and sound
- [x] Console, setup, results and replay
- [x] Profile experiments and release checks

Settlement tests separated idle decisions from surviving rest credits. Early matrix runs exposed mirrored two-point exchanges and long-lane opening losses. Added seeded caution, a reserve check and preferred range. Inspected full 1× screenshot sequence, fixed narrow button overlap and frozen resize. Browser checks run against dist under /arena/.

Clean offline npm ci, typecheck, lint, 15 tests, production build and Chromium checks passed. Inspected 1366×768, 1920×1080, 390×844, 60-ship and paused frames. Browser instrumented oscillator starts and mute. Audio quality was not auditioned. Hidden state was simulated. See docs/experiments.md for the matrix, comparison and next design question.

002 implemented playback profiles, accepted action overlays, gestures, exploration help and practice. See docs/pacing.md for seed results. Follow up on attrition variety and dense label placement.

003 · Read prompts/003-command-and-execution-system.md and implement. Baseline npm run browser and npm run pace passed. Added version 2 deadlines, independent beams, atomic movement conflicts, stored power, policies, direct commands, Next batch and a sandbox Charge alert scenario. Checked the bridge flow and playback in Chromium. Seed 15 exposed an endgame recharge loop. Healthy outnumbered ships now bank a burst when waiting under threat. See docs/pacing.md for regression measurements.

Phase A · prompts/004-battlefield-visualization-and-tactical-console.md
- Added independent phase timing, live selection and formation rendering, tactical tabs and bounded inspection history. See docs/phase-a.md for manual checks and fixtures.
- Functional tests, typecheck, lint, production build and Chromium checks passed. Await explicit owner approval for Phase B.

M1 · prompts/005-navigation-sandbox.md · mechanics 0.1.0
- Replaced the active battle entry with navigation, crew reports, scenario editing and isolated layout storage.
- Build, lint, 39 tests and navigation browser checks passed. Await owner playtest feedback.
- Playtest follow-up added Tab expansion, green recognized terms, gray suggestions and separate player/crew bubbles. Chromium keyboard and gameplay checks, build, lint and all 39 tests passed.
- Keyboard plotting supports arrows, keypad diagonals, retracing and multi-leg orders. Verified blocked cells, arrival, priority, queue and energy in Chromium.

M1 · 006 Phase A
- Added continuous per-ship scheduling, location orders, Follow, reversible Patrol, safety recovery and reusable crew references. Retained 005 keyboard plotting and authored layouts.
- Typecheck, lint, 45 tests, production build and isolated Chromium checks passed. Tested H88 → H92 with H90 blocked on return and a three-ship run with S2 at H87 and S3 at H120. Manual evaluation pending. Phase B deferred.
- Owner follow-up moved controls to the header and selected-ship status to the footer, muted cell labels, added notification autoscroll and contextual Tab / Shift+Tab completion. Production Chromium checks, build, lint and 45 tests passed.

- Added run-scoped overlapping ship groups, collective commands and keyboard name editing. Verified production build, lint, 53 tests and Chromium navigation checks.
- Group replies now identify the commander. Verified gold group highlights and clearing in Chromium, build, lint and 53 tests.
- Added persistent command recall with wraparound and Escape draft recovery. Verified reload, reset and plotting in Chromium. Build, lint and 53 tests passed.
- Added contextual dotted parameter hints, mixed compact and hyphenated syntax, and formatted XO help with shortcut prefixes. S1 S requests status, S1 M S moves south. Verified guide rendering and hints in Chromium, production build, lint and 55 tests.
- Removed the static command breadcrumb and made XO the sole First Officer ID. Verified the crew panel, build, lint, 55 tests and Chromium checks.
- Tab and Shift+Tab cycle visible choices. Execute appears only when paused. Disband with G1 d. Verified with Chromium, game client, build, lint and 55 tests.
- Expanded recognized shortcuts in green, removed plotting reminders and accepted numeric or S-prefixed IDs after Ship. Verified build, lint, 55 tests, Chromium and game client.
- Added one-command ship selections, per-ship route previews and selection-first group additions. Verified build, lint, 57 tests and Chromium checks.
- Added XO help topics with filtered guide sections, command examples and Tab suggestions. Verified build, lint, 58 tests and Chromium checks.
- Added G list and GL with XO attribution, group help and Tab completion. Verified build, lint, 59 tests and Chromium checks.
- Added event-driven navigation saves and automatic reload, including active orders and pending reports. Verified build, lint, 62 tests and Chromium reload and save timing checks.
- Added the plain-English chat rule and updated group acknowledgements, ship reports and status replies. Verified build, lint, 63 tests and Chromium checks.
- Switched notifications to yellow A-numbered alerts, including saved alert migration. Verified build, lint, 64 tests and Chromium checks.
- Added shared group hex destinations, earliest-arrival approach reservation, adjacent landing and reload coverage. Verified build, lint, 68 tests and Chromium checks.
- Added group hex overlays and numbered status routes for active and queued orders. Verified 70 tests, build, lint, browser checks and the status map screenshot.
- Added inline group names and a persistent Alt+H hex number toggle. Verified 71 tests, build, lint and Chromium checks.
- Added case-insensitive group name fragments, command precedence and Tab selection for ambiguous names. Verified build, lint, 73 tests and Chromium checks.
- Green hints include group names. Three letters suggest IDs for Tab, four enable automatic matching. Verified 73 tests, build, lint and browser checks.
- Expanded Alt+H keyboard handling, added a Hex IDs toggle and improved contrast. Verified build, lint, browser canvas comparisons and the rendered 176-cell map.
- Added alert sender highlighting via ID or alert heading and Alt+X as a fallback for desktop hotkey conflicts. Verified production build, lint and browser canvas checks.
- Added the chat formatting rule, shared map and chat ship colors, emphasized message details and line breaks. Verified 74 tests, lint, build and Chromium checks including punctuation and literal markup in names.
- Urgent orders now clear earlier queued orders for each addressed ship while preserving any committed step and subsequent commands. Verified build, lint, 75 tests and Chromium checks.
- Navigation now previews scheduled arrivals before drawing movement. Verified contested moves and coordinated translations, 75 tests, typecheck, lint, build and Chromium checks.
- Released empty stop holds on new orders and kept patrol legs visible through incomplete waypoint input. Verified 76 tests, build, lint and Chromium including the plotted approach.
- Hid routes and destination markers for unselected ships. Verified with canvas comparisons for patrol and move orders, Chromium navigation checks, build and lint.
- Bare ship and group IDs now submit status requests. Verified alias equivalence, map inspection and keyboard completion with 76 tests, build, lint and Chromium checks.
- Added configurable obstacle retries (three ticks), automatic recovery, active real-time wait durations and saved retry state. Verified 78 tests, build, lint and Chromium navigation checks.
- Group move and patrol drafts now draw per-member routes and shared targets. Verified 79 tests, build, lint, keyboard plotting and Chromium canvas screenshot.
- Updated recharge and obstruction reply labels, retained typed shortcuts, and verified cancellation advances the queue. Passed 80 tests, build, lint and Chromium checks.
- Find way now acknowledges an impassable route, retries detour searches and alerts again if blocked. Verified 81 tests, build, lint and Chromium including the repeated alert.

- Unified command suggestions, ship/group help and XO guide ordering. Boxed shortcuts and documented required and optional paths in docs/commands.md. Build, lint, 105 tests and Chromium navigation passed.

007 Phase A · Implemented scoped fleets, contacts, player commands and management, private crew histories and save migration. Original 131 unit checks and the navigation browser checks passed with the updated owner color expectations. Added seven focused multiplayer tests and a two-player Chromium journey.
- Completed 007 Phase A. Added overlapping same-owner groups, serialized conflicting duties and deduplicated joint moves. Verified 140 tests, typecheck, lint, build and the production Chromium suite, including private A1 replies after reload, owner colors, keyboard player commands, pause and removal. Checked the local Vite sandbox at http://127.0.0.1:5174/. Await manual playtest feedback before Phase B.

008 Phase A · Added independent continuous laser timing, rotation, weapon orders, combat alerts, per-ship and group command parsing and save migration. G1Di is now explicitly Discharge. Keep G1D and G1Disb for Disband.
- Completed 008 Phase A. Added first-contact laser effects, persistent facing, energy and charge display, asteroid damage, friendly-fire reactions, QW, attack alerts, v6 saves and guide updates. Verified typecheck, lint, 156 tests, build and the production Chromium suite with isolated saves. Inspected moving and impact screenshots. Test setup uses Captain S1 at H88, Anna S1 at H92, Captain S2 at H90 and O1 at H86. Waiting for the owner's manual playtest before Phase B.
- Multiselect management. Comma-separated previews, membership-aware Add and Transfer, and Create with an unused ID suggestion. Preserved Combine and retain orders on joint MCr.
- Escape now steps back through command levels while preserving earlier orders, typed shortcuts and history drafts. Verified 183 tests, build, lint and Chromium keyboard flows.
- Transfer creates missing groups on submission. Navigation shows memberships and multi-ship Leave skips ungrouped ships. Verified 185 tests, lint, build and browser flows.
- Enter steps back after single ship and group orders. Shift+Enter submits and clears, Shift+Escape clears, and Double Space switches recipient without sending. Added the green execution hint. Verified 187 tests and production browser flows.
- Double Space keeps the original order visible inside the field and excludes current recipients from matches and Tab cycling. Verified 188 tests and production browser checks.
- Incomplete commands now show Esc/Enter to go back and use the same parent navigation on Enter and Escape. Verified 188 tests, build, lint and production Chromium.
- Command panel separates preview, suggestions, highlighted multiline details and input. Verified row order in Chromium and inspected wrapping. All 188 tests, build and lint passed.
- Switch command target is capitalized. Tab and Esc hints share a single line. Verified in Chromium.
- Stable four-row command panel with idle crew prompt, compact command trail, scrollable rows and ready button. Measured 245 px with stationary input at 1024×600, 1280×800 and 1600×800. Verified 188 tests, build, lint and Chromium.

- Fire previews show live charge and summed potential damage. Tactical officers acknowledge shots and report results. Verified 200 tests, build, lint and Chromium.

- Added portable JSON Save game and Load game with validated crew histories and settings. Verified 202 tests, build, lint and Chromium download/import/reload.

- Shift+Enter queues orders and reports their positions. Navigation details list orders and support Top, Bottom and Swap for ships, groups and suspended individual orders. Committed steps finish separately from queue numbering. Verified 210 tests, typecheck, lint, production build and Chromium queue controls.

- 010 Phase A requested. Baseline sandbox has uncapped stationary recovery and no combined FF. Added configurable ship systems, integer production and proportional simultaneous impacts.
- Resumed 010 Phase A after interruption. Integrated focused Fire and Follow and Fire with queues, previews, Tab, direct channels, status and private damage reports. Fixed step reservations on recovery, removed obsolete low-energy and sacrifice decisions, and added version 11 migration with legacy backups. Updated guides and mechanics.
- Verified typecheck, lint, 211 unit checks, build and a keyboard-only Chromium encounter. Also tested legacy conversion and unsafe-order backups in isolated storage. Captain S1 at H88 and S2 at H90 flank Anna S1 at H89. The second manual save starts with Anna's reactor disabled, engines at 50%, 14 shield, 58 hull and 45 free energy.
- Production browser suite passed after keeping sensor readings visible during focused previews and sampling repeated chat delivery per frame. Verified http://127.0.0.1:5174/ in isolated Chromium and left Vite running. Await playtest feedback before Phase B or any AI work.

- Added four ID-stable faceted asteroid models, ID-only map labels, and Object selection with live hull in the status bar. Verified with unit and browser tests and inspected four adjacent models in Chromium.

- Extended the decorative hex lattice to the canvas edges and dimmed its blue lines. Added simulation-timed movement, beam and destruction lights with reduced-motion support. Compared movement with and without reduced motion and inspected a lethal asteroid hit at multiple frames in Chromium.

- Added occasional idle grid sparks and bounded pointer ripples, removed the hover disc, and froze grid effects during pause. Verified the new mouse and pause checks in the full production browser suite.

- Aligned asteroid and ship IDs, centered occupied hex numbers and cached four weathered, rounded asteroid sprites. Inspected both overlay modes and verified the production browser suite.

- Added sticky crew-channel hover selection for ships, contacts and asteroids. Verified draft protection, click deduplication, keyboard continuation, inward pulses and trailing movement lights in Chromium. Production browser suite passed on retry.

- Added directional route waves that fade in place on edits and stronger hex selection dimming. Verified switching routes, prefix filtering and paused comparisons.
- Added staggered ambient edge lighting, capitalized Object previews and Potato-class asteroid analysis. Verified 247 unit tests, production browser checks, build and lint.

- Verified continuous double-helix route rendering from S1 to H95 after 5.4 seconds. Added a forward-motion regression test and corrected the zero-offset assertion. All 248 tests and production browser checks passed.

## 012 · AI players

- Added issuer-scoped live gameplay, timed AI drafts and corrections, handover, spectator tabs, a decision inspector, persistence and a headless match runner. No changes to ship statistics or combat balance.
- Verified seed 42 through real browser playback and a mid-draft game file round trip. Bram wins at 50,929. See docs/ai-matches.md for the 100-match batch, replay commands and shield stalemates.
- Additional work for complete 012 coverage includes bounded recovery from repeated obstruction, prolonged pursuit and no hull progress, plus exhaustive nested command and editing parity checks.

## 013 · Sound system

- Added the saved speaker switch, generated laser and Kavics banks, subtle chat cue and shared cabin, electrical and travel loops. See prompts/013-sound-system.md.
- Verified 262 tests, lint, typecheck, production build and Chromium browser suite. The 12 mono buffers total 780,480 bytes. Tests cover signal levels, distinct samples, burst limits and real playback transitions.
- Follow-up listening pass for squeak realism, loop seams and mix levels.

- Added one-click Game Setup generation, adjustable fleet and asteroid ranges, clustering, equal fleets, VC1 share codes and manual edit detection. Moved Preserve last command below the cards.
- Verified typecheck, lint, production build, 265 tests, Chromium navigation suite, clipboard round-trip and 60 maximum-density layouts. Keep VC1 placement stable for existing codes.
- Moved generation above compact setup cards. Verified empty/occupied glow transitions and fixed 12-character editing width in Chromium. Build, lint and 265 tests passed.
- Aligned player controls on one row, reserved the dark name field for focus and slowed the palette. Browser checks cover hover, alignment, editor width and hiding controls. All 265 tests and Chromium passed.
- Added labeled Settings and Clear actions, seed selection and clearing, clipboard icon and section divider. Verified clipboard contents, 265 tests, Chromium, build and lint.

- Updated generated fleets to Scout, Fighter, Frigate and Destroyer with shared class silhouettes. Verified all four colors and the unchanged guinea pig mode in Chromium. VC4 preserves the new row order.

- Refined only Fighter and Destroyer paths. Checked the four-pod Fighter and wedge Destroyer at live map scale across all four colors.

- Added progressive hull cracks, destruction bursts and saved debris. Checked all damage stages and wrecks together in Chromium.
- Moved wear behind icons onto shaded markers with progressive fractures and edge loss. Inspected seven hull levels for Scouts and Destroyers, including selection.

## 014 · Vector Combat
- Added world-space targeting, locked bearings, first-contact collisions, motion presets, VC7 and v16 snapshots. Verified three independent moving shooters across frame partition, reload and observer switch.
- Updated shared controls, commander observations and targeting overlays. Typecheck, lint, 288 tests, build, browser journeys and the live AI smoke test passed. Inspected targeting, commitment and the three-beam volley in Chromium.
- Seed 42 timed out under the standard limit. See docs/ai-matches.md for the extended regression. Balance tuning and new AI tactics remain separate work.

## Vim file commands and board effects
- Added :q, :q!, :w and :e with CPA guidance. Paused hover ripples animate independently. Removed asteroid outlines.
- Build, lint, 289 tests and browser journeys passed. Inspected asteroid rendering in Chromium.

## Insert and Visual modes
- Added :source, keyboard crosshair selection and a persistent Insert mode switch. Escape or jk sets aside a draft, i resumes it, and Enter selects a lock.
- 291 tests, lint, build and browser journeys passed. Rechecked mode and file preference flows after refining object lookup.

## Numpad selection
- Added physical numpad movement and selection in Visual mode and empty crew-channel Insert mode. Keyboard movement uses hover ripples. Verified in Chromium, including paused selection, plus 292 tests, browser suite, lint, typecheck and build.

## Click navigation and cursor continuity
- Clicks move the cursor and select ships. Insert mode retains the hex with a faint crosshair. Trial Escape behavior goes up one level before switching on empty input.
- Verified in Chromium with clicks and repeated Escape. 292 tests, lint, typecheck and build passed. Browser suite passed on retry after a repeated random tagline.

## Palette browsing and shortcut cues
- Tab and Shift+Tab highlight choices in place. Space or Enter accepts, Escape cancels. Preview shortcuts are marked separately from parameters.
- 292 tests, browser suite, build, typecheck and lint passed. Reviewed the browsing, destination and ready states in Chromium.

## Insert cursor handoff
- jk keeps the latest Insert map position from hover, plotting or aiming and preserves the draft. Verified with Chromium, 292 tests, browser suite, build, typecheck and lint. Corrected the browser test to compare consecutive tagline rotations.
