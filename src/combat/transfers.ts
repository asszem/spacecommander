import { random } from '../board'
import type { Setup } from '../config'
import type { Ship } from '../simulation/state'
import type { Active, Shot, RecordEvent } from './resolve'
function split(power: number, shot: Shot) {
  const parts = Object.entries(shot.pay).map(([id, c]) => ({
    id,
    n: Math.floor((power * c) / shot.power),
    rem: (power * c) % shot.power,
  }))
  parts.sort((a, b) => b.rem - a.rem || (a.id < b.id ? -1 : 1))
  let extra = power - parts.reduce((sum, p) => sum + p.n, 0)
  for (const p of parts) if (extra-- > 0) p.n++
  return parts.filter((p) => p.n)
}
export function transfer(due: Active[], ships: Ship[], s: Setup, at: number, record: RecordEvent) {
  const occupied = new Map(ships.filter((u) => u.e).map((u) => [u.p.i, u]))
  const attacks = new Map<Ship, Active[]>(),
    heals = new Map<Active, Ship>(),
    refunds = new Map<Active, number>()
  function lost(b: Active, n = 1, id = b.source) {
    record('lost', ships.find((u) => u.id === id) ?? { id, p: b.origin, e: 0, charge: 0 }, b.key, 0, n)
  }
  for (const b of due) {
    b.left--
    b.next += s.rules.interval
    const u = b.path.map((p) => occupied.get(p.i)).find(Boolean)
    if (!u || (b.heal && u.id !== b.first)) {
      lost(b)
      continue
    }
    if (b.heal) heals.set(b, u)
    else {
      const hits = attacks.get(u) ?? []
      hits.push(b)
      attacks.set(u, hits)
    }
  }
  for (const [u, hits] of attacks) {
    // Each beam offers exactly one point, so all remainders are equal.
    const lethal = hits.length >= u.e
    const rank = (b: Active) => random(s.seed, at, 'overkill', u.id, b.key)
    hits.sort((a, b) => rank(a) - rank(b))
    for (const b of hits) {
      const excess = Number(!u.e)
      if (!excess) record('damage', u, b.key, -1)
      if (lethal && s.surplus === 'refund') {
        refunds.set(b, b.left + excess)
        b.left = 0
      } else if (excess) lost(b)
    }
  }
  for (const [b, u] of heals)
    if (u.e) record('heal', u, b.key, 1)
    else lost(b)
  for (const [b, n] of refunds)
    for (const share of split(n, b)) {
      const u = ships.find((a) => a.id === share.id)
      if (u?.e) record('refund', u, b.key, share.n)
      else lost(b, share.n, share.id)
    }
}
