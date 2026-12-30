import { random, step, type Cell } from '../board'
import type { Ship } from '../simulation/state'
import type { Setup } from '../config'
export type Burn = { members: string[]; d: number; cruise?: boolean }
export type Arrival = Burn & { key: string; at: number }
export function arrivals(batch: Arrival[], units: Map<string, Ship>, s: Setup, tick: number, at: number, alive = (u: Ship) => u.e > 0) {
  const key = new Map([...units].map(([id, ship]) => [ship, id]))
  const board = new Map([...units.values()].filter(alive).map((u) => [u.p.i, u]))
  const claims = new Map<number, Ship[]>(),
    moves = new Map<Ship, { a: Arrival; p?: Cell }>()
  const blocked = new Set<Arrival>(),
    odds = new Map<Ship, string>()
  for (const a of batch)
    for (const id of a.members) {
      const u = units.get(id)
      if (!u) {
        blocked.add(a)
        continue
      }
      const p = step(u.p, a.d)
      if (!alive(u) || !p) blocked.add(a)
      moves.set(u, { a, p })
    }
  // Prune entire dependency chains before drawing and again after contested claims.
  function prune() {
    let changed = true
    while (changed) {
      changed = false
      for (const [u, { a, p }] of moves) {
        if (blocked.has(a) || !p) continue
        const v = board.get(p.i)
        if (!v) continue
        const departure = moves.get(v)
        // Opposing steps share an edge even when their destinations are distinct.
        if (v.id[0] !== u.id[0] || !departure || departure.p?.i === u.p.i || blocked.has(departure.a)) {
          blocked.add(a)
          changed = true
        }
      }
    }
  }
  prune()
  for (const [u, { a, p }] of moves)
    if (p && !blocked.has(a)) {
      const list = claims.get(p.i) ?? []
      list.push(u)
      claims.set(p.i, list)
    }
  const r = s.rules
  for (const [cell, list] of claims) {
    if (list.length < 2) continue
    list.sort((a, b) => (key.get(a)! < key.get(b)! ? -1 : 1))
    const weights = list.map(
      (u) => 1 + (u.wait?.cell === cell ? u.wait.bonus : 0) + (r.xpBonus * u.xp) / (r.xpScale + u.xp),
    )
    const total = weights.reduce((a, b) => a + b)
    let draw = random(s.seed, tick, at % r.tick, 'arrival', cell, ...list.map((u) => key.get(u)!)) * total
    const winner = list.find((_, i) => (draw -= weights[i]) < 0)!
    const note =
      list
        .map(
          (u, i) =>
            u.id +
            ' ' +
            ((100 * weights[i]) / total).toFixed(1) +
            '% wait +' +
            (u.wait?.cell === cell ? u.wait.bonus : 0),
        )
        .join(' / ') +
      ' → ' +
      winner.id
    for (const u of list) {
      odds.set(u, note)
      if (u !== winner) blocked.add(moves.get(u)!.a)
    }
  }
  prune()
  return [...moves]
    .filter(([u]) => alive(u))
    .map(([u, { a, p }]) => {
      const note = odds.get(u)
      if (blocked.has(a)) {
        u.heading = undefined
        if (p && note)
          u.wait = { cell: p.i, bonus: Math.min(r.waitCap, 1 + (u.wait?.cell === p.i ? u.wait.bonus : 0)) }
        else u.wait = undefined
        return { u, a, note }
      }
      u.wait = undefined
      u.heading = a.cruise ? a.d : undefined
      u.previous = u.p.i
      if (u.nav?.left && !--u.nav.left) u.nav = undefined
      return { u, p, a, note }
    })
}
