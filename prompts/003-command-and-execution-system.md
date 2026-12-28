# 003 · Space Commander — Command and Execution

Work in the existing Space Commander repository as a gameplay engineer and interaction designer. Implement this milestone end to end. Begin by reading applicable AGENTS.md files, 001, 002, the current rules and the relevant code. Run the existing game and establish a reproducible baseline. Give a brief plan, then implement, playtest, refine and document the result. Preserve unrelated work. Leave Git writes and deployment to the owner.

## 1. The experience to build

The commander sees an enemy divert most of its energy into a weapon. A bridge officer reports “Enemy B3 has charged its weapon to 100. Only 3 energy remains.” The commander clicks the warning, types “Concentrate fire on B3” or chooses the equivalent action. An acknowledgement identifies the fleet, the order and its effective tick. The player can watch a ship brake, another finish charging, and a third move clear just as a beam crosses its former position. Pausing reveals why each event happened.

Build the simulation first, then connect it to the bridge. Use the same rule engine in normal battles, practice, replay and headless tests. Every ship, including an AI opponent, follows the same timing and energy rules.

003 supersedes earlier instructions where they conflict. In particular, introduce explicit navigation and weapon orders alongside AI preferences, store actual energy in weapons, and resolve combat at scheduled subticks. Keep the existing arena, Watch and Command profiles, fleet AI, selection gestures, command console, grouped fire, laser surplus modes and autonomous play. Preserve the 2–4 minute default Watch target. Leave the broader tutorial layout, chapter progression and Decision Analysis redesign for later work. Repair any existing lessons broken by these changes.

**Implementation defaults** in this document resolve open details for a playable build. Keep their tuning in validated configuration, explain non-obvious fields with the project's "$comments" convention and record gameplay consequences. Do not silently relax the fixed rules to improve benchmark results.

## 2. A tick has two phases

Use **Command Phase** and **Execution Phase** consistently in the interface, Field Manual and logs. A tick is the decision interval. A subtick is an integer unit of execution time. Start with 1,000 subticks per tick, numbered 0–999. Use absolute integer timestamps internally so a delay crossing 999 resumes at the correct offset next tick.

### Command Phase

- Start from one shared snapshot. Apply accepted human orders for this tick in logged sequence. Give all AIs the same view of the battlefield and public charge levels. Collect their decisions without exposing opponents' uncommitted choices.
- Humans and AI may continue, replace or cancel unfinished preparations here. Respect explicit human orders under the normal command hierarchy. A newly issued tactical preference can affect this decision. An accepted decision starts execution in this same tick.
- Advance immediately during continuous play. At a paused command boundary allow unlimited planning. Keep a clear distinction between editing the next decision and observing an execution already underway.

### Execution Phase

- Lock the decisions for this tick. Incoming human orders receive immediate acknowledgement and wait for the next Command Phase. The same restriction applies to autonomous reconsideration. Pausing midway does not reopen decision-making. Destruction, insufficient energy and invalid destinations are mechanical outcomes governed by the committed policy.
- Maintain a chronological queue of meaningful events. Process all events at one timestamp as a batch. Jump over empty subticks. A queue event needs stable action provenance, timing and sufficient data to validate it against the current state. Prevent zero-time rescheduling loops and duplicate settlement on replay or resume.
- Carry incomplete work and active beams across boundaries. On cancellation, lose unfinished preparation work. Completed braking, already stored energy and launched shots remain effective. Never grant a second primary action merely because a carried action completed early. A weapon order may contain braking, charging, launch and discharge as stages of one action.
- Separate simulation time from visual interpolation, wall-clock time, audio and input sampling. Render the state at the displayed playhead, including charge and damage values. Keep Space, Shift+Space, period, pause, help mode and speed changes consistent with 002. Add an inspector control to advance one complete event batch while paused. A batch sharing one timestamp must stay indivisible.

## 3. Stored energy, survival and execution policies

Track two quantities per ship. **Available energy** powers movement and keeps the ship alive. **Weapon charge** is energy physically transferred out of that supply and held for a future shot. Present both with clear labels, including on opponents. Stored charge cannot absorb damage, pay movement costs or keep a ship alive. Zero available energy destroys a ship immediately. Destruction dissipates unlaunched charge. An already launched beam continues independently.

| Action | Required accounting |
| --- | --- |
| Recharge Energy | Spend the action to gain exactly 1 available energy at tick end if still alive. Keep stored charge. |
| Charging Weapon | Transfer energy from available energy into storage as charging progresses. Each completed point subtracts 1 available and adds 1 stored. No passive recharge. |
| Move | Pay 1 available energy per successful hex. A denied move spends nothing and grants no recharge. Preserve the existing lethal last-point movement rule. |
| Fire or heal | At launch transfer the entire weapon charge into the beam. Set weapon charge to zero. Do not deduct the same energy from available energy a second time. |

- A ship may hold charge while moving, recharging or awaiting an order. It may add more later. A weapon always empties on discharge. A ship with charge 10 cannot fire 4 and retain 6. If a smaller amount is requested, explain that all 10 will fire and offer the corrected order. Never silently fire a larger amount than the operator requested.
- Treat “charge to 120” as a target total. With 40 already stored, transfer 80 more. A bare charge order stops at that level and holds. A fire order specifying a higher power schedules the missing charge and then discharges. A precharged weapon can launch after its applicable firing delay. Lock one of the six directions per emitter for the entire shot. No partial release or splitting one emitter's shot between directions.
- Charging uses subticks. A baseline ship starting a fresh tick with 123 available and 0 stored **must be able to charge to 120 within that tick**, ending at 3 available and 120 stored. A provisional baseline of 8 subticks per point takes 960 subticks. Higher crew XP shortens the duration with diminishing returns and a positive floor. Use documented integer rounding. Keep charging speed separate from beam transfer speed. A late start or larger request carries remaining work to the next tick without losing fractional progress or paying twice.
- A standalone charge should stop safely with at least 1 available energy. For sacrificial fire, permit a final point only as an atomic transfer-and-launch event when the committed policy authorizes it. Never park a living ship at zero or let a destroyed ship begin a new shot.

### Execution policies

Expose all four policies through clickable controls, natural-language aliases, autocomplete and AI configuration. Support fleet defaults, per-ship overrides and restoration of inherited settings. Both AI and human commanders can change policies in the Command Phase. Show the effective policy and its source. Preserve human overrides until cleared. Default to **Safe Fire**.

Policies govern a planned shot that cannot reach the requested charge safely, for example after damage during preparation. Apply them to the remaining top-up before launch. Every released shot still empties the weapon.

| Policy | Response to a shortfall |
| --- | --- |
| Hold Fire | Postpone firing, retain accumulated charge and explain how much is missing. |
| Safe Fire | Transfer only what leaves at least 1 available energy, then discharge the entire resulting charge. If none can be fired, report why. |
| Adaptive Fire | Evaluate the current tactical situation with a deterministic, bounded rule chosen in the Command Phase. Explain whether it held, reduced the planned power or accepted a sacrifice. |
| Last Stand | Permit the final available point to be committed atomically at launch, accepting destruction. Never spend extra points beyond the requested total. |

Example for tests: 4 stored, 3 available, desired power 8. Hold Fire retains the existing 4 if the shortfall is known before further charging. Safe Fire can reach 6 and launch with 1 available left. Last Stand can launch 7 and die. Adaptive Fire must log its actual reason. In every case respect the preparation time for additional points.

## 4. Movement orders, momentum and initiative

Implement the same movement system in battles and tutorial scenarios. Use E, NE, NW, W, SW and SE with full-word aliases. Explain diagonal alternatives for unsupported north/south input on the current grid. Show a labeled direction guide and highlight the relevant neighbor during completion.

| Example | Meaning |
| --- | --- |
| move NE 3 | Prefer northeast for three successful steps. AI may defer when circumstances warrant. |
| force move W 2 | Attempt west whenever physically legal, even if tactically dangerous. No bypass of costs, occupancy or timing. |
| approach B2 / approach B | Seek a useful route toward a ship or fleet. |
| follow A2 / follow A | Maintain proximity and adapt to the target's movement. Exclude self. |
| align B2 / align B | Seek an unobstructed six-direction firing lane toward an eligible target. |
| avoid B2 / avoid B | Increase separation from the named ship or fleet. |
| avoid LOS B2 / avoid LOS B / avoid LOS any | Prefer cells outside the specified threat's firing lanes. “Any” covers all opponents. |
| cancel movement | Remove the movement order at the next legal command boundary. |

Support a single movement instruction at a time per ship. Defer combining movement preferences. A replacement makes its scope explicit. For fleet targets score feasible cells against eligible members and explain the choice. Avoid omniscient prediction of enemy actions. Track remaining successful steps visibly. A failed attempt or an unrelated detour never consumes a requested directional step. End or suspend invalid objectives with a clear reason. Preserve ordered ship IDs from submission through execution.

### Burn and braking

- Move at most one neighboring hex per tick. Starting a straight burn costs acceleration time. Continuous straight travel preserves momentum with no additional acceleration. Include deceleration on the final hex. A one-hex move pays both time costs. A five-hex burn accelerates on step 1, cruises on steps 2–4 and decelerates on step 5. Show the corresponding continuous trajectory.
- If an unfinished burn is interrupted to fire, schedule emergency braking first, then weapon preparation and launch. Braking consumes time without granting a hex of movement. A ship cannot actually change hex and fire in the same tick. Completed braking clears momentum. Carry unfinished preparation into the next tick. Treat turning as a change of heading that requires a configured maneuver delay. Do not give the ship instant acceleration after a stop.
- Every failed move loses momentum completely. Keep the original order pending. No fee and no recharge. A ship destroyed before arrival cannot occupy its destination. Keep the logical occupancy change atomic at the scheduled arrival. Use consistent displayed poses for interpolation, ship picking and selection.

### Conflicts

Resolve incompatible claims at the same arrival time through **one independent seeded lottery per conflict**, with increasing priority for previous unsuccessful attempts. Use one draw for all contenders for a destination. Earlier arrivals already occupying a cell block later entries under ordinary occupancy rules. Never break ties by fleet letter, player index, frame rate or insertion order.

- Use a deterministic random stream keyed by match seed, tick, subtick, type of conflict, destination and canonical participants. Separate unrelated lotteries so adding a distant conflict cannot perturb this one. Display the contenders, their chances, waiting bonuses and outcome in the paused inspector.
- Make the waiting bonus bounded. Reset after success, explicit replacement or abandonment. Prevent priority farming from unrelated blocked orders. Give crew XP a bounded, configurable influence on weight. Keep every eligible contender's probability positive. Starting crews have equal XP. Separate crew XP from AI learning and prepare per-unit data and test fixtures without designing an XP economy.
- Use physical execution time for independent shots and moves. A conflict lottery cannot move a ship at different times for different attackers. Do not add a single global initiative roll per ship.
- Preserve atomic friendly formation translations. Resolve destination dependencies together. As a provisional rule, allow a friendly chain into a cell vacated in the same batch if the whole chain succeeds, including a friendly swap. Reject hostile swaps and chains ending at a stationary occupant. Validate groups and competing claims together before committing costs. No transient overlap or phantom ships, including when a group member dies.

## 5. Subtick combat and active beams

At each occupied timestamp execute the following order. Within a stage, validate from a consistent view and commit outcomes together. Record timestamps and causes.

1. Discard invalid future actions of destroyed ships. Advance due preparation, including completed charge transfers. Keep any sacrificial final point coupled to launch.
2. Resolve and commit eligible movements. **Movement wins exact ties against both damage and healing.** The new occupancy is authoritative for all ray intersections at this timestamp.
3. Commit every eligible simultaneous launch together. Capture origin, direction, polarity, power, contributor ledger and beam ID. Empty all firing weapons. Remove sacrificial emitters after their shots exist.
4. Evaluate every due beam transfer against the same post-movement board. A laser spans its lane instantly regardless of range. Energy transfer takes time. Use one point per active beam per configured interval, starting provisionally 20 subticks after launch and recurring every 20. Beam schedules are independent and may continue across ticks.
5. Sum all incoming damage due to each ship. Apply damage as a batch and destroy every ship reduced to zero. Cancel future work, dissolve unlaunched stores and clear occupancy.
6. Apply all due healing to survivors only. A healing point that arrived too late is spent. No resurrection and no netting damage against healing before checking death. Settle valid surplus refunds to survivors under the configured mode.
7. Emit the batch results, refresh affected links and schedule remaining transfers. At tick end apply eligible Recharge Energy actions. Preserve any active beams and postpone final victory until outstanding committed effects capable of changing the result resolve. Prevent a fresh volley during terminal settlement.

**Example.** If the damage due at one timestamp totals 5 and healing totals 5, a ship at 5 dies. A ship at 6 drops to 1, then returns to 6. With one point per beam per interval, three ordinary damage beams deliver 3 points at a shared interval, even if each has much more power left. No incoming lottery or one-point-per-target bottleneck.

### Geometry and missed shots

- Fix origin, direction and attack/healing mode from the committed shot. Movement of the target never rotates or follows the beam. Recheck occupancy for every transfer. An attack crossing an empty ray spends that point into space. Another ship entering the ray may be hit by later points. A moving ally that leaves the healing lane misses the transfer. Keep healing restricted to its intended ally and dissipate missed points. Never retarget healing or convert a damaging beam into healing.
- Preserve Pierce and Refund as distinct options. In Pierce, later points can strike a ship behind a destroyed target, including an ally. In Refund, a kill ends the beam and returns eligible unspent surplus under the existing contributor rules. Evasion alone earns no refund. Define deterministic accounting for overkill by multiple simultaneous beams. Allocate effective hits proportionally with seeded tie resolution for integer remainders. Treat excess points once under the configured rule. Keep the original direction through any continuation. Never emit energy twice or refund a sacrificial ship back to life.
- A shot already launched survives destruction of its emitter. A ship killed one subtick before launch never fires. An eligible launcher destroyed by damage at the exact launch timestamp still launches. Show precisely these outcomes in the event timeline.
- Preserve pooled volleys using explicit contribution ledgers. Every participating weapon that fires empties completely. Multiple emitters may cover different directions. One emitter gets one direction per tick. Deduct each contribution once, respecting charge time and survival. Do not grant instant charging through donation or clone a donor's stored charge across beams. Revalidate connections and surviving contributors before launch. An interrupted group retains individually accumulated, unspent stores. Document the mapping from the previous pooling system.
- Keep future target lock and firing while moving as documented extension points only. Standard emitters cannot do either. Avoid introducing extra combat resources or abilities in this milestone.

## 6. Make the command bridge usable under pressure

Use an original science-fiction bridge aesthetic consistent with the current game. Make warnings specific, timely and actionable. Avoid decorative dialogue that obscures play. No external language service, speech recognition or voice production is required.

### Officer reports

- Expose available energy and weapon charge for every friendly and enemy ship to the player and both AI levels. Show separate icons, labels, accessible names and tooltips. Distinguish “Charging Weapon”, “Charged · 100”, “Recharge Energy”, “Braking”, “Firing” and “Awaiting orders”. Keep the board readable when many ships are charged.
- Generate contextual alerts from actual observed state changes. Use meaningful configurable thresholds and relative threat, including enemies with high charge and very low remaining energy. “Enemy B3 has charged its weapon to 100. Only 3 energy remains.” belongs on screen when those values are true. A warning about a firing lane should distinguish possible exposure from a confirmed discharge.
- Let the commander select or focus the relevant ship from a report, inspect its lane, or issue a valid fleet response without losing command of their own fleet. Resolve “that one” against an explicitly referenced alert or selected ship. Show the resolved ID before execution. Offer a choice when the reference is ambiguous. Expire stale references safely.
- Consolidate repeated charge increments into meaningful updates. Suppress stale warnings when a ship fires, dies or leaves a relevant lane. Keep a reviewable timestamped log. Preserve ordinary play, keyboard focus and the user's chosen pause state.

### One order system, three entry methods

Use one typed registry and validation pipeline for clickable orders, natural-language input and autocomplete. Extend the existing local parser with a small deterministic grammar, understandable synonyms and context-aware suggestions. Use the same handler for human and AI requests after authorization. Store canonical structured commands with explicit target IDs, effective tick and ordering in the replay log. Never reparse “that one” during replay.

| What the commander might type | Required interpretation |
| --- | --- |
| “Vega, concentrate fire on B3” or “Fire all our power at that one” | Set a fleet focus on the resolved hostile ship. Preview the actual scope. Eligible ships coordinate legal fire and others seek alignment. Respect each ship's execution policy. Do not silently enable Last Stand. |
| “A1, move three hexes northeast” | Equivalent to selecting A1 and issuing move NE 3. |
| “A1, charge weapons to 120” | Schedule Charging Weapon to the specified total and hold. Display projected remaining available energy. |
| “Discharge northeast” | Fire all stored charge from the selected eligible emitter along NE. Show direction and power. |
| “A2, recharge energy” | Spend the next eligible action gaining one available energy. Keep charge. |
| “Use Safe Fire for the whole fleet” | Set the controlled fleet's inherited policy. Show any remaining ship overrides. |
| “Cancel charging on A1” | Cancel unfinished preparation at the next Command Phase. Keep completed stored energy. |
| “Focus all energy on shields” | Explain that shields are unavailable under current rules. Offer existing defensive actions such as Preserve or Recharge Energy as explicit choices. Never invent shield points or silently substitute a different order. |

Provide concise command forms alongside these phrases. Keep input forgiving about capitalization, punctuation and ordinary variations in wording. Preserve the full keyboard workflow and native input editing. Offer only applicable targets and arguments. Indicate the cost and consequence of a dangerous action before commitment. A rejected or ambiguous command must leave simulation state unchanged.

### Acknowledgements and inspection

A player clicking **Line Hunter** should instantly see that the ship heard the order, even while paused. Keep the active tactic visible alongside the pending one. Example feedback during tick 42 reads “A1 · Line Hunter accepted · effective tick 43”. At tick 43 show the actual resulting action, its target, completion estimate and reason. Never promise that a tactic will force a specific action.

For direct orders show scheduled, preparing, executing, blocked, completed, cancelled or superseded states as applicable. Include remaining steps, charge progress and the effective tick for cancellation. Keep pending orders visually distinct from active tactical overlays. On pause, expose event timestamps, initiative odds and outcomes, preparation progress and relevant sources of damage or healing. Use consistent keyboard keycaps everywhere.

## 7. Engineering and delivery sequence

1. **Baseline.** Locate the simulation, existing phase order, timing, input registry, pooling ledger, configuration, renderer and replay format. Identify conflicts with this milestone. Save reproducible pre-change scenarios. Use the project's established tools and tests.
2. **Clock and ledger.** Implement the deterministic phase scheduler, state transitions and traceable energy accounting. Add tests for cancellation, partial work and batched resolution before replacing the UI wiring.
3. **Movement.** Implement navigation, braking, atomic occupancy and independent seeded initiative. Exercise one ship and three allies without enemies in practice, then mixed-fleet conflict fixtures.
4. **Weapons.** Add charging, visibility, policies, AI planning, active beams, group integration and terminal settlement. Ensure autonomous ships can plan charge, reposition, hold or release intelligently. Test the specific examples below.
5. **Bridge.** Connect the event timeline, command feedback, natural-language aliases, autocomplete, alerts, clickable controls and pause inspection. Update the manual and essential lesson prompts. Verify an entire battle through the interface.
6. **Balance and regression.** Run the full available checks, compare results, refine documented defaults and report limitations. Keep each stage runnable. Proceed through all stages without stopping for routine approvals.

Keep state serializable. Include the command queue, active beams, partial preparations, momentum, policy inheritance, XP, conflict context and configuration version in snapshots where needed. Keep the headless simulation independent of animation callbacks. Bound trace storage and avoid per-subtick board scans or re-rendering every charge increment. Use replay versioning so previous matches are handled explicitly rather than silently simulated under different rules.

## 8. Required acceptance tests

Use deterministic fixtures with explicit initial energy, position, direction and timestamps. Verify simulation state and visible feedback independently.

| Scenario | Expected result |
| --- | --- |
| Fresh charge from 123 to 120 at baseline XP | Within one tick, 3 available and 120 stored. No automatic +1. A more experienced fixture finishes sooner. |
| Late start at offset 300, 120 points at 8 subticks each | Completion at offset 260 of the next tick. No double deduction, premature completion or lost partial work. |
| Charge to 4 from 10, move three times, discharge | 6 available after charging, 3 after movement, 3 after launch, 0 stored and exactly 4 beam points committed. |
| Hold charge and Recharge Energy | Available increases by 1. Stored charge remains unchanged. |
| Four policies under identical shortage | Hold, safe reduction, explained adaptive choice and sacrificial launch behave as specified. Fleet defaults and ship overrides survive replay. |
| Cancel mid-execution | Pending acknowledgement immediately. No interruption within the locked tick. Next Command Phase preserves completed charge and removes unfinished work. |
| One-hex, five-hex and blocked burns | Correct acceleration and braking, no repeated acceleration during cruise, no fee or recovery after a failed move, full momentum loss and persistent step count. |
| Emergency brake takes 400 and weapon preparation takes 750 | Launch at offset 150 of the following tick if still eligible, with no intervening hex change or second primary action. |
| A1 and B1 compete for the same hex | Exactly one winner. Reversing ship iteration and unrelated conflict order preserves the result. Across many seeds equal crews have comparable odds. Waiting and XP help without guaranteeing success. |
| Movement and transfer share a timestamp | A ship leaving the lane escapes damage or misses healing. A newly exposed valid target can take damage. No refund for a miss. |
| Five independent staggered attacking beams | Earlier damage can prevent a launch. A beam launched before the emitter's death continues transferring at its own schedule. |
| Five damage and five healing due together | A ship at 5 dies. A ship at 6 survives at 6. No processing-order advantage. |
| Two simultaneous lethal discharges | Both launch. Resolve their remaining beam events before declaring victory or mutual destruction. |
| Pooled shot, broken link and surplus | No duplication of stored or available energy. Check both Pierce and Refund, including collateral damage, deceased donors and simultaneous overkill. |
| Enemy B3 is charged to 100 with 3 remaining | Correct warning, valid focus action, stable reference, same canonical result via all three input methods and clear fallback if B3 dies. |
| Select Line Hunter during execution, pause and step | Current and pending tactics remain distinct. The preference becomes effective exactly once in the promised Command Phase. |

Add invariants for unique occupancy, nonnegative integer energy, no resurrection, one primary action per tick and no duplicate event IDs. Reconcile available plus stored plus in-flight energy against explicit recharge, movement, destruction, damage, beam consumption, misses, transfers and refunds. Exercise serialization across a tick boundary with charging and an active beam in flight.

Compare seeded headless runs against the baseline. Use the existing 002 benchmark if available, otherwise run at least 100 default seeds per surplus mode. Report median Watch duration, percentage within 2–4 minutes, stalemates, victories, charge levels at firing, blocked movement and shots interrupted before launch. Investigate pathological loops and changes in fleet advantage. Verify replay equality at different playback speeds for identical tick-indexed inputs.

Run available type checks, lint, unit tests, browser tests and production build. With a real browser, inspect desktop and narrow layouts, a busy multi-beam exchange, a paused decision and a complete bridge alert response. Report the commands run and actual results. Include a reproducible seed or scenario for the 100-charge alert, the measured timing defaults, any unresolved balance concerns and any checks that could not be completed.
