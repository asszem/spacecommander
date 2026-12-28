import { ai } from '../config'
import type { State, Weights } from '../simulation/state'
import type { Event } from '../combat/resolve'
// One tick of credit. Only surviving participants can use the next update.
export function learn(s: State, events: Event[]) {
  for (const u of s.ships) {
    if (!s.profiles[u.id].adaptive) continue
    let key: keyof Weights = 'cohesion',
      cause = '',
      direction = 1
    for (const e of events) {
      if (e.kind !== 'damage') continue
      const b = events.find((a) => a.key === e.key && a.shot)?.shot
      if (!b) continue
      if (e.id === u.id && e.amount >= 3) {
        key = 'aggression'
        direction = -1
        cause = 'Hit for ' + e.amount
        break
      }
      if (
        !e.after &&
        b.source[0] !== e.id[0] &&
        (b.source === u.id || b.pay[u.id]) &&
        Object.keys(b.pay).some((id) => id !== b.source)
      )
        cause = 'Pooled kill ' + e.id
    }
    if (!cause) continue
    const from = u.weights[key],
      to = Math.max(0, Math.min(1, from + direction * ai.increment))
    if (to === from) continue
    u.weights[key] = to
    s.adjustments[u.id] = { cause, key, from, to, tick: s.tick }
  }
}
