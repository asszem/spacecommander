# Space Commander command reference

Type a command in the Command Input and press **Enter**. Commands and shortcuts start with a capital letter. Input is case-insensitive. **Tab** cycles through suggestions, **Shift+Tab** cycles backward, and **Space** accepts the highlighted suggestion. Press **Enter** directly after a shortcut or an unambiguous command prefix. Required arguments still apply. Explicit shortcuts take priority.

The tables pair short inputs with their expanded meaning. Substitute live ship IDs (`S1`), contacts (`C1`), group IDs (`G1`), hex IDs (`H3`), asteroid IDs (`O1`) and active alert IDs (`A1`). Spaces and hyphens can separate command tokens. Keep names and multi-digit numbers intact.

## Players and contacts

With multiple players, use the Crew channel selector or type `Player` followed by a name. The root shortcut is **P**. Both `pAnna` and `P Anna` switch to Anna. Tab and Shift+Tab cycle matching names. Matching ignores case, accepts a unique prefix and gives the full name priority. An ambiguous or missing name leaves you in the same crew.

| Standalone command | Effect |
| --- | --- |
| `Player Anna` | Switch to Anna. The clock keeps its current state. |
| `Player Anna Maria rename` | Rename the active player to Anna Maria. This never switches players. |

Names can include spaces and accents. Choose a unique name and color. Omit commas, exclamation marks and the final word `rename` in names. Send Player commands separately from orders and Execute. With one player, use **Players** to edit the name or add someone.

Each crew has its own S, G and A numbers, named ships and groups, history and alert replies. `XO`, `G list` and `G1 add all` only see your fleet. Switching clears the draft and route overlays. Other crews keep flying. The selector shows unread alert counts. Reading a channel leaves unanswered alerts open.

Type **Contact** or **C** to list other players by name. A unique prefix such as `cand` immediately shows András’s contact IDs. Enter expands it to `Contact András`. If several names match, choose one with Tab and Space. For example, `Contact András` might suggest `C1` and `C3`. This lookup issues no orders.

Foreign ships appear as stable contacts in their owner's color. A ship you see as C1 could be its owner's S1. Move, Follow, Fire and Follow and Fire accept contacts. `S1 m C1` records the contact’s current hex. `G1 f C1` tracks it as it moves. Use `S1FC12` for compact entry. You cannot command a contact, inspect its private status or add it to a group. A lost contact’s number stays reserved until New sandbox.

## Command Panel terminology

The **Command Panel** is the area below the Crew channel where you enter and review orders.

| UI element | What it shows |
| --- | --- |
| **Command Preview** | Green text showing the expanded command recognized so far. |
| **Suggestions** | Available commands, parameters and completion hints. |
| **Command Details** | Information below the preview, including order effects, warnings and active alerts. |
| **Command Input** | The editable field where you type orders. |
| **Alert Badge** | A yellow label in Command Details showing an active alert ID. A group alert badge identifies the group. |

## Command hierarchy

Read each path from left to right. `<value>` is required and `(step)` is optional. In the game, white letters on black keys show exactly what to type. For example, <kbd>S</kbd> requests status, while <kbd>Sto</kbd> stops a ship. Ship and group suggestions box the numeric part of each ID, including all digits of a multi-digit ID. Type them in full or select them with Tab.

Suggestions show the next level in the order below. You can still enter compact orders, omit Move before a direction, or use accepted alternative word orders. For example, `Help S1` and `S1H` open the same ship guide.

### Root and selection

| Path | Effect | Shortcut |
| --- | --- | --- |
| <kbd>S</kbd>hip `<number> (action)` | Select a live ship. Its default action is Status. | `S1` |
| <kbd>G</kbd>roup `<number> (action)` | Select a group. A new number requires Add. | `G1`, `G1AS1` |
| <kbd>G</kbd>roup → <kbd>L</kbd>ist | List groups and members. | `GL` |
| <kbd>XO</kbd> `(action)` | Ask the First Officer for fleet status. | `XO` |
| <kbd>H</kbd> `(command)` | Toggle hex numbers, or show them temporarily while entering a command. | `H`, `HS1` |
| <kbd>A</kbd>lert `<number> (reply)` | Inspect an active alert or answer it. Appears when alerts are active. | `A1`, `A1F` |
| <kbd>E</kbd>xecute | Resume the simulation. Appears while paused. | `E` |

### Ship and group actions

Start with a ship or group ID. Suggestions omit unavailable actions.

| Action and next level | Effect | Shortcut |
| --- | --- | --- |
| <kbd>S</kbd>tatus | Inspect position, energy and orders. | `S1S`, `G1S` |
| <kbd>H</kbd>elp | Show commands for the selected ship or group. | `S1H`, `G1H` |
| <kbd>M</kbd>ove → `<direction> (distance)` | Travel one or more hexes. Choose E, NE, NW, W, SW, SE, N or S. | `S1MNE3` |
| <kbd>M</kbd>ove → `<target>` | Travel to a hex, ship, contact or asteroid location. | `G1M3`, `S1MS2`, `S1MO1` |
| <kbd>P</kbd>atrol → `<hex> (next hex …)` | Repeat a route. One waypoint uses the start as the return point. | `S1P3H4` |
| <kbd>F</kbd>ollow → `<ship, contact or asteroid>` | Stay beside the target. | `S1FS2`, `G1FO1` |
| <kbd>N</kbd>ame → `<text>` | Name one ship using 1–20 characters. | `S1 Name Red Falcon`, `S1NFalcon` |
| <kbd>Q</kbd>ueue → `(position or next)` | Inspect the individual or group queue. | `S1Q`, `G1Q` |
| <kbd>Sto</kbd>p | Stop a ship or pause the group queue, including its current order. | `G1Sto` |
| <kbd>R</kbd>esume | Continue a held ship or group queue. | `S1R`, `G1R` |

### Lasers and the weapon queue

Type `S1F` to see **F**ollow, **Fi**re and **FF** Follow and Fire. The same shortcuts work with a group. Enter the action before the target. `S1FC3P30` is invalid because Follow takes no power. Use `S1FiC3P30` to shoot or `S1FFC3P30` to pursue and shoot. Each Fire order releases **one shot**.

| Input | Effect |
| --- | --- |
| `S1FiC3PM` | Fire at C3 using Maximum Firepower. Leave a reserve of 10 at the start of charging. |
| `S1 Fire C3 P 50%` | Spend half the free energy when charging begins, rounded down. Use 1–100%. |
| `S1FiC3P30` | Spend exactly 30 energy. Zero, fractional and unaffordable shots are rejected. |
| `S1FFC3P30` | Issue Follow and Fire together. The queues start independently. Continue following after the shot. |
| `G1FiO2P50` | Each member independently fires at O2. Members without alignment wait silently. |
| `S1FiS2P10` | Fire at a friendly ship. Friendly fire causes damage. |
| `S1FiNEP30`, `S1FiH42P30` | Aim northeast or along the ray through H42. Only E, NE, NW, W, SW and SE are straight rays. |
| `S1QW`, `G1QW` | Inspect Queue Weapon. QW1 is the first order. Tab cycles through choices. |
| `S1QW2`, `S1QW2E`, `S1QW2D` | Execute the second shot early or delete it with D. Removing the active shot refunds its charge and advances the queue. |
| `S1QWN` | Advance or resume a held weapon queue. |
| `S1Di`, `G1Di` | Discharge immediately, even while paused. Return stored energy, cancel the current shot and hold remaining shots. **G1D** still disbands the group. |

Fire tracks a ship, contact or asteroid. A hex or direction stays fixed. FF only accepts Follow targets. The ship turns while moving and charging. It must face the target along a straight ray to fire. Leaving the ray during final preparation preserves charge and resets the firing delay. The first object on the ray takes the entire hit, even if it is friendly. An empty ray wastes the shot.

On an angle alert, **A1F** starts pursuit where possible, **A1W** keeps the current course and **A1C** cancels the shot. Charging continues while you decide. If an explicit shot would consume all energy, **A1Y** authorizes the displayed sacrifice and **A1C** declines. Use the actual alert ID. Maximum Firepower never authorizes a sacrifice.

Q, Stop and Resume control navigation. QW controls shots. Group shots take priority over personal shots, returning charge before suspending a personal request. Each member serves overlapping groups in order. A leading or trailing `!` replaces the addressed queue, or both for FF. Bare `S1!` and `G1!` clear both kinds of orders in their respective scope.

### Queue actions after S1Q

| Next level | Effect | Shortcut |
| --- | --- | --- |
| `<position>` → ( <kbd>E</kbd>xecute ) | Start the selected order. Execute is implicit when available. | `S1Q3`, `S1Q3E` |
| `<position>` → <kbd>D</kbd>elete | Remove the selected order. | `S1Q3D` |
| <kbd>N</kbd>ext | Start the next order or resume a held queue. | `S1QN` |

### Group priority and individual assignments

Each group has its own navigation queue. Group navigation orders suspend individual navigation queues until all group orders finish. A ship that finishes early waits for the remaining participants. A blocked ship can hold up the group until the commander’s alert is resolved. Patrol and follow orders continue until interrupted.

| Order for a grouped ship | Optional choice | Effect |
| --- | --- | --- |
| `S1MH50` or `S1MH50A` | **After group orders** | Append to S1’s individual queue. This is the default. |
| `S1MH50N` | **Now, then rejoin** | Execute just this assignment. The group proceeds without waiting. S1 then joins the current group order or resumes its personal queue if the group has finished. |
| `S1MH50L` | **Leave group** | Leave permanently, execute this assignment, then resume earlier personal orders. |
| `S1L` | **Leave group** | Leave without a new assignment. |

Tab offers the three choices after an individual movement, patrol or follow order. A committed step finishes before a change of orders. Use `S1Q` to inspect personal orders and `S1Q2D` to delete a suspended order.

Use `G1Q` for the group queue, `G1Q2D` to delete Q2, `G1Q3E` to switch to Q3, and `G1QN` to skip to the next order. Deleting Q1 releases the next group order. `G1Sto` holds the group queue, `G1R` resumes it, and `G1!` clears it.

### Group management after G1

A ship can belong to multiple groups within its fleet. A new group operation waits for shared ships already on group duty. Joint moves address each ship once. Use `G1 remove S1` to leave just G1 or `S1L` to leave all groups. A new member joins the current group operation. Removing a member or disbanding a group releases the affected ships to their individual queues. When loading a version 2 save, existing ship orders remain individual orders and each ship keeps its first listed membership.

| Next level | Effect | Shortcut |
| --- | --- | --- |
| <kbd>A</kbd>dd → `<ship> (more ships) (name …)` | Create or extend a group and optionally name it. | `G1AS1S2NWing` |
| <kbd>A</kbd>dd → <kbd>A</kbd>ll `(name …)` | Include all live ships in your fleet. | `G1AA` |
| <kbd>N</kbd>ame → `<text>` | Set a name of 1–20 characters. | `G1NWing` |
| <kbd>C</kbd>ombine → `<other groups>` | Combine all selected groups into the first. | `G1G2C`, `G1CG2`, `G1 Combine G2` |
| <kbd>R</kbd>emove → `<ship> (more ships)` | Release one or more members. | `G1RS1`, `G1RS1S2` |
| <kbd>D</kbd>isband | Discard group orders and preserve individual queues. | `G1D` |
| <kbd>Rc</kbd> Recalculate route | Plan routes again while keeping destinations and queues. | `G1Rc` |

### First Officer and alert replies

| Path | Effect | Shortcut |
| --- | --- | --- |
| XO → <kbd>H</kbd>elp → `(topic)` | Open the guide. Tab shows sections and actions with their shortest unique prefixes. | `XOH`, `XOHG`, `XOHQ` |
| XO → <kbd>S</kbd>tatus | Report on your fleet. | `XOS` |
| A1 → <kbd>W</kbd>ait `(interval)` / <kbd>F</kbd>ind way / <kbd>C</kbd>ancel | Wait for clearance, detour or cancel a blocked order. | `A1W5s`, `A1F`, `A1C` |
| A1 → <kbd>R</kbd>echarge / <kbd>S</kbd>tay / <kbd>C</kbd>ancel | Recharge and resume, hold position or cancel. | `A1R`, `A1S`, `A1C` |
| A1 → <kbd>F</kbd>ollow / <kbd>M</kbd>ove / <kbd>S</kbd>top | Track a moved target, visit its new location or stop. | `A1F`, `A1M`, `A1S` |

## Ship commands

Ship status and map labels use current queue positions, starting with Q1 for the active or held order. Positions change as orders finish or are removed. A step already underway finishes before a replacement starts. During that step Q1 is locked once a replacement is pending. Spaced forms such as `S2 Queue 3 Execute`, `S2 Queue 3 Delete` and `S2 Queue Next` also work.

| Shortest form | Expanded meaning |
| --- | --- |
| `S1` | Ship1 Status (also `S1S`) |
| `S1H` | Ship1 Help |
| `S1E` | Ship1 Move east 1 hex |
| `S1E3` | Ship1 Move east 3 hexes |
| `S1NE3` | Ship1 Move northeast 3 hexes |
| `S1N3` | Ship1 Move north 3 hexes |
| `S1M3` | Ship1 Move to H3 (also `S1H3`) |
| `S1MS2` | Ship1 Move to Ship2 |
| `S1O1` | Ship1 Move to Asteroid1 |
| `S1P3` | Ship1 Patrol between the starting hex and H3 |
| `S1P3H4` | Ship1 Patrol H3 ↔ H4 |
| `S1FS2` | Ship1 Follow Ship2 |
| `S1FO1` | Ship1 Follow Asteroid1 |
| `S2QN` | Start the next order, or resume Q1 if held |
| `S2Q` | List queue IDs including Q1. Tab cycles through orders. Each selection previews its route and targets and shows available actions. Space accepts the ID so Tab can cycle actions |
| `S2Q3` or `S2Q3E` | Replace the current order with Q3 and preserve other waiting orders in sequence |
| `S2Q3D` | Delete Q3. Deleting Q1 starts the next order if available, even when the queue is held |
| `S1Sto` | Ship1 Stop and hold the remaining queue |
| `S1R` | Ship1 Resume a held queue |
| `S1!` | Cancel all active and queued orders for S1 |
| `S1E3!` | Ship1 Clear the queue and move east 3 hexes |

Patrol arrows show the direction of travel along the plotted route. They reverse when the ship starts the return leg.

Directions are `E`, `NE`, `N`, `NW`, `W`, `SW`, `S` and `SE`. A number after a direction is a distance. A number immediately after Move is a hex ID. Use `S1 M S 3` or `S1MSouth3` for three hexes south.

## Group commands

| Short form | Expanded meaning |
| --- | --- |
| `G1` | Group1 Status for every member (also `G1S`) |
| `G1H` | Group1 Help |
| `GL` | Group List |
| `G1AS1` | Group1 Add Ship1 |
| `G1AS1S2` | Group1 Add Ship1 Ship2 |
| `G1AA` | Group1 Add all live ships |
| `G1NAndrás` | Group1 Name András |
| `G1AS1NAndrás` | Group1 Add Ship1 and name the group András |
| `S1S2S3G23A` | Select three ungrouped ships, choose Group with Tab, then enter 23 and Add. |
| `S1S2G1A` | Add selected ships S1 and S2 to Group1 |
| `S1S2G1ANAndrás` | Add S1 and S2 to Group1 and name it András |
| `G1D` | Group1 Disband and leave ship orders intact |
| `G1E3` | Group1 Move east 3 hexes |
| `G1MN3` | Group1 Move north 3 hexes |
| `G1M3` | Group1 Move to H3 |
| `G1P3` | Group1 Patrol H3 |
| `G1FS3` | Group1 Follow Ship3 |
| `G1Sto` | Group1 Stop |
| `G1Rc` | Group1 Recalculate route (`G1 Recalculate route` or `G1 Recalc`). Try open lanes first for patrols, keeping waypoints and queued orders. Ships finish any step already in flight. Held ships and ships awaiting recharge stay put. |
| `G1R` | Resume when the group queue is held. Otherwise recalculate routes. Use `G1Rc` to always request recalculation. |
| `G1!` | Clear only G1’s queue and resume individual orders without disbanding G1 |
| `G1!MN3` | Group1 Clear every member’s queue and move north 3 hexes |

Use `S` and a unique fragment of at least four characters to address a named ship. For example, after `S1 Name Red Falcon`, use `SFalcon` for status, `SFalconMNE3` to move, `S2 Follow SFalcon` to follow it or `G1 Add SFalcon` to add it to a group. Three characters offer Tab suggestions. Choose an ID for ambiguous matches. Names are case-insensitive for lookup. Renaming preserves the ID and orders.

`S1 N` and `S1 N 3` still move north. Use the full `Name` command for names that could be read as directions or alert replies.

Adding ships creates the group if needed. Names can contain 1–20 characters. Use `G` followed by at least four letters of a unique name fragment, such as `GWing` for Red Wing. Three letters can suggest an ID with Tab. Choose an ID if several groups match.

`S1!` cancels S1’s active and personal orders. It does not erase the group queue. An urgent individual movement clears that ship’s personal queue and runs immediately before rejoining.

**Urgent orders** accept `G1!MN3`, `!G1MN3` or `G1MN3!`. Each member clears pending individual and group orders. A movement step already underway finishes safely. Ships outside the group keep their orders.

On a shared destination, the first ship takes the center and others take free neighboring hexes. Ships can follow into vacated hexes. Head-on patrols detour or wait for clearance. See [group traffic and alert timing](game-mechanics-plan.md#group-traffic).

## Multiple selections and bridge commands

| Short form | Expanded meaning |
| --- | --- |
| `S1S2E3` | Ship1 and Ship2 Move east 3 hexes |
| `S1S2P3` | Ship1 and Ship2 Patrol H3 |
| `G1G2C` or `G1CG2` | Keep G1 and its name, add G2 members once, remove G2 and preserve orders |
| `G1G2C!` or `G1CG2!` | Also cancel all individual and group orders for the combined ships after any step underway. Other ships keep their orders. |
| `G1G2MN3` | Group1 and Group2 Move north 3 hexes without combining |
| `XO` | First Officer Status for your fleet (also `XOS`) |
| `XOH` | First Officer Help |
| `XOHG` | First Officer Help Group |
| `E` | Execute or resume the simulation |
| `H` | Toggle persistent hex numbers |
| `HS1` | Show hex numbers temporarily while inspecting Ship1 Status |

Select any number of groups. With two or more distinct groups, Tab offers both `Move` and `Combine`. For example, `G1G2G3C` and `G1CG2G3` combine G2 and G3 into G1. After Combine, Tab offers **Retain orders** (`R`, the default) and **Clear orders** (`C`). Use `G1G2CR` to keep orders or `G1G2CC` to clear them. The `!` shortcut also clears orders. `M` always means Move and shows directions and destinations. Tab keeps all selected group IDs.

A joint move enters each selected group’s queue. Each group advances independently. Combining with Retain orders appends the other group queues in selection order, starting their current orders from the beginning when reached. Separate orders with commas, as in `S1 E 2, S2 W`. Use `S1 E 2, NE 1` for successive legs of one route.

## Alert replies

Group commanders send peach-colored alerts for group orders. Each alert lists the affected ships. Ships that need the same decision share one alert, even if they stop at different times. Different choices, such as a blocked route and low energy, get separate alerts. A group member executing a personal order still sends its own yellow alert.

Use `A1`, `G1A1` or `G Blue Wing A1` to inspect a group alert. Append the reply as usual, for example `G1A1W`. The group must own the alert. A bare `G1A` still means Add. Wait, Find way, Recharge, Move and Follow apply to the listed ships. Stay at position holds the group until `G1 resume` (use the actual group ID). Cancel order and Stop end the current group order for everyone and release the next order. The group commander also sends wait updates and clearance messages.

The alert determines the meaning of each shortcut. Select a ship or group to see active alert IDs in Command Details. Type `A1` to inspect the alert or `S5A1` to verify that a personal alert belongs to S5. Both forms accept the same replies. For example, `S5A1F` finds a way around an obstacle when A1 is S5’s blockage alert. Expired and mismatched alerts cannot be answered.

| Alert | Shortest form | Expanded meaning |
| --- | --- | --- |
| Route blocked | `A1W` | Wait for clearance indefinitely |
| Route blocked | `A1W5s` | Wait and report every 5 seconds |
| Route blocked | `A1W2m` | Wait and report every 2 minutes |
| Route blocked | `A1F` | Find way around the obstacle |
| Route blocked | `A1C` | Cancel order |
| Low energy | `A1R` | Recharge and resume |
| Low energy | `A1A` | Always recharge |
| Low energy | `A1S` | Stay at position |
| Low energy | `A1C` | Cancel order |
| Target moved | `A1F` | Follow the target |
| Target moved | `A1M` | Move to the target’s new position |
| Target moved or lost | `A1S` | Stop |

**Always recharge** (`A1A` or `A1 Always recharge`) recharges now and remembers the choice for future low-energy stops on patrol and follow orders. The affected ships stop at 1 energy, recharge to the recovery reserve (12 by default), then resume. A group choice applies to group orders, including future members. A personal choice applies only to that ship’s individual orders. The choice survives reload until restart. **Recharge and resume** applies once.

**Wait** keeps the original order and resumes automatically as soon as the route clears. An optional positive whole number with `s`, `sec`, `m` or `min` sets the reporting interval. For example, `A1W5sec` and `A1 Wait 5 sec` are equivalent. Reports repeat only while blocked, require no reply and pause with the simulation. Without an interval, the ship waits silently until clearance.

**Find way** also accepts `A1N` or `A1 Navigate`. **Stay at position** holds the queue for a later Resume. The older `A1Rem` and `A1 Remain at position` still work. **Cancel order** releases the next queued order.

## Ambiguities and limits

| Input | Interpretation | Alternative |
| --- | --- | --- |
| `S1S` | Status | Use `S1MS` for south |
| `S1St` | Ambiguous between Status and Stop | Use `S1S` or `S1Sto` |
| `S1MS3` | Move to Ship3 | Use `S1MSouth3` for south 3 |
| `G1N3` | Name Group1 “3” | Use `G1MN3` for north 3 |
| `S1MO3` | Move to Asteroid3 | Use `S1M3` for H3 |
| `G1G2P3` | Combined group patrol is unsupported | Select the ships together, for example `S1S2P3` |

## Shortcut compatibility checks

These previously inconsistent forms now work with Enter alone. Keep them covered when changing parsing or autocomplete.

| Input | Expected expansion |
| --- | --- |
| `A1F`, `S5A1F`, `A1Fi` on a blockage | Find way |
| `A1F` on a moved target | Follow |
| `A1Re`, `A1Sta` on low energy | Recharge and resume, Stay at position |
| `A1Ca` when cancellation is offered | Cancel order |
| `S1Sta`, `S1He` | Ship1 Status, Ship1 Help |
| `S1MovNE3`, `S1FoS2` | Ship1 Move northeast 3 hexes, Ship1 Follow Ship2 |
| `G1Di`, `GLi` | Group1 Disband, Group List |
