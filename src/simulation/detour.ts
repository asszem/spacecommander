import type { Pilot, Run } from './sandbox'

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
