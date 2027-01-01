# Vim Commander · Game mechanics plan

**Version 0.1.2 · 29 December 2026 · Design record**

The first playable experiment asks whether commanding one ship feels satisfying. The player plots a burn, sees the ship execute it, hears from the crew when something changes and issues the next order. The same loop should work with several ships without forcing the player to monitor each one continuously.

This is a rulebook and design record. It makes no claim that any rule has been implemented or playtested. Keep the filename stable. Increment the version and append a change note when a rule changes. Record manual validation separately with the version and scenario tested.

- **Accepted** describes agreed rules.
- **Trial** marks a proposed interpretation to test, especially where two requirements meet.
- **Deferred** preserves later mechanics outside the current experiment.

## 1. Playable scope

| Stage | What the player can do | Question for manual play |
| --- | --- | --- |
| M1 · Navigation | Command ships, place asteroids, manage energy, respond to crew reports | Can I predict the route and recover from a blocked order without breaking my flow? |
| M2 · Weapons | Add charging, damage and healing to movement | Can I anticipate when a ship can fire or escape? |
| M3 · Formations | Connect ships and coordinate movement and energy | Does grouping reduce micromanagement and create tactical choices? |
| Later | Introduce competing players, crew progression and autonomous strategies | Which choices are worth delegating? |

The active sandbox covers continuous navigation, local human players and the single-shot portion of M2. No teams, autonomous ship decisions, training, healing, victory checks or connected formations. A ship follows explicit orders. Deterministic route finding runs only on a Navigate instruction. Keep the large battlefield, keyboard input, crew channel and essential playback controls. Defer the tactical tabs, subtick timeline and tutorial. The game still resolves timing internally.

## 2. Setting up the board

Use the existing rectangular arena of regular hexes and its six adjacent headings. Start a fresh sandbox with **S1** on the central playable hex. If the center is ambiguous, consistently use the same nearest hex. Each hex holds at most one ship or one asteroid.

Ship IDs are S1, S2, … S10, … S100. Show the ID upright above the ship at all times. IDs are case-insensitive in orders. Keep IDs stable across movement, losses and restart. Allocate the next unused sequential number on placement. Future identifiers may be qualified by player, for example P2 S2 for Player 2's second ship or P1 G2 for Player 1's second group. M1 needs no player prefix.

Right-click an empty hex for **Place ship here** or **Place asteroid here**. A new ship is immediately available to the commander. An asteroid is static, impassable and inert. It has no ship ID, command queue, energy or actions. A visible asteroid must never be treated as an eligible ship by autocomplete.

### Scenario lifecycle

| Action | Result |
| --- | --- |
| **Restart scenario** | Large, always visible. Immediately start a fresh run of the saved layout. Restore starting positions, IDs and starting energy. Clear movement, queues, reports, elapsed time and momentum. Keep playback settings. |
| **New sandbox** | Start a new layout with one centered S1 and no asteroids. Keep playback preferences. |
| Reload page | Reopen the saved scenario with its ships, asteroids, Command Phase setting and Execution Phase duration. |

**Trial.** Treat the saved layout as the starting board, independent of the live run. Adding objects updates it immediately. Ordinary movement never overwrites starting positions. Restore the same scenario seed for a reproducible restart. If a placement would overlap a saved starting cell, explain the conflict and offer to restart before editing. Restrict placement to the Command Phase to avoid introducing an obstacle midway through a resolved move. If storage is unavailable or invalid, keep a playable in-memory board and tell the player what could not be saved.

## 3. The command loop

A tick gives every ship one opportunity to act. During the **Command Phase**, the captain reviews reports, types orders and chooses when to execute. The **Execution Phase** resolves committed actions. All ships share the same starting view of the board. Typing order confers no movement priority.

**Enter submits an order. E followed by Enter executes the tick.** In timed mode, the end of the planning period also executes it. Manual mode waits indefinitely for Execute. Resolve one tick and return to Command, even if a ship has several steps remaining. Keep independent planning and playback duration settings across browser sessions. Never make an order execute merely because the player is still typing when a timer expires.

### Queue and priority

- Orders are given during Command. A normal instruction joins that ship's queue behind its current unfinished order. Each ship advances only its own queue. One successful step per tick is the movement limit.
- An exclamation mark requests **Immediately!** Show that exact word in the live interpretation, the affected ship and the order it will displace. Accept forms such as `S1 W 2!` and `! S1 W 2`.
- **Trial.** Immediately means replace the active order at the first legal opportunity. Discard its remaining steps and all previously queued orders for each addressed ship. An urgent order submitted during planning is first to execute when E or the timer commits the tick. It never advances other ships early, breaks the phase lock or grants a second move. During Execution, allow drafting for the next Command Phase without committing mid-execution.
- A correction to an unresolved obstruction applies to the suspended order directly. It cannot get trapped at the back of the queue. A blocking report is a request for a decision, not a new movement action.

Example: S1 has three eastward steps left. Entering `S1 NW 2` queues two northwest steps after those three. Entering `S1 NW 2!` instead replaces the three remaining steps. In either case the commander can still give S2 an order before executing.

## 4. Speaking to the bridge

Interpret each token by its role. Order is flexible and capitalization is unimportant. The input shows a live, plain-language interpretation directly above the field. Offer valid completions for the missing roles and highlight the referenced ship. Preserve text while typing. Reject contradictory or unknown terms without issuing a partial order.

| Role | Accepted examples |
| --- | --- |
| Ship | S1, S3, S100 |
| Action | move, m, or omitted when a heading identifies movement |
| Direction | NW, NE, SE, SW, E, W, N, S and aliases below |
| Distance | One positive whole number. Default 1. |
| Priority | Optional ! |
| Alert | A1, A2, A3, … in the current planning window |

| Input | Interpretation |
| --- | --- |
| `s3 m` | Ship S3 · Move · Choose direction |
| `3 m s3 n` | Ship S3 · Move 3 hexes north |
| `n 3 s3` | Ship S3 · Move 3 hexes north |
| `s3 right` | Ship S3 · Move 1 hex east |
| `S3 2 left!` | Ship S3 · Move 2 hexes west · Immediately! |
| `S1 E` | Ship S1 · Move 1 hex east |
| `E` | Execute all committed orders for one tick |

Reserve the standalone token E for Execute, even when a ship is selected. Within a movement instruction E means east. An S followed by digits identifies a ship, while S alone in a movement order means south. A bare integer is always distance. An alert ID supplies the subject only after resolving it to a valid report. Show a short acknowledgement after submission and leave the input ready for the next order.

**Trial.** Display the proposed route and destination while typing. Mark the first known obstruction. Keep the route as a plan rather than a guarantee of future occupancy. Direct movement can be blocked even if the obstacle was visible at submission.

## 5. Navigation and energy

A successful step spends 2 battery energy. Turns, waiting and blocked attempts are free. The reactor continues running throughout. A ship waits automatically if it cannot pay, retaining its route and pending orders. Only hull loss destroys a ship. See section 7 for power and damage.

| Input | Route |
| --- | --- |
| E, east, right / W, west, left | East / west |
| NE, northeast / NW, northwest | Northeast / northwest |
| SE, southeast / SW, southwest | Southeast / southwest |
| N, north, up | Alternate NE and NW |
| S, south, down | Alternate SE and SW |

Start vertical travel with the diagonal toward the horizontal center of the board. On the left, Up begins NE. On the right, it begins NW. Reverse the horizontal component after every **successful** step. Repeating `S1 up` four times must give the same four hexes as `S1 up 4`. A blocked attempt keeps the same next diagonal. Use the same rule for previews and actual movement.

**Trial.** When exactly centered, take the eastern diagonal first. Retain the alternation across successive orders in the same vertical direction. Start a new sequence after an intervening different heading. Treat continuous vertical motion as a single burn so the alternating diagonals do not impose artificial braking every step.

### Momentum and conflicting arrivals

A one-step burn includes acceleration and braking. Sustained movement accelerates on the first step, cruises and brakes on the final step. Existing preparation delays carry across ticks if necessary. Timing can stay out of the main interface while the player observes how movement feels.

Occupancy changes atomically when movement resolves. A ship can enter a hex that has already become vacant. Simultaneous competing claims to an empty destination use the existing independent seeded lottery with bounded waiting priority. Equal crews begin with equal chances. Resolve each conflict independently of list order. Retain the existing rules for compatible simultaneous translations. Asteroids always block. Never leave two ships on the same cell.

## 6. The crew channel

The right side is a compact conversation with ship captains. A useful report names the speaker, states what changed and gives the captain a decision. Routine transfers and engine events stay out of the conversation. Show short replies and keep the keyboard entry field focused.

### Worked encounter

S1 was ordered east four hexes. After two successful steps an asteroid blocks the third. The ship stops, with two steps left and no energy spent on the failed attempt. At the next Command Phase the captain sees:

> **A3 · S1 · Helm**<br>
> Stopped short of an asteroid. Two hexes east remain. Awaiting orders.  
> **Wait** · **Stop** · **Navigate**

1. Type `A3`. The report appears above the input so the player can check its meaning.
2. Press Tab. Insert a compact reference to A3 and S1 in the input, with the caret immediately after it. Keep the report readable in the conversation.
3. Type `wait` and press Enter. The bridge acknowledges that S1 will resume automatically when the route clears. The referenced report shows that it has been answered.
4. Type `E` and press Enter to execute when ready. Other ships can receive orders before this step.

Accept `A3 wait` directly as well. Clicking a suggested response uses the same interpretation and acknowledgement. Support the equivalent `S1 wait`, `S1 stop` and `S1 navigate` when S1 has a suspended order.

### Group traffic

Ships cannot pass through one another or swap hexes head-on. A column can follow its leader into vacated hexes. Three or more ships can rotate together if each ship has a distinct destination and uses a different edge. If one ship cannot depart, every ship depending on that departure waits. A shared destination still accommodates one ship in the center and up to six neighbors.

Head-on group patrols look for a free route around each other while keeping their ordered waypoints. Each successful step, including a detour, costs two energy. If there is no passing space, the ships wait and request orders when the group timeout expires.

In `configuration/match.json`, `groupWaitTicks` sets how long ships retry an unresolved group blockage before requesting orders. It defaults to 30 simulation ticks and must be a whole number at least as large as `obstacleWaitTicks`. Ordinary obstacles keep their shorter timeout.

### Trial meanings of the three replies

| Reply | Outcome |
| --- | --- |
| Wait | Resume automatically when clear. A3w waits silently. A3w5sec or A3w2min sends updates every 5 seconds or 2 minutes of running time while blocked. The shorter units s and m also work. Updates require no reply. |
| Stop | Abandon the remaining route and hold position. Keep later orders visible but suspended until the commander resumes or replaces them. |
| Navigate | Find a legal path around the blockage to the original destination. Show distance, extra energy cost and projected remainder. The player explicitly authorizes this deterministic detour. |

If no reply arrives, keep the blocked order suspended. **Trial.** Avoid repeating identical requests each tick and let unrelated ships continue. If a route is impossible, explain why and keep the ship stopped. Do not silently substitute another destination. A moving ship that later blocks a detour can trigger a fresh report.

### Keeping short alert IDs safe

- Start numbering at A1 for each Command Phase. Keep assigned IDs stable throughout that phase. Reports generated during execution become actionable in the next planning window.
- Attach each response to the actual report, ship and suspended order. Keep answered or expired messages readable but visibly inactive. Reissue unresolved issues as current references without duplicating chat history.
- If a timer expires while an A3 reply is being typed, preserve the draft and flag it for review. Never redirect it to a different ship just because A3 has been reused. Restarting clears all old references.
- Use alert IDs for actionable items. Keep simple acknowledgements short and unnumbered. A report should reduce the number of commands and facts the player must remember.

## 7. Laser combat in the continuous sandbox

[Vector Combat](../prompts/014-vector-combat.md) keeps the continuous clock and independent navigation and weapon queues. [Commands](commands.md#lasers-and-the-weapon-queue) cover targeting, charge and discharge. Human players order each shot.

### Vector Combat · rules 16

Movement keeps its single-hex routes. Firing uses the interpolated centers of moving ships, including acceleration and traffic constraints. Range is Euclidean, measured in adjacent-center spacings (√3 board units). The boundary is inclusive. A full-size ship has radius 0.81 and an asteroid has radius 0.76. The muzzle starts at the body rim. The instantaneous ray stops at the nearest circular contact or the arena boundary. Tangencies and origin contact count. Calculations use a tolerance of 10⁻⁹ and stable entity keys break distance ties.

Aiming works independently of travel. With a moving participant or blocker, active trackers check positions at multiples of 10 simulation units and at other simulation deadlines. A ship turns along the shortest arc, clockwise on a half-turn tie. Each 60° sector has `combat.rules.rotation` angular units, 200 by default (0.3° precision). Fractional turn work carries while turning. A ship that reaches alignment banks no further work. Launch locks the world bearing for 80 units by default. Motion continues and may change the first contact. See [weapon orders](commands.md#lasers-and-the-weapon-queue).

Set `balance` in `configuration/match.json` to `differentiated` (default) or `uniform`. Edit the matching JSON under `configuration/balance/`. Differentiated needs a row per class. Uniform defines the fallback for untyped ships. Use positive integers for `range` (1–100 spacings), `travel` and `turn` (1–400 percent), and `diameter` (1–100 percent). Travel multiplies the engine integrity factor. Acceleration, route turn cost, braking, recharge and regeneration remain shared. Presets are experimental.

### Power and timing

New ships start full. `configuration/ships.json` sets hull (100 HP), shield (40 HP), battery (100 energy), laser (20 energy), movement (2 energy per successful hex), production (5 energy per tick), charging (5 points per tick) and recovery (3 shield HP per tick). Each laser or shield point costs one battery energy. Values are integers from 1 to 10000, except shield may be zero and movement cannot exceed battery capacity. Percent settings range from 1 to 100. The run snapshots settings. The clock uses 1000 integer units per tick, baseline rotation takes 200 per 60°, launch takes 80 after alignment, and asteroids start at 100 HP (`combat.json`). Historical charge timing and reserve are unused.

Each unit of time earns rate × integrity work. A point requires tick length × 100 work. Carry the remainder across deadlines, cap waiting work at one ready transfer and discard unused production at capacity. Reserve a step first, then alternate when both transfers are ready, starting with the laser. A lone ready consumer can use all available power. A pause freezes work. A 20-point laser takes four healthy ticks from empty.

### Damage and failures

Settle movement and energy, launch all eligible shots against the same positions, then apply impacts. Beams stop at first contact, including friendly ships and asteroids. Split shield absorption in proportion to beam power. Round down, then assign remaining points by largest remainder with stable emitter identity breaking ties. A focus applies only to the intended ship. A committed shot survives destruction in the same volley.

For **20 damage against 7 shield**, 13 penetrates. General removes **13 hull** and **4 integrity** (25% rounded up). The affected system cycles through Engines, Weapons, Shield generator and Reactor by hull damage already sustained, one band per laser capacity. Resolve these bands in the same stable order as shield shares. Focus removes **7 hull** (50% rounded up) and **26 integrity** from the chosen component (2 per penetrating point). Three unshielded full focused hits disable an intact system for 30 hull. Five general full hits destroy an unshielded ship. A full shield adds two hits without recovery.

Only shields recover. Production, charging and shield recovery scale linearly with their component integrity. Engine travel speed is 50% plus half the remaining integrity, rounded down, with the lower bound set by minimumSpeedPercent. At zero integrity each system stops. A scheduled step finishes at its original time. Later steps wait, including group duties, until orders or membership change. Disabled weapons retain charge and pending shots but cancel launch preparation. Inspect and cancel with WQ, or discharge. A disabled reactor leaves the battery usable. A disabled generator leaves the current shield intact.

### Historical battle design

The following subsections record the earlier phased simulator and deferred ideas.

### Timing and combat

Command decisions lock during Execution. Preparation, launch, movement and impacts resolve at integer subticks. Process equal timestamps together. Starting values are 1,000 subticks per tick, 8 per stored weapon point and 20 per beam transfer. These are tuning defaults. A baseline ship can charge 120 from 123 within a fresh tick, leaving 3 available. Experience can shorten charging. Completed charge persists while moving. Cancelling during Command loses unfinished work and preserves stored charge.

Movement wins exact ties against both damage and healing. Validate simultaneous launches together. Destruction before launch cancels the shot. Launched beams survive their emitter. Each active beam transfers independently. Sum simultaneous damage first, destroy ships at zero, then heal survivors. At 5 energy, taking 5 damage and 5 healing simultaneously is fatal. At 6, the ship survives at 6.

### Weapons, healing and policies

Charging Weapon transfers available energy into storage and consumes the action. Weapon energy cannot fund movement or prevent destruction. Firing empties the entire weapon into a fixed ray with no second payment. One emitter fires in one direction. Ray propagation is instantaneous, while energy transfer takes time. Recheck occupancy for each transfer. Moving clear evades attack or misses healing. A damaging beam stays damaging even if an ally moves behind the target. Preserve Pierce and Refund as alternative surplus experiments.

On a shortfall, Hold Fire retains the charge. Safe Fire, the default, preserves at least 1 available energy. Adaptive Fire applies the selected tactical policy. Last Stand allows the last point to be transferred atomically at launch. A moving ship must brake before firing, and cannot move a hex and fire within the same tick.

### Formations, progression and autonomy

Edge-connected teammates can form groups, move together and coordinate pooled fire with explicit contributions. Several emitters can cover different directions. No energy can be spent twice. Preserve independent crew XP and learned AI preferences. XP can improve the chance of winning an initiative conflict without guaranteeing success. Defer crew unlocks, autonomous fleet doctrine, individual tactics, AI learning, competing fleets and victory conditions until earlier mechanics are enjoyable.

## 8. Manual play record

For each trial, record the plan version, setup, exact orders, expected outcome, observed outcome and the player's impression. Keep rule correctness separate from enjoyment. A future implementation milestone should deliver a playable build and functional checks, then stop for owner feedback before balance or AI refinement.

| M1 trial | Observe |
| --- | --- |
| Single ship on the left | Compare four Up orders with Up 4. Can the player anticipate the destination? |
| Approaching zero energy | Does the player understand the cost of continuing and the effect of resting? |
| Two ships contest one hex | Can the player tell which ship moved and reply to the other without searching the map? |
| Asteroid on a straight route | Restart the same layout to compare Wait, Stop and Navigate. |
| Long order in progress | Compare ordinary queuing with Immediately! in manual mode. |
| Timed command expires during a reply | Verify the draft cannot address a new ship accidentally. |
| Reload, restart and storage reset | Check that the layout survives restart and only the explicit storage reset clears preferences. |

## Change history

**0.1.0** · Established the navigation sandbox, short ship and alert IDs, conversational orders and the distinction between current trials and deferred game rules. No manual validation recorded yet.

**0.1.1** · Removed head-on exchanges. Patrols use a passing route or wait for clearance.

**0.1.2** · Recorded the continuous sandbox’s concurrent navigation, turning and single-shot laser rules.

## Future spectator commentary

Consider emitting simulation events for noteworthy captain decisions and developing threats, such as a group focusing fire or a tracking ship nearing enough charge for a lethal shot. Let the commentator select highlights and keep routine command acknowledgments in crew chat.

## Planned combat and controls milestones

1. Implement continuous aiming and geometric laser collisions.
2. Differentiate ship mobility, size and targeting range.
3. Update shared controls before balance experiments. Preserve keyboard interaction, command hierarchy, shortcuts and prefix rules. Adapt targeting previews, orders and alerts, then verify equivalent human and live AI orders through the same parser. Keep help and docs/commands.md in sync.
4. Compare balance presets using the updated controls.
5. Develop tactical AI, then fleet coordination. Consider spectator commentary later.
