import { distance, type Unit } from '../board'
import { color, dot, line } from './arena'

// Keep link membership atomic while the endpoints follow the moving hulls.
export function formations(units: Unit[], moving: Unit[]) {
  for (const [i, a] of units.entries()) {
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j]
      if (a.id[0] !== b.id[0] || distance(a.p, b.p) !== 1) continue
      const from = moving[i].p,
        to = moving[j].p,
        c = color(a.id)
      line(from, to, '#081726', 0.24)
      line(from, to, c, 0.11)
      dot((from.x + to.x) / 2, (from.y + to.y) / 2, 0.115, c)
    }
  }
}
