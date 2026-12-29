import { identity, initialRoster, type Crew, type Message } from './players'
import { attachReport } from './groupAlerts'
import { cells, type Cell } from '../board'
import { match } from '../config'
import { Run, type Layout, type Order, type Pilot } from './sandbox'

function encodeCrew(crew: Crew) {
  return {
    groups: [...crew.groups],
    operations: [...crew.operations],
    released: [...crew.released],
    unread: [...crew.unread].map((r) => r.ref),
    history: [...crew.history, ...crew.events].map((item) => {
      if (typeof item === 'string' || !('ref' in item)) return item
      if (!item.answered) return { alert: item.ref }
      const sender = item.order.groupSender ?? item.ship.id + ' Bridge'
      return { sender: item.ref + ' Alert from ' + sender, ack: item.text + '\nAnswered · ' + item.answered }
    }),
  }
}

function restoreMessages(crew: Crew, alerts: Run['reports'], data: ReturnType<typeof encodeCrew>) {
  for (const ref of data.unread ?? []) {
    const report = alerts.find((r) => r.ref === ref)
    check(report)
    crew.unread.add(report)
  }
  for (const item of data.history ?? []) {
    if (typeof item === 'string') crew.history.push(item)
    else if ('alert' in item) {
      const report = alerts.find((r) => r.ref === item.alert)
      check(report)
      crew.history.push(report)
    } else {
      check(validMessage(item))
      crew.history.push(item)
    }
  }
  for (const alert of alerts) if (!crew.history.includes(alert)) crew.history.push(alert)
}

function validMessage(item: Message) {
  if (typeof item === 'string') return true
  if ('command' in item)
    return (
      typeof item.command === 'string' && (item.switchId === undefined || Number.isSafeInteger(item.switchId))
    )
  return (
    'sender' in item &&
    typeof item.sender === 'string' &&
    typeof item.ack === 'string' &&
    (item.playerName === undefined ||
      (typeof item.playerName === 'string' && item.ack.includes(item.playerName))) &&
    (!item.guide ||
      (Array.isArray(item.guide) &&
        item.guide.every(
          (section) =>
            typeof section.heading === 'string' &&
            Array.isArray(section.rows) &&
            section.rows.every((row: string) => typeof row === 'string' && row.includes(' · ')),
        )))
  )
}

// Board cells are compared by identity. Reports also point back to their
// owning pilot and the head of its queue, so rebuild those links on load.
export function encodeRun(run: Run) {
  const ships = run.ships.map(({ report, ...ship }) => ({
    ...ship,
    report: report && {
      ref: report.ref,
      at: report.at,
      choices: report.choices,
      text: report.members?.find((m) => m.ship.id === ship.id)?.text ?? report.text,
    },
  }))
  const data = {
    rules: match.version,
    layout: run.layout,
    now: run.now,
    paused: run.paused,
    ships,
    ...(run.crews.size === 1
      ? encodeCrew(run.crew)
      : {
          crews: [...run.crews].map(([owner, crew]) => [owner, encodeCrew(crew)]),
        }),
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
  for (const point of [order.goal, order.tracked, order.origin])
    if (point !== undefined) check(onBoard(point))
  for (const path of [order.path, order.patrol, order.trail])
    if (path !== undefined) check(Array.isArray(path) && path.every(onBoard))
  if (order.path) check(order.path.length === order.left)
  if (order.patrol && order.path) {
    check(Array.isArray(order.marks) && order.marks.length === order.path.length)
    check(Array.isArray(order.past) && Array.isArray(order.trail) && order.past.length === order.trail.length)
  }
  if (order.d === 8) check(order.path || order.follow || order.goal || order.patrol)
}

function validateOrder(run: Run, owner: number, order: Order) {
  checkOrder(order)
  if (order.omit) check(Array.isArray(order.omit) && order.omit.every((id) => /^S\d+$/.test(id)))
  const target = order.follow ?? order.entityId
  if (target) {
    const key = run.targetKey(target, owner)
    if (target.startsWith('S')) check(run.layout.ships.some((s) => identity(s) === key))
    if (target.startsWith('O')) check(run.layout.objectIds?.includes(target))
    check(key && (order.targetKey === undefined || order.targetKey === key))
    order.targetKey = key
  }
}

export function decodeRun(raw: string, layout: Layout) {
  const formations = new Map<number, NonNullable<Order['formation']>>()
  const data = JSON.parse(raw, (key, value) => {
    if (key === 'formation') {
      check(time(value.id) && typeof value.claimed === 'boolean')
      if (value.members !== undefined)
        check(
          Array.isArray(value.members) &&
            value.members.every((id: unknown) => typeof id === 'string' && /^S\d+$/.test(id)),
        )
      if (!formations.has(value.id))
        formations.set(value.id, { claimed: value.claimed, members: value.members })
      return formations.get(value.id)
    }
    if (value && typeof value === 'object' && 'cellIndex' in value) {
      check(Number.isInteger(value.cellIndex) && cells[value.cellIndex])
      return cells[value.cellIndex]
    }
    return value
  })
  if (!data.layout.roster) data.layout.roster = initialRoster()
  const run = new Run(layout)
  // Earlier runs stored all orders on ships. Keep them there, and retain the
  // first listed membership when a ship used to belong to overlapping groups.
  const legacy = data.rules === 2
  if (legacy) data.operations = []
  check(
    (legacy || data.rules === 3 || data.rules === 4 || data.rules === match.version) &&
      JSON.stringify(data.layout) === JSON.stringify(layout),
  )
  check(time(data.now) && typeof data.paused === 'boolean' && Array.isArray(data.ships))
  run.now = data.now
  run.paused = data.paused
  const ids = new Set(layout.ships.map(identity))
  const occupied = new Set(layout.rocks)
  const reports = new Map(run.players.map((p) => [p.id, [] as Run['reports']]))
  for (const ship of data.ships as Pilot[]) {
    ship.owner ??= 1
    const active = reports.get(ship.owner)
    check(active && ids.delete(identity(ship)) && onBoard(ship.p) && !occupied.has(ship.p.i))
    if (ship.alwaysRecharge !== undefined) check(typeof ship.alwaysRecharge === 'boolean')
    if (ship.name !== undefined)
      check(typeof ship.name === 'string' && !!ship.name.trim() && [...ship.name].length <= 20)
    occupied.add(ship.p.i)
    check(Number.isSafeInteger(ship.e) && ship.e > 0 && Array.isArray(ship.queue))
    ship.queue.forEach((order) => validateOrder(run, ship.owner, order))
    if (ship.personal) {
      check(Array.isArray(ship.personal.queue) && typeof ship.personal.held === 'boolean')
      ship.personal.queue.forEach((order) => validateOrder(run, ship.owner, order))
    }
    check(!!ship.personal === !!ship.duty)
    if (ship.interrupt !== undefined) ship.interrupt.forEach((order) => validateOrder(run, ship.owner, order))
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
        check(
          action.kind === 'retry' &&
            !action.searching &&
            Number.isSafeInteger(action.reportEveryMs) &&
            action.reportEveryMs >= 0 &&
            action.reportEveryMs % 1000 === 0 &&
            (!action.reportEveryMs || action.elapsedMs! < action.reportEveryMs),
        )
      if (action.searching !== undefined)
        check(action.kind === 'retry' && typeof action.searching === 'boolean')
      if (action.kind === 'retry')
        check(
          ship.queue.length &&
            action.start <= run.now &&
            Number.isFinite(action.elapsedMs) &&
            action.elapsedMs! >= 0,
        )
      if (action.to !== undefined) check(onBoard(action.to))
      if (action.kind === 'move') {
        check(ship.queue.length && action.move && action.move.members[0] === identity(ship))
        check(Number.isInteger(action.move.d) && action.move.d >= 0 && action.move.d < 6)
      } else check(!action.move)
    }
  }
  run.ships = data.ships
  const saved = new Map<number, ReturnType<typeof encodeCrew>>(data.crews ?? [[run.active, data]])
  check(saved.size === run.crews.size)
  for (const [owner, crew] of run.crews) {
    const state = saved.get(owner)
    check(state)
    restoreMessages(crew, reports.get(owner)!, state)
    restoreGroups(run, owner, crew, state, legacy)
  }
  return run
}

function restoreGroups(
  run: Run,
  owner: number,
  crew: Crew,
  data: ReturnType<typeof encodeCrew>,
  legacy: boolean,
) {
  const assigned = new Set<string>()
  for (const [id, group] of data.groups) {
    check(/^G\d+$/.test(id) && typeof group.name === 'string' && [...group.name].length <= 20)
    check(
      Array.isArray(group.members) &&
        group.members.every((member: string) =>
          run.layout.ships.some((ship) => (ship.owner ?? 1) === owner && ship.id === member),
        ),
    )
    if (group.alwaysRecharge !== undefined) check(typeof group.alwaysRecharge === 'boolean')
    check(!crew.groups.has(id))
    if (legacy) group.members = group.members.filter((member: string) => !assigned.has(member))
    check(new Set(group.members).size === group.members.length)
    for (const member of group.members) {
      assigned.add(member)
    }
    crew.groups.set(id, group)
  }
  for (const [id, operation] of data.operations) {
    check(crew.groups.has(id) && !crew.operations.has(id) && typeof operation.held === 'boolean')
    check(Array.isArray(operation.queue) && operation.queue.length)
    operation.queue.forEach((order) => validateOrder(run, owner, order))
    if (operation.remaining !== undefined)
      for (const [ship, left] of Object.entries(operation.remaining))
        check(/^S\d+$/.test(ship) && typeof left === 'number' && time(left))
    crew.operations.set(id, operation)
  }
  for (const u of run.ships)
    if (u.owner === owner && u.duty && u.duty !== 'now')
      check(crew.operations.has(u.duty) && crew.groups.get(u.duty)?.members.includes(u.id))
  for (const [savedRef, until] of data.released) {
    const ref = savedRef.replace(/^N/, 'A')
    check(/^A\d+$/.test(ref) && time(until))
    crew.released.set(ref, until)
  }
}
