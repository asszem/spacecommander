import { reportPowerBlock, systems, speed, accrue, powerDeadline, distribute } from './components'
import { shipStats } from './startingPower'
import { ai, ships, selectedBalance, type Balance, type ShipType } from '../config'
import { rotate, weaponDeadline, trackingDeadline } from './tracking'
import { beamDuration, prepareWeapons, resolveWeapons, type Beam } from './lasers'
import {removeLost} from './destruction'
import type { Shot, WeaponAlert } from './weaponOrders'
import { Players, identity, type Roster } from './players'
import { attachReport, detachReport, groupReply } from './groupAlerts'
import { synchronize, type Operation } from './groupOperations'
import { cells, width, height, step, neighbors, type Cell } from '../board'
import { defaults, match } from '../config'
import { accountWait, duration, intervalLabel, reportWait, retryObstacle } from './obstruction'
import { applyDetour, findPath, recalculateRoute } from './detour'
import { resolveMoves } from './arrivals'
import type { Arrival } from '../combat/motion'
import { coordinateCrossings, reserveApproaches } from './formation'
import type { Ship } from './state'

export const headings = [
  'east',
  'northeast',
  'northwest',
  'west',
  'southwest',
  'southeast',
  'north',
  'south',
  'detour',
]
export type Order = {
  omit?: string[]
  targetKey?: string
  groupSender?: string
  d: number
  left: number
  path?: Cell[]
  entityId?: string
  goal?: Cell
  formation?: { claimed: boolean; members?: string[] }
  follow?: string
  tracked?: Cell
  patrol?: Cell[]
  approach?: number
  recalculate?: boolean
  currentMark?: boolean
  origin?: Cell
  trail?: Cell[]
  marks?: boolean[]
  past?: boolean[]
}
export type Pilot = Ship & ReturnType<typeof systems> & {
  type?: string
  battery: number
  maxCharge: number
  chargeTarget?: number
  weapons: Shot[]
  weaponHeld?: boolean
  awaitingHeading?: boolean
  tracking?: { order: number; at: number; facing: number; work: number }
  turnWork?: number
  facing: number
  rotation: number
  owner: number
  name?: string
  duty?: string
  personal?: Operation
  queue: Order[]
  action?: {
    kind: 'move' | 'brake' | 'rest' | 'yield' | 'retry'
    elapsedMs?: number
    reportEveryMs?: number
    searching?: boolean
    start: number
    at: number
    move?: Arrival
    to?: Cell
  }
  interrupt?: Order[]
  powerBlock?: string
  vertical?: number
  next?: number
  held?: boolean
  rest?: boolean
  report?: Report
}
export type Report = {
  weapon?: WeaponAlert
  members?: Report[]
  ship: Pilot
  order: Order
  text: string
  ref: string
  answered?: string
  choices: string[]
  at: number
}
export type Layout = {
  balance?: Balance
  roster?: Roster
  ships: { owner?: number; id: string; i: number; e: number; charge?: number; maxCharge?: number; maxHull?: number; maxShield?: number; type?: string }[]
  rocks: number[]
  seed: string
  seconds?: number
  lastRock?: number
  objectIds?: string[]
  ms: number
}
const center = cells.reduce((best, p) => {
  const dist = (a: Cell) => Math.hypot(a.x - width / 2, a.y - height / 2)
  return dist(p) < dist(best) ? p : best
})
export function fresh(): Layout {
  return {
    ships: [{ id: 'S1', i: center.i, e: ships.battery }],
    rocks: [],
    seed: match.seed,
    objectIds: [],
    ms: match.tickMs,
  }
}
export function batteryCapacity(ship: Layout['ships'][number] | undefined, base: number) {
  return ship?.type ? Math.max(ship.e, base) : base
}

export function pilot(ship: Layout['ships'][number], rules = ships): Pilot {
  const { id, i, e, type, maxCharge = rules.laser, charge = maxCharge, owner = 1 } = ship
  const battery = batteryCapacity(ship, rules.battery)
  return {
    id, owner, type, battery,
    p: cells[i],
    e: Math.min(e, battery), ...systems(rules, ship),
    maxCharge, chargeTarget: maxCharge, charge, weapons: [], awaitingHeading: true, facing: 0, rotation: 0,
    xp: 0,
    weights: { aggression: 0, cohesion: 0 },
    policy: {},
    queue: [],
  }
}
export const describe = (o: Order) =>
  o.follow
    ? 'Follow ' + o.follow
    : o.patrol
      ? 'Patrol ' +
        (o.origin && o.patrol.length === 1 ? hex(o.origin) + ' ↔ ' : '') +
        o.patrol.map(hex).join(' ↔ ') +
        (o.path?.length
          ? ' · next ' + hex(o.path[o.marks!.indexOf(true)] ?? o.path.at(-1)!) + ' · ' + o.left + ' hexes'
          : '')
      : o.goal
        ? 'Travel to ' + hex(o.goal)
        : o.left + ' ' + (o.left === 1 ? 'hex' : 'hexes') + ' ' + headings[o.d]
type Cursor = Pick<Pilot, 'p' | 'next' | 'vertical'>
function direction(c: Cursor, o: Order, k: number) {
  if (o.path) return neighborsDirection(c.p, o.path[k])
  if (o.d < 6) return o.d
  const east = c.vertical === o.d ? c.next === 1 : c.p.x <= width / 2
  return o.d === 6 ? (east ? 1 : 2) : east ? 5 : 4
}
function neighborsDirection(a: Cell, b: Cell) {
  return [0, 1, 2, 3, 4, 5].find((d) => step(a, d) === b)!
}
function advance(c: Cursor, p: Cell, d: number) {
  c.next = p.x > c.p.x ? -1 : 1
  c.vertical = d
  c.p = p
}
export function trace(u: Pilot, orders: Order[]) {
  const c: Cursor = { p: u.p, next: u.next, vertical: u.vertical }
  const route: Cell[] = []
  for (const o of orders) {
    if (o.path) {
      route.push(...o.path)
      if (o.path.length) advance(c, o.path.at(-1)!, 8)
      continue
    }
    for (let k = 0; k < o.left; k++) {
      const p = step(c.p, direction(c, o, k))
      if (!p) return { route, edge: true, cursor: c }
      route.push(p)
      advance(c, p, o.d)
    }
  }
  return { route, edge: false, cursor: c }
}
export const hex = (p: Cell) => 'H' + (p.i + 1)
export const persistent = (o: Order) => !!(o.follow || o.patrol)
const rules = defaults.rules
export class Run extends Players {
  profile = structuredClone(ai.commander)
  now = 0
  paused = false
  awaitingStart = false
  completedOrders = 0
  hexesTravelled: number | undefined = 0
  systems = {...ships}
  laser = {...rules}
  nextShot = 1
  // Transient emissions survive advances that expire the visual beams.
  emissions?: { type?: string; hit: boolean; target?: string }[]
  wrecks: { x: number; y: number; i: number; at: number; owner: number }[] = []
  beams: Beam[] = []
  asteroids: Record<number,number> = {}
  rockEnergy(i:number) { return this.asteroids[i] ?? this.laser.asteroid }
  get rocks(){return this.layout.rocks.filter(i=>this.rockEnergy(i)>0)}
  get objects(){return this.layout.objectIds!.filter((_,j)=>this.rockEnergy(this.layout.rocks[j])>0)}
  get liveLayout(){return {...this.layout,rocks:this.rocks,objectIds:this.objects}}

  constructor(layout: Layout) {
    super(layout)
    layout.balance ??= selectedBalance()
    layout.objectIds = layout.rocks.map((_, i) => layout.objectIds?.[i] ?? 'O' + (i + 1))
    this.ships = layout.ships.map(ship => pilot(ship))
    this.schedule()
  }
  mobility(u: { type?: string }) {
    const rows = this.layout.balance!
    return u.type && Object.hasOwn(rows, u.type) ? rows[u.type] : rows.default
  }
  alertRevision = 0
  addShip(i: number, owner = this.active, type?: ShipType) {
    if (!this.paused || !this.crews.has(owner) || !cells[i] || this.layout.rocks.includes(i) ||
      this.ships.some(u => u.p.i === i) || this.layout.ships.some(s => s.i === i)) throw Error('Invalid placement.')
    const player = this.players.find(p => p.id === owner)!
    const n = (player.lastShip ?? this.layout.ships.filter(s => (s.owner ?? 1) === owner).length) + 1
    if (player.lastShip !== undefined) player.lastShip = n
    const ship = { owner, id: 'S' + n, i, e: this.systems.battery, ...(type && shipStats(type)) }
    this.layout.ships.push(ship)
    for (const p of this.players) if (p.id !== owner) p.contacts.push(identity(ship))
    this.ships.push(pilot(ship, this.systems))
    this.schedule(true)
  }
  removePlayer(id: number) {
    const index = this.players.findIndex(p => p.id === id)
    if (index < 0 || !this.paused || this.players.length === 1) throw Error('Cannot remove this player.')
    this.players.splice(index, 1)
    this.crews.delete(id)
    this.wrecks = this.wrecks.filter(wreck => wreck.owner !== id)
    this.layout.ships = this.layout.ships.filter(s => (s.owner ?? 1) !== id)
    this.ships = this.ships.filter(u => u.owner !== id)
    if (this.active === id) this.switchTo(this.players[index % this.players.length].id)
    this.schedule()
  }
  entity(id: string, owner = this.active, key = this.targetKey(id, owner)) {
    const i = this.layout.objectIds!.indexOf(id)
    return i < 0 ? this.ships.find(u => identity(u) === key)?.p : this.rockEnergy(this.layout.rocks[i]) ? cells[this.layout.rocks[i]] : undefined
  }
  obstacle(p: Cell, u: Pilot) {
    if (this.rocks.includes(p.i)) return 'Asteroid'
    const other = this.ships.find(v => v !== u && v.p === p)
    return other && this.label(other, u.owner)
  }
  teammate(u: Pilot, p: Cell) {
    const formation = u.queue[0]?.formation
    return formation && this.ships.find((v) => v !== u && v.p === p && v.queue[0]?.formation === formation)
  }
  search(u: Pilot, start: Cell, end: Cell, adjacent = false, throughTeam = false) {
    return findPath(
      start,
      (p) => adjacent ? neighbors[end.i].includes(p) : p === end,
      (p) => !this.obstacle(p, u) || (throughTeam && !!this.teammate(u, p)),
    )
  }
  // Also used on a disposable order for previews.
  plan(u: Pilot, o: Order, start = u.p) {
    let path: Cell[] = []
    if (o.patrol) {
      const marks: boolean[] = []
      let from = start
      for (const [i, end] of o.patrol.entries()) {
        // Let a column follow its front ship instead of routing every
        // follower around teammates that are about to vacate their cells.
        const leg = this.search(u, from, end, false, !!o.formation)
        if (!leg) return this.problem(u, end)
        path.push(...leg)
        marks.push(...leg.map((_, j) => j === leg.length - 1))
        if (i === 0 && o.patrol.length > 1) o.approach = leg.length
        from = end
      }
      if (path.length === (o.approach ?? 0)) return 'Choose distinct patrol endpoints.'
      o.marks = marks
      o.past = []
      o.trail = []
      o.origin = start
    } else {
      const end = o.follow ? this.entity(o.follow, u.owner, o.targetKey) : o.goal
      if (!end) return 'We have lost contact with the target.'
      const surround = o.formation && start !== end && (o.formation.claimed || !!this.obstacle(end, u))
      const adjacent = surround || !!o.follow || (!!o.entityId && this.entity(o.entityId, u.owner, o.targetKey) === end)
      const leg = this.search(u, start, end, adjacent) ?? (o.formation && this.search(u, start, end, adjacent, true))
      if (!leg && o.formation) return 'We cannot reach a free hex next to ' + hex(end) + '.'
      if (!leg) return o.follow ? 'We cannot reach a hex next to the target.' : this.problem(u, end)
      o.tracked = end
      path = leg
    }
    o.path = path
    o.left = path.length
  }
  problem(u: Pilot, end: Cell) {
    const block = this.obstacle(end, u)
    if (!block) return 'We cannot reach ' + hex(end) + '.'
    return (block === 'Asteroid' ? 'An asteroid' : block) + ' is blocking ' + hex(end) + '.'
  }
  detour(u: Pilot) {
    const o = u.queue[0]
    if (o.patrol && o.path) {
      for (const [i, p] of o.path.entries()) {
        const leg = this.search(u, u.p, p)
        if (leg?.length) return [...leg, ...o.path.slice(i + 1)]
        if (o.marks![i]) break
      }
      return
    }
    if (o.patrol || o.follow || o.goal) {
      const copy = { ...o }
      if (!this.plan(u, copy)) return copy.path
      return
    }
    const { route, edge } = trace(u, [o])
    if (!edge && route.length) return this.search(u, u.p, route.at(-1)!)
  }
  resolveReport(u: Pilot, answer: string) {
    if (!u.report) return
    const card = u.report
    this.alertRevision++
    if (!detachReport(u)) return
    card.answered = answer
    this.crews.get(u.owner)!.unread.delete(card)
    this.crews.get(u.owner)!.released.set(card.ref, this.now + match.reportCooldown)
  }
  private obstructed(u: Pilot, reason: string, to?: Cell) {
    const peer = to && this.teammate(u, to)
    // A member parked on the perimeter may already have finished its order.
    const { goal, formation } = u.queue[0]
    const crowded = !to && goal && formation?.members && this.ships.some((v) =>
      v !== u && formation.members!.includes(v.id) && neighbors[goal.i].includes(v.p))
    if (!retryObstacle(u, this.now, false, !!(peer || crowded))) this.block(u, reason)
    else if (u.action?.kind === 'retry') u.action.to = peer?.p
  }
  private block(u: Pilot, reason: string, choices?: string[]) {
    let i = 1
    const crew = this.crews.get(u.owner)!
    const active = this.alerts(u.owner)
    while (active.some((r) => r.ref === 'A' + i) || (crew.released.get('A' + i) ?? 0) > this.now) i++
    const order = u.queue[0]
    u.heading = undefined
    const opening = u.action?.kind === 'retry'
      ? `Captain, we have been waiting for ${duration(u.action.elapsedMs!)} at ${hex(u.p)}.`
      : `Captain, we have stopped at ${hex(u.p)}.`
    const text =
      `${opening} ${reason} We have ${u.e} energy left. ` +
      `Our current order is “${describe(order)}”. ` +
      'How should we proceed?'
    u.action = undefined
    const card = attachReport(active, {
      ship: u,
      order,
      text: order.groupSender ? `${hex(u.p)} · ${u.e} energy · ${describe(order)}. ${reason}` : text,
      ref: 'A' + i,
      at: this.now,
      choices: choices ?? ['Wait', 'Navigate', 'Cancel'],
    })
    this.alertRevision++
    if (!active.includes(card)) crew.events.push(card)
    if (this.active !== u.owner) crew.unread.add(card)
  }
  private findWay(u: Pilot) {
    if (applyDetour(this, u)) return true
    if (!retryObstacle(u, this.now, true)) this.block(u, 'We searched for another route, but the way is still blocked.')
    return false
  }
  answer(r: Report, reply: string, reportEveryMs = 0) {
    if (r.ship.owner !== this.active || !this.ships.includes(r.ship) || r.ship.report !== r || r.ship.queue[0] !== r.order) return 'That alert has expired, Captain.'
    if (r.members) return groupReply(this, r, reply, reportEveryMs, (u) => this.answerOne(u, reply, reportEveryMs))
    return this.answerOne(r.ship, reply, reportEveryMs)
  }
  private answerOne(u: Pilot, reply: string, reportEveryMs: number) {
    const o = u.queue[0]
    if (o.entityId && (reply === 'move' || reply === 'follow')) {
      const id = o.entityId,
        goal = this.entity(id)
      if (!goal) return 'We cannot locate the target. Please select Stop.'
      this.resolveReport(u, reply)
      return this.issue(
        u,
        [{ d: 8, left: 0, groupSender: o.groupSender, ...(reply === 'move' ? { entityId: id, goal } : { follow: id }) }],
        'replace',
      )
    }
    if (reply === 'stop' || reply === 'cancel') return this.issue(u, [], 'replace', reply === 'stop')
    if (reply === 'wait') {
      this.resolveReport(u, reply)
      u.action = { kind: 'retry', start: this.now, at: this.now + this.laser.tick, elapsedMs: 0, reportEveryMs }
      this.schedule()
      const reports = reportEveryMs ? " I'll report back every " + intervalLabel(reportEveryMs) + " if it's still blocked." : ''
      return u.id + " · Understood, Captain. I'll wait for the route to clear and resume automatically." + reports
    }
    if (reply === 'navigate') {
      this.resolveReport(u, 'Find way')
      const found = this.findWay(u)
      this.schedule()
      return u.id + ' · ' + (found
        ? 'Yes, Captain. We found an open route and will continue the order.'
        : 'Yes, Captain. We will look for an open route and report back if the way stays blocked.')
    }
    return 'That reply is unavailable, Captain.'
  }
  recalculateRoutes(members: string[]) {
    const pilots = this.fleet.filter((u) =>
      members.includes(u.id) && u.queue.length && !u.held && !u.rest && !u.interrupt &&
      (!u.report || u.report.choices.includes('Navigate')))
    for (const u of pilots) {
      this.resolveReport(u, 'recalculate route')
      u.queue[0].recalculate = true
      // Finish a step already in flight before using the new starting hex.
      if (u.action?.kind !== 'brake' && !(u.action?.move && this.now > u.action.start)) u.action = undefined
    }
    if (pilots.length) this.schedule()
    return pilots.map((u) => u.id)
  }
  private batching = false
  batch<T>(commit: () => T) {
    if (this.batching) return commit()
    // All members must have the order before the first route is planned.
    this.batching = true
    try {
      return commit()
    } finally {
      this.batching = false
      this.schedule()
    }
  }
  issue(u: Pilot, orders: Order[], mode: 'append' | 'replace' | 'replaceAll', hold = false) {
    if (u.owner !== this.active || !this.ships.includes(u)) return 'You can only command your own ships.'
    return this.applyOrders(u, orders, mode, hold)
  }
  private applyOrders(u: Pilot, orders: Order[], mode: 'append' | 'replace' | 'replaceAll', hold = false) {
    for (const order of orders) {
      const id = order.follow ?? order.entityId
      if (id) order.targetKey = this.targetKey(id, u.owner)
    }
    if (mode === 'append' && u.personal) {
      u.personal.queue.push(...orders)
      return u.id + ' · I will carry out this order after group orders.'
    }
    const urgent = mode !== 'append'
    // Keep the committed step until arrival. Later submissions must survive braking.
    if (mode === 'replaceAll') u.queue.splice(1)
    const active = u.queue[0]
    const behind = u.queue.some(persistent)
    if (urgent) {
      this.resolveReport(u, orders.length ? 'replaced' : hold ? 'stop' : 'cancel')
      u.held = hold
      u.rest = false
      u.wait = undefined
      const a = u.action
      if (a?.move && this.now > a.start) u.interrupt = orders
      else {
        u.queue.splice(0, 1, ...orders)
        if (a?.kind !== 'brake') u.action = u.heading === undefined ? undefined : this.brake()
        u.heading = undefined
      }
    } else {
      // A stop can still be finishing its committed step with an empty replacement.
      if (!active || (u.interrupt?.length === 0 && u.queue.length === 1)) u.held = hold
      u.queue.push(...orders)
    }
    if (!this.batching) this.schedule()
    return (
      u.id +
      ' · ' +
      (!orders.length
        ? hold
          ? 'Yes, Captain. We will stop. Resume the queue with ' + u.id + ' resume.'
          : 'Yes, Captain. We will cancel the order.'
        : 'Yes, Captain. We will ' +
          orders
            .map((order) => {
              if (order.entityId)
                return (
                  'travel to ' +
                  hex(order.goal!) +
                  ' and stop adjacent if ' +
                  order.entityId +
                  ' is still there'
                )
              if (order.patrol)
                return (
                  'patrol ' +
                  (order.patrol.length === 1 ? 'from our starting hex to ' : 'between ') +
                  order.patrol.map(hex).join(' and ')
                )
              if (order.follow) return 'follow ' + order.follow
              if (order.goal) return 'travel to ' + hex(order.goal)
              return 'travel ' + describe(order)
            })
            .join(',\nthen ') +
          '.' +
          (urgent && active
            ? mode === 'replaceAll'
              ? ' We have cleared our queue and replaced the previous order.'
              : ' This replaces our previous order, “' + describe(active) + '”.'
            : behind
              ? ' We have queued this behind a continuous order. Use ! to replace it and clear the queue.'
              : u.held
                ? ' We will wait for you to resume the queue.'
                : u.queue.includes(orders[0]) || u.report
                  ? active
                    ? ' We will carry this out after our earlier orders.'
                    : ''
                  : ' We are already there.'))
    )
  }
  private brake(): Pilot['action'] {
    return { kind: 'brake', start: this.now, at: this.now + this.laser.brake }
  }
  schedule(edited = false) {
    if (this.batching) return
    const waiting = this.ships.filter((u) => u.action?.reportEveryMs !== undefined)
    this.batching = true
    try {
      const sync = () => {
        let changed = false
        for (const [owner, crew] of this.crews) {
          const fleet = this.ships.filter(u => u.owner === owner)
          if (synchronize(this, crew, fleet, (u, orders, held) => this.applyOrders(u, orders, 'replaceAll', held))) changed = true
        }
        return changed
      }
      sync()
      do {
        for (const u of this.ships) this.prepare(u, edited)
      } while (sync())
    } finally {
      this.batching = false
    }
    coordinateCrossings(this.ships, this.rocks, (u) => this.startMove(u), this.systems.movement)
    reserveApproaches(this.ships, this.now)
    prepareWeapons(this)
    for (const ship of this.ships) reportPowerBlock(this,ship)
    for (const [id, crew] of this.crews) reportWait(waiting.filter(u => u.owner === id), crew.events, true)
  }
  private prepare(u: Pilot, edited = false): void {
    const current = u.queue[0]
    const contact = current?.follow ?? current?.entityId
    if (contact?.startsWith('C') && !this.entity(contact, u.owner, current.targetKey) && !u.interrupt) {
      // Finish a committed step, but invalidate obsolete decisions and never redirect to a new contact.
      if (u.action?.move && this.now > u.action.start) return
      if (u.report?.choices.join() === 'Cancel') return
      this.resolveReport(u, 'contact lost')
      return this.block(u, 'We have lost contact with ' + contact + '.', ['Cancel'])
    }
    if (u.report || u.action?.kind === 'brake' || u.interrupt) return
    if (u.queue[0]?.recalculate && !u.action?.move) recalculateRoute(this, u)
    if (u.action?.kind === 'retry') {
      if (u.action.at > this.now && u.action.reportEveryMs === undefined) return
      if (u.action.searching && !this.findWay(u)) return
    }
    const o = u.queue[0]
    const rest = () => {
      if (u.action?.kind !== 'rest') u.action = { kind: 'rest', start: this.now, at: this.now + this.laser.tick }
    }
    if (u.held && u.action?.move && this.now > u.action.start) return
    if (!o || u.held || u.rest) return rest()
    const a = u.action
    if (a?.kind === 'yield' && !o.path && !o.formation?.claimed) return
    // A faster member can finish while this ship is already on its final approach.
    const claimed = o.formation?.claimed && o.path?.at(-1) === o.goal
    const changed = claimed || (o.follow && this.entity(o.follow, u.owner, o.targetKey) !== o.tracked)
    const obstructed = (o.goal || o.patrol || o.follow) && a?.to && this.obstacle(a.to, u) &&
      !this.teammate(u, a.to)?.action?.move
    if (a?.move && !(claimed && a.to === o.goal)) {
      if (!changed && !obstructed) return
      if (!edited && this.now > a.start && !this.rocks.includes(a.to?.i ?? -1)) return
    }
    if (o.goal || o.follow || o.patrol) {
      if (!o.path || changed || (!o.patrol && o.path[0] && this.obstacle(o.path[0], u))) {
        const error = this.plan(u, o)
        if (error) {
          if (o.follow && !this.entity(o.follow, u.owner, o.targetKey)) return this.block(u, error)
          return this.obstructed(u, error)
        }
      }
      if (!o.left && o.entityId && this.entity(o.entityId, u.owner, o.targetKey) !== o.goal) {
        if (u.p !== o.goal) {
          const error = this.plan(u, o)
          if (error) return this.obstructed(u, error)
        } else {
          const current = this.entity(o.entityId, u.owner, o.targetKey)
          return this.block(
            u,
            o.entityId +
              ' has moved away from ' +
              hex(u.p) +
              (current ? ' to ' + hex(current) : ' and is no longer available') +
              '.',
            current ? ['Follow', 'Move', 'Stop'] : ['Stop'],
          )
        }
      }
      if (!o.left) {
        if (o.follow) {
          u.heading = undefined
          return rest()
        }
        if (o.formation) {
          if (u.p === o.goal) o.formation.claimed = true
          u.action = undefined
          u.heading = undefined
        }
        this.completedOrders++
        u.queue.shift()
        return this.prepare(u)
      }
    }
    if (!u.integrity.Engines || u.e < this.systems.movement) {
      u.heading = undefined
      return rest()
    }
    const to = step(u.p, direction(u, o, 0))
    if (!to && a?.reportEveryMs !== undefined) return this.obstructed(u, 'We have reached the edge of the board.')
    if (to && (o.patrol || a?.kind === 'retry' || this.teammate(u, to)) && this.obstacle(to, u)) {
      // Give a moving peer one tick to vacate before changing the route.
      if (a?.kind === 'retry' && a.reportEveryMs === undefined && (this.teammate(u, to) || (o.patrol && o.formation)) &&
          !o.goal && applyDetour(this, u, true)) return this.prepare(u)
      return this.obstructed(u, this.problem(u, to), to)
    }
    this.startMove(u)
  }
  private startMove(u: Pilot) {
    const o = u.queue[0]
    const d = direction(u, o, 0),
      cruise = o.left > 1
    const prep =
      u.heading === undefined
        ? this.laser.accelerate
        : u.heading === d || (o.d >= 6 && o.d < 8 && u.vertical === o.d)
          ? 0
          : this.laser.turn
    const start = this.now + prep
    const travel = Math.ceil((this.laser.travel * 10000) / (speed(u, this.systems) * this.mobility(u).travel))
    const at = start + travel + (cruise ? 0 : this.laser.decelerate)
    const to = step(u.p, d)
    u.action = {
      kind: 'move',
      start,
      at,
      to,
      move: { members: [identity(u)], key: identity(u), d, cruise, at },
    }
  }
  private arrived(u: Pilot, p: Cell) {
    const o = u.queue[0]
    if (o.patrol) {
      let mark = o.marks!.shift()!
      if (o.approach) o.approach--
      else if (!mark && !o.currentMark && o.trail!.at(-1) === p) {
        // A temporary step aside and back is not part of the return leg.
        o.trail!.pop()
        mark = o.past!.pop()!
      } else {
        o.trail!.push(u.p)
        o.past!.push(o.currentMark ?? true)
      }
      o.currentMark = mark
    }
    if (o.formation && p === o.goal) o.formation.claimed = true
    if (this.hexesTravelled !== undefined) this.hexesTravelled++
    advance(u, p, o.d)
    o.path?.shift()
    if (--o.left || o.follow || o.entityId) return
    if (o.patrol) {
      o.path = o.trail!.reverse()
      o.trail = []
      o.marks = o.past!.reverse()
      o.past = []
      o.left = o.path.length
    } else if (!u.interrupt) {
      this.completedOrders++
      u.queue.shift()
    }
  }
  advance(delta: number, afterImpact?: () => boolean) {
    if (this.paused) return
    const end = this.now + Math.floor(delta)
    while (true) {
      const navigation = Math.min(...this.ships.map((u) => u.action?.at ?? Infinity))
      const next = Math.min(
        navigation,
        trackingDeadline(this),
        ...this.ships.map((u) => Math.min(weaponDeadline(this, u), powerDeadline(this, u))),
      )
      if (next > end) break
      accountWait(this.ships, next - this.now, this.layout.ms)
      accrue(this,next-this.now)
      rotate(this,next-this.now)
      this.now = next
      const due = this.ships.filter((u) => u.action?.at === next)
      const results = resolveMoves(this.ships, this.liveLayout, next)
      for (const u of due) {
        const a = u.action!
        // Recheck after every simultaneous arrival has updated the board.
        if (a.kind === 'retry') continue
        u.action = undefined
        if (a.kind === 'rest') {
          u.rest = false
          continue
        }
        if (!a.move) continue
        const p = results.find((v) => v.u === u)?.p
        const o = u.queue[0]
        if (p) {
          u.e -= this.systems.movement
          this.arrived(u, p)
        } else {
          u.heading = undefined
          if (!u.interrupt) {
            if (o.goal || o.follow) o.path = undefined
            else if (a.to) this.obstructed(u, this.problem(u, a.to), a.to)
            else this.block(u, 'We have reached the edge of the board.')
          }
        }
        if (u.interrupt) {
          this.completedOrders++
          u.queue.splice(0, 1, ...u.interrupt)
          u.interrupt = undefined
          if (u.heading !== undefined) u.action = this.brake()
          u.heading = undefined
        }
      }
      for (const u of this.ships) distribute(this,u)
      if (resolveWeapons(this)) {
        removeLost(this, true)
        if (afterImpact?.()) {
          this.schedule()
          return
        }
      }
      this.schedule()
    }
    accountWait(this.ships, end - this.now, this.layout.ms)
    accrue(this,end-this.now)
    rotate(this,end-this.now)
    this.now = end
    this.beams=this.beams.filter(b=>this.now-b.at<beamDuration)
    for (const [id, crew] of this.crews) reportWait(this.ships.filter(u => u.owner === id), crew.events)
  }
}
