# Historical battle rules and decision log · v4

For the active sandbox, see [continuous laser combat](game-mechanics-plan.md#7-laser-combat-in-the-continuous-sandbox).

The board uses axial q east and r southeast, with odd rows offset right. Deployment grows connected groups near perimeter anchors with a seeded rotation. Simulation state owns logical cells, integer available energy, stored charge and launched energy. The renderer interpolates separately.

## Command Phase

One opening playback interval allows initial input. Subsequent decisions start immediately when running. The log captures owner, ordered IDs, field, canonical value, sequence and effective tick. Orders submitted during execution target the following tick. Recheck scope and surviving targets in sequence. A lost fleet or empty surviving selection skips the command. Leaving command keeps accepted orders. A checkpoint saves the last completed state, command log and optional locked playhead. Reconstruct the current frame once from the boundary. Combat checkpoints require rules v4. Navigation saves from v2 and v3 resume under the current collision rules. Replays require the same build and AI configuration.

Commanders and ships see common positions and public charge. Doctrine dwell, learning, aggression and cohesion still bias scoring. Fleet focus favors an enemy ID or fleet. A tactic is a preference. Direct actions take priority over tactical scoring. An explicit course replaces the old course and unfinished weapon work. A weapon or recharge order suspends navigation. Standalone charge ends in a hold. Select Auto to release direct control and ship preferences. Fleet Auto clears fleet preferences only. Reset fleet also clears ship preferences. Neither clears learning or stored energy.

## Execution Phase

Tick T covers absolute times (T−1) × tick through T × tick − 1. Each decision reserves one action per ship. Work, arrivals and beams have integer deadlines. Jump to the next deadline, complete preparation, commit movements, launch, transfer beam points, apply all damage before healing, then settle refunds. Recharge Energy gives surviving idle ships exactly one point at the final offset. No new actions during terminal beam settlement, including after the tick limit. Determine victory, mutual destruction or stalemate once the beams are spent. Practice keeps running with one side.

### Deadlines and configuration

All combat.rules entries are positive integers up to 10000. Movement including its longest maneuver and a final stop must fit within a tick, as must braking. Floor cannot exceed charge. The settings below are the shipped defaults.

| Setting | Meaning |
| --- | --- |
| tick 1000 | Subticks per decision, independent of the 900 ms playback interval |
| charge 8, floor 3, xpScale 10 | Subticks per point = floor + ceil((charge − floor) × xpScale / (xpScale + XP)). All crews start at zero XP. AI weight learning does not award XP. |
| launch 80, interval 20 | Delay after preparation and delay per beam point, including the first |
| travel 600, accelerate 150, decelerate 150, turn 200 | Add start or turn time and final stop time to one step. A five-step burn arrives at 750, 600, 600, 600, 750. |
| brake 400 | Emergency stop before interrupted-burn weapon work |
| waitCap 4, xpBonus 2 | Caps for additional lottery weight |
| alert 25, critical 5 | Report at least this charge if it matches or exceeds available energy or available energy is critical |

Charging to 120 from 123 finishes at 960 with 3 available. Starting at 300 finishes next tick at 260. Carry the absolute next deadline across boundaries. Cancelling discards fractional progress. A ship may keep charge through movement and recharge. Stored points cannot pay for movement, damage or survival. Zero available destroys a ship and loses its unlaunched store.

### Navigation

Move can defer at one available point. Force move permits lethal travel. Approach, follow and align search open cells for a shortest route to adjacency, proximity within two cells or an unobstructed ray. Avoid increases minimum distance. Avoid LOS prioritizes leaving exposed lanes. Replan from observed cells only. Count successful requested steps. Failed moves clear momentum and neither debit nor recharge.

For each contested destination use one draw keyed by seed, tick, offset, conflict type, cell and sorted IDs. Weight = 1 + consecutive contested losses at this cell (capped) + xpBonus × XP / (xpScale + XP). Success, abandonment and replacement clear the bonus. Friendly dependency chains and cycles of at least three ships can move together. Reject head-on swaps before drawing winners. Reject hostile occupancy and propagate failed dependencies before and after the draws. An atomic formation losing any claim stays put. No reroll if the provisional winner is blocked elsewhere.

### Weapons

Configure ai.fire or ai.doctrineFire by doctrine with safe, hold, adaptive or last. Human ship overrides take precedence over fleet orders, then doctrine and default. Inherit clears an override. A shot transfers only missing points and empties the entire store. A smaller requested total is rejected. Hold Fire waits on shortage without spending further. Safe Fire leaves at least one available. Last Stand couples the final point to launch after its preparation time. Adaptive Fire commits to hold on an empty lane, permit a sacrifice for an exact kill, otherwise reduce safely. This uses the decision snapshot. With four stored and three available, requesting eight holds four, safely fires six or sacrifices for seven.

Unlike v1, each volley partitions participants between beams. A donor funds one beam and each emitter takes one direction. For example, A1 and A2 can fund five east with three and two while A3 fires three southwest. A zero-cost relay still acts. Each contributor charges independently. Recheck transitive links and surviving contributors when ready. An interrupted group retains unspent stores.

First contact at commitment fixes healing to that ally or damage along the original ray. Check the first occupied cell again on every interval. Empty rays and missed healing dissipate. Each beam offers one point, so all fractional remainders for simultaneous overkill are equal. A seeded ranking chooses effective hits. Excess simultaneous points dissipate in Pierce, with later points continuing down the lane, even into allies. Refund ends participating beams on a kill and returns unused points including overkill. Split by original contribution, largest remainder first, lexical ID on equal shares. Two equal donors splitting three get two and one. Dead shares dissipate. An evasion earns nothing.

Launched beams survive their emitter. A tied move precedes damage and healing. A tied launch precedes death by incoming damage. Healing cannot reverse death. Future target lock or movement during firing would require new rules versions.
