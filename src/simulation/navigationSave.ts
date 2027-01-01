import { systems, components } from './components'
import { validCommander } from '../ai/commander'
import { prepareWeapons } from './lasers'
import { retire } from './weaponOrders'
import { validBeam, validTracking, onField } from './vectorSave'
import { validBalance, uniformBalance, validateCommander, validateShips } from '../config'
import { identity, initialRoster, type Crew, type Message } from './players'
import { attachReport } from './groupAlerts'
import { cells, type Cell } from '../board'
import { match, defaults, validate } from '../config'
import { batteryCapacity, Run, type Layout, type Order, type Pilot } from './sandbox'

function encodeCrew(crew: Crew) {
  return {
    commander: crew.commander,
    human: crew.human,
    aliases: [...crew.aliases],
    weaponAlerts: crew.weaponAlerts.map(({ ship, ref, at, text, choices, order, weapon }) => ({
      shipId: ship.id,
      ref,
      at,
      text,
      choices,
      order,
      weapon,
    })),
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
  if (data.aliases !== undefined) {
    check(Array.isArray(data.aliases))
    crew.aliases.clear()
    for (const entry of data.aliases) {
      check(Array.isArray(entry) && entry.length === 2)
      const [key, fragment] = entry
      check(typeof key === 'string' && /^[A-Z]+$/.test(key) && !crew.aliases.has(key))
      check(fragment === null ? key === 'H' || key === 'F'
        : typeof fragment === 'string' && /^[a-z][a-z0-9 %.-]*$/i.test(fragment))
      crew.aliases.set(key, fragment)
    }
  }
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
      typeof item.command === 'string' &&
      (item.recognized === undefined || (Array.isArray(item.recognized) && item.recognized.every(line => typeof line === 'string'))) &&
      (item.switchId === undefined || Number.isSafeInteger(item.switchId))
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
    profile: run.profile,
    systems: run.systems,
    laser: run.laser,
    asteroids: run.asteroids,
    nextShot: run.nextShot,
    beams: run.beams,
    wrecks: run.wrecks,
    layout: run.layout,
    now: run.now,
    hexesTravelled: run.hexesTravelled,
    paused: run.paused,
    awaitingStart: run.awaitingStart,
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
  if (data.rules < 16) {
    data.layout.balance = uniformBalance()
    layout = { ...layout, balance: uniformBalance() }
  }
  check(layout.balance && validBalance(layout.balance))
  const run = new Run(layout)
  // Earlier runs stored all orders on ships. Keep them there, and retain the
  // first listed membership when a ship used to belong to overlapping groups.
  const legacy = data.rules === 2
  if (legacy) data.operations = []
  check(
    (legacy ||
      data.rules === 3 ||
      data.rules === 4 ||
      data.rules === 5 ||
      data.rules === 6 ||
      data.rules === 7 ||
      data.rules === 8 ||
      data.rules === 9 ||
      data.rules === 10 ||
      data.rules === 11 ||
      data.rules === 12 ||
      data.rules === 13 ||
      data.rules === 14 ||
      data.rules === 15 ||
      data.rules === match.version) &&
      JSON.stringify(data.layout) === JSON.stringify(layout),
  )
  check(time(data.now) && typeof data.paused === 'boolean' && Array.isArray(data.ships))
  if (data.rules >= 11) {
    validateShips(data.systems)
    run.systems = data.systems
  }
  if (data.profile !== undefined) {
    const profile = { moveChance: run.profile.moveChance, travelLength: run.profile.travelLength, ...data.profile }
    validateCommander(profile)
    run.profile = profile
  }
  run.now = data.now
  // Older saves cannot reconstruct distance from the remaining ships.
  check(data.hexesTravelled === undefined || time(data.hexesTravelled))
  run.hexesTravelled = data.hexesTravelled
  run.paused = data.paused
  run.awaitingStart = data.awaitingStart === true && run.paused && run.now === 0
  const ids = new Set(layout.ships.map(identity))
  if (data.rules >= 6) {
    validate({ ...defaults, rules: data.laser })
    run.laser = data.laser
    check(time(data.nextShot) && data.nextShot > 0)
    run.nextShot = data.nextShot
    check(Array.isArray(data.beams) && data.beams.length <= 256)
    if (data.wrecks !== undefined) {
      check(Array.isArray(data.wrecks) && data.wrecks.length <= layout.ships.length)
      for (const wreck of data.wrecks) {
        const { i, at, owner } = wreck
        check(time(i) && cells[i] && time(at) && at <= run.now && run.crews.has(owner))
        const { x, y } = data.rules < 16 ? cells[i] : wreck
        check(onField({ x, y }))
        run.wrecks.push({ x, y, i, at, owner })
      }
    }
    run.beams = data.rules < 16 ? [] : data.beams
    for (const beam of run.beams) check(validBeam(run, beam))
    for (const [key, n] of Object.entries(data.asteroids)) {
      check(layout.rocks.includes(Number(key)) && typeof n === 'number' && time(n) && n <= run.laser.asteroid)
      run.asteroids[Number(key)] = n
    }
  }
  const occupied = new Set(run.rocks)
  const reports = new Map(run.players.map((p) => [p.id, [] as Run['reports']]))
  for (const ship of data.ships as Pilot[]) {
    ship.owner ??= 1
    if (data.rules < 6)
      Object.assign(ship, { weapons: [], facing: 0, rotation: 0, charge: 0 })
    check(
      time(ship.charge) &&
        Number.isSafeInteger(ship.e + ship.charge) &&
        (ship.awaitingHeading === undefined || typeof ship.awaitingHeading === 'boolean') &&
        time(ship.facing) &&
        ship.facing < 6 * run.laser.rotation &&
        Number.isInteger(ship.rotation) &&
        Math.abs(ship.rotation) <= 3 * run.laser.rotation &&
        Array.isArray(ship.weapons),
    )
    const r = run.systems
    if (data.rules < 11) {
      // Old fire orders could spend the last battery point or use a larger store. Never
      // reinterpret such a shot or its associated approval during migration.
      check(time(ship.e) && !ship.report?.choices.includes('Recharge'))
      for (const shot of ship.weapons) {
        check(data.rules === 10 && ship.charge <= r.laser && !shot.focus)
        if (!shot.target) {
          // A legacy percentage or Maximum used the old free-energy budget.
          // Only a known total can be carried into the new charging model.
          const total = shot.amount ?? Number(shot.power)
          check(time(total) && total > 0 && total <= r.laser)
          shot.power = String(total)
          if (shot.amount) ship.chargeTarget = total
        }
      }
      Object.assign(ship,systems(r))
      ship.e = Math.min(ship.e,r.battery)
      ship.charge = Math.min(ship.charge,r.laser)
      if (data.rules < 9) ship.charge = ship.chargeTarget = r.laser
      if (ship.chargeTarget) ship.chargeTarget = Math.min(ship.chargeTarget,r.laser)
      delete (ship as Pilot & {refillAt?: number}).refillAt
      Reflect.deleteProperty(ship,'recover')
      Reflect.deleteProperty(ship,'alwaysRecharge')
    }
    const initial = layout.ships.find(s => (s.owner ?? 1) === ship.owner && s.id === ship.id)
    ship.type = initial?.type
    ship.battery = batteryCapacity(initial, r.battery)
    if (data.rules < 13) ship.maxCharge = r.laser
    check(ship.maxCharge === (initial?.maxCharge ?? r.laser))
    check(time(ship.e) && ship.e <= ship.battery && ship.charge <= ship.maxCharge)
    ship.maxHull = initial?.maxHull ?? r.hull
    ship.maxShield = initial?.maxShield ?? r.shield
    check(time(ship.hull) && ship.hull > 0 && ship.hull <= ship.maxHull && time(ship.shield) && ship.shield <= ship.maxShield)
    check(typeof ship.shieldNext === 'boolean')
    for (const component of components) check(time(ship.integrity[component]) && ship.integrity[component] <= 100)
    for (const job of ['production','charging','recovery'] as const)
      check(time(ship.progress[job]) && ship.progress[job] < run.laser.tick*100 + r[job]*100)
    if (ship.chargeTarget !== undefined) check(time(ship.chargeTarget) && ship.chargeTarget > 0 && ship.chargeTarget <= ship.maxCharge)
    check(new Set(ship.weapons.map((s) => s.id)).size === ship.weapons.length)
    for (const [i, s] of ship.weapons.entries()) {
      check(
        time(s.id) &&
          s.id > 0 &&
          s.id < run.nextShot &&
          ((data.rules >= 7 && s.target && s.power === 'stored') || /^(M|[1-9]\d*%?)$/.test(s.power)),
      )
      check(
        s.key
          ? run.targetKey(s.target, ship.owner) === s.key
          : (data.rules >= 7 && s.target === '' && !s.fireAt && !s.ready) ||
              /^(E|W|NE|NW|SE|SW)$/.test(s.target) ||
              (/^H\d+$/.test(s.target) && cells[Number(s.target.slice(1)) - 1]),
      )
      check(!('approved' in s) && !('chargeAt' in s) && !('legacyTotal' in s))
      check(s.target ? s.storedOnly === true : s.storedOnly === undefined)
      if (s.focus !== undefined) check(components.includes(s.focus) && !!s.key && /^[SC]\d+$/.test(s.target))
      if (s.amount !== undefined) check(s.amount <= ship.maxCharge)
      if (/^\d+$/.test(s.power)) check(Number(s.power) <= ship.maxCharge)
      if (s.power.endsWith('%')) check(parseInt(s.power) <= 100)
      if (s.amount !== undefined) check(!i && time(s.amount) && s.amount > 0)
      for (const flag of [s.tracking, s.ready])
        if (flag !== undefined) check(typeof flag === 'boolean')
      if (s.target) {
        check(s.power !== 'M' && (!s.amount || s.amount <= ship.charge))
        if (s.amount && /^\d+$/.test(s.power)) check(s.amount === Number(s.power))
      } else check(!s.key && s.power !== 'stored' && !s.ready && !s.fireAt)
      if (i || ship.weaponHeld) check(s.amount === undefined && !s.ready && !s.fireAt)
      if (s.fireAt !== undefined)
        check(s.ready && time(s.fireAt) && s.fireAt > run.now && ship.integrity.Weapons)
      if (s.ready) check(s.amount && s.storedOnly && s.amount <= ship.charge)
    }
    if (data.rules < 16) {
      ship.tracking = undefined
      ship.turnWork = 0
      for (const s of ship.weapons) {
        s.bearing = s.fireAt ? ship.facing : undefined
        s.waiting = undefined
      }
    }
    check(validTracking(run, ship))
    const active = reports.get(ship.owner)
    check(active && ids.delete(identity(ship)) && onBoard(ship.p) && !occupied.has(ship.p.i))
    if (ship.powerBlock !== undefined) check(typeof ship.powerBlock === 'string')
    if (ship.name !== undefined)
      check(typeof ship.name === 'string' && !!ship.name.trim() && [...ship.name].length <= 20)
    occupied.add(ship.p.i)
    check(Array.isArray(ship.queue))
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
      check(report.choices.every(choice => ['Wait','Navigate','Cancel','Move','Follow','Stop'].includes(choice)))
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
        check(ship.e >= r.movement && ship.queue.length && action.move && action.move.members[0] === identity(ship))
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
    for (const { shipId, ...card } of state.weaponAlerts ?? []) {
      const ship = run.ships.find((u) => u.owner === owner && u.id === shipId)
      check(
        ship &&
          !ship.weapons[0]?.fireAt &&
          card.weapon &&
          !card.weapon.lethal &&
          card.weapon.id === ship.weapons[0]?.id &&
          /^A\d+$/.test(card.ref),
      )
      check(
        time(card.at) && card.at <= run.now && typeof card.text === 'string' && Array.isArray(card.choices),
      )
      check(
        card.choices.join() ===
          (ship.weapons[0].key ? 'Follow,Wait,Cancel' : 'Wait,Cancel'),
      )
      check(!reports.get(owner)!.some((r) => r.ref === card.ref))
      for (const [id, n] of Object.entries(card.weapon.amounts))
        check(
          time(n) &&
            run.ships.some((u) => u.owner === owner && u.id === id && u.weapons[0]?.id === card.weapon!.id),
        )
      const report = { ...card, ship }
      crew.weaponAlerts.push(report)
      reports.get(owner)!.push(report)
    }
    if (state.commander !== undefined) {
      check(validCommander(state.commander, run.now) && run.players.find(p => p.id === owner)?.control === 'ai')
      crew.commander = state.commander
    }
    if (state.human !== undefined) {
      const {draft, channel, alerts} = state.human
      check(typeof draft === 'string' && typeof channel === 'string' && Array.isArray(alerts) &&
        alerts.every((entry: unknown[]) => Array.isArray(entry) && typeof entry[0] === 'string' && Number.isSafeInteger(entry[1])))
      crew.human = state.human
    }
    restoreMessages(crew, reports.get(owner)!, state)
    restoreGroups(run, owner, crew, state, legacy)
    for (const u of run.ships.filter((u) => u.owner === owner)) {
      for (const s of u.weapons) {
        if (s.fireAt) {
          check(s.key !== identity(u))
          continue
        }
        if (s.group) check(crew.groups.get(s.group)?.members.includes(u.id))
        if (s.key) check(run.entity(s.target, owner, s.key) && s.key !== identity(u))
      }
    }
  }
  if (data.rules < 16) {
    for (const crew of run.crews.values())
      for (const card of crew.weaponAlerts.slice()) retire(run, card, 'Targeting rules updated')
    prepareWeapons(run)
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
    Reflect.deleteProperty(group, 'alwaysRecharge')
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
    for (const { remaining } of [operation, ...operation.queue]) {
      if (remaining === undefined) continue
      check(remaining && typeof remaining === 'object' && !Array.isArray(remaining))
      for (const [ship, left] of Object.entries(remaining))
        check(/^S\d+$/.test(ship) && typeof left === 'number' && time(left))
    }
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
