import { height, width, random, rays, type Cell, type Unit } from '../board'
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
  const end = frame?.events.find((e) => e.id === u.id && e.kind === 'move')?.p
  const k = Math.max(0, (t - view.moveStart) / (1 - view.moveStart))
  return end ? interpolate(u.p, end, k * k * (3 - 2 * k)) : u.p
}
export function draw(
  units: Unit[],
  selected: string[],
  guide: boolean,
  frame?: Frame,
  t = 0,
  times: number[] = [],
  speed = 1,
) {
  const moving = units.map((u) => ({ ...u, p: position(u, frame, t) }))
  base(units, moving)
  const leader = units.find((u) => u.id === selected.at(-1))
  if (leader)
    rays[leader.p.i].forEach((path, i) => {
      if (!path.length) return
      ctx.save()
      ctx.setLineDash([0.15, 0.12])
      let c = color(leader.id) + '99',
        enemy = false
      for (const p of path) {
        const v = units.find((u) => u.p.i === p.i)
        if (!v) continue
        if (v.id[0] === leader.id[0]) {
          if (enemy && frame?.state.setup.surplus !== 'refund') c = '#ff526f'
          break
        }
        enemy = true
      }
      line(leader.p, path.at(-1)!, c, 0.045)
      ctx.restore()
      if (guide) {
        ctx.font = 'bold .38px monospace'
        ctx.fillStyle = 'white'
        ctx.textAlign = 'center'
        ctx.fillText(['E', 'NE', 'NW', 'W', 'SW', 'SE'][i], path[0].x, path[0].y - 0.5)
      }
    })
  const effects = frame?.events ?? []
  effects.forEach((e, i) => {
    const b = e.shot
    if (!b) return
    const c = b.heal ? mint : color(e.id)
    const hits = effects.filter((h) => h.key === b.key && (h.kind === 'damage' || h.kind === 'heal'))
    const end = b.first ? frame!.decisions.find((u) => u.id === b.first)!.p : b.path.at(-1)
    if (!end) return
    if (t < times[i]) {
      ctx.save()
      ctx.setLineDash([0.18, 0.15])
      line(b.origin, end, c, 0.04)
      ctx.restore()
      for (const id of Object.keys(b.pay))
        if (id !== e.id)
          pulse(frame!.decisions.find((u) => u.id === id)!.p, b.origin, t / times[i], mint, 0.7)
      return
    }
    let a = b.origin,
      start = times[i],
      left = b.power
    const path = hits.map((h) => ({ p: h.p, at: times[effects.indexOf(h)], amount: h.amount }))
    if (!path.length) path.push({ p: end, at: 0.32, amount: 0 })
    if (
      !b.heal &&
      frame?.state.setup.surplus === 'pierce' &&
      b.path.length &&
      hits.reduce((n, h) => n + h.amount, 0) < b.power &&
      path.at(-1)?.p.i !== b.path.at(-1)?.i
    )
      path.push({ p: b.path.at(-1)!, at: 0.46, amount: 0 })
    for (const h of path) {
      if (t >= start && t < h.at + 0.14) pulse(a, h.p, (t - start) / (h.at - start), c, 0.5 + left / b.power)
      a = h.p
      start = h.at
      left -= h.amount
    }
  })
  for (const [i, u] of moving.entries()) {
    const old = units[i].p,
      travel = old.x !== u.p.x || old.y !== u.p.y
    if (travel && !reduced.matches) line(interpolate(old, u.p, 0.55), u.p, color(u.id) + '88', 0.11)
    let angle
    if (travel) {
      const home = Math.atan2(height / 2 - u.p.y, width / 2 - u.p.x)
      const turn = Math.atan2(u.p.y - old.y, u.p.x - old.x) - home
      const mix = Math.min(1, (t - view.moveStart) * 10, (1 - t) * 10)
      angle = home + Math.PI / 2 + Math.atan2(Math.sin(turn), Math.cos(turn)) * mix
    }
    ship(u, selected.includes(u.id), angle)
  }
  effects.forEach((e, i) => {
    const died = e.delta < 0 && !e.after,
      age = (t - times[i]) / (died ? 0.49 : 0.38)
    if (e.kind === 'refund' && t >= 0.43 && t < 0.62) {
      const b = effects.find((a) => a.shot && a.key === e.key)!.shot!
      pulse(
        frame!.decisions.find((u) => u.id === b.first)!.p,
        e.p,
        (t - 0.43) / (view.moveStart - 0.43),
        mint,
      )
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
