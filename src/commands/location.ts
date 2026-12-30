import { issueNavigation } from './queue'
import { identity } from '../simulation/players'
import { movingShips } from '../simulation/arrivals'
import { cells } from '../board'
import { describe, hex, persistent, trace, type Run, type Pilot, type Order } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export function location(run: Run, raw: string, urgent: boolean): Preview {
  if (/\b(p|patrol)\b/.test(raw)) raw = raw.replace(/(h\d+)\s*-\s*(?=h\d+\b)/g, '$1 ')
  const tokens = raw
    .replace(/^!|!$/g, '')
    .trim()
    .split(/\s+/)
    .map((t) => t.toUpperCase().replace(/^SHIP(?=\d)/, 'S'))
  const ids = tokens.filter((t) => /^S\d+$/.test(t))
  const u = run.fleet.find((v) => v.id === ids[0])
  const verbs = tokens.filter((t) => /^(M|MOVE|F|FOLLOW|P|PATROL)$/.test(t))
  const follow = verbs[0]?.startsWith('F'),
    patrol = verbs[0]?.startsWith('P')
  const points = tokens.filter((t) => /^H\d+$/.test(t))
  const objects = tokens.filter((t) => /^[OC]\d+$/.test(t))
  const fail = (text: string): Preview => ({ u, text })
  if (objects.some(t => t.startsWith('C')) && !/^(?:S\d+) (?:M|MOVE|F|FOLLOW) C\d+$/.test(tokens.join(' ')))
    return fail('A contact belongs to another player. Use S1NTC1 or S1NFC1.')
  if (verbs.length > 1 || verbs.length + ids.length + points.length + objects.length !== tokens.length)
    return fail('Use one action and valid IDs · S1NTH12 / S1NFO1 / S1NPH12H34')
  if (!u) return fail('Choose a live ship · ' + run.fleet.map((s) => s.id).join(' '))
  const order: Order = { d: 8, left: 0 }
  const goals = points.map((t) => cells[+t.slice(1) - 1])
  if (goals.some((p, i) => !p || hex(p) !== points[i])) return fail('Choose H1–H' + cells.length)
  if (!patrol && !follow && !points.length && ids.length + objects.length === 2) {
    const id = ids[1] ?? objects[0]
    const goal = run.entity(id)
    if (!goal || id === u.id) return fail('Choose another ship, contact or asteroid.')
    order.goal = goal
    order.entityId = id
  } else if (follow) {
    if (points.length) return fail('Use Travel for a hex. Follow a ship or asteroid.')
    const id = ids[1] ?? objects[0]
    if (ids.length + objects.length !== 2 || u.id === id || !run.entity(id))
      return fail(
        'Follow another ship or asteroid · ' +
          [...run.fleet.map((v) => v.id), ...run.contacts, ...run.objects].filter((t) => t !== u.id).join(' '),
      )
    order.follow = id
  } else {
    if (objects.length || ids.length !== 1) return fail('Use Follow for a ship or asteroid.')
    if (!goals.length || (!patrol && goals.length !== 1))
      return fail(patrol ? 'Patrol · Choose H waypoints' : 'Travel · Choose one H destination')
    const rock = goals.find((p) => run.rocks.includes(p.i))
    if (rock)
      return fail(
        hex(rock) +
          ' contains an asteroid. Try ' +
          u.id +
          ' Navigation Follow ' +
          run.objects[run.rocks.indexOf(rock.i)],
      )
    if (patrol) order.patrol = goals
    else order.goal = goals[0]
  }
  const target = order.follow ?? order.entityId
  if (target) order.targetKey = run.targetKey(target)
  const ahead = trace(u, projected(run, u, urgent)).route
  const start = ahead.at(-1) ?? u.p
  const copy = { ...order }
  const error = run.plan(u, copy, start)
  if (error?.startsWith('Choose')) return fail(error)
  const label = follow
    ? 'Follow ' + (target?.startsWith('C') ? 'contact ' : objects.length ? 'asteroid ' : 'ship ') + order.follow
    : patrol
      ? goals.length === 1
        ? 'Patrol ' + hex(start) + ' ↔ ' + points[0]
        : (copy.approach ? 'Approach ' + points[0] + ', then ' : '') + describe(order)
      : describe(order) + (order.entityId ? ' · ' + order.entityId + ' · Stop adjacent if occupied' : '')
  const text =
    'Ship ' +
    u.id +
    ' · ' +
    label +
    (urgent
      ? ' · Immediately! ' + (u.queue.length ? 'Clears queue and replaces ' + describe(u.queue[0]) : '')
      : u.queue.some(persistent)
        ? ' · Queued behind continuous order · use ! to clear the queue'
        : '')
  const cost = ahead.length + copy.left
  const note =
    error ??
    (copy.path?.length ? ' → ' + hex(copy.path.at(-1)!) : '') +
      ' · ' +
      cost +
      ' energy' +
      (cost >= u.e ? (persistent(order) ? ' · Safety stop' : ' · Fatal step ' + u.e) : '')
  return {
    u,
    text: text + note,
    recognized: text,
    note,
    patrolStart: patrol ? ahead.length : undefined,
    route: [...ahead, ...(copy.path ?? [])],
    approach: copy.approach ? ahead.length + copy.approach : 0,
    danger: u.e,
    issuedOrders: [order],
    commit: mode => issueNavigation(run, u, [order], urgent, mode),
  }
}

// Resolve queued destinations on copies. The real route is chosen at activation.
export function projected(run: Run, u: Pilot, urgent: boolean) {
  const a = u.action
  const committed: Order[] =
    a?.move && run.now > a.start && a.to && movingShips(run.ships, run.liveLayout).has(identity(u))
      ? [{ d: u.queue[0].d, left: 1, path: [a.to] }]
      : []
  if (urgent) return committed
  const orders: Order[] = []
  for (const o of u.interrupt ? [...committed, ...u.interrupt, ...u.queue.slice(1)] : u.queue) {
    if (!o.path && (o.goal || o.patrol || o.follow)) {
      const copy = { ...o }
      const start = trace(u, orders).route.at(-1) ?? u.p
      if (run.plan(u, copy, start)) break
      orders.push(copy)
    } else orders.push(o)
    if (persistent(o)) break
  }
  return orders
}
