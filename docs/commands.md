# Space Commander command reference

Type a command in the Command Input and press **Enter**. Commands are case-insensitive. **Tab** cycles through suggestions, **Shift+Tab** cycles backward, and **Space** accepts the highlighted suggestion. Press **Enter** directly after a shortcut or an unambiguous command prefix. Required arguments still apply. Explicit shortcuts take priority.

The tables pair short inputs with their expanded meaning. Substitute live ship IDs (`S1`), group IDs (`G1`), hex IDs (`H3`), asteroid IDs (`O1`) and active alert IDs (`A1`). Spaces and hyphens can separate command tokens. Keep names and multi-digit numbers intact.

## Command Panel terminology

The **Command Panel** is the area below the Crew channel where you enter and review orders.

| UI element | What it shows |
| --- | --- |
| **Command Preview** | Green text showing the expanded command recognized so far. |
| **Suggestions** | Available commands, parameters and completion hints. |
| **Command Details** | Information below the preview, including order effects, warnings and active alerts. |
| **Command Input** | The editable field where you type orders. |
| **Alert Badge** | A yellow label in Command Details showing an active alert ID. For a group, each badge also identifies the reporting ship. |

## Command hierarchy

Read each path from left to right. `<value>` is required and `(step)` is optional. In the game, white letters on black keys show exactly what to type. For example, <kbd>s</kbd> requests status, while <kbd>sto</kbd> stops a ship. IDs and numbers are values. Type them in full or select them with Tab.

Suggestions show the next level in the order below. You can still enter compact orders, omit Move before a direction, or use accepted alternative word orders. For example, `help S1` and `S1h` open the same ship guide.

### Root and selection

| Path | Effect | Shortcut |
| --- | --- | --- |
| <kbd>S</kbd>hip `<number> (action)` | Select a live ship. Its default action is Status. | `S1` |
| <kbd>G</kbd>roup `<number> (action)` | Select a group. A new number requires Add. | `G1`, `G1as1` |
| <kbd>G</kbd>roup → <kbd>l</kbd>ist | List groups and members. | `GL` |
| <kbd>XO</kbd> `(action)` | Ask the First Officer for fleet status. | `XO` |
| <kbd>H</kbd> `(command)` | Toggle hex numbers, or show them temporarily while entering a command. | `H`, `HS1` |
| <kbd>A</kbd>lert `<number> (reply)` | Inspect an active alert or answer it. Appears when alerts are active. | `A1`, `A1f` |
| <kbd>E</kbd>xecute | Resume the simulation. Appears while paused. | `E` |

### Ship and group actions

Start with a ship or group ID. Suggestions omit unavailable actions.

| Action and next level | Effect | Shortcut |
| --- | --- | --- |
| <kbd>s</kbd>tatus | Inspect position, energy and orders. | `S1s`, `G1s` |
| <kbd>h</kbd>elp | Show commands for the selected ship or group. | `S1h`, `G1h` |
| <kbd>m</kbd>ove → `<direction> (distance)` | Travel one or more hexes. Choose E, NE, NW, W, SW, SE, N or S. | `S1mne3` |
| <kbd>m</kbd>ove → `<target>` | Travel to a hex, ship or asteroid location. | `G1m3`, `S1ms2`, `S1mo1` |
| <kbd>p</kbd>atrol → `<hex> (next hex …)` | Repeat a route. One waypoint uses the start as the return point. | `S1p3h4` |
| <kbd>f</kbd>ollow → `<ship or asteroid>` | Stay beside the target. | `S1fs2`, `G1fo1` |
| <kbd>n</kbd>ame → `<text>` | Name one ship using 1–20 characters. | `S1 name Red Falcon`, `S1nFalcon` |
| <kbd>q</kbd>ueue → `(position or next)` | Inspect the individual or group queue. | `S1q`, `G1q` |
| <kbd>sto</kbd>p | Stop a ship or pause the group queue, including its current order. | `G1sto` |
| <kbd>r</kbd>esume | Continue a held ship or group queue. | `S1r`, `G1r` |

### Queue actions after S1q

| Next level | Effect | Shortcut |
| --- | --- | --- |
| `<position>` → ( <kbd>e</kbd>xecute ) | Start the selected order. Execute is implicit when available. | `S1q3`, `S1q3e` |
| `<position>` → <kbd>d</kbd>elete | Remove the selected order. | `S1q3d` |
| <kbd>n</kbd>ext | Start the next order or resume a held queue. | `S1qn` |

### Group priority and individual assignments

Each group has its own queue. Group orders suspend individual queues until all group orders finish. A ship that finishes early waits for the remaining participants. A blocked ship can hold up the group until its alert is resolved. Patrol and follow orders continue until interrupted.

| Order for a grouped ship | Optional choice | Effect |
| --- | --- | --- |
| `S1mH50` or `S1mH50a` | **After group orders** | Append to S1’s individual queue. This is the default. |
| `S1mH50n` | **Now, then rejoin** | Execute just this assignment. The group proceeds without waiting. S1 then joins the current group order or resumes its personal queue if the group has finished. |
| `S1mH50l` | **Leave group** | Leave permanently, execute this assignment, then resume earlier personal orders. |
| `S1L` | **Leave group** | Leave without a new assignment. |

Tab offers the three choices after an individual movement, patrol or follow order. A committed step finishes before a change of orders. Use `S1q` to inspect personal orders and `S1q2d` to delete a suspended order.

Use `G1q` for the group queue, `G1q2d` to delete Q2, `G1q3e` to switch to Q3, and `G1qn` to skip to the next order. Deleting Q1 releases the next group order. `G1sto` holds the group queue, `G1r` resumes it, and `G1!` clears it.

### Group management after G1

A ship belongs to at most one group. To transfer S1 to G2, use `S1L, G2aS1`. A new member joins the current group operation. Removing a member or disbanding a group releases the affected ships to their individual queues. When loading a version 2 save, existing ship orders remain individual orders and each ship keeps its first listed membership.

| Next level | Effect | Shortcut |
| --- | --- | --- |
| <kbd>a</kbd>dd → `<ship> (more ships) (name …)` | Create or extend a group and optionally name it. | `G1as1s2nWing` |
| <kbd>a</kbd>dd → <kbd>a</kbd>ll `(name …)` | Include all live ships. | `G1aa` |
| <kbd>n</kbd>ame → `<text>` | Set a name of 1–20 characters. | `G1nWing` |
| <kbd>c</kbd>ombine → `<other groups>` | Combine all selected groups into the first. | `G1G2c`, `G1cG2`, `G1 combine G2` |
| <kbd>r</kbd>emove → `<ship> (more ships)` | Release one or more members. | `G1rS1`, `G1rS1S2` |
| <kbd>d</kbd>isband | Discard group orders and preserve individual queues. | `G1d` |
| <kbd>rc</kbd> Recalculate route | Plan routes again while keeping destinations and queues. | `G1rc` |

### First Officer and alert replies

| Path | Effect | Shortcut |
| --- | --- | --- |
| XO → <kbd>h</kbd>elp → `(topic)` | Open the guide. Tab shows sections and actions with their shortest unique prefixes. | `XOh`, `XOhg`, `XOhq` |
| XO → <kbd>s</kbd>tatus | Report on all ships. | `XOs` |
| A1 → <kbd>w</kbd>ait `(interval)` / <kbd>f</kbd>ind way / <kbd>c</kbd>ancel | Wait for clearance, detour or cancel a blocked order. | `A1w5s`, `A1f`, `A1c` |
| A1 → <kbd>r</kbd>echarge / <kbd>s</kbd>tay / <kbd>c</kbd>ancel | Recharge and resume, hold position or cancel. | `A1r`, `A1s`, `A1c` |
| A1 → <kbd>f</kbd>ollow / <kbd>m</kbd>ove / <kbd>s</kbd>top | Track a moved target, visit its new location or stop. | `A1f`, `A1m`, `A1s` |

## Ship commands

Ship status and map labels use current queue positions, starting with Q1 for the active or held order. Positions change as orders finish or are removed. A step already underway finishes before a replacement starts. During that step Q1 is locked once a replacement is pending. Spaced forms such as `S2 queue 3 execute`, `S2 queue 3 delete` and `S2 queue next` also work.

| Shortest form | Expanded meaning |
| --- | --- |
| `S1` | Ship1 Status (also `S1s`) |
| `S1h` | Ship1 Help |
| `S1e` | Ship1 Move east 1 hex |
| `S1e3` | Ship1 Move east 3 hexes |
| `S1ne3` | Ship1 Move northeast 3 hexes |
| `S1n3` | Ship1 Move north 3 hexes |
| `S1m3` | Ship1 Move to H3 (also `S1h3`) |
| `S1ms2` | Ship1 Move to Ship2 |
| `S1o1` | Ship1 Move to Asteroid1 |
| `S1p3` | Ship1 Patrol between the starting hex and H3 |
| `S1p3h4` | Ship1 Patrol H3 ↔ H4 |
| `S1fs2` | Ship1 Follow Ship2 |
| `S1fo1` | Ship1 Follow Asteroid1 |
| `S2qn` | Start the next order, or resume Q1 if held |
| `S2q` | List queue IDs including Q1. Tab cycles through orders. Each selection previews its route and targets and shows available actions. Space accepts the ID so Tab can cycle actions |
| `S2q3` or `S2q3e` | Replace the current order with Q3 and preserve other waiting orders in sequence |
| `S2q3d` | Delete Q3. Deleting Q1 starts the next order if available, even when the queue is held |
| `S1sto` | Ship1 Stop and hold the remaining queue |
| `S1r` | Ship1 Resume a held queue |
| `S1!` | Cancel all active and queued orders for S1 |
| `S1e3!` | Ship1 Clear the queue and move east 3 hexes |

Directions are `E`, `NE`, `N`, `NW`, `W`, `SW`, `S` and `SE`. A number after a direction is a distance. A number immediately after Move is a hex ID. Use `S1 m s 3` or `S1msouth3` for three hexes south.

## Group commands

| Short form | Expanded meaning |
| --- | --- |
| `G1` | Group1 Status for every member (also `G1s`) |
| `G1h` | Group1 Help |
| `GL` | Group List |
| `G1as1` | Group1 Add Ship1 |
| `G1as1s2` | Group1 Add Ship1 Ship2 |
| `G1aa` | Group1 Add all live ships |
| `G1nAndrás` | Group1 Name András |
| `G1as1nAndrás` | Group1 Add Ship1 and name the group András |
| `S1S2S3G23a` | Select three ungrouped ships, choose Group with Tab, then enter 23 and Add. |
| `S1S2G1a` | Add selected ships S1 and S2 to Group1 |
| `S1S2G1anAndrás` | Add S1 and S2 to Group1 and name it András |
| `G1d` | Group1 Disband and leave ship orders intact |
| `G1e3` | Group1 Move east 3 hexes |
| `G1mn3` | Group1 Move north 3 hexes |
| `G1m3` | Group1 Move to H3 |
| `G1p3` | Group1 Patrol H3 |
| `G1fs3` | Group1 Follow Ship3 |
| `G1sto` | Group1 Stop |
| `G1rc` | Group1 Recalculate route (`G1 recalculate route` or `G1 recalc`). Try open lanes first for patrols, keeping waypoints and queued orders. Ships finish any step already in flight. Held ships and ships awaiting recharge stay put. |
| `G1r` | Resume when the group queue is held. Otherwise recalculate routes. Use `G1rc` to always request recalculation. |
| `G1!` | Clear only G1’s queue and resume individual orders without disbanding G1 |
| `G1!mn3` | Group1 Clear every member’s queue and move north 3 hexes |

Use `S` and a unique fragment of at least four characters to address a named ship. For example, after `S1 name Red Falcon`, use `Sfalcon` for status, `Sfalconmne3` to move, `S2 follow Sfalcon` to follow it or `G1 add Sfalcon` to add it to a group. Three characters offer Tab suggestions. Choose an ID for ambiguous matches. Names are case-insensitive for lookup. Renaming preserves the ID and orders.

`S1 N` and `S1 N 3` still move north. Use the full `name` command for names that could be read as directions or alert replies.

Adding ships creates the group if needed. Names can contain 1–20 characters. Use `G` followed by at least four letters of a unique name fragment, such as `Gwing` for Red Wing. Three letters can suggest an ID with Tab. Choose an ID if several groups match.

`S1!` cancels S1’s active and personal orders. It does not erase the group queue. An urgent individual movement clears that ship’s personal queue and runs immediately before rejoining.

**Urgent orders** accept `G1!mn3`, `!G1mn3` or `G1mn3!`. Each member clears pending individual and group orders. A movement step already underway finishes safely. Ships outside the group keep their orders.

On a shared destination, the first ship takes the center and others take free neighboring hexes. Group moves and patrols coordinate crossings and detours. See [group traffic and alert timing](game-mechanics-plan.md#group-traffic).

## Multiple selections and bridge commands

| Short form | Expanded meaning |
| --- | --- |
| `S1S2e3` | Ship1 and Ship2 Move east 3 hexes |
| `S1S2p3` | Ship1 and Ship2 Patrol H3 |
| `G1G2c` or `G1cG2` | Keep G1 and its name, add G2 members once, remove G2 and preserve orders |
| `G1G2c!` or `G1cG2!` | Also cancel all individual and group orders for the combined ships after any step underway. Other ships keep their orders. |
| `G1G2mn3` | Group1 and Group2 Move north 3 hexes without combining |
| `XO` | First Officer Status for all ships (also `XOs`) |
| `XOh` | First Officer Help |
| `XOhg` | First Officer Help Group |
| `E` | Execute or resume the simulation |
| `H` | Toggle persistent hex numbers |
| `HS1` | Show hex numbers temporarily while inspecting Ship1 Status |

Select any number of groups. With two or more distinct groups, Tab offers both `move` and `combine`. For example, `G1G2G3c` and `G1cG2G3` combine G2 and G3 into G1. After Combine, Tab offers **Retain orders** (`R`, the default) and **Clear orders** (`C`). Use `G1G2cr` to keep orders or `G1G2cc` to clear them. The `!` shortcut also clears orders. `M` always means Move and shows directions and destinations. Tab keeps all selected group IDs.

A joint move enters each selected group’s queue. Each group advances independently. Combining with Retain orders appends the other group queues in selection order, starting their current orders from the beginning when reached. Separate orders with commas, as in `S1 E 2, S2 W`. Use `S1 E 2, NE 1` for successive legs of one route.

## Alert replies

The alert determines the meaning of each shortcut. Select a ship or group to see active alert IDs in Command Details. Type `A1` to inspect the alert or `S5A1` to verify that it belongs to S5. Both forms accept the same replies. For example, `S5A1f` finds a way around an obstacle when A1 is S5’s blockage alert. Expired and mismatched alerts cannot be answered.

| Alert | Shortest form | Expanded meaning |
| --- | --- | --- |
| Route blocked | `A1w` | Wait for clearance indefinitely |
| Route blocked | `A1w5s` | Wait and report every 5 seconds |
| Route blocked | `A1w2m` | Wait and report every 2 minutes |
| Route blocked | `A1f` | Find way around the obstacle |
| Route blocked | `A1c` | Cancel order |
| Low energy | `A1r` | Recharge and resume |
| Low energy | `A1s` | Stay at position |
| Low energy | `A1c` | Cancel order |
| Target moved | `A1f` | Follow the target |
| Target moved | `A1m` | Move to the target’s new position |
| Target moved or lost | `A1s` | Stop |

**Wait** keeps the original order and resumes automatically as soon as the route clears. An optional positive whole number with `s`, `sec`, `m` or `min` sets the reporting interval. For example, `A1w5sec` and `A1 wait 5 sec` are equivalent. Reports repeat only while blocked, require no reply and pause with the simulation. Without an interval, the ship waits silently until clearance.

**Find way** also accepts `A1n` or `A1 navigate`. **Stay at position** holds the queue for a later Resume. The older `A1rem` and `A1 remain at position` still work. **Cancel order** releases the next queued order.

## Ambiguities and limits

| Input | Interpretation | Alternative |
| --- | --- | --- |
| `S1s` | Status | Use `S1ms` for south |
| `S1st` | Ambiguous between Status and Stop | Use `S1s` or `S1sto` |
| `S1ms3` | Move to Ship3 | Use `S1msouth3` for south 3 |
| `G1n3` | Name Group1 “3” | Use `G1mn3` for north 3 |
| `S1mo3` | Move to Asteroid3 | Use `S1m3` for H3 |
| `G1G2p3` | Combined group patrol is unsupported | Select the ships together, for example `S1S2p3` |

## Shortcut compatibility checks

These previously inconsistent forms now work with Enter alone. Keep them covered when changing parsing or autocomplete.

| Input | Expected expansion |
| --- | --- |
| `A1f`, `S5A1f`, `A1fi` on a blockage | Find way |
| `A1f` on a moved target | Follow |
| `A1re`, `A1sta` on low energy | Recharge and resume, Stay at position |
| `A1ca` when cancellation is offered | Cancel order |
| `S1sta`, `S1he` | Ship1 Status, Ship1 Help |
| `S1movne3`, `S1fos2` | Ship1 Move northeast 3 hexes, Ship1 Follow Ship2 |
| `G1di`, `Gli` | Group1 Disband, Group List |
