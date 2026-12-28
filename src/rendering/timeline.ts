import type { Frame } from '../simulation/tick'
import type { Cell } from '../board'
import type { Event } from '../combat/resolve'
export function timing(frame: Frame) {
  const n = frame.state.setup.rules.tick
  return frame.events.map((e) => (e.at % n) / n)
}
export function shown(frame: Frame, t: number, times: number[]) {
  if (t >= 1) return frame.state.ships
  const units = frame.decisions.map((u) => ({ ...u }))
  frame.events.forEach((e, i) => {
    if (times[i] > t) return
    const u = units.find((a) => a.id === e.id)
    if (!u) return
    u.e = e.after
    u.charge = e.charge
    if (e.kind === 'ready' && frame.events.some((a) => a.kind === 'brake' && a.id === u.id && a.at <= e.at))
      u.heading = undefined
    if (e.kind === 'move') {
      u.heading = frame.state.ships.find((a) => a.id === u.id)?.heading
      u.p = e.p
      u.nav = frame.state.ships.find((a) => a.id === u.id)?.nav
    }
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
      (e.note ? e.note + ' · ' : '') +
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
  if (e.kind === 'release') return e.id + ' supplied ' + e.amount + ' to ' + e.source
  if (e.note) return e.id + ' · ' + e.note + (e.kind === 'destroy' ? ' · lost ' + e.amount + ' stored' : '')
  return (
    (e.source && e.source !== e.id ? e.source + ' → ' : '') +
    e.id +
    ' · ' +
    (e.kind === 'lost'
      ? e.amount + ' dissipated'
      : e.kind === 'reject'
        ? 'blocked · no cost'
        : e.kind + ' ' + e.amount + (e.after === 0 ? ' · destroyed' : ''))
  )
}
