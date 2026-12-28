import { groups, rays, type Cell } from '../board'
import type { Setup, Policy } from '../config'
import type { Ship, Fleet } from '../simulation/state'
import { arrivals, type Burn, type Arrival } from './motion'
import { transfer } from './transfers'
export type Beam = { source: string; d: number; power: number; pay: Record<string, number> }
export type Plan = { beams: Beam[] } | Burn
export type Shot = Beam & { key: string; origin: Cell; path: Cell[]; first?: string; heal: boolean }
export type Active = Shot & { left: number; next: number }
export type Work = {
  key: string
  beam?: Beam
  first?: string
  goal: number
  stage: 'brake' | 'charge' | 'delay' | 'ready' | 'held'
  next: number
  final?: boolean
  policy: Policy
}
export type Event = {
  kind:
    | 'action'
    | 'brake'
    | 'charge'
    | 'ready'
    | 'release'
    | 'idle'
    | 'launch'
    | 'spend'
    | 'move'
    | 'damage'
    | 'heal'
    | 'rest'
    | 'refund'
    | 'lost'
    | 'reject'
    | 'destroy'
    | 'hold'
  id: string
  schedule?: { work?: Work; move?: Arrival; eta: number; period: number }
  ended?: string[]
  uid: string
  at: number
  key: string
  delta: number
  after: number
  charge: number
  p: Cell
  amount: number
  shot?: Shot
  note?: string
  source?: string
}
export type RecordEvent = (
  kind: Event['kind'],
  u: Pick<Ship, 'id' | 'e' | 'p' | 'charge'>,
  key: string,
  delta?: number,
  amount?: number,
  note?: string,
  shot?: Shot,
) => void
export function resolve(
  snapshot: Ship[],
  plans: Plan[],
  s: Setup,
  tick: number,
  previous: Active[] = [],
  practice = false,
  settling = false,
  teams: Record<string, Fleet> = {},
) {
  const r = s.rules,
    start = (tick - 1) * r.tick,
    end = start + r.tick
  const ships = snapshot.map((u) => ({ ...u, nav: u.nav && { ...u.nav }, work: u.work && { ...u.work } }))
  const units = new Map(ships.map((u) => [u.id, u]))
  const active = previous.map((b) => ({ ...b }))
  const events: Event[] = [],
    moves: Arrival[] = [],
    idle: Ship[] = []
  const stopping = new Set<Ship>()
  const sources = new Map(active.map((b) => [b.key, b.source]))
  let at = start
  const record: RecordEvent = (kind, u, key, delta = 0, amount = Math.abs(delta), note, shot) => {
    u.e += delta
    events.push({
      kind,
      id: u.id,
      key,
      uid: tick + '.' + events.length,
      at,
      delta,
      after: u.e,
      amount,
      p: u.p,
      charge: u.charge,
      note,
      shot,
      source: sources.get(key),
    })
  }
  const work = new Map<string, Ship[]>()
  function register(u: Ship, w: Work) {
    u.work = w
    const list = work.get(w.key) ?? []
    list.push(u)
    work.set(w.key, list)
  }
  const period = (u: Ship) => r.floor + Math.ceil(((r.charge - r.floor) * r.xpScale) / (r.xpScale + u.xp))
  function prep(u: Ship, w: Work) {
    const missing = w.goal - u.charge
    if (missing > 0) {
      if (w.beam && missing >= u.e && w.policy === 'hold') {
        w.stage = 'held'
        w.next = end
        record('hold', u, w.key, 0, 0, 'Hold Fire · missing ' + missing)
        return
      }
      if (u.e > 1 || (w.beam && w.policy === 'last')) {
        w.stage = 'charge'
        w.next = at + period(u)
        return
      }
      record('hold', u, w.key, 0, 0, 'Reserve protected · missing ' + missing)
    }
    if (!w.beam) {
      u.work = undefined
      if (u.direct) u.direct = { field: 'hold', value: '' }
      record('ready', u, w.key, 0, 0, 'Charged · ' + u.charge)
    } else {
      w.stage = 'delay'
      w.next = at + r.launch
    }
  }
  const busy = new Set<string>()
  const keyOf = (id: string) => tick + '-' + id
  function commitPolicy(u: Ship, w: Work) {
    const team = teams[u.id[0]]
    w.policy = u.policy.fire ?? team?.policy.fire ?? (team && s.doctrineFire[team.doctrine]) ?? s.fire
    if (w.policy !== 'adaptive' || !w.beam) return
    const target = units.get(w.first ?? '')
    const kill = target && target.id[0] !== u.id[0] && target.e === u.charge + u.e
    w.policy = !target ? 'hold' : kill ? 'last' : 'safe'
    record(
      'ready',
      u,
      w.key,
      0,
      0,
      'Adaptive Fire · ' +
        (!target
          ? 'hold on shortage, empty ray'
          : kill
            ? 'sacrifice authorized for exact kill'
            : 'reduce on shortage to preserve hull'),
    )
  }
  function begin(u: Ship, goal: number, key: string, beam?: Beam) {
    const first = beam
      ? rays[units.get(beam.source)!.p.i][beam.d].map((p) => ships.find((a) => a.p.i === p.i)).find(Boolean)
      : undefined
    const w: Work = {
      key,
      goal,
      beam,
      first: first?.id,
      policy: u.policy.fire ?? s.fire,
      stage: 'brake',
      next: at + r.brake,
    }
    commitPolicy(u, w)
    register(u, w)
    if (u.heading === undefined) prep(u, w)
    else record('brake', u, key, 0, 0, 'Braking until ' + w.next)
  }
  let links: Ship[][] | undefined
  const connected = (ids: string[]) =>
    ids.length === 1 || (links ??= groups(ships)).some((g) => ids.every((id) => g.some((u) => u.id === id)))
  if (!settling) {
    for (const u of ships)
      if (u.work) {
        busy.add(u.id)
        const w = u.work
        register(u, w)
        commitPolicy(u, w)
        if (w.final && w.policy !== 'last') {
          w.final = false
          w.stage = 'held'
        }
        if (w.stage === 'held') prep(u, w)
      }
    const identity = (p: Plan) => ('members' in p ? p.members[0] : p.beams[0]?.source)
    for (const plan of [...plans].sort((a, b) => (identity(a) < identity(b) ? -1 : 1))) {
      const beams = 'beams' in plan ? plan.beams : []
      const members =
        'members' in plan
          ? plan.members
          : [...new Set(beams.flatMap((b) => [b.source, ...Object.keys(b.pay)]))]
      const key = keyOf([...members].sort().join('.'))
      if (!members.length || members.some((id) => busy.has(id) || !units.has(id))) continue
      const group = members.map((id) => units.get(id)!)
      members.forEach((id) => busy.add(id))
      const assigned = new Set<string>()
      const valid =
        connected(members) &&
        new Set(members).size === members.length &&
        beams.every((b) => {
          const ids = new Set([b.source, ...Object.keys(b.pay)])
          if ([...ids].some((id) => assigned.has(id) || units.get(id)!.charge > (b.pay[id] ?? 0)))
            return false
          ids.forEach((id) => assigned.add(id))
          return (
            Number.isInteger(b.d) &&
            b.d >= 0 &&
            b.d < 6 &&
            b.power > 0 &&
            Object.values(b.pay).every((n) => Number.isSafeInteger(n) && n > 0) &&
            Object.values(b.pay).reduce((a, n) => a + n, 0) === b.power
          )
        })
      if (!valid) {
        for (const u of group)
          record(
            'reject',
            u,
            key,
            0,
            0,
            'Invalid link, direction or contribution · discharge all stored power',
          )
      } else if ('members' in plan) {
        const time = Math.max(
          ...group.map((u) => (u.heading === undefined ? r.accelerate : u.heading === plan.d ? 0 : r.turn)),
        )
        moves.push({ ...plan, key, at: start + r.travel + time + (plan.cruise ? 0 : r.decelerate) })
      } else
        for (const b of beams) {
          for (const id of new Set([b.source, ...Object.keys(b.pay)]))
            begin(units.get(id)!, b.pay[id] ?? 0, key + '/' + b.source, b)
        }
    }
    for (const u of ships) {
      const key = keyOf(u.id)
      if (!moves.some((m) => m.members.includes(u.id))) u.wait = undefined
      if (!busy.has(u.id)) {
        if (u.choice?.prime) begin(u, u.choice.prime, key)
        else if (u.direct?.field === 'charge') begin(u, +u.direct.value, key)
        else if (u.direct?.field === 'hold')
          record('hold', u, key, 0, 0, 'Awaiting orders · ' + u.charge + ' stored')
        else {
          idle.push(u)
          record('idle', u, key, 0, 0, 'Recharge Energy')
          u.direct = undefined
        }
        if (!u.work && u.heading !== undefined) {
          stopping.add(u)
          record('brake', u, key, 0, 0, 'Braking')
        }
      }
      const w = u.work
      const move = moves.find((m) => m.members.includes(u.id))
      const needed = w ? Math.max(0, w.goal - u.charge) : 0
      const eta = w
        ? w.stage === 'delay'
          ? w.next
          : w.next + (needed - Number(w.stage === 'charge')) * period(u) + (w.beam ? r.launch : 0)
        : 0
      record(
        'action',
        u,
        w?.key ?? move?.key ?? key,
        0,
        0,
        move
          ? 'Arrival scheduled ' + move.at
          : w
            ? 'Preparing ' + w.goal + ' · ' + w.stage + (w.stage === 'held' ? '' : ' · estimated @' + eta)
            : u.status,
      )
      events.at(-1)!.schedule = { work: w && { ...w }, move, eta, period: period(u) }
    }
  }
  function removeDead() {
    for (const u of ships)
      if (!u.e && units.has(u.id)) {
        units.delete(u.id)
        record(
          'destroy',
          u,
          u.work?.key ?? keyOf(u.id),
          0,
          u.charge,
          u.work?.beam ? 'Interrupted before launch' : 'Destroyed',
        )
        u.charge = 0
        u.work = undefined
      }
  }
  function launch(list: Ship[], b: Beam, key: string) {
    const source = units.get(b.source)
    const complete = new Set([b.source, ...Object.keys(b.pay)]).size === list.length
    if (complete && list.every((u) => u.e) && list.some((u) => u.work!.stage !== 'ready')) return
    if (
      !source ||
      !complete ||
      list.some((u) => !u.e || u.work?.key !== key) ||
      !connected(list.map((u) => u.id))
    ) {
      for (const u of list)
        if (u.e) {
          record('reject', u, key, 0, 0, 'Volley interrupted · contributor or link lost')
          u.work = undefined
          u.direct = undefined
        }
      work.delete(key)
      return
    }

    const pay: Record<string, number> = {}
    for (const u of list) {
      const n = u.charge + Number(!!u.work!.final)
      if (n) pay[u.id] = n
    }
    const power = Object.values(pay).reduce((n, a) => n + a, 0)
    if (power) {
      const first = source.work!.first
      const shot = {
        ...b,
        key,
        power,
        pay,
        origin: source.p,
        path: rays[source.p.i][b.d],
        first,
        heal: first?.[0] === source.id[0],
      }
      active.push({ ...shot, next: at + r.interval, left: power })
      sources.set(key, source.id)
      record('launch', source, key, 0, power, power < b.power ? 'Reduced from ' + b.power : undefined, shot)
    } else record('reject', source, key, 0, 0, 'No safe power')
    for (const u of list) {
      u.charge = 0
      record('release', u, key, u.work!.final ? -1 : 0, pay[u.id] ?? 0)
      u.work = undefined
      u.direct = undefined
    }
    work.delete(key)
  }
  // Absolute deadlines are the queue. No iteration over unoccupied subticks.
  while (true) {
    let next = stopping.size ? start + r.brake : end
    for (const m of moves) if (m.at >= at) next = Math.min(next, m.at)
    for (const b of active) if (b.left) next = Math.min(next, b.next)
    for (const list of work.values())
      for (const { work: w } of list) if (w && w.stage !== 'ready') next = Math.min(next, w.next)
    if (next >= end) break
    at = next
    if (at === start + r.brake) {
      for (const u of stopping)
        if (u.e) {
          u.heading = undefined
          record('ready', u, keyOf(u.id), 0, 0, 'Stopped')
        }
      stopping.clear()
    }
    for (const list of work.values())
      for (const u of list) {
        const w = u.work
        if (!w || w.next !== at || w.stage === 'ready') continue
        if (w.stage === 'brake') {
          u.heading = undefined
          record('ready', u, w.key, 0, 0, 'Stopped')
          prep(u, w)
        } else if (w.stage === 'delay') {
          w.stage = 'ready'
        } else if (w.stage === 'charge') {
          if (w.policy === 'hold' && w.beam && w.goal - u.charge >= u.e) {
            prep(u, w)
            continue
          }
          if (u.e > 1) {
            u.charge++
            record('charge', u, w.key, -1)
            prep(u, w)
          } else if (w.beam && w.policy === 'last') {
            w.final = true
            w.stage = 'delay'
            w.next = at + r.launch
          } else prep(u, w)
        }
      }
    const batch = moves.filter((m) => m.at === at)
    if (batch.length)
      for (const { u, a, p, note } of arrivals(batch, units, s, tick, at)) {
        if (!p) {
          u.status = 'Blocked · no cost'
          record('reject', u, a.key, 0, 0, u.status + ' ' + (note ?? ''))
        } else {
          record('spend', u, a.key, -1)
          if (u.e) {
            u.p = p
            u.status = u.nav ? 'Executing' : 'Move completed'
            record('move', u, a.key, 0, 0, note)
          }
        }
      }
    removeDead()
    links = undefined
    // Keep one connectivity snapshot through simultaneous releases, including sacrifices.
    if ([...work.values()].some((list) => list.length > 1 && list.every((u) => u.work?.stage === 'ready')))
      links = groups(ships)
    for (const [key, list] of work) {
      const beam = list.find((u) => u.work?.beam)?.work?.beam
      if (beam) launch(list, beam, key)
    }
    removeDead()
    const due = active.filter((b) => b.left && b.next === at)
    if (due.length) {
      transfer(due, ships, s, at, record)
      const ended = due.filter((b) => !b.left).map((b) => b.key)
      if (ended.length) events.at(-1)!.ended = ended
    }
    removeDead()
    at++
  }
  at = end - 1
  for (const u of idle) if (u.e) record('rest', u, keyOf(u.id), 1)
  for (const u of ships) if (!u.work && !moves.some((m) => m.members.includes(u.id))) u.heading = undefined
  const living = ships.filter((u) => u.e),
    fleets = new Set(living.map((u) => u.id[0]))
  const remaining = active.filter((b) => b.left)
  const terminal = !practice && (fleets.size < 2 || tick >= s.limit)
  const result =
    !terminal || remaining.length
      ? ''
      : !fleets.size
        ? 'Mutual destruction'
        : fleets.size === 1
          ? living[0].id[0]
          : 'Stalemate'
  return { ships: living, events, result, active: remaining, settling: terminal }
}
