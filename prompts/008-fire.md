# 008 · Space Commander — Fire!

Implement the first playable laser combat milestone in the continuous human-controlled sandbox after 007. Run the existing application, inspect the active paths, briefly state your approach and proceed through Phase A. Leave the game running for manual testing and stop.

**The experience to test:** My S1 is flying northeast. I order `S1 Fi C3 P100`. The ship keeps flying while its nose swings toward C3 and energy flows into the laser. C3 slips out of line. I keep the charge and order pursuit. As soon as we have a firing angle, the ship finishes aiming and fires from its nose. The entire beam lights up at once. I can see what it hit, how much damage it did and how much energy we have left. We keep following. **I decide whether to fire again.**

Read the applicable AGENTS.md files, docs/game-mechanics-plan.md, docs/commands.md, prompts 006 and 007 and the active sandbox code. Consult prompt 003 and docs/rules.md for historical timing and energy decisions. This prompt supersedes conflicting earlier weapon rules. Preserve unrelated work and leave Git writes and deployment to me.

Keep the shared continuous clock, human players, private crews, contacts, groups and existing navigation. Work on the active sandbox only. Leave the old battle simulator separate. No decision phases, visible subtick timeline, AI, automatic repeat fire, pooled weapons, healing beams, piercing, overkill refunds, crew XP, victory checks or match termination.

# Phase A — Playable implementation and functional verification

## 1. Three concurrent processes

Each ship can navigate, rotate and operate its laser at the same time. Give navigation and weapons separate queues. Facing follows the active aiming requirement without a third command queue. Keep simulation decisions deterministic, serializable and independent of rendering, audio and wall time.

| Process | Behavior |
| --- | --- |
| Navigation | Continue the existing movement, braking, routing, collisions, Follow, Patrol and energy costs. Firing never requires a stop. |
| Orientation | Maintain a persistent hull facing independent of movement direction and momentum. The laser fires straight ahead from the front of the ship. |
| Weapon | Prepare one shot at a time. Charge while moving and turning, hold charge while waiting, finish firing preparation, then release the entire shot at once. |

- A ship can travel northeast while facing and firing west. Rotating the hull never changes the current route, movement deadline or cost. Keep existing navigation maneuver timing independent of aiming.
- Use the six straight hex rays E, NE, NW, W, SW and SE. Navigation's N and S routes are not additional laser directions. Use logical occupied hexes for simulation decisions. Use interpolated poses for display.
- Rotate by the shortest arc at a constant rate. Use a deterministic tie-break for 180°. A change of aim starts from the actual current angle, including mid-turn. No snapping, free turns or restarting progress every frame. When off a ray, turn toward the target's bearing while waiting for exact alignment.
- Without a weapon target, turn naturally toward travel and retain facing at rest. Give new and migrated stationary ships a consistent initial facing. Show the nose clearly even when stopped.

## 2. Timing and simultaneous events

Use absolute integer simulation timestamps on the existing clock. Jump to meaningful deadlines and process equal timestamps together. Reuse compatible configuration values. Keep tunable defaults in root configuration/, validate changes in src/config.ts and tests, document units and snapshot settings at launch. Separate the weapon rotation setting from navigation turn costs so I can tune them independently.

| Starting value | Meaning |
| --- | --- |
| 8 per energy point | Transfer one whole point on each completed charging interval. |
| 200 per 60° | A 120° turn takes 400 and a reversal takes 600. |
| 80 per shot | Final firing preparation after charge, alignment and facing are ready together. |
| 0 travel, 0 damage duration | Hit at the firing timestamp at any range. No per-point beam transfer. |
| 10 free energy | Temporary reserve for Maximum Firepower. |
| 100 energy | Starting energy of each asteroid. |

A ship with 400 free energy starts a 100-point shot at time 0. At 200 it has 375 free and 25 charged. At 800 it has 300 free and 100 charged. If already aimed, it fires at 880 and immediately deals 100 damage. No second deduction. A concurrent 120° rotation finishes at 400 and adds no delay. A 10-point shot requiring a 180° turn fires at 680. These examples assume no other costs or recovery.

Recheck aim after either ship changes hex and before firing. If alignment or facing is lost during the final 80 units, keep the full charge and restart just the final preparation when ready again. A target moving along the same ray does not reset preparation. Never fire down a stale ray at a tracked target.

Resolve a shared timestamp in this order.

1. Complete due movement, movement costs, eligible recovery, rotation and charge work. Respect existing simultaneous movement rules. A ship lost to movement cannot shoot. Reconcile available energy before transferring charge.
2. Recheck all due shots against the same post-movement positions and current aim. Commit eligible shots together, including approved sacrificial shots. Record emitter, origin, ray, intended target, actual first contact and power before removing any firing ship.
3. Apply all impacts together. Sum damage per object, clamp energy at zero and destroy depleted objects once. A ship killed by a simultaneous shot still fires. A ship killed earlier never fires.
4. Clean up destroyed objects, invalid orders and alerts. Reassess targets, queues, routes and deadlines. Do not duplicate hits or begin a zero-time firing loop.

Pause freezes all progress and effects exactly. Existing command editing and immediate actions remain available while paused. Playback speed, frame size, reload and switching crews must not change the outcome.

## 3. Command Panel

Preserve the current case-insensitive compact and expanded grammar. Use distinct action shortcuts **F**, **Fi** and **FF**. After `S1F`, show Follow, Fire and Follow and Fire with their keys. Recognize the action before the target. Never wait for a later P to reinterpret Follow as Fire.

| Compact input | Expanded meaning |
| --- | --- |
| `S1FC3` | Follow C3. Navigation only. |
| `S1FiC3PM` | Fire C3 Power Maximum. Keep current navigation. |
| `S1FiC3P50%` | Fire C3 Power 50% of free energy. |
| `S1FiC3P30` | Fire C3 Power 30 energy. |
| `S1FFC3P100` | Follow and Fire C3 Power 100. Pursue and fire exactly once. |
| `G1FFC3P30` | Each participating ship follows C3 and attempts its own 30-point shot. |
| `G1FiO2P50` | Each participating ship fires once at asteroid O2 for 50. |
| `S1FiNEP30` | Fire northeast with 30 energy. |
| `S1FiH42P30` | Fire along the ray through H42 with 30 energy. |
| `S1Di`, `G1Di` | Discharge the weapon or group weapons immediately. Preserve `G1D` for Disband. |

- Accept `S1 Fire C3 P 30`, `S1 Follow and Fire C3 P Maximum` and equivalent spaced and compact forms. Require power for Fi and FF. For `S1FC3P30`, explain how to use Fi or FF without issuing any order. Preserve multi-digit IDs such as `S1FC33`, existing Follow targets, Patrol, Player and contextual alert replies.
- Fire can target another ship by local S or C reference, an asteroid O, a hex H or a ray direction. Bind object targets to stable identities from the issuing player's perspective. Track live objects, keep hex targets fixed and direction orders absolute. Reject self-targeting. FF accepts only valid Follow targets.
- Use the existing Command Preview, Suggestions, Command Details, Tab, Shift+Tab, Space and Enter behavior. Show target choices, power options, projected cost and remaining energy, known obstructions and lethal warnings. Distinguish estimates for queued orders from actual committed values.
- Preserve owner validation, multi-selection, group membership, compact syntax, urgent replacement and batch validation. Reject invalid or unauthorized input without partially applying a combined command or batch. Do not reveal private enemy status through targeting.

## 4. Independent queues and human control

Use **Q** for navigation and **QW** for the weapon queue. Support both ships and groups. Mirror existing queue numbering, preview, completion and execution conventions.

| Input | Effect |
| --- | --- |
| `S1QW`, `G1QW` | Inspect Queue Weapon. Show active or held QW1 and pending shots. |
| `S1QW2`, `S1QW2E` | Execute weapon order 2, preserving other waiting orders in sequence. |
| `S1QW2D` | Delete weapon order 2. Removing the active order returns its charge and advances the queue. |
| `S1QWN` | Advance to the next weapon order or resume a held weapon queue. |

- A normal Fire appends one shot. A normal Follow affects navigation only. **Follow and Fire** submits both orders together, following the same queue rules as entering them separately. Neither queue waits for the other to start or finish. Show both effects and any existing work ahead of them. After firing, Follow continues until interrupted or the target is gone. Never repeat the shot without another explicit order.
- Navigation Stop, Resume and Q operations affect navigation only. Weapon edits leave movement intact. An urgent replacement affects the addressed queue or both for FF. Preserve bare `S1!` and `G1!` as cancel-all for both queues within their existing scope.
- Cancelling or replacing an active shot immediately returns its stored energy and clears its pending deadlines and alerts. **Discharge** also holds remaining weapon orders until explicitly resumed. It works during charging, tracking, holding and final preparation, even while paused. It cannot undo a fired shot.
- Keep group authority and overlapping group priorities independent per queue. Group Fire gives each participant its own shot, power calculation, timing and result. Never pool energy or synchronize launches. Members without alignment silently wait and track. Do not send individual failure reports for poor angles. Keep group progress inspectable, prevent repeat shots by finished members and never block navigation on a pending weapon order.

## 5. Energy, recovery and sacrifice

Keep integer free energy and stored laser energy separate. Only free energy pays movement costs and absorbs damage. Lock requested power once when the shot starts charging, using that ship's then-current free energy. Do not continually recalculate percentages or PM while charging.

| Power | Rule with 400 free energy |
| --- | --- |
| `PM` | Maximum Firepower charges 390, leaving 10 before other costs. Never authorize a sacrifice through PM. |
| `P50%` | Charge 200. Accept positive whole percentages through 100 and round the result down. |
| `P30` | Charge exactly 30. Never silently reduce an explicit amount. |

Reject malformed, zero, negative, fractional or unaffordable requests. Explain when PM has no energy above its reserve or a percentage rounds to zero. Revalidate queued requests when they become active. If movement or incoming damage makes completion impossible without an unauthorized sacrifice, abort the shot, return stored energy to the surviving ship and explain why. If free energy reaches zero first, the ship is destroyed and its store is lost. No refund can revive it.

No automatic recovery while charging, in final firing preparation or moving. A stationary ship holding a completed charge while waiting for a firing opportunity can recover free energy at the existing idle rate. Keep stored power unchanged. Count only eligible elapsed time, with no duplicate awards from navigation and weapon activity.

**Explicit lethal shots require informed confirmation.** If an exact amount or percentage would consume all free energy, raise a desperate captain's alert before charging. Keep navigation running. Never infer approval from Enter, Execute, a queue operation or a previous alert.

> **S1 — Captain · A3**
>
> Commander, that shot will take **all 100 energy** we have left. **None of us will survive.** Are you sure you want us to fire?
>
> **A3Y** — Confirm sacrificial fire
>
> **A3C** — Cancel the shot

Bind approval to the issuing crew, ship, target, order and displayed amount. Revalidate on reply if circumstances changed. Consolidate simultaneous group requests into one alert identifying the affected ships and amounts. Unaffected members proceed. Never extend approval to new members or another shot.

After approval, allow the full charging duration but keep the last point free until it can transfer atomically with launch. Show that the weapon is ready with the final point committed. A lethal hit before launch still prevents firing. At launch pay exactly the approved power. If this exhausts the ship, show the shot before its destruction. No additional explosion damage.

## 6. Firing opportunities, obstructions and destruction

Distinguish a missing firing angle from an obstructed ray. A target is aligned when it lies on one of the six rays from the shooter's current hex. Distance never adds travel time. A tracked target can evade by leaving alignment before launch. The shooter can regain alignment through its own movement.

For an individual Fire order without a firing angle, raise one contextual alert. Continue charging and tracking while awaiting a reply. Do not pause the game. If a valid firing opportunity returns, retire the stale alert and proceed. Avoid repeated questions for the same order. FF already requests pursuit. Group weapons wait silently.

> **S1 — Captain · A1**
>
> I can't get a firing angle on **C3**. We're charging the laser to **100 energy**. How should we proceed?
>
> **A1F** — Follow C3 and keep the shot ready.
>
> **A1W** — Wait for a firing opportunity and keep current navigation.
>
> **A1C** — Cancel the shot and return the charge.

Follow here starts pursuit under the existing navigation interruption rules without restarting the weapon. Offer it only for valid Follow targets. Wait never silently changes course. Once answered, remember the choice for that shot. Never invent a detour, seek an optimal firing position, choose another target or start pursuit without orders.

- At launch trace the ray from the next hex to the board edge. The first ship or asteroid takes the full hit, including a friendly ship. A hex specifies aim, not a range limit. Empty rays spend the entire shot. Warn about a known intervening object without blocking the shot. Never redirect, pierce, heal or return excess energy.
- Damage equals released power. Show actual energy lost separately when overkill occurs. Two simultaneous hits on the same blocker both hit it even if one would have destroyed it. Subsequent shots can pass through the cleared hex.
- Give every asteroid a stable identity and **100 energy** by default. Show remaining energy on inspection. Damage persists. Asteroids never recharge. Remove destroyed objects from live occupancy, rendering, target choices and pathfinding. Keep surviving IDs stable.
- If a tracked object disappears before launch, cancel affected shots, refund surviving emitters and retire stale replies. Clean up Follow, group duties and pending references without stranding queues. Preserve location-based Move orders and fixed hex or direction shots. Keep players selectable after losing their last ship.

## 7. Battlefield and crew experience

Make the action readable at normal speed and while paused. Keep the existing large battlefield and Command Panel. Show actual hull rotation, charging progress, stored versus free energy, holding, aiming, firing and impact. Distinguish travel direction from the nose. Show the selected firing lane and first obstruction without filling the whole board with possible rays.

- Draw the laser from the moving ship's nose along the firing direction. Illuminate the whole beam immediately, show the impact and numeric damage, then fade. Capture the shot geometry at launch so it never follows a later movement. Preserve the visibility of simultaneous shots, misses and sacrificial launches. Respect reduced motion, mute and pause. Presentation never schedules damage.
- Report meaningful state changes in the correct private crew channel. Use natural English, complete sentences, exact local IDs, map colors, readable contrast and highlighted values and actions. Separate related details with line breaks. Avoid per-point chat spam. Switching players must not change simulation decisions, lose pending alerts or leak another crew's orders.
- On friendly fire, let the **victim's captain** send an angry reaction in that crew's chat. Vary wording with severity using deterministic selection. Use actual damage and remaining energy. Never report a destroyed ship as still alive.

> **S2 — Captain**
>
> What the hell, **S1**?! You just hit us for **80 energy**! We're down to **23**. Check your firing lane!

Update docs/commands.md, the in-game guide, contextual hints and relevant README and mechanics documentation. Cover compact and expanded syntax, F versus Fi versus FF, Q versus QW, Di versus Disband, power, alerts, cancellation, movement while firing and simultaneous hits. Distinguish the active sandbox from historical combat rules.

## 8. Persistence and replay

Extend the existing sandbox saves. Keep authored scenario data separate from live damage and destruction. Preserve facing and partial turns, charge timing, free and stored energy, tracked identities, weapon queues, group progress, pending approvals, private replies and asteroid energy. Rebuild future deadlines exactly once. Never duplicate a payment, refund, shot, reaction or destruction on reload.

Migrate pre-008 sandbox saves with no weapon activity and full asteroid energy. Preserve existing navigation, crews, identifiers, histories and alerts. Validate references and version incompatible rules. Restart scenario restores authored ships and asteroids at starting energy, clearing run-specific combat state. Preserve the existing New sandbox and Reset local storage distinctions. Use isolated browser storage for verification and protect my actual saves.

## 9. Functional checks and manual handoff

Add deterministic simulation, parser and browser coverage. Verify the following with controlled fixtures and real Command Panel input where applicable.

| Check | Expected observation |
| --- | --- |
| Concurrent work | Reproduce the 880 and 680 timing examples. Fire while travelling in another direction. Movement deadlines and costs match a navigation-only control. |
| Tracking | Move C3 off the ray during the final 80 units, then regain alignment on another ray. Keep charge, pay actual rotation time and fire exactly once. Test a move at the exact launch timestamp. |
| Single shot | `S1FFC3P30` pursues and fires once. Keep C3 alive and aligned for several more charging durations. Follow continues without another shot. |
| Command grammar | Exercise `S1FC33`, `S1FiC3PM`, `S1FFC3P50%`, `G1FiO2P30`, spaced forms, incomplete power, Tab cycling, invalid batches, `G1D` and `G1Di`. No reinterpretation of Follow. |
| Queues | Patrol while firing at successive targets. Edit QW2 without changing Q1. Discharge mid-charge, verify immediate refund and hold, then resume. Test overlapping groups and urgent orders. |
| Energy | From 400, PM requests 390. From 101, P50% requests 50. Check PM at 10, damage interrupting preparation, movement costs, stationary recovery with stored charge and lethal damage before a refund. |
| Sacrifice | Decline, confirm, switch players with an unanswered alert, change energy before approval and reload before launch. Verify the final point is paid once and a lethal hit just before launch prevents firing. |
| Angles and groups | Exercise Follow, Wait and Cancel. Group members facing different directions fire independently. A misaligned member waits silently and fires once when aligned. |
| Obstruction | Hit a friendly blocker and verify the angry captain's message. Hit a 100-energy asteroid for 60 and then 40. Confirm the cleared lane and traversable hex, surviving IDs and intact restart layout. |
| Simultaneous events | Two mutually lethal shots both launch. Two shots hit the same blocker without piercing. Compare events and final energy across frame sizes, pause, reload, crew switches and playback speeds. |
| Ownership and saves | Use two crews with their own S1 and A1. Check contact loss, stale replies, an eliminated crew, old saves, partial rotation and charging, restart, new sandbox and reset. |

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run browser` on the build. Verify keyboard-only play, readable motion and effects, actual energy accounting and private messages in the running game. Fix functional regressions.

**Stop after a manually playable Phase A.** Start the local development server if possible, verify its URL and leave it running. Return the URL, restart command, checks performed, limitations and a short reproducible two-player playtest using actual names, positions and reachable IDs. Include moving fire, a missed firing opportunity, Follow and Fire, emergency discharge, friendly fire and asteroid destruction. Wait for my feedback.

# Phase B — Deferred until explicit approval

Only after my manual playtest and approval, revisit rotation speed, charge and preparation times, the Maximum Firepower reserve, readability of moving fire and alert frequency. Passing tests does not authorize Phase B.

## Reminders for later milestones

- **AI command and weapons.** Keep human micromanagement intentional in 008. Revisit sustained goals such as Follow and Destroy under AI command. Follow and Disable needs ship components and targeted shots. Future weapon types can set their own capacities for Maximum Firepower.
- **Self-destruct.** Revisit a deliberate command that destroys the ship and deals its energy at detonation as damage in each of the six directions, at full strength in adjacent hexes, then half, then half again with each additional hex. Decide rounding, obstruction, chain reactions and confirmation rules later. This is separate from an approved sacrificial laser shot. Do not implement it in 008.
