import type { Context } from '../commands/registry'
import { groups, type Unit } from '../board'
export function selection(c: Context) {
  return c.kind === 'fleet' ? c.ships.filter((u) => u.id[0] === c.fleet).map((u) => u.id) : c.selected
}
// Check every surviving member against the same post-batch topology.
export function formation(ships: Unit[], ids: string[]) {
  const live = ids.filter((id) => ships.some((u) => u.id === id))
  if (!live.length) return []
  return (
    groups(ships)
      .find((g) => g.length > 1 && live.every((id) => g.some((u) => u.id === id)))
      ?.map((u) => u.id) ?? []
  )
}
