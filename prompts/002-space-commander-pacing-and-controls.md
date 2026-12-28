# 002 · Space Commander — Battle pacing, tactical clarity and controls

Work as a senior game developer, interaction designer and gameplay tester on the existing browser game **Space Commander**. Implement this follow-up to 001, the original bootstrap. The working game has received its first playtest. Build on that implementation and preserve its visual direction. The right panel needs the most substantial redesign.

The playtester found battles over too soon to influence, yet individual ticks felt slow and repetitive to watch. They could see a ship, a line and a number without knowing what the ship had decided. Make it possible to follow one ship's reasoning through its visible action and the result, then learn to influence that decision without memorizing the whole keyboard.

## 1. Start with the running game

- Read applicable AGENTS.md files, the existing README, configuration and original bootstrap if present. Inspect the actual code and run the current build. Treat 002 as the updated product direction wherever these requirements differ from 001. Preserve user changes and leave Git writes and deployment to the owner.
- Make **Space Commander** the official name. Check the browser title, visible headings, setup, results, Field Manual, documentation and any installed-app metadata. Keep stable storage keys, replay versions and deployment paths compatible.
- Reproduce the reported problems before changing the implementation. Capture a baseline battle seed, a right-panel screenshot, a short movement sequence and the paused line-offset case where possible. Trace the data behind the curved telemetry symbol, its number, the existing dotted lines and the activity messages. Use their actual semantics in labels and explanations.
- Give a short plan and proceed through implementation, playtesting and refinement. Keep settings in the existing configuration system. Reuse the command registry, simulation events and rendering transforms. Avoid unrelated refactors.
- Preserve autonomous battles, indirect AI control, pooled energy, the existing combat rules, deterministic replays and current keyboard/console workflows. Leave the **Decision Analysis** redesign for a later prompt. Keep it accessible and include it in help coverage.

## 2. Make battles lively to watch and manageable to command

### Automatic playback profiles

Maintain two independently adjustable playback speeds. Start new matches as an observer in **Watch** unless the user chooses a fleet to command. On taking control, automatically activate a slower **Command** speed. Releasing control restores Watch speed. Remember the last user-selected value for each profile independently across matches. Use existing settings persistence if available.

- Show the active profile and speed together beside the slider, for example “Watch · 1.5×” or “Command · 0.5×”. Those numbers are provisional starting points for testing. Calibrate them against the current build. Give Command enough time to inspect a ship and issue a meaningful preference before the situation has passed.
- Drive switching from the authoritative change in control, regardless of which input initiated it. Inspecting an opponent, selecting ships, hovering, opening a panel or typing must leave playback speed alone. Changing directly between controlled fleets retains Command speed.
- Preserve the exact playhead position and pause state through profile changes. A paused player taking control stays paused. Changing a profile's speed updates only that profile. Use the same time controls for the slider, shortcuts and console.

### Duration and pacing

Aim for **2–4 minutes of active playback for a typical default four-fleet, five-ships-per-fleet battle at the default Watch speed**. Command play may last longer. Measure from battle start to the decisive result, excluding setup, pauses, background-tab time and results screens.

1. Run at least 100 reproducible default seeds before and after tuning, using the same seeds. Record median and 10th/90th percentile duration, share lasting 120–240 seconds, ticks to first meaningful contact, time to first elimination, winner distribution and draw rate. Convert simulation ticks to active playback time using the actual presentation clock. Verify estimates against at least one timed browser run.
2. Diagnose the two timescales separately. Identify the source of the rhythmic pauses within a turn and what ends whole matches quickly. Check for long synchronized holds, immediate high-power opening volleys, abrupt fleet collapse and a slow endgame. Use the evidence to choose changes.
3. Target a median inside the window with a majority of matches in range. Let unusual quick victories happen. Preserve decisive play. Tune existing configurable deployment, AI and balance parameters if needed, in small measured steps. Keep single-stat energy, one action per ship per tick, sacrificial shots and laser semantics intact. Do not inflate duration with artificial waiting, forced minimum lifetimes, delayed victory screens or prolonged stalemates.
4. Distinguish presentation changes from gameplay changes in the results. For identical game settings, seed and tick-indexed inputs, changing speed, viewing help or rendering more frames must preserve simulation results. If the time target conflicts with the fixed rules, report the measured gap and propose a separate design change.

### Continuous motion over discrete decisions

Keep deterministic ticks. Make the visible game feel like continuous real time. Inspect the playback timeline for simultaneous stop-start easing, idle gaps, jumps at frame boundaries and effects that reset together.

- Interpolate the displayed world on every frame. Carry motion naturally across consecutive moves, including turns. Let ships accelerate when starting and decelerate when stopping. Avoid every ship braking to rest at every hex center. Keep trajectories within legal paths and honor arrival times.
- Overlap independent actions and let trails, engine glow and impact fades span tick boundaries. Maintain the order of causally related events, including energy donation, launch, impact and destruction. Preserve simultaneous outcomes. Use the existing committed event data for any visual lookahead and never decide a future tick early at the expense of the player's command window.
- Apply playback speed consistently to movement, effects, overlays and sound cues. Pause must freeze the displayed scene exactly. Maintain reduced-motion support. Check a multi-tick pursuit, a crowded volley and a ship that recharges while others move at both default speeds.

### Single-step

Add **Shift+Space** as an alias for the existing step command. Retain plain Space for pause/resume and the existing period shortcut. Route all step actions through the same handler. When paused at a boundary, advance exactly one tick and finish paused. Mid-animation, complete the current partially displayed tick and stop at its boundary. If running, pause and perform that same step operation. Ignore key repeat and prevent a second Space action or page scroll. Respect text input, composition, focused native controls and modal ownership. Include the shortcut on the step control, in help and in the tutorial.

## 3. Rebuild the right panel around fleet and ship identity

Keep the existing tactical aesthetic and the useful Fleet Telemetry overview. Organize the panel so the eye can move from fleet identity to doctrine, individual ships, their decisions and recent outcomes. Give the primary controls room at common desktop sizes. Keep secondary details collapsible when space is tight.

### One team name in each location

- **Battlefield.** Draw one readable fleet label per living team above its ships, with a matching color and compact identifier. For example, “A · Vega”. Anchor to the upper envelope of a stable group of living ships. When the fleet separates, choose a representative cluster with stable tie-breaking. Keep a single label. Smooth anchor changes, avoid flicker after losses, prevent clipping and resolve collisions with other labels, ship values and action indicators. Use a short leader if displaced. Remove the label after the last ship's destruction is shown.
- **Right panel.** Show the full team name once at the top of its group, with the same colored letter and emblem as the map. Group its doctrine and ship controls beneath it. Use concise colored identifiers elsewhere, with accessible names and hover details. Preserve a non-color way to distinguish every team.
- Make ownership obvious. A doctrine such as **Phalanx** belongs to the fleet. A tactic belongs to a ship. Show the difference in plain language and visibly separate “inspecting” from “commanding”. Distinguish a preference set by the human from the action the AI actually chose.

### Telemetry and ship controls

Identify what the curved line and neighboring number actually represent. Give the metric a short visible label or a recognizable symbol with a visible legend, units where appropriate and a precise explanation. If it is a trend, state the time window. Remove unnecessary decoration that looks like data.

Replace ambiguous tokens such as “A1 .9” with recognizable ship buttons. Each shows its ship silhouette, stable ID, clearly labeled energy and a separate action indicator. An illustrative compact layout is “A1   ⚡ 9   ↗ Move”. Use designed icons matching the game. Provide an accessible name such as “Vega A1, 9 energy, moving northeast”. Make hover, focus, selection and pending changes visibly distinct.

Hovering or keyboard-focusing a ship button must immediately highlight that exact ship at its displayed location on the battlefield, including while paused. Leaving restores the previous appearance without losing selection. Mirror map hover in the roster. Clicking selects the ship through the shared selection model. Keep the roster stable while values update so targets do not jump under the pointer.

## 4. Show the action each ship actually chose

Use the **accepted decision for the tick currently on screen**. A strategy name alone cannot tell the player what the ship is doing. Do not show speculative next moves, all possible firing lanes or generic dotted links as the default decision overlay. Retain useful connectivity information as a separate, clearly identified layer or on-demand inspection.

Use a consistent icon, color and short verb for every action across the map, roster, activity list and help. Keep team identity on the hull and label. Use action styling on the overlay. Start with the following visual vocabulary and adapt it for contrast and color-vision accessibility.

| Decision | Map treatment | Detail shown on inspection |
| --- | --- | --- |
| Move | Cyan directional arrow to the committed destination with a distinct endpoint | Direction, destination and energy spent |
| Recharge | Amber charging ring or battery icon on the ship, with no target line | Resting, with +1 shown when awarded |
| Fire damage | Orange-red beam path with an attack icon and directed impact markers | Power, direction, actual hits and any collateral damage |
| Fire healing | Green transfer path with a plus symbol and clear direction | Recipient and actual energy transferred |
| Contribute | Violet directed support link to the emitter | Energy supplied, emitter and pooled volley |

- Display each selected ship's own action at once. Show all accepted directions for a split volley. A ship that both supplies and fires may need multiple indicators. Use clear endpoints for misses. Distinguish a paid shot from damage actually applied. Show rejected or interrupted actions accurately. At match start, use “Awaiting first decision” until a real decision exists.
- When paused, keep the current decision visible. At a completed boundary retain the last resolved action with its tick label until the next starts. For a completed move show the traveled segment with the ship at the destination. Mark queued policy edits as pending. Do not invent a future decision or relabel the previous action after a command.
- **Fix the reported one-hex-left offset.** Reproduce by pausing and selecting a ship. Inspect coordinate conversion, row parity, camera transforms, pixel ratio, interpolation and which snapshot feeds picking versus drawing. Share one world-to-screen transform and one displayed pose per ship across rendering, picking, highlights and current action anchors. Keep actual beam launch origins and historical movement endpoints fixed to their event coordinates. Verify both row parities, edges, resizing, high DPI and mid-move pause. A stationary ship's line must meet its center within a small measured pixel tolerance.
- For crowded selections, keep every action visible while reducing redundant labels. Let hover emphasize one path without clearing the others. Provide a compact action legend.

### Activity feed

Replace ambiguous messages like “B6 · Damage 4” with explicit subjects, verbs, recipients and amounts. Use actual event data and concise phrasing. Examples follow.

- “A1 hit B6 for 4 damage. B6 has 3 energy left.”
- “B6 transferred 2 energy to B2.”
- “C3 spent 1 energy moving northwest.”
- “A2 contributed 3 energy to A1’s volley.”
- “A1’s beam destroyed B6 and dealt 2 collateral damage to A4.”

Use the relevant colored IDs with a tick marker. Distinguish damage received, power spent, energy returned and a final sacrificial discharge. Group related events by action ID when available. Preserve readability during simultaneous volleys and avoid double-counting the same hit. Let the player inspect a referenced ship when it is still alive.

## 5. Add fast, predictable multi-selection

Use the existing selection model for the arena, roster, keyboard, groups and console. Keep normal clicks and existing keyboard workflows. Make the following gestures work during play and while paused.

| Gesture | Result |
| --- | --- |
| Left click | Select one ship. Preserve the existing Shift+left-click toggle. |
| Hold left and drag | Show a translucent selection rectangle. Preview the ships inside and commit the selection on release. Shift adds to the current selection. |
| Hold right and draw | Paint a visible freehand stroke. Add each ship touched by the stroke once. A closed loop is unnecessary. Ships inside a loop that the stroke never touched stay unselected. |
| Shift+right click on a selected ship | Remove only that ship. A click on an unselected ship leaves selection unchanged. |

Use pointer capture, a small drag threshold and canvas-local coordinates. Test each stroke segment against visible ship hit areas so a fast swipe cannot skip a ship between pointer events. Suppress the browser's context menu only for relevant arena gestures. Handle cancellation, Escape, lost capture, pointer release outside the board and ships destroyed during a gesture. Clean up transient graphics and avoid an extra click on release.

Respect existing ownership and same-fleet rules. For a gesture crossing several fleets, prioritize the commanded fleet when present among hits. Otherwise prefer the current fleet among hits, then the first eligible fleet touched. Preview which ships qualify and explain exclusions. Inspecting enemies must never grant command authority. Keep selection synchronized and show the selected count. Confirm that every selected ship's action remains visible after a group selection.

## 6. Add an interactive interface guide

Place a **Help mode** toggle with a question-mark icon beside **Field Manual**. Make the two purposes clear. The manual remains available as a reference. Help mode lets the user explore the live interface safely.

1. On entry, remember whether playback was running, freeze the scene and audio at the current playhead, display an obvious active state and change the game cursor to a question-mark help cursor. If already paused, retain that state.
2. While active, hovering or focusing any meaningful interface element displays a designed, formatted tooltip. Cover controls, icons, metrics, disabled states, ship buttons, doctrines, fleet letters, activity entries, speed, action markers, links and canvas objects. Explain setup and results controls where applicable. Include the help toggle itself. Keep live roster-to-map highlighting available.
3. Give each tooltip a concise title, plain-language meaning, effect or current value, and shortcut when applicable. For disabled actions, explain why. For example, “Phalanx — This fleet prefers to stay connected so ships can combine energy. Individual ships may still break away when threatened.” Derive values, bindings and exact effects from the implementation. Use a reusable styled component with readable typography, icons, keycaps and viewport-aware positioning. Keep it clear of the inspected target.
4. Support pointer hover, keyboard focus and accessible text equivalents. Include focusable alternatives for canvas-only information. Prevent accidental orders, selection changes, stepping and playback toggles during exploration. Allow scrolling, navigation, help exit and access to the manual. Manage overlapping pause reasons so closing one overlay never resumes behind another.
5. Exit via the toggle or Escape. Restore the prior play state, speed, selection and focus as appropriate. Disable explanatory popovers and the help cursor outside this mode. Keep ordinary labels, focus cues and ship highlighting available. Do not let a help session carry playback state into a new match.

Inventory meaningful UI elements and give each a help entry through the existing registry or a small shared metadata source. Verify coverage, including elements added in this iteration. Avoid duplicated keyboard mappings and browser-native title popups that compete with the designed tooltips.

## 7. Teach keyboard play and strategy through practice

Add an inviting **Practice** entry to the start screen and a way to revisit lessons from the Field Manual. Keep normal battles available immediately. Guide new players through short interactive scenarios, then unlock an **open sandbox** when the guided sequence is complete. Remember completion locally when available. Allow replay of any completed lesson without losing progress. Keep the unlock limited to practice.

Build lessons on the real game engine, controls and AI. Start with **one player-controlled ship** and a predictable situation. Reveal only the controls needed for each step. Each lesson needs a small goal, a suggested input, an observable consequence, a short explanation and an instant retry from the same state. Teach both mouse and keyboard options. Accept equivalent valid inputs. Avoid automatic timeouts while the learner reads.

| Lesson | Player experience |
| --- | --- |
| Read your ship | Select one ship, identify energy, use Space and Shift+Space, then recognize a recharge and its energy change. |
| Change its mind | With one ship and a predictable opponent, compare two available tactics from an identical seeded position. Show how a changed preference affects the accepted action, energy and exposure. |
| Read a shot | Inspect a firing lane, advance through a damage event and identify who paid, who was hit and how much energy remains. |
| Work with an ally | Introduce one friendly ship, demonstrate a healing transfer and a pooled shot, then use rectangle and freehand selection to read both actions. |
| Command a fleet | Teach taking and releasing control, Watch and Command speed, one doctrine shortcut and a matching autocomplete command. Show when a queued preference takes effect. |

Pick scenarios from the implemented rules and verify they produce the intended contrast. For the strategy comparison, record the same starting energy, position, opponent and AI state for both runs. Show “You chose”, “The ship decided” and “What happened” with real results. If two tactics give the same action, explain why and choose a more instructive default fixture. Never script a fake decision for the learner. Avoid teaching a guaranteed action when a strategy only changes preference.

Keep the sandbox lightweight. Start paused with one friendly ship. Allow adding and removing allies or opponents, choosing their positions and starting energy, adjusting strategies, stepping, playing continuously and restoring the same starting setup. Validate occupied cells and positive energy. Allow a lone ship to practice without triggering immediate victory. Isolate that exception from normal matches. Reset experiment state on retry and keep practice separate from competitive statistics, normal match AI memory and replay logs.

Keep advanced shortcuts available in normal play. Reduce the initial burden through contextual hints on the relevant controls, a short first-use invitation and a searchable or grouped keyboard reference in the manual. Use existing key bindings consistently across tutorials, tooltips and controls.

## 8. Verify and deliver

Use the project's existing test and browser tooling. Add focused regression tests alongside the implementation. Run type checks, lint, unit tests, browser checks and a production build where supported. Include the following acceptance checks.

- **Playback.** Set distinct speeds, take control by keyboard, release through the console, repeat while paused and confirm both settings survive. Hold Shift+Space and verify one step. Type spaces into the console. Check step behavior on a fresh tick and a partial tick. Confirm identical simulation results across playback profiles for the same logged commands.
- **Map.** Verify one battlefield name and one panel heading per living fleet, including split fleets and eliminations. Test the paused offset with stationary and moving ships. Select ships with different decisions together and verify recharge, movement, damage, healing and contribution are individually identifiable. Compare displayed actions with the actual events.
- **Selection.** Drag in both directions, sweep quickly across ships, draw a loop around an untouched ship, remove one ship with Shift+right click and cancel a drag. Verify pointer behavior at multiple display scales and with a mixed-fleet gesture.
- **Help.** Enter while running and while paused, explore by keyboard and pointer, open the manual, then exit. Check playback state, cursor, focus, disabled controls and absence of unintended commands. Verify that every meaningful new UI element has an explanation.
- **Learning.** Complete all guided lessons from fresh local state, replay the comparison, unlock the sandbox, reload, run a single-ship experiment and return to a regular match. Confirm that normal victory and progression rules are intact.
- **Visual quality.** Inspect the right panel, active overlays, tooltip edges and keyboard focus at 1366 × 768 and 1920 × 1080 plus a narrow viewport. Review motion in a recording or consecutive frames. Ensure the battlefield and command bar remain usable without page scrolling at desktop sizes.

Update the Field Manual, controls reference and relevant configuration documentation. Finish with a concise account of what changed, the measured before/after timing table, chosen Watch and Command defaults, the diagnosed cause of the line offset, and the verification results. Include a reproducible practice comparison and any remaining limitations. Identify any checks you could not run. Keep the future Decision Analysis work separate from this delivery.
