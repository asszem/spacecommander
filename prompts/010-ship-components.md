# 010 · Space Commander — Ship components

Introduce hull, shields and damageable ship systems in the working human-controlled sandbox after 009. Run the application, inspect the active paths, briefly state your approach and proceed through Phase A. Leave the game running for manual testing and stop.

**The experience to test:** I order `S1` to follow `C3` and fire. The laser is ready when I need it. After the shot it recharges automatically while we fly. I can see the first hits strip away C3’s shield. Once I have a clear shot at the hull, I can keep firing for maximum damage or aim at the engines to stop C3 escaping. Now we’re taking fire ourselves. I lower our laser charge to leave more energy for movement and shield recovery. **I can fight without managing power, but I have a reason to take control.**

Read the applicable AGENTS.md files, docs/commands.md, prompts 006–009 and the actual sandbox, configuration, commands, previews, queues, alerts, rendering and save code. Follow the current Charge, Fire and Discharge behavior where it has evolved since 009. This milestone supersedes conflicting energy, damage and destruction rules. Preserve unrelated work and leave Git writes and deployment to me.

Keep the continuous clock, human players, private crews, contacts, groups, independent queues and manual firing. Work on the active sandbox. Leave the old battle simulator separate. **I intend to rewrite the AI once these mechanics are in place.** Make only necessary compatibility changes now. No autonomous tactics, repeat fire, AI balancing, victory checks or match termination.

# Phase A — Playable implementation and functional verification

## 1. Separate survival from power

**A ship is destroyed at zero hull. A ship with zero energy is still alive.** Energy feeds propulsion, laser charging and shield recovery. Damage goes through the shield to the hull and can impair components. Spending energy never costs hull integrity.

| Ship system | Starting value | Purpose |
| --- | --- | --- |
| Hull | 100 HP | Permanent damage. No automatic repair. |
| Energy storage | 100 energy | Shared supply for all powered systems. |
| Shield | 40 HP | Absorb incoming damage before it reaches the hull. |
| Laser | 20 energy | Store energy transferred from the ship for the next shot. |
| Engines | 100% integrity | Determine movement performance. |
| Weapons | 100% integrity | Determine laser charging performance and ability to fire. |
| Shield generator | 100% integrity | Determine shield recovery. |
| Reactor | 100% integrity | Determine energy production. |

Start new ships with full hull, energy, shield and laser, all components intact and automatic charging set to **20**. Keep the reactor’s condition distinct from its stored energy and the generator’s condition distinct from the shield it maintains. A depleted shield can recover with a healthy generator. A damaged generator stays damaged.

Use these as initial playtest values. Keep capacities, rates, costs and damage rules in root configuration/. Validate them in src/config.ts and tests, document units, snapshot settings at launch and version incompatible changes. Keep the sandbox independent of historical battle defaults. Support a zero-capacity shield for controlled tests.

## 2. Continuous energy production and automatic allocation

| Process | Healthy ship | Cost |
| --- | --- | --- |
| Reactor | Produce 5 energy per tick | Always active, including during travel, aiming, charging and firing |
| Movement | Keep existing healthy travel timing | 2 energy per successful hex |
| Rotation | Keep existing aiming and maneuver timing | Free |
| Laser | Transfer 5 energy per tick, empty to full in 4 ticks | 1 energy per point stored |
| Shield | Restore 3 HP per tick up to capacity | 1 energy per HP restored |

Use the existing continuous clock. Spread production and transfers over the tick. Carry fractional progress deterministically with integer timing so three shield points per tick stay exact over long runs. Pause freezes progress. Do not retain unused production above capacity or bank idle work for an instant refill. Replace the old stationary recovery path. Movement already reduces net recovery through its cost. Never penalize it twice.

At one successful hex per tick, with sufficient energy and room in each store, expect these changes in free energy.

| Activity | Net change per tick |
| --- | ---: |
| Idle | +5 |
| Moving | +3 |
| Charging the laser | 0 |
| Moving and charging | −2 |
| Charging and restoring shields | −3 |
| Moving, charging and restoring shields | −5 |

Make ordinary operation automatic. Protect the cost of the next committed step, then share scarce energy fairly between requested laser charge and missing shield points. Use a deterministic tie-break and prevent starvation. Reuse unused allocations immediately. Keep the allocation rule easy to explain in Status. Retire the old fixed laser reserve wherever it would strand usable energy.

- Charge movement once per successful step. Keep blocked attempts, turns and waiting free. If a ship cannot afford a step, wait safely and resume as soon as possible. Preserve the route, group coordination and pending orders. Avoid repeated questions about routine recovery.
- A ship at zero energy can still use an already charged laser if its weapons work. Keep it on the map, selectable, targetable and in its crew. Remove energy-based death, lethal step warnings and sacrificial shot approvals. Preserve unrelated obstacle and command decisions.
- Show a clear reason when a system cannot make progress. Distinguish a temporary shortage from a disabled component. Never spin on an impossible deadline or make a group wait silently forever.

## 3. Ready to fire by default

Keep the current Weapons hierarchy, direct channels, target-first and power-first entry, group orders and independent navigation. **Automatic charging never fires a shot.** Follow and Fire still attempts one shot and continues following. Each group member pays from its own supply.

| Input | Meaning with the starting settings |
| --- | --- |
| `S1WFC3` | Fire the available store at C3 once. Refill to the selected level afterwards. |
| `S1WF10TC3` | Fire exactly 10 stored energy. Leave the rest in the laser. |
| `S1WFC3P50%` | Fire half the current store, rounded down. |
| `S1WC10`, `G1WC50%` | Maintain 10 energy per laser. Charge percentages refer to laser capacity. |
| `S1WCMax` | Restore automatic charging to the full 20. |
| `S1WD` | Discharge all, disable automatic charging and hold remaining weapon work. |
| `S1WQ` | Inspect stored charge, target level, refill progress and pending shots. |

Keep **Full** relative to the actual store and **Maximum** relative to laser capacity. Never silently turn a partial shot into a full shot. Preserve existing queue activation, aiming, preparation, cancellation and partial discharge behavior where compatible. A full ship battery must never prevent lowering the charge setting. Return excess energy up to battery capacity, show any projected overflow in Command Details and account for it explicitly. Never duplicate a payment or refund.

Replace obsolete 30, 100 and 400 examples and presets throughout the active interface. Offer useful choices such as Full, 50% and 10. Reject an exact request above capacity with a helpful limit. Show current and projected values separately. Keep the default firing path short. A player should never have to issue Charge before the first shot.

## 4. Shields, hull and component damage

Trace the existing ray to the first actual object. Keep obstruction, friendly fire, misses, asteroid damage and simultaneous launch behavior. A laser point deals one point of general damage. Apply as much as possible to the shield. Only the remainder penetrates. Stop at the first object even on overkill.

| Situation | Expected result before any recovery |
| --- | --- |
| 20 damage against 40 shield | 20 shield remains. Hull and components are untouched. |
| 20 general damage against 7 shield | Shield falls to zero. 13 reaches the hull and can damage components. |
| Five general hits of 20 against an unshielded, intact hull | The fifth hit destroys the ship, regardless of battery or laser charge. |
| Seven general hits of 20 against 40 shield and 100 hull with recovery disabled | Two hits remove the shield. Five more destroy the ship. |

Keep shield recovery powered and continuous when possible. Do not regenerate hull or component integrity. A live shield can make a prolonged duel take more hits. Never use free energy or stored laser charge as an additional damage layer.

Support two ways to aim at a ship.

- **General** is the default for all existing shots. Apply full penetrating damage to the hull and incidental damage to a component. Keep the result deterministic and reproducible.
- **Focused** lets me choose Engines, Weapons, Shield generator or Reactor. Trade some penetrating hull damage for greater damage to the chosen component. A focused shot cannot bypass a shield. Make it possible to disable an intact system before destroying an intact hull.

Choose simple provisional damage ratios, rounding and degradation rules for the first playtest. Document the choices and give worked examples for the same penetrating hit in both modes. Keep tuning independent of command parsing. Avoid random critical hits. Do not require a separate order to return to General on the next shot.

Offer focus as an optional part of Fire and Follow and Fire against an identified ship or contact. Keep ordinary Enter on a complete shot immediate. Support group and direct entry. Show the selected component in the preview, queue and firing report. Bind it to the intended ship. If another object intercepts the beam, resolve a general hit on that object. Never reveal private component condition through target suggestions.

## 5. Make damage matter

Reduce performance as integrity falls. Keep the effect predictable, visible and limited to the affected system. At zero integrity the component is disabled.

| Component | What I should observe |
| --- | --- |
| Engines | Travel slows. Disabled engines prevent further powered steps. I can still aim and fire. |
| Weapons | The laser takes longer to refill. Disabled weapons cannot charge or fire. Navigation continues. |
| Shield generator | Recovery slows or stops. Existing shield points still absorb damage. |
| Reactor | Production slows or stops. Remaining energy is still available to the other systems. |

Keep progress already earned when rates change. Define how a committed step finishes and what happens to a prepared shot, held charge, persistent orders and group duties when a component fails. Let me inspect and cancel blocked work. Never silently choose another target, component or route. An immobilized ship remains a valid participant.

Resolve equal timestamps together. Complete due movement and energy work consistently, commit eligible shots against the same positions, then apply impacts together. Share a limited shield fairly across simultaneous general and focused hits using deterministic integer rounding. Reordering ships must not change who penetrates. Apply component effects after the volley. A ship destroyed in the volley can still fire its committed shot. Clean up each destroyed ship once.

## 6. Battlefield, commands and crew

Keep the battlefield readable. Show hull and shield as distinct survival indicators. Let me inspect free energy, production, laser charge and refill target, component integrity and the actual effect of damage in ship Status. Emphasize shortages and impaired systems. Keep healthy ships compact. Use labels as well as color.

Show shield absorption, hull loss and important component damage separately at impact. Report meaningful changes in natural English using exact local IDs, map colors and highlighted values and actions. Avoid per-point chat. Keep private details with the owning crew.

> **S1 — Captain**
>
> Our shield absorbed **7 damage**. We lost **13 hull points**.
>
> Our **engines** are damaged. We’re still following **C3**, but we’ll be slower.

Keep parsing, previews, keycaps, Tab completion, help and direct channels consistent. Accept explicit shortcuts, unambiguous prefixes and full labels on Enter in compact and spaced forms. Test collisions with existing target, power and direction tokens. Update docs/commands.md, contextual help, README and the relevant mechanics documentation. Preserve historical prompts.

## 7. Persistence and replay

Version sandbox saves. Preserve authored setups separately from live hull, shield, component condition, energy, recharge settings, fractional progress, allocation state, focused targets and deadlines. Restore queues, ownership, private histories and outstanding decisions exactly once. Restart restores the authored starting state.

Handle older saves explicitly. Preserve crews, layout, stable identities and compatible orders. Explain how legacy energy and oversized stores are converted. Never silently execute an oversized old shot at a different power or reinterpret an old approval. If a run cannot be migrated safely, preserve the original and offer a clear recovery path. Use isolated browser storage and protect my saves.

## 8. Functional checks and manual handoff

Add deterministic simulation, configuration, parser, persistence and browser coverage. Use controlled scenarios in the active sandbox for the following checks.

| Check | Expected observation |
| --- | --- |
| First shot | Fire 20 without a Charge command. With adequate energy, refill in four ticks. Stay aligned and verify no second shot. |
| Accounting | Reproduce the energy table. Test full stores, overflow, interrupted work, partial discharge, blocked steps and simultaneous consumers at zero energy. |
| Damage | Reproduce the shield and hull examples. Compare general and focused hits. Disable each system independently and inspect the consequences. |
| Concurrent work | Follow and fire while charging and restoring shields. Run out of energy, recover and continue. Lose engines while aiming and weapons while travelling. |
| Shared impacts | Reverse emitter order for a mixed volley against a partial shield. Test mutual destruction, a friendly blocker and an asteroid intercepting a focused shot. |
| Commands | Exercise ship, group and direct channels, compact and expanded forms, intermediate prefixes, ambiguous input, queue edits and invalid batches. |
| Persistence | Save during refill, impaired travel and focused preparation. Compare events and final state across reload, frame sizes, pause, speed and crew switches. Check migration and restart. |

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run browser` on the build. Inspect the running game and complete a keyboard-only two-player encounter. Fix functional regressions.

**Stop after a manually playable Phase A.** Start `npm run dev`, verify the printed IPv4 URL in Chromium and leave the server running. Return the URL, restart command, checks, provisional rules, limitations and a short reproducible playtest using reachable IDs. Include an ordinary attack, a focused disable, a power shortage and a hull kill. Wait for my feedback.

# Phase B — Deferred until explicit approval

After my playtest, revisit energy priorities, shield recovery, sustained fire, component degradation and the trade-off between disabling and destroying a ship. Consider optional Attack, Defense, Escape and Balanced power settings only if the automatic behavior needs them. Use scripted duels and fleet scenarios before tuning values. Keep the five-hit unshielded baseline.

Leave component repairs, armor, directional shields, heat, crew casualties, additional weapons and ship customization for later milestones. **The AI rewrite and subsequent AI fleet balancing are separate work after the ship mechanics settle.** Do not start Phase B or the AI rewrite without my approval.
