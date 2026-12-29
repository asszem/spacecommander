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

Ship status and map labels use current queue positions, starting with Q1 for the active or held order. Positions change as orders finish or are removed. A step already underway finishes before a replacement starts. During that step Q1 is locked once a replacement is pending. Spaced forms such as `S2 queue 3 execute`, `S2 queue 3 delete` and `S2 queue next` also work.

**Find way** also accepts `A1n` or `A1 navigate`. **Stay at position** holds the queue for a later Resume. The older `A1rem` and `A1 remain at position` still work. **Cancel order** releases the next queued order.

## Ship commands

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
| `S2q3d` | Delete Q3. Deleting Q1 cancels the active order |
| `S1sto` | Ship1 Stop and hold the remaining queue |
| `S1r` | Ship1 Resume a held queue |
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
| `G1r` | Resume when every live member is held. Otherwise recalculate routes. Use `G1rc` to always request recalculation. |
| `G1!mn3` | Group1 Clear every member’s queue and move north 3 hexes |

Adding ships creates the group if needed. Names can contain 1–20 characters. Use `G` followed by at least four letters of a unique name fragment, such as `Gwing` for Red Wing. Three letters can suggest an ID with Tab. Choose an ID if several groups match.

**Urgent orders** accept `G1!mn3`, `!G1mn3` or `G1mn3!`. Each member clears pending individual and group orders. A movement step already underway finishes safely. Ships outside the group keep their orders.

On a shared destination, the first ship takes the center and others take free neighboring hexes. Group moves and patrols coordinate crossings and detours. See [group traffic and alert timing](game-mechanics-plan.md#group-traffic).

## Multiple selections and bridge commands

| Short form | Expanded meaning |
| --- | --- |
| `S1S2e3` | Ship1 and Ship2 Move east 3 hexes |
| `S1S2p3` | Ship1 and Ship2 Patrol H3 |
| `G1G2mn3` | Group1 and Group2 Move north 3 hexes |
| `XO` | First Officer Status for all ships (also `XOs`) |
| `XOh` | First Officer Help |
| `XOhg` | First Officer Help Group |
| `E` | Execute or resume the simulation |
| `H` | Toggle persistent hex numbers |
| `HS1` | Show hex numbers temporarily while inspecting Ship1 Status |

Overlapping groups issue a combined move to each ship once. Separate orders with commas, as in `S1 E 2, S2 W`. Use `S1 E 2, NE 1` for successive legs of one route.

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
