import { neighbors, type Cell } from '../board'
import type { Pilot, Run } from './sandbox'

export function findPath(start: Cell, reached: (p: Cell) => boolean, open: (p: Cell) => boolean) {
  const previous = new Map([[start, start]])
  for (const [p] of previous) {
    if (reached(p)) {
      const path: Cell[] = []
      for (let a = p; a !== start; a = previous.get(a)!) path.unshift(a)
      return path
    }
    for (const a of neighbors[p.i])
      if (!previous.has(a) && open(a)) previous.set(a, p)
  }
}

export function applyDetour(run: Run, u: Pilot, automatic = false) {
  const o = u.queue[0]
  const path = run.detour(u)
  if (automatic && !path && o.patrol && o.path && o.marks) {
    // The waypoint itself can be busy. Approach it from a free side
    // without dropping the waypoint or changing the remaining patrol.
    const index = o.marks.indexOf(true)
    const waypoint = o.path[index]
    if (index > 0 && run.teammate(u, waypoint)) {
      const approach = run.search(u, u.p, waypoint, true)
      if (approach?.length) {
        o.path.splice(0, index, ...approach)
        o.marks.splice(0, index, ...approach.map(() => false))
        if (o.approach) o.approach += approach.length - index
        o.left = o.path.length
        u.action = undefined
        return true
      }
    }
  }
  if (!path || (automatic && !path.length)) return false
  u.action = undefined
  if (o.patrol && o.path) {
    // Keep the untouched suffix and its waypoint flags by index.
    let skip = 1
    while (skip < o.path.length && !o.marks![skip - 1] && !run.search(u, u.p, o.path[skip - 1])?.length)
      skip++
    const count = path.length - o.path.length + skip
    o.marks!.splice(0, skip, ...Array<boolean>(count - 1).fill(false), o.marks![skip - 1])
    if (o.approach) o.approach += count - skip
    o.path = path
    o.left = path.length
  } else if (!o.patrol && !o.follow && !o.goal) {
    u.queue[0] = { d: 8, left: path.length, path, groupSender: o.groupSender, formation: o.formation }
  }
  return true
}

// Rebuild the remaining patrol from its marked waypoints. Prefer open
// lanes on an explicit replan, allowing coordinated crossings as a fallback.
export function recalculateRoute(run: Run, u: Pilot) {
  const o = u.queue[0]
  delete o.recalculate
  if (o.goal || o.follow) {
    o.path = undefined
    return
  }
  if (!o.patrol) {
    applyDetour(run, u)
    return
  }
  if (!o.path || !o.marks) return
  const path: Pilot['p'][] = []
  const marks: boolean[] = []
  let from = u.p
  let approach = 0
  for (const [i, waypoint] of o.path.entries()) {
    if (!o.marks[i]) continue
    const leg = run.search(u, from, waypoint) ?? (o.formation && run.search(u, from, waypoint, false, true))
    if (!leg) return
    path.push(...leg)
    marks.push(...leg.map((_, j) => j === leg.length - 1))
    if (o.approach && i < o.approach) approach = path.length
    from = waypoint
  }
  if (!path.length) return
  Object.assign(o, { path, marks, approach, left: path.length })
}
