import { scheduledOrders } from '../simulation/groupOperations'
import type { Cell } from '../board'
import { describe, hex, trace, type Order, type Pilot, type Run } from '../simulation/sandbox'

export type MappedOrder = {
  ship: string
  index: number
  start: Cell
  route: Cell[]
  targets: Cell[]
  description: string
  label: string
  patrol: boolean
  blocked: boolean
}

// Project beyond continuous orders for inspection only. Their actual end
// position depends on when the captain stops or replaces them.
export function orderMap(run: Run, ship: Pilot, personal = false): MappedOrder[] {
  const cursor = { ...ship }
  const queue = personal && ship.personal ? ship.personal.queue : scheduledOrders(ship)
  if (ship.interrupt && ship.action?.to)
    Object.assign(cursor, trace(ship, [{ d: 8, left: 1, path: [ship.action.to] }]).cursor)
  return queue.map((original, index) => {
    const start = cursor.p
    const order: Order = { ...original }
    const blocked =
      !order.path && (order.goal || order.patrol || order.follow) ? !!run.plan(ship, order, start) : false
    const { route, edge, cursor: end } = trace(cursor, blocked ? [] : [order])
    Object.assign(cursor, end)
    const target = order.follow ? run.entity(order.follow) : order.goal
    const targets =
      order.patrol?.length === 1 && order.origin
        ? [order.origin, ...order.patrol]
        : (order.patrol ?? [target ?? cursor.p])
    const label = order.follow
      ? 'Follow ' + order.follow
      : order.patrol
        ? 'Patrol'
        : 'Travel ' + hex(targets[0])
    // Include the other half of a patrol already in progress.
    const trail = order.patrol && order.trail?.length ? order.trail : undefined
    const description = order.goal || order.follow || order.patrol || edge
      ? describe(original)
      : describe(original) + ' to ' + hex(cursor.p)
    return {
      ship: ship.id,
      index,
      label,
      description,
      targets,
      start: trail ? trail[0] : start,
      route: trail ? [...trail.slice(1), start, ...route] : route,
      patrol: !!order.patrol,
      blocked: blocked || edge,
    }
  })
}
