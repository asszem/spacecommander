import { identity } from '../simulation/players'
import { movingShips } from '../simulation/arrivals'
import type { Pilot, Run } from '../simulation/sandbox'

// A follower must not cross the hex boundary before the ship ahead.
// Different acceleration and braking curves can otherwise reverse that
// order even when their arrival deadlines agree.
export function movementProgress(run: Run) {
  const moving = movingShips(run.ships, run.layout)
  const occupants = new Map(run.ships.map((u) => [u.p, u]))
  const progress = new Map<Pilot, number>()
  for (const u of run.ships) {
    const a = u.action
    if (!a?.move || !moving.has(identity(u))) continue
    let f = Math.max(0, (run.now - a.start) / (a.at - a.start))
    if (u.heading === undefined) f = a.move.cruise ? f * f : f * f * (3 - 2 * f)
    else if (!a.move.cruise) f = 1 - (1 - f) ** 2
    progress.set(u, f)
  }

  // Propagate the slowest progress back through a column. A closed
  // rotation shares the same minimum around the entire loop.
  const settled = new Set<Pilot>()
  for (const ship of progress.keys()) {
    if (settled.has(ship)) continue
    const chain = new Set<Pilot>()
    let next: Pilot | undefined = ship
    while (next && progress.has(next) && !settled.has(next) && !chain.has(next)) {
      chain.add(next)
      next = occupants.get(next.action!.to!)
    }
    let limit = next ? progress.get(next) ?? 0 : 1
    if (next && chain.has(next)) limit = Math.min(...Array.from(chain, (u) => progress.get(u)!))
    for (const u of [...chain].reverse()) {
      limit = Math.min(limit, progress.get(u)!)
      progress.set(u, limit)
      settled.add(u)
    }
  }
  return progress
}
