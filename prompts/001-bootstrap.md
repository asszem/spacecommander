# Project bootstrap · Space Commander

You are the lead gameplay engineer, AI designer and interaction designer for an original browser-based space tactics game. Work in the current repository. Begin with a short implementation plan, then build, run, playtest and refine the first playable release in this session. A player should be able to start a battle, watch it resolve entirely on its own, replay it with the same seed and influence the outcome through rapid keyboard commands.

## 1. What the player should experience

Imagine a tactical display on the bridge of a spacecraft. Four fleets close in from different parts of a star field. Two neighboring ships link up. One lends energy to the other, which fires a bright beam down a hex lane. The observer can follow the beam, understand where the energy came from and see why the AI chose that moment to fire. A damaged ship might disengage, receive energy from a teammate or sacrifice itself to finish an opponent.

The central design question is **how much can a human influence an autonomous battle by changing the way ships think?** Make it fun to watch without input. Give an experienced operator enough keyboard control to change priorities in the middle of a volley without losing sight of the fight. Every fleet and ship must be able to play independently from the first tick to the last.

Deliver both spectator play and the complete first version of the command interface, including selection, shortcuts, quick actions and a working autocomplete console. The user can assume command of a fleet while the simulation runs. Ships retain control of their own actions. Human input modifies AI policy.

Use the temporary display name **Space Commander** in one editable place. Use English for the initial UI. Create original ship designs and effects. Prioritize a polished, legible desktop experience.

## 2. Scope and working agreement

1. Inspect the repository, applicable AGENTS.md files, existing tooling and any shared project conventions before scaffolding. Treat an empty Git repository containing this prompt as a valid starting point. Preserve this file, existing work and unrelated changes. An existing repository needs no reinitialization. Leave Git history, staging, pushes and deployments to the owner.
2. Default to strict TypeScript, Vite, Canvas 2D for the arena, semantic HTML and CSS for controls, and Web Audio for original effects. Use npm and a lockfile unless repository conventions specify otherwise. Keep the game client-side and runnable as a static site, including from a subdirectory. Avoid backend dependencies, external AI services and runtime network requests for essential assets.
3. Build the game in the stages in section 12. Continue through all first-release stages without waiting for routine approvals, subject to the repository's instructions. If a browser tool is unavailable, exercise the headless simulation and all available checks and report the remaining verification gap.
4. Keep modules cohesive and generally under 500 lines. Prefer small typed functions and explicit dependencies. Keep simulation code independent of browser APIs. Keep the engine lightweight and use native browser facilities for the initial implementation.
5. The rules labeled **fixed** reflect the product brief. All numeric tuning beyond those rules and all **provisional** choices are starting points. Document meaningful choices in a short decision log. Make changes to provisional values when playtesting supports them. Preserve the alternatives to unresolved design questions.

### Release boundaries

The first release includes a complete autonomous match, formation tactics, both surplus-energy experiments, explainable AI at two levels, individual preference variation, a small switchable learning experiment, keyboard command play, visual and audio feedback, match setup, results and rematches.

Keep the first arena on a single plane. Reserve persistent trained AI files, strategy unlock progression, tournaments, networking, accounts, a campaign and playable 3D space for later. Leave small, practical extension points where specified. Do not spend the first release building dormant systems.

## 3. Arena and match setup

**Fixed.** Use a rectangular playing area tiled with approximately 150–200 hexagons. Default to **4 opposing players with 5 ships each**. Each player owns a distinct fleet. All ships belonging to that player are teammates. Each other fleet is hostile. There is at most one living ship per hex.

- Start with 16 columns × 11 rows, giving 176 playable cells. Use pointy-top hexes with an offset rectangular layout and axial coordinates internally. Use one canonical direction table, for example E, NE, NW, W, SW, SE. Render a small matching direction guide on demand. Hexes must remain regular when the viewport changes.
- Centralize neighbors, distance, direction, ray tracing, coordinate conversion and picking. Use a finite board without wrapping. Keep world coordinates separate from pixels. Isolate planar rules behind board operations so future elevation can extend positions, visibility and movement without changing the UI command grammar. Do not implement vertical gameplay now.
- For four players, place one fleet near the outer edge of each quadrant. Vary positions with a seed. Use comparable deployment depth and starting resources. Include adjacent allies so pooled firing can appear early. Avoid routine opening annihilations. For other player counts, distribute fleet areas evenly around the perimeter and grow each inward as needed. Validate actual capacity and prevent overlap. Avoid bias toward the first player in placement or initiative.
- Use short stable IDs such as A, B, C, D and A1, A2, B1. Keep IDs stable through losses. Use distinct ship silhouettes or insignia as well as color.
- Provide a compact setup screen at launch and an accessible setup panel on the results screen. Start with 2–6 players, 1–10 ships per player, 8 initial energy each, a seed, fleet strategy presets, learning mode and the experimental laser rule. Present advanced settings under a disclosure. Validate inputs and explain invalid combinations. Provide **Start battle** with sensible defaults and no required typing.
- Start in spectator mode with every fleet controlled by AI. Offer a fleet to command before or during a match. Keep other fleets inspectable. Restrict policy edits to the commanded fleet, and show that scope plainly. Returning to spectator mode leaves accepted policies running. Provide an explicit reset to autonomous defaults.
- On completion show winner or draw, elapsed ticks, losses, key strategy changes, seed and rules used. Offer one-click **New battle** with the same setup and a fresh seed, **Replay seed** with original initial settings and fresh AI state, and **Edit setup**. Distinguish replaying the initial conditions from replaying recorded commands. Include an exact replay of the completed match using its in-memory command log. Let the final effects finish before showing results.

## 4. Energy and actions

**Fixed.** Each ship has exactly one nonnegative integer combat stat, called **energy**. It is also its life and its action budget. There is no separate health, shield, ammunition or action-point meter. **Reaching zero for any reason destroys the ship immediately.** A committed shot survives the destruction of its emitter. No later effect can resurrect a destroyed ship.

Each living ship chooses one action per tick.

| Action | Exact effect |
| --- | --- |
| Rest | A surviving ship that spent nothing and took no action gains exactly 1 energy at the end of the tick. |
| Move | Pay 1 energy to enter one empty adjacent hex. A cost that consumes the last point destroys the mover. |
| Fire | Choose one of six straight hex rays and a positive integer power up to the available budget. Pay the full declared power at launch. Damage equals power at impact, subject to absorption along the path. |
| Contribute | As part of a coordinated volley, supply energy to one or more allied emitters. This consumes the contributor's action. |

A friendly first target receives energy equal to the beam's power. Healing is a transfer paid for by the firing side. Start without an energy cap. Reject fractional, zero, negative and unaffordable shots. Empty-space shots spend their committed energy and exit the board. AI should avoid wasting energy. An attack using the shooter's last point is legal. Make intentional sacrifice rare and understandable.

### Laser rules and the open design question

**Fixed.** A ray advances through the six-direction neighbor table until it hits a ship or crosses the board boundary. There is no aiming between axes. Determine the first occupied hex in the decision snapshot and lock the beam's mode at launch. A friendly first contact locks a healing beam to that ally. An enemy first contact locks a damaging beam. **A damaging beam retains its polarity for the entire path, including every friendly ship behind an enemy.** Preview the danger of collateral damage for the AI and the observer.

**Unresolved.** Which rule makes excess energy more interesting? Implement both behind a typed match setting, exposed in advanced setup, and keep the rule constant during a match. Use Pierce as the provisional default. Share targeting, payment and event code between the modes.

| Mode | A power-8 shot hits a 5-energy enemy |
| --- | --- |
| Pierce | Destroy the enemy and carry 3 damage along the same ray. A friendly ship next in line takes 3 damage. Continue through further kills until power is exhausted or the ray leaves the board. |
| Refund | Destroy the enemy, stop the beam there and return the unused 3 to the living source or contributors according to the policy below. The next ship is untouched. |

Exact kills have zero surplus. A surviving victim absorbs the whole remaining shot. Friendly-first healing ends at the intended ally. For a destroyed healing target, dissipate the energy and show a missed transfer. Do not redirect it. Track dissipated energy explicitly.

For the provisional refund policy, preserve the per-beam contribution ledger. Distribute unused points proportionally to the original contributions, using integer largest remainders with a deterministic tie-break. Apply refunds after impacts. A destroyed contributor's share dissipates. Never let a refund undo a sacrifice. Document this trade-off and include an example in the rules help.

## 5. Connected formations

**Provisional interpretation.** Edge-adjacent ships belonging to one fleet form a connected component, including transitive links. A–B–C can pool energy even when A and C do not touch. Compute connectivity from the snapshot each tick. A broken link affects the next decision. Show component membership, links, total available energy and the projected remaining energy of participating ships. Pooling is an accounting operation. Energy stays on its owner until a payment is committed.

A component is a coordination opportunity. Its members can hold position, move as a formation, detach or coordinate a volley. Give the AI an explicit cohesion preference and let it weigh a powerful firing line against risk to its donors.

- A pooled volley is one coordinated action per participant. Plan it as a list of beams with an emitter, direction, integer power and explicit contributions by ship. A participant may contribute to several beams within that single volley. An emitter can use allied energy and may emit along multiple directions as part of the same volley. Each beam starts at the emitter's hex. No firing from an imaginary center.
- Validate the entire plan before payment. Every source and emitter must belong to the same snapshot component. Each beam's contributions must equal its power. The sum charged to each ship across all beams cannot exceed its energy. Charge each point once. A donor or emitter cannot also move, rest, participate in a second volley or fire independently. Purely adjacent nonparticipants retain their normal action. A zero-cost relay that emits a beam still used its action.
- Prefer to preserve at least one point per participant. Permit a deliberate sacrifice when its expected benefit warrants it. Pooling does not grant passive energy sharing, automatic healing or free movement.
- For coordinated movement, propose one common neighbor displacement, debit one per member, and preserve relative positions. Allow entry into a cell simultaneously vacated within the same accepted translation. Require unique on-board destinations and no outside occupant. Reject a blocked translation as a whole. A ship may leave by making an individual move into an empty cell. Recompute groups after movement and losses.
- In a sample volley, A1, A2 and A3 hold 4, 3 and 5 energy. A1 emits 6 east funded by 3 from A1, 2 from A2 and 1 from A3. A3 emits 2 southwest from its own reserve. They finish payment with 1, 1 and 2. All three have acted. Nobody gains a rest point.

## 6. Time, fairness and resolution

Use a fixed-step deterministic simulation with a separate animation clock. **Provisional timing** is 900 ms per tick at 1×. Start with a continuous or finely stepped 0.25×–4× speed slider, clear labels and a 1× reset. Pause, resume and single-step must work. Ignore real elapsed time while paused or a tab is hidden. Bound catch-up work after stalls. At high speed simplify cosmetic particles before sacrificing visible gameplay events.

Use one authoritative phase order. Start with simultaneous decisions and committed volleys before movement.

1. At the tick boundary, apply queued commands in logged order. Create an immutable snapshot of living ships, their energy, positions, policies and connections.
2. Derive fleet priorities, collect ship proposals and reconcile formation plans. Validate movement and resource reservations. Individual moves require an empty snapshot target. Resolve competing destinations with seeded, fair tie-breaks. Turn rejected plans into a documented fallback, normally rest. No charge for a rejected move.
3. Commit all accepted costs together. Capture beam origins, paths, polarity and contributions before removing zero-energy ships. A ship that spends its last point on movement is destroyed at its origin and never arrives. Every committed beam launches, even in a mutual kill.
4. Resolve impacts against pre-movement positions. For a simple deterministic first version, process beams in a seeded initiative order independent of array iteration and frame rate. Skip the emitter’s own cell and trace outward from the first neighbor. Apply damage or healing immediately in that order. A destroyed ship is removed immediately. In Pierce mode a damaging ray passes through a now-empty hex. In Refund mode a previously destroyed first enemy yields a full unused shot for refund. A ray that started empty still misses. Record these choices as provisional, explain them in help, and test competing beams. Use the same event order for presentation. If an enemy in front of an ally disappears during payment, keep the damaging polarity locked. In Pierce mode the ally can receive the entire shot.
5. Settle eligible refunds. Move surviving accepted movers together. Casualties can leave a formation with gaps. Award +1 to each surviving resting ship. A ship receiving healing may rest if it performed no action. Recompute connectivity, update AI memory and evaluate the result.
6. If exactly one fleet remains, it wins. If none remain, show mutual destruction. Encourage engagement through pursuit, lane alignment and a seeded anti-stall tactic when progress ceases. Track inactivity by meaningful combat progress, since resting changes energy. Provide a configurable safety limit, initially 600 ticks, ending in an explicitly labeled stalemate draw. Tune AI until unattended default matches routinely end in a real victory.

Make the rules deterministic given the config version, seed, starting AI profiles and tick-indexed command stream. Use seeded randomness for gameplay, stable IDs for tie-breaking and a separate cosmetic random stream. Avoid dependence on wall time, object traversal order, DOM state or animation completion. Render event timelines between snapshots so selecting a ship reveals the state currently shown. Pausing mid-beam freezes the visible scene and status values. Stepping from a partial tick finishes that tick and stops at its boundary. Speed changes rescale the remaining animation without restarting it.

## 7. AI that the player can understand and influence

Make AI behavior the main source of variety. Use local, inspectable decision-making. Start with a utility-based system in which each ship scores legal actions against its current goals, surroundings and recent experience. Keep the candidate set small and deterministic. Six rays, neighboring cells, rest, and a few meaningful shot powers are enough. Consider lethal thresholds, a safe reserve, a low-cost shot and a deliberate all-in shot. Avoid enumerating every distribution of a large energy pool.

### Fleet commander

Each player has a commander that periodically chooses a doctrine and revisits it on significant events such as losing a ship, discovering a vulnerable enemy or breaking a formation. It sets shared intent, preferred enemies, aggression, positioning, acceptable risk, healing priority and cohesion. It can propose collective actions. Give ships room to respond to immediate threats. Smooth strategy switches with a minimum dwell time or a score margin. React promptly to human policy changes.

Start with at least these genuinely different doctrines. A title and short plain-language description must be visible in the UI for every strategy at both levels.

| Fleet doctrine | What the player should see |
| --- | --- |
| Focus Fire | Concentrate beams on opponents the fleet can eliminate together. |
| Phalanx | Stay connected and bring pooled energy into strong firing lanes. |
| Skirmish | Spread out, seek exposed flanks and reduce collateral risk. |
| Preserve | Recover endangered ships and trade shots when the risk is favorable. |

### Individual ship

Give every ship its own policy, stable identity, memory and current tactic. Include visible tactics such as **Line Hunter** (seek a clear firing lane), **Finisher** (seek a lethal shot), **Lifeline** (transfer energy to an endangered ally), **Battery** (link up and support a volley), **Withdraw** (break a dangerous line of fire) and **Recharge** (rest until a better action is affordable).

Estimate incoming fire, ability to kill, damage to allies behind the target, likely retaliation, energy after payment, distance to useful firing lanes and opportunities to link. Make these estimates aware of the selected surplus mode. Include pathfinding around allies, progress toward an engagement when no target is aligned, and protection against oscillating between two cells. A grouping coordinator can compare the value of independent proposals with one feasible pooled volley or translation. Keep reasons for rejected collective plans.

Expose the selected fleet doctrine, each ship's tactic, its last action and a short reason derived from actual scoring data. An example is “A2 donated 2 because A1 needed 6 to finish B4.” Show the owner of the current preference, whether autonomous or human-directed. Add an expandable inspector showing the top alternatives and influential weights. Avoid displaying predictions as facts or producing generic random explanations.

### Growth and evolution experiment

The long-term goal is to pit experienced AIs against beginners and eventually export and reload evolved profiles. **The evolution mechanism is open for experimentation.** Build a small, measurable foundation now.

- Define serializable, versioned data for a policy profile with normalized named weights, strategy IDs, seed and optional learning metadata. Keep it separate from per-match observations, active commands, tick counters and board state. Provide a pure way to initialize a match from supplied profile data. Test a JSON round trip in memory.
- Use small seeded variations around a baseline so ships express distinct preferences. Provide a comparable fixed baseline and an optional bounded adaptive mode in setup. Default to the fixed baseline for repeatable first experiments. Adaptive runs must also be reproducible given identical inputs.
- For adaptive mode, implement a modest, inspectable update at decision intervals from observed outcomes. For example, slightly raise the value of cohesion after an effective pooled kill, or reduce enthusiasm for an exposed move after heavy incoming damage. Use capped increments, a short credit window and bounded weights. Track effective damage, survival, valuable transfers and friendly casualties. Avoid rewarding aimless resting, mutual healing loops, overkill or empty shots.
- Display a concrete recent adjustment with its cause, previous weight and new weight. Keep human overrides separate from learned weights. Clearing an order restores normal AI control without erasing experience. Reset learned state on fresh battles for now. Never silently carry training across rematches.
- Supply a headless comparison command to run fixed and adaptive profiles across paired seeds and rotated spawn positions. Report wins, draws, median duration, casualties, pooled shots and friendly damage. Include a small reproducible sample in the development notes. Results are evidence for tuning. An improved win rate is a hypothesis to test.
- Keep strategy availability separate from scoring so future strategy unlocks can be explored. Document how later file import/export, validation, migration and trained-versus-beginner experiments would use the profile boundary. Defer file management, unlock rewards and long-term training UI.

## 8. Commanding a battle in real time

Treat command entry as a primary gameplay surface. A player should be able to select a fleet, change several ships' preferences and return to watching without touching the mouse. Every command changes an AI preference or control setting. Avoid direct move-to-hex or shoot-target orders.

### Selection and shortcuts

Use one typed command registry for validation, keyboard bindings, autocomplete, help and clickable controls. Include labels, arguments, applicability, examples and the handler. Keep bindings configurable. Show bindings beside buttons and in an overlay opened with ?. Respect browser and operating-system shortcuts.

| Input outside the console | Behavior |
| --- | --- |
| Click a ship or its roster row | Select and inspect. Shift-click toggles membership of a same-fleet selection. |
| 1 through 6 | Select the corresponding fleet for inspection. Present a clear Take command action for that fleet. |
| C | Take command of the selected fleet. Highlight the fleet prominently. |
| F | Select the whole commanded fleet. |
| [ and ] | Cycle living ships in the selected fleet with a stable order. |
| G | Select the current ship's connected group. |
| Shift + digit / Q then digit | Store / recall a numbered group. For example Shift+2 stores it and Q then 2 recalls it. Expire the prefix visibly and allow Escape to cancel. |
| A, P, S, D | Set fleet doctrine to Focus Fire, Phalanx, Skirmish or Preserve when the commanded fleet is selected. For ship selections, bind these keys to Line Hunter, Battery, Finisher and Withdraw respectively. Use L for Lifeline and H for Recharge. Display the current bindings beside their actions. |
| R | Clear the selected policy override. |
| Space / . | Pause or resume / advance a single tick while paused. |
| - and + or = | Decrease and increase simulation speed. |
| / or Enter | Focus the command input. |
| Escape | Dismiss suggestions, cancel a pending shortcut or leave the active input, then clear selection as appropriate. |

Check all six ship shortcuts for conflicts in each context. Give quick feedback if the selection is invalid. Remove destroyed members from stored groups. Do not silently retarget orders to a different survivor. Preserve ordinary keyboard access to buttons, menus, sliders and text fields. Ignore gameplay shortcuts during text composition, while typing, in editable controls and when standard modifier combinations are active.

### Command console

Implement a compact, keyboard-first bottom bar with quick-action chips and an editable autocomplete field. Use the same command model for both. Make the following examples work end to end, including completion of valid arguments.

~~~text
control A
select A2
select A1 A3 A5
select group A2
fleet A strategy phalanx
fleet A focus C
ship A2 strategy lifeline
selected strategy battery
selected aggression 70
selected cohesion 85
selected auto
fleet A auto
spectate
pause
step
speed 0.5
resume
help
~~~

Define aggression and cohesion on a documented 0–100 scale and map them consistently to scoring. A focus order biases the fleet toward a rival while allowing urgent defensive choices. A human strategy preference persists until cleared and influences scoring without forcing illegal actions. A ship's explicit preference takes precedence for its own tactic. Fleet intent still supplies context. Show a short reason when circumstances prevent the preferred action. Define reset scope precisely. Fleet auto clears commander overrides, selected auto clears the selected ship overrides, and a separate clearly labeled action clears all preferences for the commanded fleet.

- Suggest verbs, living IDs, legal scopes, available strategies and ranges as the player types. Use case-insensitive matching, stable ranking, short aliases for common policies and readable descriptions. Support Tab completion, arrow navigation, Enter to submit a complete command, Escape to dismiss, and command history with Up/Down when suggestions are closed. Give incomplete input a useful hint. Avoid executing partial commands.
- Show a compact command echo with scope, confirmation and effective tick. Keep the input ready for consecutive orders after submission. Make it easy to leave typing mode deliberately. Let the battle continue while typing. Visual updates must preserve caret position and focus.
- Apply simulation-changing commands at the next undecided tick. Accept orders while paused and show them as pending. Commands entered before the first tick affect the opening decision. Validate ownership and targets at submission and execution. If all targets have died, show a clear skipped status. Apply multi-ship edits to valid survivors and report omissions. Capture target IDs at submission.
- Keep selection, focus, speed and pause responsive immediately. Record simulation-affecting commands with effective tick and stable sequence number. Exercise commands through both the console and shortcuts to verify identical results. Make in-memory replay read-only until the user deliberately starts a new match.
- For the keyboard acceptance test, start a default battle with the keyboard, take control of A, switch to Phalanx, select A2's connected group, raise cohesion, pause, issue a Lifeline preference for A2, step one tick and resume. The operator must be able to verify which policy changed, when it took effect and how it affected a decision.

## 9. Tactical display, motion and sound

Design for a desktop monitor first. At normal desktop widths the left two-thirds of the main row hold the arena and the right third holds live tactical information. A persistent command deck spans the bottom. Keep the entire board and command input visible without page scrolling at 1366 × 768 and 1920 × 1080. Let long inspector content scroll independently. On smaller screens collapse secondary details into a drawer and keep essential playback controls usable.

- Use a dark blue-black star field with sparse stars of varied brightness, subtle nebula haze, restrained grid lines and high-contrast fleet colors. Distinguish factions by shape or emblem. Use crisp vector spacecraft with directional noses, engine glow and readable energy numerals. Keep scenery behind tactical information. Use a high-DPI canvas backing store, accurate picking after resizing and a stable camera.
- Place match state, tick number, speed slider, pause, step and sound controls in a slim header. Show a compact fleet roster, remaining ship counts and energy totals on the right, followed by selected strategy, reason, formation information and a limited event history. Use short tooltips and a clear hierarchy. Use real buttons and visible keyboard focus. Do not flood screen readers with per-frame announcements.
- Highlight selection, valid links, and the six firing lanes on inspection. Use line style or icons to distinguish transfer, harmful fire and possible friendly collateral. Show an unobtrusive donor-to-emitter pulse when pooled energy moves. Keep temporary labels short and prevent them from hiding nearby ships.
- At 1× aim for a brief targeting cue, a luminous laser core with a colored halo and a traveling pulse, an impact flash with a numeric delta, then a soft fade. Show a healing transfer with a distinct color, pulse shape and positive delta. A piercing beam should visibly lose intensity after each hit. Animate a refund back to surviving donors. A sacrificial shot must visibly launch before its emitter breaks apart.
- Animate movement continuously between exact hex centers with easing, orientation changes and short thruster trails. Allow roughly 350–500 ms at normal speed for a move. Explosions should have an initial flash, fragments and fading embers. Overlap independent effects while preserving cause and effect along each ray. Do not serialize twenty full-length animations into a single tick. Keep beams anchored at the launch position even if a ship is destroyed. Tune by watching a crowded match.
- Drive motion, impact labels, trails and particle ages from the same pausable presentation clock. At 0.5× a movement should take twice the real time it takes at 1×. Reduce nonessential flashes and motion when requested. Preserve readable action cues.
- Create short original laser, transfer and destruction sound effects. Unlock audio after a user gesture, provide mute and volume, limit concurrent voices and avoid clipping during volleys. Schedule sounds at visible events. Pause or silence active effects safely and avoid replay bursts on resume. The game must work with audio unavailable or muted. No background music is needed.

## 10. Repository shape and configuration

Use a structure close to the following, adapted to the repository. Create modules as they acquire responsibilities. Keep meaningful tuning values in validated JSON files under the root configuration directory. Add a "$comments" object for non-obvious fields, their units and constraints. Validate at startup and in tests. Report the exact invalid file and key. Treat commentary as metadata and exclude it from gameplay calculations.

~~~text
configuration/
  match.json          board, setup defaults, timing and safety limit
  combat.json         surplus mode and provisional combat options
  ai.json             strategies, descriptions, weights and adaptation
  controls.json       key bindings, aliases and command defaults
  presentation.json   palette, motion timing, audio and effects
src/
  main.ts             composition and startup
  simulation/         state, seeded RNG, phases, events and victory
  board/              coordinates, occupancy, components and rays
  combat/             intents, reservations, movements and settlements
  ai/                 commander, ship scoring, coordination and profiles
  commands/           registry, parsing, completion, queue and replay
  rendering/          camera, board, ships, effects and timeline
  audio/              effects and voice management
  ui/                 setup, controls, inspector, console and results
  assets/             original local artwork as needed
tests/                unit, scenario, deterministic and browser tests
scripts/              headless matches and profile comparisons
docs/                 rules, decision log and AI experiment notes
~~~

Keep the simulation callable in Node with no DOM, real-time clock or canvas. A useful contract is a match initializer plus a tick function that consumes state and ordered commands and returns the next state with typed events. Keep AI proposals, validation, settlement and presentation separate. Give actions stable IDs so a pooled payment, laser, kill and refund can be traced together. Record reasons as structured data and format display text at the UI boundary.

Snapshot validated match settings at start. Keep a versioned initial specification and a small ordered input log for replay. Reconstruct the run from those inputs. Avoid storing every rendered frame. Include the rules version, seed, profile data and a deterministic final state digest or canonical serialized state in headless reports. Changing sound, frame rate, hover state or speed must leave the simulation outcome unchanged.

## 11. Verification and acceptance tests

Use a fast unit-test runner such as Vitest and a real-browser runner such as Playwright. Expose documented npm scripts for dev, build, preview, type checking, linting, unit tests, browser tests, headless simulation and AI comparison. Make failure output identify the seed, tick and smallest useful event trace.

### Required deterministic scenarios

Unless otherwise specified, isolate the described interaction. Use resting targets and check hit values before rest credit. Keep action, impact and end-of-tick values distinct in test assertions.

| Fixture | Expected result |
| --- | --- |
| A ship rests at 5, then moves to an empty neighbor | 6 after rest, 5 after moving. |
| A ship at 1 moves | It is destroyed by the cost. The destination remains empty. |
| A ship at 3 fires 3 at a resting enemy at 3 | Both are destroyed. A final two-ship duel ends in a draw. |
| Two enemies each commit their last point against the other | Both launches are recorded. Neither ship returns to life. |
| Power 8 hits an enemy at 5 then an ally at 6 in Pierce mode | Enemy dies, ally falls to 3 before any end-of-tick rest. |
| The same line in Refund mode, shooter starts at 10 | Enemy dies, ally takes no damage, shooter ends with 5 if otherwise untouched. |
| Power 8 hits enemies at 2 and 3, then an ally at 3 | All three die in Pierce mode. No energy remains. |
| A friendly ship is first on a power-4 ray | The target gains 4 at impact. A ship behind it is unaffected. |
| A friendly target pays its last point before healing arrives | The target stays destroyed. The transfer dissipates. |
| A shot exactly kills, or crosses an empty lane | The exact kill has no surplus. The empty shot costs its declared power. |
| Two beams target the same first enemy | Repeatable initiative, locked polarity and correct surplus handling after the first kill. |
| The 4/3/5 pooled example in section 5 | Final debits leave 1/1/2 before incoming effects. No duplicate spend or recharge. |
| A pooled shot with contributions 4 and 4 earns 3 back | Deterministic shares of 2 and 1. A dead donor's allocated share dissipates. |
| A component loses its middle ship | Former neighbors cannot pool across the gap on the next tick. |
| Two ships request one empty destination | One accepted move, no overlap, no duplicate charge. |
| A translation has a blocked destination | Reject the whole translation. No partial movement fee. |
| A replay is run with alternate frame rates and speeds | Identical simulation states, event order and winner at equal ticks. |
| Orders target lost ships or a fleet outside human control | Visible rejection or skip. No unexpected edits to surviving ships. |

Add generated or multi-seed checks for nonnegative integer energy, one action per ship, unique occupancy, no resurrection, valid rays at corners, legal spawns and consistent component membership. Track changes in total energy using actual ledger entries. In particular, account for rest gains, movement costs, firing costs, effective damage, successful transfers and refunds. Overkill is never extra damage to a dead ship.

### Gameplay and browser checks

1. From a clean install run all available quality checks and a production build. Launch the built app and verify it works with a non-root base path. Check for console errors, missing assets and unhandled audio failures.
2. Run at least 100 seeded unattended default matches per surplus mode, plus minimum and maximum setup smoke tests. Report winner distribution by spawn, median and high-percentile duration, actual victories, mutual kills, safety-limit draws, first-contact ticks and frequency of pooled shots. Aim for at least 95 actual victories per 100 default matches in each mode as a provisional tuning target. Investigate loops, excessive instant eliminations and persistent position bias. Never force a winner to meet this target.
3. Compare fixed and adaptive profiles across paired runs. Demonstrate at least one reproducible weight change and the event behind it. Check fixed profiles remain unchanged, adaptive weights stay bounded and a new match resets learned state.
4. Exercise the keyboard scenario in section 8, valid and invalid autocomplete, suggestions after deaths, group recall, command history, text focus, pause queues and rapid consecutive inputs. Confirm an order changes an AI score or a decision in a controlled fixture and clearing it restores the baseline.
5. Check pause mid-move and mid-beam, speed changes during an explosion, one-tick stepping, a hidden tab, mute, rematch and exact replay. Verify no position jumps, audio bursts, duplicate effects or delayed commands leaking into a new match.
6. Inspect screenshots at both target desktop sizes and a narrow viewport. Watch at least one full default battle at 1× when playback tools allow. Check dense formations, overlapping lasers, deaths, readability and keyboard focus. Inspect a frame sequence or recording for animation continuity. State exactly what was visually and audibly verified.

## 12. Delivery sequence

Each stage should leave a runnable increment. Keep a short progress checklist with implementation and verification status. Finish the full release, including keyboard play.

1. **Foundation.** Scaffold, configure checks, validate settings and draw a correctly fitted star field, grid and four seeded fleets. Verify picking, layout and deterministic setup.
2. **Simulation.** Build the headless tick engine, action costs, six-direction targeting, both surplus policies, destruction and results. Add scenario tests before tuning behavior.
3. **Autonomous battle.** Implement fleet doctrine, individual tactics, connected movement, pooled volleys and anti-stall behavior. Run seeded battles. Make decisions explainable in the inspector.
4. **Watchability.** Connect the event timeline, movement, lasers, healing, destruction, audio, pause, slider and stepping. Tune timing against live battles.
5. **Command play.** Complete the keyboard and pointer selection model, registry, shortcuts, autocomplete and policy overrides. Finish setup, results, rematches and command replay. Verify the keyboard-only scenario.
6. **Evolution and balance.** Add seeded profiles, optional adaptation and paired comparisons. Run the match matrix, investigate outliers, polish the UI and repeat the checks.

### Definition of done

A fresh checkout can be installed and launched using documented commands. A new user can start a four-fleet battle in one action and watch it finish without intervention. An experienced user can change tactics at speed, see why a ship responded, pause to inspect the outcome and replay it. Connected ships can genuinely coordinate an attack, including multi-direction fire. Both surplus rules are playable and tested. The code supports measurable AI experiments without requiring any external service.

Write a concise README with quick start, controls, configuration, test commands, headless examples and troubleshooting. Document settlement order, assumptions, future profile persistence and remaining design questions. Include one reproducible seed and command sequence that demonstrates a meaningful tactical change. End your response with the working run command, what you built, test and balance results, any unverified behavior and the most useful next design decision supported by the playtest data.
