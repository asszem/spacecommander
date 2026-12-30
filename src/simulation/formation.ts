import { findPath } from './detour'
import { neighbors, type Cell } from '../board'
import type { Order, Pilot } from './sandbox'

// Compare actual final-step times, including turns and braking. On a tie
// the first ship in stable fleet order gets the approach.
export function reserveApproaches(ships: Pilot[], now: number) {
  const leaders = new Map<NonNullable<Order['formation']>, Pilot>()
  for (const ship of ships) {
    const order = ship.queue[0]
    const action = ship.action
    if (!order?.formation || !order.goal || !action?.move || action.to !== order.goal) continue
    const leader = leaders.get(order.formation)
    if (!leader || action.at < leader.action!.at) leaders.set(order.formation, ship)
  }
  for (const ship of ships) {
    const order = ship.queue[0]
    if (!order?.formation || !order.goal || !ship.action?.move || ship.action.to !== order.goal) continue
    const leader = leaders.get(order.formation)!
    if (ship !== leader) ship.action = { kind: 'yield', start: now, at: leader.action!.at }
  }
}

function insertDetour(ship: Pilot, path: Cell[]) {
  const order = ship.queue[0]
  order.path!.unshift(...path)
  order.marks!.unshift(...path.map(() => false))
  order.left += path.length
  if (order.approach) order.approach += path.length
}

// Give a waiting neighbor a turn at a busy waypoint by rotating through
// its cell. Every edge in the resulting cycle must have only one direction.
function planCrossing(cycle: Pilot[], ships: Pilot[], rocks: number[], cost: number) {
  const waiting = ships
    .filter(
      (u) =>
        u.integrity.Engines && u.e >= cost && u.action?.kind === 'retry' &&
        u.action.to &&
        u.queue[0]?.formation === cycle[0].queue[0].formation &&
        !cycle.includes(u),
    )
    .sort((a, b) => a.action!.start - b.action!.start)
  for (const entrant of waiting) {
    const index = cycle.findIndex(
      (u) => u.action!.to === entrant.action!.to && neighbors[u.p.i].includes(entrant.p) && u.queue[0].patrol,
    )
    if (index < 0) continue
    insertDetour(cycle[index], [entrant.p])
    cycle.splice(index + 1, 0, entrant)
    return true
  }
  if (cycle.length > 2) return true

  // Two ships cannot rotate. Approach the occupied waypoint from
  // another side, leaving the retry timers intact if no lane is open.
  const blocked = new Set(rocks)
  for (const u of ships) {
    blocked.add(u.p.i)
    if (u.action?.move && u.action.to) blocked.add(u.action.to.i)
  }
  for (const ship of cycle) {
    if (!ship.queue[0].patrol) continue
    const target = ship.action!.to!
    const path = findPath(
      ship.p,
      (p) => p !== ship.p && neighbors[target.i].includes(p),
      (p) => !blocked.has(p.i),
    )
    if (!path) continue
    insertDetour(ship, path)
    return true
  }
  return false
}

export function coordinateCrossings(ships: Pilot[], rocks: number[], startMove: (ship: Pilot) => void, cost: number) {
  const waiting = new Map(
    ships
      .filter((u) => u.integrity.Engines && u.e >= cost && u.action?.kind === 'retry' && u.action.to && u.queue[0]?.formation)
      .map((u) => [u.p, u]),
  )
  if (!waiting.size) return
  for (const first of waiting.values()) {
    const chain: Pilot[] = []
    let current: Pilot | undefined = first
    while (current && current.queue[0].formation === first.queue[0].formation) {
      const index = chain.indexOf(current)
      if (index >= 0) {
        const cycle = chain.slice(index)
        if (!planCrossing(cycle, ships, rocks, cost)) break
        for (const u of cycle) {
          waiting.delete(u.p)
          startMove(u)
        }
        const at = Math.max(...cycle.map((u) => u.action!.at))
        for (const u of cycle) {
          const action = u.action!
          action.start += at - action.at
          action.at = action.move!.at = at
        }
        break
      }
      chain.push(current)
      waiting.delete(current.p)
      const next: Pilot['p'] = current.action!.to!
      current = chain.find((u) => u.p === next) ?? waiting.get(next)
    }
  }

  // Follow a departing teammate into its vacated cell. A closed rotation
  // has no free end, so it cannot admit another ship into the same hex.
  const occupied = new Set(ships.map((u) => u.p))
  const departing = new Map(
    ships
      .filter(
        (u) => u.action?.move && u.action.to && !occupied.has(u.action.to) && !rocks.includes(u.action.to.i),
      )
      .map((u) => [u.p, u]),
  )
  for (const [cell, leader] of departing) {
    // A previous scheduling pass may already have launched part of
    // this column. Trace it to the tail before admitting another follower.
    const moving = ships.find((u) => u.action?.move && u.action.to === cell)
    if (moving) {
      if (moving.queue[0]?.formation === leader.queue[0]?.formation && moving.action!.at >= leader.action!.at)
        departing.set(moving.p, moving)
      continue
    }
    const follower = ships.find(
      (u) =>
        u.action?.kind === 'retry' &&
        u.action.to === cell &&
        u.queue[0]?.formation &&
        u.queue[0].formation === leader.queue[0]?.formation,
    )
    if (!follower || !follower.integrity.Engines || follower.e < cost) continue
    startMove(follower)
    const action = follower.action!
    const delay = Math.max(0, leader.action!.at - action.at)
    action.start += delay
    action.at += delay
    action.move!.at = action.at
    departing.set(follower.p, follower)
  }
}
