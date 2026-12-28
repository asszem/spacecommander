import { view } from '../config'
import type { Frame } from '../simulation/tick'
import type { Cell } from '../board'
import type { Event } from '../combat/resolve'
export function timing(frame: Frame) {
  const hits = frame.events.filter((e) => e.kind === 'damage' || e.kind === 'heal' || e.kind === 'lost')
  return frame.events.map((e) =>
    e.kind === 'launch'
      ? 0.09
      : e.kind === 'spend'
        ? 0.14
        : e.kind === 'refund'
          ? view.moveStart
          : e.kind === 'rest' || e.kind === 'move'
            ? 1
            : e.kind === 'reject' || e.kind === 'idle'
              ? 0
              : 0.29 + (0.14 * hits.indexOf(e)) / Math.max(1, hits.length),
  )
}
export function shown(frame: Frame, t: number, times: number[]) {
  if (t >= 1) return frame.state.ships
  const units = frame.decisions.map((u) => ({ ...u }))
  frame.events.forEach((e, i) => {
    if (times[i] <= t) units.find((u) => u.id === e.id)!.e = e.after
  })
  return units.filter((u) => u.e)
}
export function interpolate(a: Cell, b: Cell, t: number) {
  const k = Math.max(0, Math.min(1, t))
  return { ...(k >= 0.5 ? b : a), x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}
export function describe(e: Event) {
  const s = e.shot
  if (s)
    return (
      s.source +
      ' → ' +
      (s.first ?? 'void') +
      ' · ' +
      s.power +
      (s.heal ? ' transfer' : ' fire') +
      ' · ' +
      Object.entries(s.pay)
        .map(([id, n]) => id + ' ×' + n)
        .join(' + ')
    )
  return (
    e.id +
    ' · ' +
    (e.kind === 'lost'
      ? e.amount + ' dissipated'
      : e.kind === 'reject'
        ? 'blocked → rest'
        : e.kind + ' ' + e.amount + (e.after === 0 ? ' · destroyed' : ''))
  )
}
