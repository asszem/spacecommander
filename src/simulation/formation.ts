import { neighbors } from '../board'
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

// A busy waypoint can stay occupied forever as the same patrols exchange
// places. Insert a waiting neighbor into the rotation via one unmarked step.
function admitWaitingShip(cycle: Pilot[], ships: Pilot[]) {
  const waiting = ships
    .filter(
      (u) =>
        u.action?.kind === 'retry' &&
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
    const order = cycle[index].queue[0]
    order.path!.unshift(entrant.p)
    order.marks!.unshift(false)
    order.left++
    if (order.approach) order.approach++
    cycle.splice(index + 1, 0, entrant)
    return
  }

  // In a single-file passage there is no triangle to rotate through.
  // Exchange with the oldest waiting ship and route the displaced pilot
  // back through its original cell before continuing its patrol.
  if (!cycle.every((u) => u.queue[0].marks?.[0])) return
  // Let a newly admitted pilot cross before displacing another.
  if (cycle.some((u) => u.queue[0].admitted)) {
    for (const u of cycle) delete u.queue[0].admitted
    return
  }
  for (const entrant of waiting) {
    const blocker = cycle.find((u) => u.p === entrant.action!.to)
    const order = blocker?.queue[0]
    if (!blocker || !order?.patrol || !entrant.queue[0].patrol || order.currentMark === false) continue
    const line = [blocker, entrant]
    let tail = entrant
    while (true) {
      const next = waiting.find((u) => u.action!.to === tail.p && u.queue[0].patrol && !line.includes(u))
      if (!next) break
      line.push(next)
      tail = next
    }
    entrant.queue[0].admitted = true
    const cells = line.map((u) => u.p)
    const steps = [...cells.slice(1), ...cells.slice(0, -1).reverse()]
    order.path!.unshift(...steps)
    order.marks!.unshift(...steps.map(() => false))
    order.left += steps.length
    if (order.approach) order.approach += steps.length
    cycle.splice(0, cycle.length, blocker, entrant)
    return
  }
}

// A closed chain can rotate in one atomic arrival. Never pull a resting,
// held or unrelated ship into the exchange. Normal collision rules still apply.
export function coordinateCrossings(ships: Pilot[], rocks: number[], startMove: (ship: Pilot) => void) {
  const waiting = new Map(
    ships
      .filter((u) => u.action?.kind === 'retry' && u.action.to && u.queue[0]?.formation)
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
        admitWaitingShip(cycle, ships)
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
    if (!follower) continue
    startMove(follower)
    const action = follower.action!
    const delay = Math.max(0, leader.action!.at - action.at)
    action.start += delay
    action.at += delay
    action.move!.at = action.at
    departing.set(follower.p, follower)
  }
}
