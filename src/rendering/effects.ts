import { formations } from './formation'
import { annotate, overlay } from './actions'
import { height, width, random, type Cell, type Unit } from '../board'
import { view } from '../config'
import type { Frame } from '../simulation/tick'
import { base, ctx, line, dot, ship, values, color } from './arena'
import { interpolate } from './timeline'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const headings = new Map<string, number>()
let current: Frame | undefined
const targets = new Map<string, number>()
const mint = '#56ffae'
export function position(u: Unit, frame: Frame | undefined, t: number) {
  if (!frame) return u.p
  const i = frame.events.findIndex((e) => e.id === u.id && e.kind === 'move')
  if (i < 0) return u.p
  const event = frame.events[i],
    n = frame.state.setup.rules.tick
  const start = frame.decisions.find((a) => a.id === u.id)!
  const cruise = frame.events.find((e) => e.id === u.id && e.schedule)?.schedule?.move?.cruise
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
  formations(units, moving)
  const visible = frame?.events.filter((_, i) => times[i] <= t) ?? []
  annotate(moving, selected, frame, visible)
  if (!frame && !previous) {
    headings.clear()
    targets.clear()
  }
  if (current !== frame) {
    if (!previous) headings.clear()
    else for (const [id, a] of targets) headings.set(id, a)
    targets.clear()
    current = frame
  }
  const effects = visible
  if (!frame && previous)
    for (const b of previous.state.active) {
      const end = b.path.find((p) => units.some((a) => a.p.i === p.i)) ?? b.path.at(-1)
      if (end)
        beam(
          b.origin,
          end,
          color(b.source),
          b.heal,
          previous.state.tick * previous.state.setup.rules.tick - 1,
        )
    }
  if (frame) {
    const rules = frame.state.setup.rules
    const beams = [
      ...frame.initial,
      ...visible.flatMap((e) => (e.shot ? [{ ...e.shot, next: e.at + rules.interval, left: e.amount }] : [])),
    ]
    for (const b of beams) {
      const now = (frame.state.tick - 1) * rules.tick + Math.floor(t * rules.tick + 1e-8)
      if (visible.some((e) => e.ended?.includes(b.key))) continue
      const end = b.path.find((p) => units.some((a) => a.p.i === p.i)) ?? b.path.at(-1)
      if (!end) continue
      const c = color(b.source)
      beam(b.origin, end, c, b.heal, now)
      if (now < b.next && b.power === b.left)
        for (const id of Object.keys(b.pay)) {
          const donor = frame.decisions.find((u) => u.id === id)
          if (donor && id !== b.source) line(donor.p, b.origin, c, 0.075)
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
    const own = visible.filter((e) => e.id === u.id)
    const s = own.find((e) => e.schedule)?.schedule
    const dir = s?.move?.d ?? (s?.work?.beam?.source === u.id ? s.work.beam.d : undefined)
    const home = headings.get(u.id) ?? Math.atan2(height / 2 - old.y, width / 2 - old.x)
    if (!headings.has(u.id)) headings.set(u.id, home)
    const target = dir === undefined ? home : (-dir * Math.PI) / 3
    targets.set(u.id, target)
    const turn = target - home,
      angle = home + Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, t * 8)
    const brake = own.findLast((e) => e.kind === 'brake' || e.kind === 'ready')?.kind === 'brake'
    const charging =
      s?.work &&
      !brake &&
      !own.some((e) => ['release', 'reject', 'hold'].includes(e.kind)) &&
      'charge' in u &&
      Number(u.charge) < s.work.goal
    const idle = own.some((e) => e.kind === 'idle')
    ctx.save()
    ctx.translate(u.p.x, u.p.y)
    ctx.rotate(angle)
    if (travel || brake) {
      const stopping = brake || (!s?.move?.cruise && t > 0.6)
      const length = stopping ? 0.23 : t < 0.2 ? 0.55 : 0.35
      for (const side of [-1, 1])
        dot(stopping ? 0.32 : -0.4, side * 0.23, length * 0.42, stopping ? '#ff965a' : '#6befff')
    }
    if (idle || charging) {
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3,
          r = 0.23 + 0.5 * (1 - ((t * 6) % 1))
        dot(
          (charging ? 0.39 : 0) + r * Math.cos(a) * (charging ? 0.5 : 1),
          r * Math.sin(a),
          0.075,
          charging ? '#ffc459' : '#63ffbb',
        )
      }
      if (charging) dot(0.46, 0, 0.15, '#ffbd41')
    }
    ctx.restore()
    ship(u, selected.includes(u.id), angle + Math.PI / 2)
  }
  effects.forEach((e, i) => {
    const died = e.delta < 0 && !e.after,
      age = (t - times[i]) / (died ? 0.49 : 0.38)
    if (age < 0 || age >= 1 || (!died && !['damage', 'heal', 'refund'].includes(e.kind))) return
    if (!died && visible.some((a) => a.id === e.id && a.kind === e.kind && a.at > e.at)) return

    const { x, y } = e.p,
      c = e.delta > 0 ? mint : '#ff9c6a'
    ctx.save()
    ctx.globalAlpha = 1 - age
    if (!reduced.matches) {
      dot(x, y, 0.58 * (1 - age), c + (died ? '88' : '19'))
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
    ctx.strokeText(label, x + (e.delta > 0 ? 0.36 : -0.36), y - 0.85 - age * 0.28)
    ctx.fillText(label, x + (e.delta > 0 ? 0.36 : -0.36), y - 0.85 - age * 0.28)
    ctx.restore()
  })
  const occupied: { x: number; y: number; w: number }[] = []
  for (const u of [...moving].sort(
    (a, b) => Number(selected.includes(b.id)) - Number(selected.includes(a.id)),
  ))
    values(u, selected.includes(u.id) || overlay.hover === u.id, occupied)
}
function beam(a: Cell, b: Cell, c: string, heal: boolean, now: number) {
  ctx.save()
  ctx.shadowColor = c
  ctx.shadowBlur = 10
  if (heal) {
    ctx.setLineDash([0.38, 0.22])
    ctx.lineDashOffset = -now / 110
  }
  line(a, b, c, 0.13)
  line(a, b, '#ffffffaa', 0.035)
  ctx.setLineDash([])
  if (heal) {
    ctx.beginPath()
    ctx.arc(b.x, b.y, 0.35 + (now % 130) / 260, 0, Math.PI * 2)
    ctx.strokeStyle = c
    ctx.lineWidth = 0.07
    ctx.stroke()
  } else {
    for (let i = 0; i < 8; i++)
      line(
        b,
        { ...b, x: b.x + 0.57 * Math.cos((i * Math.PI) / 4), y: b.y + 0.57 * Math.sin((i * Math.PI) / 4) },
        c,
        0.05,
      )
  }
  ctx.restore()
}
