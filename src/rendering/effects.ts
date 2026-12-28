import { annotate } from './actions'
import { height, width, random, type Cell, type Unit } from '../board'
import { view } from '../config'
import type { Frame } from '../simulation/tick'
import { base, ctx, line, dot, ship, color } from './arena'
import { interpolate } from './timeline'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const mint = '#56ffae'
function pulse(a: Cell, b: Cell, t: number, c: string, power = 1) {
  const p = interpolate(a, b, t)
  ctx.save()
  ctx.globalAlpha *= Math.max(0, 1 - Math.max(0, t - 1) * 3)
  line(a, p, c + '66', 0.18 * power)
  line(a, p, c, 0.09 * power)
  line(a, p, 'white', 0.034 * power)
  ctx.shadowBlur = 14
  ctx.shadowColor = c
  if (c === mint) {
    dot(p.x, p.y, 0.19, c)
    dot(p.x, p.y, 0.1, '#122c33')
  } else dot(p.x, p.y, 0.12, 'white')
  ctx.restore()
}
export function position(u: Unit, frame: Frame | undefined, t: number) {
  if (!frame) return u.p
  const i = frame.events.findIndex((e) => e.id === u.id && e.kind === 'move')
  if (i < 0) return u.p
  const event = frame.events[i],
    n = frame.state.setup.rules.tick
  const start = frame.decisions.find((a) => a.id === u.id)!
  const cruise = frame.state.ships.find((a) => a.id === u.id)?.heading !== undefined
  const k = Math.min(1, (t * n) / (event.at % n))
  return interpolate(
    start.p,
    event.p,
    start.heading === undefined ? (cruise ? k * k : k * k * (3 - 2 * k)) : cruise ? k : k * (2 - k),
  )
}
export function draw(
  units: Unit[],
  selected: string[],
  guide: boolean,
  frame?: Frame,
  t = 0,
  times: number[] = [],
  speed = 1,
  previous?: Frame,
) {
  const moving = units.map((u) => ({ ...u, p: position(u, frame, t) }))
  base(guide ? units : [], moving)
  annotate(moving, selected, frame ?? previous)
  if (previous && frame && t < 0.22 && !reduced.matches) {
    ctx.save()
    ctx.globalAlpha = (0.22 - t) * 0.65
    for (const e of previous.events) if (e.kind === 'damage') dot(e.p.x, e.p.y, 0.45 + t, '#ff9356')
    ctx.restore()
  }
  const effects = frame?.events ?? []
  if (!frame && previous)
    for (const b of previous.state.active) {
      const end = b.path.find((p) => units.some((a) => a.p.i === p.i)) ?? b.path.at(-1)
      if (end) pulse(b.origin, end, 1, b.heal ? mint : '#ff875e', 0.75)
    }
  if (frame) {
    const rules = frame.state.setup.rules
    const beams = [
      ...frame.initial,
      ...effects.flatMap((e) => (e.shot ? [{ ...e.shot, next: e.at + rules.interval, left: e.amount }] : [])),
    ]
    for (const b of beams) {
      const now = (frame.state.tick - 1 + t) * rules.tick
      if (now < b.next - rules.interval || now > b.next + (b.left - 1) * rules.interval + 90) continue
      if (effects.some((e) => e.kind === 'refund' && e.key === b.key && e.at <= now)) continue
      const end = b.path.find((p) => units.some((a) => a.p.i === p.i)) ?? b.path.at(-1)
      if (!end) continue
      const c = b.heal ? mint : '#ff875e'
      line(b.origin, end, c, 0.07)
      pulse(b.origin, end, 1, c, 0.75)
      if (now < b.next)
        for (const id of Object.keys(b.pay)) {
          const donor = frame.decisions.find((u) => u.id === id)
          if (donor && id !== b.source) pulse(donor.p, b.origin, 1, mint, 0.65)
        }
    }
  }
  for (const [i, u] of moving.entries()) {
    const from = previous?.decisions.find((a) => a.id === u.id)?.p
    if (
      from &&
      frame &&
      t < 0.35 &&
      !reduced.matches &&
      previous?.events.some((e) => e.id === u.id && e.kind === 'move')
    )
      line(interpolate(from, units[i].p, 0.55 + t), units[i].p, color(u.id) + '65', 0.08)
    const old = units[i].p,
      travel = old.x !== u.p.x || old.y !== u.p.y
    if (travel && !reduced.matches) line(interpolate(old, u.p, 0.55), u.p, color(u.id) + '88', 0.11)
    let angle
    if (travel) {
      const home = Math.atan2(height / 2 - u.p.y, width / 2 - u.p.x)
      const turn = Math.atan2(u.p.y - old.y, u.p.x - old.x) - home
      const mix = Math.min(1, t * 10, (1 - t) * 10)
      angle = home + Math.PI / 2 + Math.atan2(Math.sin(turn), Math.cos(turn)) * mix
    }
    ship(u, selected.includes(u.id), angle)
  }
  effects.forEach((e, i) => {
    const died = e.delta < 0 && !e.after,
      age = (t - times[i]) / (died ? 0.49 : 0.38)
    if (e.kind === 'refund' && age >= 0 && age < 1) {
      const hit = effects.findLast((a) => a.kind === 'damage' && a.at === e.at)
      if (hit) pulse(hit.p, e.p, age, mint)
    }
    if (age < 0 || age >= 1 || (!died && !['damage', 'heal', 'refund'].includes(e.kind))) return
    const { x, y } = e.p,
      c = e.delta > 0 ? mint : '#ff9c6a'
    ctx.save()
    ctx.globalAlpha = 1 - age
    if (!reduced.matches) {
      dot(x, y, 0.58 * (1 - age), c + '88')
      if (died)
        for (let k = 0; k < view.particles / (speed > 2 ? 3 : 1); k++) {
          const a = random(e.key, k) * Math.PI * 2,
            r = age * (0.6 + random(k) * 1.3)
          dot(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.09 * (1 - age), k % 2 ? c : 'white')
        }
    }
    ctx.fillStyle = c
    ctx.strokeStyle = '#030818'
    ctx.lineWidth = 0.12
    ctx.font = 'bold .55px monospace'
    ctx.textAlign = 'center'
    const label = (e.delta > 0 ? '+' : '') + e.delta
    ctx.strokeText(label, x, y - 0.48 - age * 0.48)
    ctx.fillText(label, x, y - 0.48 - age * 0.48)
    ctx.restore()
  })
}
