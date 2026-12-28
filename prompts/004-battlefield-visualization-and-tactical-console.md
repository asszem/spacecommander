# 004 · Space Commander — Battlefield visualization and tactical console

Act as a senior game UI engineer and simulation developer in the existing Space Commander repository. Implement Phase A now. Deliver a runnable build for the owner to play manually. **Stop after Phase A. Phase B requires explicit approval after manual testing.**

## Product goal

During a busy exchange, the player should be able to pause, click a ship and immediately answer these questions.

- What command did this ship accept for the current tick?
- What has it completed, what is it doing now and what is still scheduled?
- Which other ships are affecting it? How much available energy and weapon charge has it gained or lost?
- What has the player queued for the next Command Phase?

The live battlefield should communicate the same mechanics through formation outlines, directional ships, charging effects and accurately timed fleet-colored beams. Preserve the command-bridge aesthetic and make the information readable at normal desktop size.

## Scope and approval contract

1. Read applicable AGENTS.md files, README, configuration and relevant implementations from 001–003. Run the existing game. Follow actual code paths from command acceptance through subtick resolution, presentation and selection. Identify where the rendered state can disagree with the engine. Give a brief plan, then proceed through Phase A.
2. Apply this milestone where it changes earlier instructions. **Prior automatic balance and AI refinement instructions are suspended.** Repeated stationary shooting or weak tactical choices are acceptable in Phase A if legal. Distinguish a visual freeze or broken scheduler from an AI repeatedly choosing the same action.
3. Preserve the engine's phase ordering, energy accounting, combat, movement, initiative, seeded decisions and replay semantics. Make only the minimum AI integration required to expose functioning mechanics. Prefer deterministic development fixtures when a situation rarely occurs naturally. Correct functional defects necessary to satisfy the requirements and document them. Leave tactical preference weights, pacing balance, XP effects and combat constants alone.
4. Defer the tutorial redesign, chapter progression and new AI analysis features. Keep existing practice, manual, shortcuts, command console and help usable. Move existing Analysis content into its tab. Preserve structured events for inspection and replay. Remove the formatted scrolling activity feed from the player interface. Keep concise actionable bridge alerts and immediate order feedback.
5. Keep useful display settings in the existing validated configuration system. Preserve unrelated edits. Leave Git writes, deployment and publication to the owner.

# Phase A — Implement, verify and stop

## A1. Independent phase playback

Build a compact development playback strip. Label the controls **Command Phase** and **Execution Phase**. These refer to the two phases of a tick. The existing Watch and Command profiles describe who controls a fleet. Keep the concepts distinct in labels, state and code.

| Control | Required behavior |
| --- | --- |
| Command Phase | Choose a real-time planning duration from 0 to 10 seconds or **Manual**. Manual waits indefinitely for **Execute tick**. Start the development preset in Manual. |
| Execution Phase | Independently choose the real-time duration of a complete execution, initially 0.5–30 seconds. Include 1, 5, 10 and 30 second choices. Start the development preset at 10 seconds. |
| Status | Show tick, current phase, waiting or running state and progress. During execution show the current subtick against the configured total. During timed planning show time remaining. |
| Pause and step | Keep Space, Shift+Space, period and the existing next-event-batch step. Give these actions visible labels and consistent keycaps. Preserve native keyboard behavior in input fields and controls. |

Keep development controls behind a configuration flag enabled for this build. When active, their displayed durations take precedence over profile multipliers. Taking control or returning to spectator mode must not unexpectedly accelerate a slow inspection. Preserve prior automatic profile behavior when development playback is off. Keep normal unattended play available by choosing zero or a finite command duration.

**Manual example.** At the command boundary for tick 42 the player can plan indefinitely. Execute tick commits orders once, runs tick 42 at the selected duration and waits at the command boundary for tick 43. Pausing mid-execution freezes the current pose and all effects. Resuming finishes the same execution. A command given during execution is acknowledged immediately and queued for tick 43. Never reopen tick 42 or run AI repeatedly while waiting.

- In timed mode, the command countdown is a planning window before the decision is locked. Capture the effective tick consistently through the keyboard, mouse and console. Pausing, help mode or a hidden browser tab must suspend relevant timers without a catch-up burst.
- Rescale only the remaining playback when the execution duration changes. Preserve fractional playhead progress and event ordering. Keep the simulation at its configured logical resolution. Use a single displayed playhead across the board, inspector, timeline and sounds.
- Preserve the existing single-tick and event-batch stepping semantics. At a paused command boundary, a tick step executes one tick and stops at the next boundary. From a partial execution it finishes the current tick and stops. A batch sharing one timestamp stays atomic.
- History inspection has no playback controls. Do not add scrubbing, fast-forward, rewind, jump-to-event playback or historical battlefield reconstruction.

## A2. Battlefield clarity

### Formations

Use authoritative live links from the displayed state. Render the union boundary of a connected fleet component by tracing exposed hex edges. Draw one continuous fleet-colored perimeter around each formation, suppress shared internal border segments and add a subtle common fill. Handle concave outlines, holes, map edges and simultaneous link changes. Separate disconnected components even when they belong to the same fleet.

Linked ships must visibly change silhouette. Add docking arms or connectors on the exact sides occupied by adjacent linked allies. An end ship in a straight chain has one connector, the middle ship has two. Keep the hub and connectors aligned with the hex grid while the central hull turns independently. Retract or extend arms as membership changes. Prevent stale connectors after a move, a death or a split. Use the same logical boundary as the displayed topology and test it during slow movement.

### Facing, energy and action cues

- Smoothly rotate the hull toward the movement direction or committed firing direction using the shortest angular path. Respect all six actual board directions, sprite orientation and angle wrap. Hold the last heading while idle. Rotation is cosmetic. No turn cost, launch delay, initiative change, hitbox change or new command restriction.
- Distinguish acceleration, cruising and braking through engine effects. Show **Recharge Energy** with energy flowing toward the hull and **Charging Weapon** with energy concentrating into the emitter. Make the two states distinguishable at a glance and when paused. Retain the distinct action icons in the roster. Show stored charge after charging finishes without implying continued transfer.
- Always show available energy. Show the battlefield weapon value only above zero, alongside a distinct weapon symbol. Keep labels upright, stable and legible. Test values such as 3 available with 120 stored and three-digit values for both. Use separate anchor positions, contrast backplates and collision-aware placement. At constrained sizes, prioritize available energy and use a compact armed badge with exact values on hover, focus and selection rather than shrinking text into illegibility. Keep exact values accessible in the console.
- Preserve fleet names, selected-action indicators and normal hover feedback. Establish visual priority so a selected ship, its numbers and current action remain readable among several overlapping effects. Avoid glyphs that depend on platform emoji rendering.

### Laser ownership and execution timing

Every beam uses the firing fleet's color throughout its lifetime, including damage, healing, pooled volleys and collateral hits. Capture ownership and origin at launch so destruction of the emitter cannot change the beam. Use a solid luminous beam and sharp impact for damage. Use directional segments and expanding transfer rings for healing. Signed deltas, different impact shapes and sounds reinforce the distinction without changing team ownership.

Drive onset and duration from actual subtick launch, transfer and termination events. Preserve the fixed ray, missed transfers, movement precedence and target changes from 003. A launch flashes along the ray immediately. Decorative particles may move along it. Do not visually stagger simultaneous shots, align different launch times to a tick boundary, or replay a launch on resume. Mark lingering afterglow as inactive.

With a 10-second execution and 1,000 subticks, test different shots scheduled at offsets 150, 420 and 870. Their launches should appear around 1.5, 4.2 and 8.7 seconds of active playback. A 20-point shot transferring every 20 subticks spans 4 seconds when uninterrupted under the 003 defaults. Support beams continuing into the next tick. Confirm with elapsed active time and a frame sequence or recording.

## A3. Selection semantics

Use a shared model for the arena, Fleet Telemetry, roster, tabs and command target. Maintain a distinct selection kind for fleet, live formation, individual and explicit multi-selection. Keep selection separate from authorization to issue orders.

| Interaction | Expected result |
| --- | --- |
| Click an unlinked ship | Select that individual. |
| Click a linked ship from outside its formation | Select its entire formation and display every member's information. |
| Click the same ship again while its formation is selected | Select just that ship. The two clicks may be several seconds apart. |
| Click a different member of the selected formation | Drill down to that individual. A roster member row also provides direct individual access. |
| Select a fleet in Fleet Telemetry | Select every living member and draw a clear white circle around each, including linked members. |
| Select a formation | Keep fleet identity visible under a white selection perimeter and highlight its members. |
| Select one ship | Draw a white circle around only that ship. Keep the colored formation border visible. |
| Click empty space | Clear selection. |

**When a selected formation splits, clear selection completely.** This applies even when both descendants remain valid formations or one unit detaches. Never silently follow a survivor, choose the largest group or retain both branches. Evaluate the topology after the whole atomic change. If a casualty leaves the survivors connected as one valid formation, keep it selected. Clear it if it ceases to be a formation. Include new members when the same connected group grows. An individually selected ship stays selected when it links. Ordinary explicit multi-selections keep surviving IDs. Fleet selection continues to track the living fleet.

Keep drag rectangle, right-drag painting, Shift modifiers, keyboard selection and stored groups working. Suppress click handling after a drag. Use stable IDs across panels. Selection changes must not rewrite pending orders or retarget commands already accepted. When selection clears, remove stale highlights and show a useful fleet overview.

## A4. Right panel — Tactical Command Console

Redesign the existing right panel as a persistent frame with five interchangeable views. Keep the main command input below the battlefield available at all times. Default to roughly one third of the screen and allow expansion to about half. Provide a visible expand/collapse button with an accessible label. Resize the board without stretching hexes or losing camera focus, selection, playhead, input focus or picking accuracy. On narrow screens use a drawer or dedicated panel with an obvious return to the board.

### Permanent areas

1. **Fleet Telemetry.** Compact selectable rows showing fleet color, letter, name, living ship count, available energy and armed count. Armed means ships with stored charge above zero. Explain metrics on hover or focus and expose total stored charge. Indicate the controlled fleet separately from the inspected fleet.
2. **Selection summary.** Show identity, selection type, energy and weapon charge, plus current action and tactic where applicable. Show aggregate values and membership count for groups. Display crew XP if supported. Keep available energy and weapon charge separate. A compact acknowledgement must remain visible when an order is pending, even on another tab.
3. **Tab strip and flexible content.** Give the active tab most of the available vertical space. Use icons and consistent text labels, visible focus, arrow-key navigation, help descriptions and nonconflicting registered keyboard shortcuts. Keep the active tab obvious at both widths.
4. **Contextual actions.** Keep a compact footer with the most relevant legal actions for the current scope and phase. Avoid duplicating the full command console. Explain disabled actions. Do not cover the timeline or push the main input below the viewport.

Keep the permanent areas compact. Let tab content scroll independently. Avoid five separate dashboard cards showing the same data. Preserve context when switching tabs without showing stale detail from the previous selection.

### The five tabs

| Tab | Content and purpose |
| --- | --- |
| **Overview** | Default live view. Show action progress, target, momentum, links, threats and healing. For a group show combined available and stored energy, member rows with each ship's values and action, emitter eligibility and current coordinated activity. For fleets show doctrine, objectives and formations. |
| **Timeline** | Explain the selected subject's committed command, execution sequence, external effects and remaining scheduled work. See A5. |
| **Orders** | Separate committed work, orders queued for a future Command Phase and persistent instructions. Show source, scope, effective tick, state, remaining steps and reason for blockage. Enable legal cancellation or replacement with accurate timing. Show a pending-count badge on the tab. |
| **Strategy** | Expose existing doctrine, tactics, policies, target preferences and supported sliders by selection scope. Label inherited, autonomous and human-overridden settings. For mixed selections show mixed values. Offer restoration of autonomous control and use existing order validation. |
| **Analysis** | Host current decision analysis and available explanations. Preserve functionality. Defer new scoring models, AI tuning and a deeper redesign. |

During Execution, pausing with a ship selected automatically opens Timeline. Selecting a ship while already paused in Execution does the same. Apply this once per pause or selection transition. If the user then chooses another tab, keep it until a new qualifying transition. Avoid reacting to repeated renders or stealing keyboard focus. On resume preserve the chosen tab. With no selection, default to the general Overview.

## A5. Timeline — the primary diagnostic view

Treat this as a player-facing explanation of one decision, with optional developer detail. Build it from typed command, decision, scheduling and outcome records. Avoid parsing prose logs. If a necessary field is missing, add the smallest read-only instrumentation at the source. Never run the AI again to guess what it originally decided.

### Individual ship

Use a vertical time axis for the selected tick. Place the exact committed order and its origin at the top. Distinguish the player's instruction, the AI's resulting decision and any carryover from an earlier tick. Show the unit ID, tick number, phase and current subtick. Keep a compact separate line for queued next-tick input, linked to Orders. An order issued during execution cannot appear as the cause of an already committed action.

- Mark the current playhead clearly. Represent extended activities such as emergency braking, weapon charging, motion and sustained discharge with duration bars. Place instantaneous events at their real offsets. Show progress and remaining time. Annotate work continuing across tick boundaries.
- Distinguish own actions from incoming effects using separate tracks or labeled rows. At full width, use opposite sides of the axis if legible. Include incoming attacks, heals, donated energy, interruptions, missed transfers and movement conflicts. Identify each source and recipient. Expose actual before/after amounts and the reason a scheduled action failed or changed.
- Distinguish completed, active, scheduled, interrupted and cancelled work through icons, text and line styles. Use muted completed entries, an emphasized current interval and outlined future entries. A predicted hit uses a dashed style and the word “Predicted”. A committed enemy launch can still fail if the emitter dies. Never present a future hit, damage amount or survival result as certain.
- Show **scheduled enemy actions** in development mode once their execution has been committed. Gate this visibility behind a configuration flag enabled for this build. Use only what the current execution schedule establishes. Do not leak a future AI decision or a precomputed outcome to other AIs. Recompute predicted intersections from the visible state as appropriate.
- Group repetitive beam and charging points into legible spans showing transferred amount so far, total planned and elapsed interval. Expand on demand to the individual timestamps and simultaneous order of resolution. Never merge across a change of target, interruption, polarity or significant state change. Keep simultaneous events in a shared batch with movement, damage and healing ordered according to 003.
- Hover or keyboard-focus an entry to highlight the relevant current ships and geometry, including the expected firing lane for a scheduled shot. Clicking opens details in place. Provide an explicit inspect-source action. Clear preview marks on exit. Keep the current selection unless the player deliberately changes it.

**Acceptance example.** Pause at subtick 480 with a ship that has finished braking, is charging, has already received damage and healing, and has a shot scheduled later. The heading identifies its committed order. The player can see brake completion, actual incoming amounts, partial charge, the planned launch time and any pending change for next tick. If a later hit prevents firing, the timeline records the interruption at that later time. Use a valid engine fixture for these values.

### Formation and fleet

Provide a shared horizontal execution axis with one row per ship, labeled by stable ID and icon. Use aligned bars and one common playhead. Allow scrolling through many rows without hiding time labels. Emphasize simultaneous fire, coordination and effects affecting multiple members. Clicking a ship row drills down into the individual timeline. Keep a clear way to return to the parent scope if it still exists. Do not restore an invalid formation after a split.

### Read-only history

Keep the current tick plus **five completed ticks** by default. Make completed-tick retention configurable in one place. Use a bounded ring buffer of compact structured records. Store the command and relevant membership as they were at the time. History should survive a ship's destruction within the retention window. Use a small labeled tick picker and a clear **Current tick** option. Mark historical records with their tick number and distinguish them from the live summary.

Choosing a recorded tick changes only the information shown in the panel. Keep the battlefield and simulation clock untouched. No moving the playhead by clicking, seeking, reversing, fast-forwarding, issuing commands against historical state or reconstructing old board positions. Avoid highlighting a historical ship at an unrelated present position. A live match may continue while viewing history. Handle eviction gracefully, and clear the buffer on a new match or replay restart.

## A6. Functional verification only

Use the repository's existing test tooling. Prefer small seeded scenarios with explicit orders and controlled initial state. Exercise the real event schedule, selection and rendering code. Keep test-only fixtures out of ordinary matches. Provide an easy way to load the key cases locally, with exact commands or UI steps and expected observations. The owner should not need to wait for the AI to produce a rare event.

| Fixture | Functional checks |
| --- | --- |
| Manual planning and timing | Wait indefinitely without advancing decisions. Execute once, pause, adjust duration, resume, return to the next command boundary. Check timed planning, hidden tabs, help, speed profiles and single-step. |
| Staggered exchange | Three launch offsets plus one simultaneous pair. Verify visible timing, ownership colors, active beam duration, missile-free instant ray, damage versus healing, movement out of a lane and no duplicate sounds. |
| Charge and recharge | Observe depletion of available energy into charge, retained charge during recharge, zero-charge hiding, large numbers, upright labels and correct state mid-pause. |
| Linked ships | Inspect an isolated unit, a chain, an irregular cluster and two disconnected groups. Test docking arm directions, hull rotation independence, common perimeter and connector removal after loss. |
| Selection transitions | First click group, second click individual, fleet-wide white circles, direct row selection, formation growth, one ship leaving, split into two valid groups, and explicit multi-selection across a split. |
| Execution inspection | Pause before and after a hit. Check the original order, progress, enemy launch, incoming effects, interruption and pending instruction. Confirm automatic tab opening and manual tab retention. |
| History | Run beyond six ticks. Verify retention, order accuracy, eviction, no playback changes on history selection, no stale records after a restart and no effects on the simulation. |
| Layout | Check normal and expanded widths at 1366 × 768 and 1920 × 1080 plus a narrow screen. Verify focus, keycaps, pointer accuracy, shortcuts, usable footer, readable timelines and unobstructed command input. |
| Determinism | Repeat one short controlled scenario with identical commands at identical effective ticks under different playback durations, pauses and panel states. Compare simulation events and end state. |

Run available type checks, lint, focused unit and integration tests, browser checks and production build. Inspect actual browser output at both desktop sizes. Verify temporal behavior with a recording, timed screenshots or frame observations. Report missing coverage accurately. If the ordinary test suite also runs balance benchmarks, select the functional suites separately. Do not introduce win-rate, battle-duration, tactical-quality or AI performance thresholds. Do not run balance sweeps, training experiments or tuning passes.

## A7. Mandatory handoff and stop

Leave a locally runnable build. Update concise controls documentation and add the manual checks below to the handoff with the actual entry points, fixture names and launch commands. Include normal and expanded screenshots if available. State what was verified, what could not be verified and which observed issues are functional defects versus AI behavior deferred to Phase B.

1. Open a staged battle in Manual Command Phase. Enter an order, wait, then execute at 10 seconds per tick.
2. Watch separate fleet-colored launches and two simultaneous ones. Pause during charging and verify the ship's own and incoming events.
3. Click a linked ship twice. Select the fleet through telemetry, return to a formation and watch its selection clear on split.
4. Switch between tabs, expand the panel and inspect an earlier tick without changing the map. Return to the live view.
5. Compare Recharge Energy with Charging Weapon and verify an order queued during execution appears with the correct effective tick.

**End the implementation turn here. Report “Phase A ready for manual testing” only if runnable. Wait for explicit owner approval before beginning Phase B.** Successful automated tests, a working build or a request for a Phase A correction do not constitute approval.

# Phase B — Deferred until explicitly approved

After approval, review manual observations together with reproducible examples. Investigate stationary firing loops, repeated blocked moves, unproductive charging, failure to reposition and tactical variety. Establish balance baselines only then. Evaluate AI choices and tune one factor at a time using paired scenarios and functional regression tests. Preserve the visibility of the mechanics and the owner's approved UI. Document measured results, remaining issues and proposals for any rule changes. Tutorial redesign remains a separate future milestone.
