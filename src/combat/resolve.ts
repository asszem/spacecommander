import { groups, random, rays, step, type Unit, type Cell } from '../board'
import type { Setup } from '../config'
export type Beam = { source: string; d: number; power: number; pay: Record<string, number> }
export type Plan = { beams: Beam[] } | { members: string[]; d: number }
export type Shot = Beam & { key: string; origin: Cell; path: Cell[]; first?: string; heal: boolean }
export type Event = {
  kind: 'idle' | 'launch' | 'spend' | 'move' | 'damage' | 'heal' | 'rest' | 'refund' | 'lost' | 'reject'
  id: string
  key: string
  delta: number
  after: number
  p: Cell
  amount: number
  shot?: Shot
}
const positive = (n: number) => Number.isSafeInteger(n) && n > 0
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
function split(power: number, shot: Shot) {
  const parts = Object.entries(shot.pay).map(([id, c]) => ({
    id,
    n: Math.floor((power * c) / shot.power),
    rem: (power * c) % shot.power,
  }))
  parts.sort((a, b) => b.rem - a.rem || order(a.id, b.id))
  let extra = power - parts.reduce((sum, p) => sum + p.n, 0)
  for (const p of parts) if (extra-- > 0) p.n++
  return parts.filter((p) => p.n)
}
export function resolve<T extends Unit>(snapshot: T[], plans: Plan[], s: Setup, tick: number) {
  const ships = snapshot.map((u) => ({ ...u }))
  const byId = new Map(ships.map((u) => [u.id, u]))
  const occupied = new Map(ships.map((u) => [u.p.i, u]))
  const component = new Map<string, number>()
  groups(ships).forEach((g, i) => g.forEach((u) => component.set(u.id, i)))
  const events: Event[] = [],
    shots: Shot[] = [],
    moves = new Map<string, Cell>(),
    busy = new Set<string>(),
    reserved = new Set<number>()
  function record(kind: Event['kind'], u: T, key: string, delta = 0, amount = Math.abs(delta), shot?: Shot) {
    u.e += delta
    events.push({ kind, id: u.id, key, delta, after: u.e, p: u.p, amount, shot })
  }
  const rank = (k: string) => random(s.seed, tick, k)
  const candidates = plans
    .map((plan) => {
      const members =
        'beams' in plan
          ? Array.from(new Set(plan.beams.flatMap((b) => [b.source, ...Object.keys(b.pay)]))).sort()
          : plan.members
      const key = tick + '-' + [...members].sort().join('.')
      return { plan, key, members }
    })
    .sort((a, b) => rank(a.key) - rank(b.key) || order(a.key, b.key))
  function accept({ plan, key, members }: (typeof candidates)[number]) {
    if (
      !members.length ||
      members.some((id) => busy.has(id) || !byId.has(id) || component.get(id) !== component.get(members[0]))
    )
      return false
    if ('beams' in plan) {
      const totals = new Map<string, number>()
      const batch: Shot[] = []
      for (const [i, b] of plan.beams.entries()) {
        const origin = byId.get(b.source)!.p,
          path = rays[origin.i][b.d]
        if (!Array.isArray(path) || !positive(b.power)) return false
        let sum = 0
        for (const [id, n] of Object.entries(b.pay)) {
          const total = (totals.get(id) ?? 0) + n
          if (!positive(n) || total > byId.get(id)!.e) return false
          totals.set(id, total)
          sum += n
        }
        if (sum !== b.power) return false
        const first = path.map((p) => occupied.get(p.i)).find(Boolean)?.id
        batch.push({ ...b, key: key + '/' + i, first, origin, path, heal: first?.[0] === b.source[0] })
      }
      shots.push(...batch)
    } else {
      const targets = new Set<number>()
      for (const id of members) {
        const p = step(byId.get(id)!.p, plan.d)
        if (
          !p ||
          reserved.has(p.i) ||
          targets.has(p.i) ||
          (occupied.has(p.i) && !members.includes(occupied.get(p.i)!.id))
        )
          return false
        targets.add(p.i)
      }
      members.forEach((id) => moves.set(id, step(byId.get(id)!.p, plan.d)!))
      targets.forEach((i) => reserved.add(i))
    }
    members.forEach((id) => busy.add(id))
    return true
  }
  for (const c of candidates)
    if (!accept(c))
      for (const id of c.members) {
        const u = byId.get(id)
        if (u) record('reject', u, c.key)
      }
  for (const u of ships) if (!busy.has(u.id)) record('idle', u, tick + '-' + u.id)
  shots.sort((a, b) => rank(a.key) - rank(b.key) || order(a.key, b.key))
  for (const b of shots) record('launch', byId.get(b.source)!, b.key, 0, b.power, b)
  for (const b of shots)
    for (const [id, n] of Object.entries(b.pay).sort()) record('spend', byId.get(id)!, b.key, -n)
  for (const id of moves.keys()) record('spend', byId.get(id)!, tick + '-' + id, -1)
  const refunds: { b: Shot; n: number }[] = []
  for (const b of shots) {
    const source = byId.get(b.source)!,
      target = b.first && byId.get(b.first)
    let left = b.power
    if (target && b.heal && target.e) {
      record('heal', target, b.key, left)
      left = 0
    } else if (target && !b.heal) {
      for (const p of b.path) {
        const victim = occupied.get(p.i)
        if (victim?.e) {
          const hit = Math.min(victim.e, left)
          record('damage', victim, b.key, -hit)
          left -= hit
        }
        if (!left || (s.surplus === 'refund' && victim === target)) break
      }
      if (left && s.surplus === 'refund') {
        refunds.push({ b, n: left })
        left = 0
      }
    }
    if (left) record('lost', source, b.key, 0, left)
  }
  for (const { b, n } of refunds)
    for (const share of split(n, b)) {
      const u = byId.get(share.id)!
      if (u.e) record('refund', u, b.key, share.n)
      else record('lost', u, b.key, 0, share.n)
    }
  for (const [id, p] of moves) {
    const u = byId.get(id)!
    if (u.e) {
      u.p = p
      record('move', u, tick + '-' + id)
    }
  }
  for (const u of ships) if (u.e && !busy.has(u.id)) record('rest', u, tick + '-' + u.id, 1)
  const living = ships.filter((u) => u.e),
    fleets = new Set(living.map((u) => u.id[0]))
  const result = !fleets.size
    ? 'Mutual destruction'
    : fleets.size === 1
      ? living[0].id[0]
      : tick >= s.limit
        ? 'Stalemate'
        : ''
  return { ships: living, events, result }
}
