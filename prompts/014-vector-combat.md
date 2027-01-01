# 014 · Vim Commander — Vector Combat

Implement Vector Combat in the live sandbox after 013. Follow AGENTS.md. Make a battle readable by watching ships turn, track, commit and fire. A spectator should be able to tell that three ships are lining up on the same moving contact before any of them fires.

Keep the desktop layout, keyboard command model, current arena, single-cell occupancy, hex routes, formations, patrol, traffic resolution and movement costs. Movement and facing are independent. Retain the historical battle engine unchanged. Defer tactical AI, balance tuning, free-flight navigation, ship construction and commentary to later prompts.

## 1\. Establish one physical model

Start with deterministic fixtures in tests/. Trace Run.advance and schedule in src/simulation/sandbox.ts, movementProgress, lasers, weaponOrders, components and destruction. Extract small DOM-free geometry and tracking modules. Keep board rays for navigation and the six explicit bearings. Audit their use in live combat, including previews and logs.

*   At any simulation timestamp derive every moving center from the same movementProgress snapshot, including acceleration, braking and traffic constraints. Use world coordinates, independent of canvas scale. One range unit is the distance between adjacent centers (√3 board units). Include the exact range boundary.
*   Represent each ship by its visible circular body. Derive drawing and collision size from the same radius. Give asteroids a consistent visible collision rim around their artwork. Ignore labels, gauges, glow, selection rings and beam thickness. Size never changes cell occupancy or route eligibility.
*   Cast from the nose on the facing ray, ignoring the shooter. Take the nearest nonnegative ray–circle entry among live ships and intact asteroids. Count tangency and origin contact, including an origin inside another body. Use a documented numerical tolerance and stable entity keys for ties. Clip misses against the logical board rectangle, independent of viewport. A beam never stops merely because it crossed targeting range.
*   Share the pose, range, first-contact and obstruction queries across simulation, previews and observation. Separate the predicted line to a desired aim point from the actual ray along the nose. Keep queries pure. Renderers must never decide hits.

## 2\. Track, commit and resolve

Use the existing integer simulation clock and event deadlines. Schedule moving-target tracking on fixed simulation boundaries while needed, independent of animation frames and calls to advance. Include motion of the shooter and possible blockers. Sample moving aim often enough to follow a close pass smoothly. Recompute from the current snapshot at order changes and simulation deadlines, never just because a frame ended. Retain precise launch, power, arrival and stationary turn deadlines. Use a common angular scale with class-specific turn rates, deterministic shortest turns, a fixed half-turn tie and carried fractional work. Clamp to the desired heading without overshoot. Do not accumulate unused turning time. Document tracking cadence and angular precision. Test that frame partitioning cannot change outcomes.

| State | Behavior |
| --- | --- |
| Idle | Face travel when moving, retain the last heading at rest. Turning the nose never steers or interrupts movement. |
| Seeking | Keep the order when a live target leaves range. Lose lock, spend no shot energy and reacquire automatically on re-entry. Never follow without a navigation order. |
| Tracking | Turn toward the current center, even during recharge. An obstruction prevents a clear targeted shot but need not stop turning. Each group member acts independently. |
| Committed | Once charged, aligned to center within angular precision, in range and clear, freeze the world bearing, shot amount, intended identity, focus and launch deadline for the existing preparation delay. Keep moving. |
| Emission | Cast once from the actual emitter at the deadline along the locked bearing. Spend the shot once, hit first contact or miss, then release the emitter. No randomness, homing, projectile travel time or automatic repeat. |

*   A target lost before commitment cancels its request and retains charge. After commitment, target movement, destruction, obstruction, group changes or lost range cannot redirect or recall the shot. A shooter destroyed before emission cannot fire. Respect disabled weapons, aborting a disabled launch without spending its stored charge. A same-time fatal impact cannot suppress an already due shot.
*   Protect committed work from queue replacement, urgent orders, discharge, hold and deletion. Keep later orders editable. Reject conflicts before mutation with a clear reply. Group preemption must respect the committed emitter. Pause freezes simulation time.
*   Settle arrivals and energy, resolve all due rays against one pre-damage snapshot, then apply existing simultaneous damage, shield sharing, component damage, asteroid destruction and cleanup. Focus applies only to the intended identity. Intercepts take general damage. Preserve integer accounting and one volley total per target per observing crew.
*   Emit immutable shot data with simulation time, shooter and intended/actual stable identities, origin, bearing, endpoint, power and impact outcome. Distinguish a miss from an intercepted shot. Retain useful movement positions for impact and destruction effects. Remove cell-index and six-bearing assumptions from beam consumers, including grid sparks in src/rendering/grid.ts and journal descriptions. Preserve one-shot sound triggers and avoid duplicate playback on redraw or load.

## 3\. Differentiate ships and persist the rules

Add human-editable JSON presets under configuration/balance/ with one developer selection in configuration/. No new settings screen is required. Validate in src/config.ts and test configuration errors. Use the differentiated preset initially for new scenarios. These values are experimental.

| Type | Range | Travel speed | Turn speed | Body diameter |
| --- | --- | --- | --- | --- |
| Scout | 3 | 130% | 175% | 60% |
| Fighter | 4 | 115% | 140% | 75% |
| Frigate | 5 | 100% | 100% | 90% |
| Destroyer | 6 | 80% | 60% | 100% |

*   Provide a uniform comparison preset with range 5 and all percentages 100, also used for untyped or legacy classes. Both presets use Vector Combat. Use existing healthy speeds and full puck diameter as references. Reject unknown preset selections, missing required rows, unsafe rates, invalid sizes and nonpositive values.
*   Combine travel speed with engine integrity when scheduling a step. Keep existing acceleration, braking, navigation turn costs, hull, shield, battery, laser capacity, production, charging and recovery. Preserve damaged-engine and disabled-system behavior. Check mixed-speed convoys, occupied destinations and formation waits.
*   Snapshot effective settings for generated scenarios, manual placement, restart, saves and live simulations. Extend scenarioCode, decodeScenario and the startingPower codec with VC7 to reproduce the selected values even after configuration edits. Keep VC1–VC6 readable with uniform mobility defaults and preserve seeded board generation.
*   Bump match rules from 15 to 16. Update navigationSave validation and migrations for stored settings, poses, angular work, tracking deadlines, pending launches, beams and wrecks. Preserve earlier supported saves including v15 using uniform defaults and existing in-flight navigation deadlines. Convert old facing units, re-evaluate uncommitted orders and retire obsolete angle alerts. Migrate a valid pending launch from its saved heading, amount and remaining delay without double spending. Preserve or expire old cosmetic beams safely. Explain that migrated battles continue under new rules. Reject malformed state before replacing the current run.

## 4\. Adapt controls before balance work

Keep the same human and live AI command path. Update commands/hierarchy, weapon, submission, replies, help and direct channels together with live UI targeting, journal and status. Distinguish shared files from historical-only consumers before editing. Reuse existing syntax, shortcuts, aliases, queues, priorities, power, focus and Follow and Fire. No new steering vocabulary is required.

*   **Entity** — Track a stable ship, contact or asteroid identity. List clear in-range opportunities and show which members can engage. Accept a valid explicit target even when some members must wait. A blocker holds the targeted shot until clear. Preserve deliberate friendly targeting by explicit ID. Never silently substitute a blocker for the selected target.
*   **Hex** — Aim at a fixed center, recomputing bearing as the shooter moves. Highlight positions in range and visible to all selected shooters, including an occupied destination. Exclude zero-length aims. Keep keyboard, number and pointer selection consistent. Before commitment, hold if a body blocks the segment to the point. A body containing the point counts as the destination. A clear shot continues beyond the point.
*   **Direction** — Preserve E, NE, NW, W, SW and SE as fixed world bearings. No acquisition range applies. Preview first contact. For both Hex and Direction, hold if a friendly is first anywhere on the ray. Recheck all modes at commitment. A friendly entering afterward can be hit.
*   **Power** — Keep Full based on stored charge at activation, percentage rounding, exact amounts and persistent recharge settings. To track from empty with existing commands, let an active Charge aim ahead at its immediately following Fire request, e.g. S1WCMax,S1WFC3. Fire only after Charge completes. Do not skip other work, start held orders, silently buy energy or turn one shot into repeated fire. Explain insufficient store and the Charge sequence in previews.
*   **Feedback** — Replace obsolete firing-angle prompts with range or obstruction reasons. Reuse Follow, Wait and Cancel where applicable. Offer Follow only for followable targets. Wait keeps the request pending. Cancel releases the uncommitted order and retains the charge. Follow adds pursuit without repeating the shot. Keep single-shot and navigation queues independent. Retire resolved alerts, avoid repeated prompts while waiting and suppress per-member alert floods. Show each ship’s readiness, current blocker and projected power accurately. Distinguish a target that can be tracked from a shot ready to commit. Revalidate at submission and execution.
*   Preserve compact and spaced case-insensitive commands, explicit shortcuts, unambiguous prefixes on Enter, ambiguity choices and Tab completion. Cover S1WFC3, S1WF10TC3, G1WFC3P50%FW, S1WFH42 and S1FFC3 with full, direct and queued equivalents where supported. Update docs/commands.md, help, rules and configuration documentation.
*   In live AI observations and validation replace obsolete firing-axis checks with the same geometry and availability used by humans. Limit changes to compatibility. Do not redesign pursuit, scoring, target choice, planning or commander timing. Preserve parser-based submission and player visibility.

## 5\. Present the battle

*   Draw the nose or orientation cue along the simulated bearing, including portrait mode. Show a restrained pre-launch cue. Draw and fade the recorded beam in place even as both ships move. Keep IDs, hit points and gauges readable on small ships.
*   Hide decorative and playable hex lines and numbers while spectating. Keep the arena boundary, ambient background, ships, rocks and combat effects visible. Preserve setup tools and human H preference when switching players.
*   In human play reveal contextual navigation and aiming overlays. Indicate the selected ship’s circular range, clear and obstructed targets and predicted first contact. Keep hex numbering available for precise orders. Reuse existing background effects. Hold overlay visibility briefly across related inputs, then fade without flashing or stale highlights. Honor reduced motion. Do not add a permanent stats panel.

## 6\. Review and acceptance

1.  **Geometry** — Test off-axis shots, all bearings, exact range boundaries, tangent, near miss, adjacent bodies, tied hits, mid-step interception, destroyed obstacles, fixed hex overshoot and board-edge misses. Verify coordinate agreement between preview, simulation and rendering at the same instant.
2.  **Signature encounter** — Build a seeded fixture with three moving group members charging and independently turning toward one moving contact. Verify aim before recharge completes, independent deadlines, blocked members waiting, loss and reacquisition, a late crossing after commitment, exact endpoints and one shot per order. Inspect the encounter in spectator playback.
3.  **Regression** — Cover queue edits and discharge on both sides of commitment, group changes, target loss, disabled systems, simultaneous lethal fire, focused and incidental hits, mixed-speed traffic and energy totals. In tests/lasers.test.ts replace the old launch-time movement cancellation with a locked-bearing assertion. Split existing interception cases into blocked before commitment and crossing after commitment. Retain damage and friendly-fire coverage.
4.  **Reproducibility** — Compare event sequences and final simulation state across one large advance, irregular small advances, playback speeds, pause, viewer changes and save/load while tracking and committed. Test old saves and codes, invalid snapshots and both presets. Check that idle runs schedule no tracking work and dense volleys make forward progress.
5.  **Interface and integration** — Run npm run typecheck, npm run lint, npm test, npm run build and npm run browser on the build. Verify keyboard-only play, group and direct orders, focus, previews, alerts, grid transitions, spectator switches and audio. Smoke-test the live commander with npm run ai:simulate -- --seed 42 --trace. Check valid submission and progress without treating victory or tactical quality as acceptance criteria.
6.  Report files changed, rule and save compatibility, checks and limitations. Leave balance comparisons and new AI behavior for their own prompts.