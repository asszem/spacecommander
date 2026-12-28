import { distance, rays, neighbors, type Cell } from '../board'
import type { Ship, State } from './state'
import type { Plan } from '../combat/resolve'
export const directions = ['E', 'NE', 'NW', 'W', 'SW', 'SE']
export function navigation(s: State, u: Ship): Plan | undefined {
  const { mode, target, left } = u.nav!
  const move = (d: number, cruise = false) => ({ members: [u.id], d, cruise })
  if (left) {
    u.status = mode + ' ' + target + ' · ' + left + ' steps remaining'
    if (mode === 'move' && u.e === 1) {
      u.status += ' · deferred to survive'
      return
    }
    return move(directions.indexOf(target), left > 1)
  }
  const targets = s.ships.filter(
    (v) => v !== u && (target === 'ANY' ? v.id[0] !== u.id[0] : target === v.id || target === v.id[0]),
  )
  if (!targets.length) {
    u.status = 'Ended · no eligible ' + target
    u.nav = undefined
    return
  }
  const occupied = new Map(s.ships.filter((a) => a !== u).map((a) => [a.p.i, a]))
  const score = (p: Cell) => {
    const lanes = rays[p.i].map((ray) => ray.map((c) => occupied.get(c.i)).find(Boolean))
    const options = targets.map((v) => ({ id: v.id, range: distance(p, v.p), lane: lanes.includes(v) }))
    const flee = mode.startsWith('avoid')
    const rank = (a: (typeof options)[number]) =>
      a.range - ((mode === 'align' || mode === 'avoid-los') && a.lane ? 100 : 0)
    const best = options.sort((a, b) => rank(a) - rank(b))[0]
    return { p, best, n: flee ? -rank(best) : rank(best) }
  }
  const here = score(u.p)
  const stop = (cell: ReturnType<typeof score>) =>
    mode === 'align' ? cell.best.lane : cell.best.range <= (mode === 'follow' ? 2 : 1)
  if (mode.startsWith('avoid')) {
    const next = neighbors[u.p.i]
      .filter((p) => !occupied.has(p.i))
      .map(score)
      .sort((a, b) => a.n - b.n)[0]
    if (next && next.n < here.n) {
      u.status =
        mode +
        ' ' +
        next.best.id +
        ' · range ' +
        next.best.range +
        (next.best.lane ? ' · exposed' : ' · clear')
      return move(rays[u.p.i].findIndex((ray) => ray[0] === next.p))
    }
  } else if (!stop(here)) {
    // Search open cells from this snapshot. Only the first step is committed.
    const seen = new Set([u.p.i])
    const queue = [{ p: u.p, d: -1 }]
    for (const a of queue)
      for (const p of neighbors[a.p.i]) {
        if (seen.has(p.i) || occupied.has(p.i)) continue
        seen.add(p.i)
        const d = a.d < 0 ? rays[u.p.i].findIndex((ray) => ray[0] === p) : a.d
        const cell = score(p)
        if (stop(cell)) {
          u.status =
            mode +
            ' ' +
            cell.best.id +
            ' · shortest route to ' +
            p.i +
            (cell.best.lane ? ' · clear lane' : '')
          return move(d)
        }
        queue.push({ p, d })
      }
    u.status = 'Suspended · no open route to ' + target
    return
  }
  u.status = mode + ' · holding near ' + here.best.id
}
