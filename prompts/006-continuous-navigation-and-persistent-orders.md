# 006 · Space Commander — Continuous navigation and persistent orders

Implement the next M1 navigation playtest in the existing application. Start with the working build from 005, including the owner's subsequent control refinements. Run it, inspect the command and movement paths, briefly state your approach and proceed through Phase A. Leave the game running for manual testing and stop.

**The experience to test:** I can send S1 to a numbered hex while S2 follows it and S3 patrols a route. Each ship moves on its own schedule. I can pause mid-burn, enter several orders, resume with Execute and respond to a captain whose return route is blocked. No global command window interrupts play.

Read applicable AGENTS.md files, the current game-mechanics-plan.md, 005 and the actual code. This milestone supersedes the older phase boundaries, standalone Execute behavior, per-tick notification numbering and movement rules where specified below. Preserve unrelated work and keep Git writes and deployment with the owner. Stay within M1. No teams, combat, strategic AI, tutorial, additional dashboards or balance work.

# Phase A — Playable implementation and functional verification

## 1. One continuous simulation clock

Replace the alternating Command and Execution phases and the nested tick/subtick scheduler with one continuously advancing, pausable simulation time. Events have an absolute simulation timestamp. Keep a deterministic integer time unit and reuse the existing movement durations as the starting point. Presentation speed affects real elapsed time only.

- Give each ship its own active action, progress and pending order queue. Starting an idle ship's order schedules its preparation immediately at the current simulation time. Other ships continue uninterrupted. Eliminate hidden waits for an old phase boundary between steps, orders, acceleration, cruising, braking and recharging.
- Process events sharing a timestamp atomically. Retain the existing seeded tie-breaks for competing arrivals, occupancy protections and momentum rules. Earlier arrivals can block later ones. Keep deterministic results with the same initial state, seed and timestamped inputs regardless of frame rate. A cancelled action's stale callback must never move a ship or debit energy.
- Drive displayed positions, motion effects and progress from the simulation clock. Pause freezes movement, recharge, timers and pending event resolution exactly. Resume from that point without a jump. Avoid wall-clock catch-up after a hidden tab or suspended device.
- Replace both phase speed controls with one simulation speed control and a clear paused/running state. Persist speed locally. Reuse the old execution speed where a reliable mapping exists. Otherwise use a documented default. Preserve all saved scenario data and ignore obsolete command-window settings. Remove obsolete phase prompts and step requirements from the active interface.
- Default to running with no active orders on a fresh start. Keep the existing scenario restart, fresh sandbox and scoped storage reset.

### Input and pause semantics

| Input | While running | While paused |
| --- | --- | --- |
| Enter on a valid order | Submit immediately. Start if idle, otherwise apply queue rules. | Accept and acknowledge the order at frozen time. Nothing physically advances before resume. |
| Space outside text editing | Pause | Resume |
| Standalone E or Execute followed by Enter | Explain that simulation is already running. Never pause or advance an extra step. | Resume continuous simulation exactly like Space. |
| S1 E or S1 E 3 | Move east | Prepare an eastward movement for resume |

Use one resume handler for keyboard, button and console. Make Space usable from the empty command field while retaining ordinary spaces within a command. Respect native input, text composition and key repeat. An empty Enter never resumes. Accept several orders while paused, preserve their submission order within each ship and make them eligible at the same frozen timestamp on resume.

Keep normal orders queued behind unfinished work. Prefix or suffix ! requests **Immediately!** Replace the active order at the first physically legal opportunity, respecting emergency braking and any already committed arrival. Preserve later queued orders. Show which order is replaced. An interrupt while paused schedules the change without advancing time. Explicitly identify a normal order queued behind an indefinite Follow or Patrol and offer the ! alternative. Make a direct stop or replacement available even when an indefinite order is suspended for instructions.

## 2. Short identifiers and contextual input

Maintain the flexible, case-insensitive command parser, live interpretation above the input, autocomplete, route preview, command history and crew replies. Use the same parsed order and board data for preview and execution. Preserve the existing directional aliases, omitted move verb, interchangeable token roles, S1 up alternation and distances.

- Give every playable hex a unique ID H1 through HN in stable row-major order, starting at the top left. Use the underlying board layout even on staggered rows. Resizing, zoom, occupancy and restart must not renumber cells. Keep geometric coordinates internal.
- Give asteroids stable object IDs O1, O2 and so on. O is the letter. Make the ID readable on or beside each object. Preserve S-prefixed ship IDs. When loading an older setup, deterministically assign missing object IDs without changing positions or existing identities. Persist new identifiers on save. Do not silently redirect an active Follow to a replacement entity.
- As soon as the player types the action token m or move, illuminate **all hex numbers**, including occupied cells. Also reveal them for Patrol or an H-prefixed destination being typed. A compact numeric overlay is sufficient if the input clearly shows the H syntax. Keep ship and object labels distinct, avoid covering icons and emphasize matching IDs as the user types. Dismiss the overlay on submission, cancellation or departure from a location command.
- Follow reveals valid ship and asteroid targets. Tab completes an unambiguous token or cycles valid suggestions. Where useful, clicking a visible target while composing inserts the identifier at the caret and restores keyboard focus. Preserve ordinary selection and right-click placement outside command composition.
- Reject invalid IDs, contradictory targets and malformed orders without mutating state. Preserve the user's draft, explain the problem and suggest a legal correction. Parsing a partial command never starts movement.

| Input | Live interpretation |
| --- | --- |
| S1 m H12 | Ship S1 · Move to H12 |
| H12 S1 | Ship S1 · Move to H12 |
| S1 f S2 | Ship S1 · Follow ship S2 |
| S1 follow O13 | Ship S1 · Follow asteroid O13 |
| S1 p H45 | Ship S1 · Patrol between its starting hex and H45 |
| S1 patrol H12 H34 H56 | Ship S1 · Approach H12, then patrol H12 ↔ H34 ↔ H56 |
| S1 m H20! | Ship S1 · Move to H20 · Immediately! |

Recognize follow/f and patrol/p. Preserve the typed sequence of patrol waypoints even when other token roles move around. The preview should show the route, current leg, endpoint and estimated energy cost. Visually distinguish an initial approach from the repeated patrol. Use short labels and board overlays within the existing minimalist layout.

## 3. Destination movement

Direct movement such as S1 NE 4 attempts the requested steps and reports obstructions, as in 005. A destination such as S1 m H12 authorizes automatic navigation to that exact hex.

Use deterministic pathfinding across legal neighboring hexes with a stable tie-break. Prefer a shortest legal route, retain a still-valid route where reasonable and adapt to changed occupancy. Revalidate the next step before committing it. Replan when necessary without waiting for a global tick. Avoid needless path oscillation or running a full search every animation frame.

If already at the destination, confirm completion without cost. If the goal is an asteroid, suggest Follow for adjacency. For a temporarily occupied goal or no reachable path, report the actual problem and offer relevant actions. Never silently substitute a neighboring destination. Reaching the goal completes the order and starts the next eligible queued order.

## 4. Follow

Follow accepts an existing ship other than the issuing ship, or an asteroid. A hex is a location, so suggest Move if the player supplies H12 instead of an entity.

1. Find a reachable, unoccupied neighbor of the target with the lowest practical travel cost. Stay put if already adjacent. Never enter the target's own cell.
2. Keep the instruction active after reaching adjacency. As the target moves, adjust the route to maintain or regain adjacency. Use legal movement time, energy and occupancy checks. A follower can trail a faster ship. No teleportation, shared energy or automatic group formation.
3. While stationary and adjacent, **recharge automatically** at the normal idle rate. This includes following a stationary asteroid. A ship that remains adjacent after its target moves can stay still. When movement is required again, stop idle recovery and pursue. No duplicate recovery events from repeated target updates.
4. If the target disappears or becomes unreachable, send one actionable report explaining the situation. Prevent self-follow and pathological circular-follow update loops. A report, hover or preview must never recursively issue another ship's order.

Use entity identity throughout. Following S2 follows S2 wherever it travels, not the hex it occupied at submission.

## 5. Patrol

Patrol repeats in alternating directions until interrupted, blocked or stopped for insufficient energy. Build the route when the order becomes active, especially when it was queued behind other movement.

### One waypoint

If S1 is at H5 when S1 p H45 begins, H5 is the first endpoint. Travel H5 → H45 → H5 → H45 and repeat. Remember H5 throughout the order.

### Multiple waypoints

If S1 starts at H5 and receives S1 p H12 H34 H56, first travel to H12. The repeating route is **H12 → H34 → H56 → H34 → H12 → …**. H56 is the far endpoint. H5 is excluded from the repeating route. To include H5 as the far endpoint, the player explicitly enters S1 p H12 H34 H56 H5. Never insert an implicit return to the original location or a closing leg to the first waypoint.

### Preserve the actual path

- Find the initial approach and a legal route through the supplied waypoints. Record the ordered hex sequence actually traversed on the outward patrol. Exclude the one-time approach when multiple waypoints are supplied.
- Reverse the exact traversed sequence on the return leg, including intermediate hexes that the player never typed. Reuse that sequence on subsequent laps. A newly opened shortcut must not change it. Reverse once at each endpoint without counting the endpoint twice, charging for a zero-length step or losing a scheduled event.
- Once a patrol route is established, a blocked required hex stops the ship. Keep its progress, direction, next waypoint and remaining route. **Report the obstruction and wait for instructions.** Destination movement may detour automatically. A patrol requires authorization to leave its route.
- Offer Wait and retry, Stop, or Navigate around the blockage. As a trial rule, explicit Navigate replaces only the obstructed segment up to a reachable rejoin point without skipping required waypoints. Show the proposed change. Record the authorized replacement so subsequent reversals retrace the updated path. If no detour exists, remain stopped and explain why.
- Reject routes with no actual movement. Handle repeated intermediate cells by route index, not by looking up only a hex ID. Scope route memory to one active patrol rather than accumulating a history of every lap.

## 6. Energy, crew reports and persistence

Keep the existing one-energy cost per successful step, failed movement with no cost or recharge, and real braking and acceleration. Preserve lethal last-point behavior and warnings for explicit ordinary movement. Use the previous normal rest duration as the starting interval for one point of idle recovery. Award recovery only for elapsed eligible simulation time. Avoid accumulating recovery while travelling, paused or waiting on an unresolved low-energy report.

**Follow and Patrol have a safety stop.** Before a required step would exhaust the ship, stop with at least one energy left. Send one captain's report with actual reserve, objective and suggested replies. As an initial implementation, offer Recharge and resume, Remain stopped, and Cancel order. Explicitly authorized recovery retains the exact objective and progress. Define and show the recovery target before resuming. Use a configurable practical reserve to avoid one-step notification loops. No silent auto-resume from this safety stop. Ordinary idle recharge while successfully holding an adjacent Follow position remains automatic.

Replace per-tick notification numbering with a pool of short active references N1, N2, … Reuse resolved numbers after a brief configurable cooldown. Keep internal immutable references to the report, ship and order. The N3 preview, Tab attachment, typed reply and clickable reply must agree. A recycled N3 must never redirect a previously drafted response. Deduplicate unchanged reports, invalidate obsolete actions and keep resolved messages readable. Replies apply directly to the blocked order rather than waiting behind it.

Keep Restart scenario, New sandbox and Reset local storage semantics from 005. Since the old planning window is gone, allow editing while paused. If right-click placement is requested during live play, offer a clear pause-and-place flow. Never introduce an object midway through an atomic event. Reset clears pending movement, report bindings, patrol traces and scheduled callbacks. Persist authored starting positions and IDs separately from the live run.

## 7. Functional checks and manual handoff

Exercise the running application and add focused tests to the existing suite. Preserve the user's actual saved scenarios while testing. Use fixed maps and controllable time for scheduling tests.

| Check | Expected observation |
| --- | --- |
| Independent starts | Issue a second ship's order halfway through the first ship's leg. Its preparation begins at submission without a common boundary. |
| Pause and resume | Pause mid-leg, queue two ships, type S1 E and then standalone E. No position or recharge changes before resume. Resume advances continuously exactly once. |
| Speed and reset | Change speed mid-motion, reload, restart during a patrol and verify no stale events or duplicated costs. |
| Number overlay | Type m, inspect every cell, complete H12, cancel and repeat after resizing. IDs and picking remain stable. |
| Route changes | Block a destination route while paused. On resume Move replans, a direct heading reports the obstruction and an established patrol asks before deviating. |
| Follow | Follow a moving ship and a stationary asteroid. Verify adjacency, recovery, reacquisition and safe handling of a vanished target. |
| Single and multiple patrols | Check the full traversed cell sequence over two reversals, including an alternate equal-cost route, an explicit origin as last waypoint and a queued patrol that starts elsewhere. |
| Energy and reports | Exhaust a patrol and a pursuing follower down to the safety limit. Resolve each through the crew channel. Test an old draft against a recycled identifier. |
| Interruption | Queue a move behind Follow, then use an urgent replacement. Verify the warning, braking, remaining queue and absence of phantom motion. |

Run relevant type checks, lint, functional tests and production build. Smoke-test real keyboard entry and motion in a browser if available. Fix functional regressions. Do not perform balance sweeps, benchmark winners, train AI or adjust tactics.

**Stop after a manually playable Phase A.** Start the local development server if possible, verify its URL, and leave it running. Return the URL, restart command, checks performed, limitations and a short playtest script using actual reachable IDs from the tested board. Include an example of a patrol stopped on its return path. State any unverified behavior accurately. Wait for my feedback.

# Phase B — Deferred until explicit approval

Only after my manual playtest and approval, revisit navigation feel, interruption timing, follow responsiveness, notification frequency and recovery defaults. Keep broader combat, strategic AI and M2 outside this milestone. Passing tests does not authorize Phase B.
