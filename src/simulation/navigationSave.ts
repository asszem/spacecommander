import { attachReport } from './groupAlerts'
import { cells, type Cell } from '../board'
import { match } from '../config'
import { Run, type Layout, type Order, type Pilot } from './sandbox'

// Board cells are compared by identity. Reports also point back to their
// owning pilot and the head of its queue, so rebuild those links on load.
export function encodeRun(run: Run) {
  const ships = run.ships.map(({ report, ...ship }) => ({
    ...ship,
    report: report && { ref: report.ref, at: report.at, choices: report.choices, text: report.members?.find((m) => m.ship.id === ship.id)?.text ?? report.text },
  }))
  const data = {
    rules: match.version,
    layout: run.layout,
    now: run.now,
    paused: run.paused,
    ships,
    groups: [...run.groups],
    operations: [...run.operations],
    released: [...run.released],
  }
  // Members of one order must still share a claim after reloading.
  const formations = new Map<NonNullable<Order['formation']>, number>()
  return JSON.stringify(data, (key, value) => {
    if (key === 'formation' && value) {
      const first = !formations.has(value)
      if (first) formations.set(value, formations.size)
      return { id: formations.get(value), claimed: value.claimed, members: first ? value.members : undefined }
    }
    return value && Number.isInteger(value.i) && cells[value.i] === value ? { cellIndex: value.i } : value
  })
}

function check(valid: unknown): asserts valid {
  if (!valid) throw Error('Invalid saved navigation state')
}

const onBoard = (p: Cell) => p && Number.isInteger(p.i) && cells[p.i] === p
const time = (n: number) => Number.isSafeInteger(n) && n >= 0

function checkOrder(order: Order) {
  check(Number.isInteger(order.d) && order.d >= 0 && order.d <= 8 && time(order.left))
  for (const point of [order.goal, order.tracked, order.origin]) if (point !== undefined) check(onBoard(point))
  for (const path of [order.path, order.patrol, order.trail])
    if (path !== undefined) check(Array.isArray(path) && path.every(onBoard))
  if (order.path) check(order.path.length === order.left)
  if (order.patrol && order.path) {
    check(Array.isArray(order.marks) && order.marks.length === order.path.length)
    check(Array.isArray(order.past) && Array.isArray(order.trail) && order.past.length === order.trail.length)
  }
  if (order.d === 8) check(order.path || order.follow || order.goal || order.patrol)
}

export function decodeRun(raw: string, layout: Layout) {
  const formations = new Map<number, NonNullable<Order['formation']>>()
  const data = JSON.parse(raw, (key, value) => {
    if (key === 'formation') {
      check(time(value.id) && typeof value.claimed === 'boolean')
      if (value.members !== undefined)
        check(Array.isArray(value.members) && value.members.every((id: unknown) => typeof id === 'string' && /^S\d+$/.test(id)))
      if (!formations.has(value.id)) formations.set(value.id, { claimed: value.claimed, members: value.members })
      return formations.get(value.id)
    }
    if (value && typeof value === 'object' && 'cellIndex' in value) {
      check(Number.isInteger(value.cellIndex) && cells[value.cellIndex])
      return cells[value.cellIndex]
    }
    return value
  })
  const run = new Run(layout)
  // Earlier runs stored all orders on ships. Keep them there, and retain the
  // first listed membership when a ship used to belong to overlapping groups.
  const legacy = data.rules === 2
  if (legacy) data.operations = []
  check((legacy || data.rules === 3 || data.rules === match.version) && JSON.stringify(data.layout) === JSON.stringify(layout))
  check(time(data.now) && typeof data.paused === 'boolean' && Array.isArray(data.ships))
  run.now = data.now
  run.paused = data.paused
  const ids = new Set(layout.ships.map((ship) => ship.id))
  const occupied = new Set(layout.rocks)
  const active = [] as Run['reports']
  for (const ship of data.ships as Pilot[]) {
    check(ids.delete(ship.id) && onBoard(ship.p) && !occupied.has(ship.p.i))
    if (ship.alwaysRecharge !== undefined) check(typeof ship.alwaysRecharge === 'boolean')
    if (ship.name !== undefined)
      check(typeof ship.name === 'string' && !!ship.name.trim() && [...ship.name].length <= 20)
    occupied.add(ship.p.i)
    check(Number.isSafeInteger(ship.e) && ship.e > 0 && Array.isArray(ship.queue))
    ship.queue.forEach(checkOrder)
    if (ship.personal) {
      check(Array.isArray(ship.personal.queue) && typeof ship.personal.held === 'boolean')
      ship.personal.queue.forEach(checkOrder)
    }
    check(!!ship.personal === !!ship.duty)
    if (ship.interrupt !== undefined) ship.interrupt.forEach(checkOrder)
    const { report, action } = ship
    if (report) {
      // Migrate notification IDs from existing saves, including their reuse timers.
      report.ref = report.ref.replace(/^N/, 'A')
      check(!action && ship.queue.length && /^A\d+$/.test(report.ref))
      check(typeof report.text === 'string' && Array.isArray(report.choices))
      check(report.choices.every((choice) => typeof choice === 'string'))
      if (report.choices.join() === 'Recharge,Remain,Cancel') report.choices.splice(1, 0, 'Always')
      if (report.choices.join() === 'Wait,Stop,Navigate') report.choices = ['Wait', 'Navigate', 'Cancel']
      report.ship = ship
      report.order = ship.queue[0]
      delete report.members
      const card = attachReport(active, report)
      check(!active.some((r) => r.ref === report.ref && r !== card))
      if (!active.includes(card)) active.push(card)
    } else {
      check(action && time(action.at) && action.at > run.now && time(action.start))
      check(['move', 'rest', 'brake', 'yield', 'retry'].includes(action.kind))
      if (action.reportEveryMs !== undefined)
        check(action.kind === 'retry' && !action.searching && Number.isSafeInteger(action.reportEveryMs) &&
          action.reportEveryMs >= 0 && action.reportEveryMs % 1000 === 0 &&
          (!action.reportEveryMs || action.elapsedMs! < action.reportEveryMs))
      if (action.searching !== undefined) check(action.kind === 'retry' && typeof action.searching === 'boolean')
      if (action.kind === 'retry')
        check(ship.queue.length && action.start <= run.now && Number.isFinite(action.elapsedMs) && action.elapsedMs! >= 0)
      if (action.to !== undefined) check(onBoard(action.to))
      if (action.kind === 'move') {
        check(ship.queue.length && action.move && action.move.members[0] === ship.id)
        check(Number.isInteger(action.move.d) && action.move.d >= 0 && action.move.d < 6)
      } else check(!action.move)
    }
  }
  run.ships = data.ships
  const assigned = new Set<string>()
  for (const [id, group] of data.groups) {
    check(/^G\d+$/.test(id) && typeof group.name === 'string' && [...group.name].length <= 20)
    check(Array.isArray(group.members) && group.members.every((member: string) =>
      layout.ships.some((ship) => ship.id === member)))
    if (group.alwaysRecharge !== undefined) check(typeof group.alwaysRecharge === 'boolean')
    check(!run.groups.has(id))
    if (legacy) group.members = group.members.filter((member: string) => !assigned.has(member))
    for (const member of group.members) {
      check(!assigned.has(member))
      assigned.add(member)
    }
    run.groups.set(id, group)
  }
  for (const [id, operation] of data.operations) {
    check(run.groups.has(id) && !run.operations.has(id) && typeof operation.held === 'boolean')
    check(Array.isArray(operation.queue) && operation.queue.length)
    operation.queue.forEach(checkOrder)
    if (operation.remaining !== undefined)
      for (const [ship, left] of Object.entries(operation.remaining))
        check(/^S\d+$/.test(ship) && typeof left === 'number' && time(left))
    run.operations.set(id, operation)
  }
  for (const u of run.ships)
    if (u.duty && u.duty !== 'now') check(run.operations.has(u.duty) && run.groups.get(u.duty)?.members.includes(u.id))
  for (const [savedRef, until] of data.released) {
    const ref = savedRef.replace(/^N/, 'A')
    check(/^A\d+$/.test(ref) && time(until))
    run.released.set(ref, until)
  }
  return run
}
