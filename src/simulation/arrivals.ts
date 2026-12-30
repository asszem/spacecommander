import { identity } from './players'
import { defaults } from '../config'
import { arrivals } from '../combat/motion'
import type { Layout, Pilot } from './sandbox'

export function resolveMoves(ships: Pilot[], layout: Layout, at: number) {
  const batch = ships.flatMap(({ action }) =>
    action?.move && action.at === at && !layout.rocks.includes(action.to?.i ?? -1) ? [action.move] : [],
  )
  return arrivals(batch, new Map(ships.map((u) => [identity(u), u])), { ...defaults, seed: layout.seed }, at, at, () => true)
}

// Resolve scheduled steps on copies so previewing a draw cannot spend wait bonuses or change headings.
export function movingShips(ships: Pilot[], layout: Layout) {
  const moving = new Set<string>()
  const deadlines = new Set(ships.flatMap(({ action }) => (action?.move ? [action.at] : [])))
  if (!deadlines.size) return moving
  const copies = ships.map((u) => ({ ...u, nav: u.nav && { ...u.nav } }))
  for (const at of [...deadlines].sort((a, b) => a - b)) {
    for (const { u, p } of resolveMoves(copies, layout, at)) {
      if (!p) continue
      u.p = p
      moving.add(identity(u as Pilot))
    }
  }
  return moving
}
