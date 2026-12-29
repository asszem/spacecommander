import type { Order, Pilot } from './sandbox'

// Compare actual final-step times, including turns and braking. On a tie
// the first ship in stable fleet order gets the approach.
export function reserveApproaches(ships: Pilot[], now: number) {
  const leaders = new Map<NonNullable<Order['formation']>, Pilot>()
  for (const ship of ships) {
    const order = ship.queue[0]
    const action = ship.action
    if (!order?.formation || !action?.move || action.to !== order.goal) continue
    const leader = leaders.get(order.formation)
    if (!leader || action.at < leader.action!.at) leaders.set(order.formation, ship)
  }
  for (const ship of ships) {
    const order = ship.queue[0]
    if (!order?.formation || !ship.action?.move || ship.action.to !== order.goal) continue
    const leader = leaders.get(order.formation)!
    if (ship !== leader) ship.action = { kind: 'yield', start: now, at: leader.action!.at }
  }
}
