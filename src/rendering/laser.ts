import type { Cell } from '../board'
import { beamDuration } from '../simulation/lasers'
import type { Pilot, Run } from '../simulation/sandbox'
import { ctx as c, dot, line } from './arena'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export function drawCharge(u: Pilot) {
  const shot = u.weapons[0]
  const amount = shot?.amount ?? (u.chargeTarget && u.charge < u.chargeTarget && u.chargeTarget)
  if (!amount) return
  c.save()
  const fraction = shot?.ready ? 1 : u.charge / amount
  c.beginPath()
  c.arc(0, 0, 0.91, -Math.PI / 2, Math.PI * (2 * fraction - 0.5))
  c.strokeStyle = shot?.fireAt ? '#ffffff' : shot?.ready ? '#ff855a' : '#ffe19b'
  c.lineWidth = 0.075
  c.stroke()
  c.restore()
}

export function drawBeams(run: Run) {
  for (const b of run.beams) {
    const t = (run.now - b.at) / beamDuration
    const a = (-Math.PI * b.d) / 3
    const offset = (length: number) => ({
      ...b.from,
      x: b.from.x + length * Math.cos(a),
      y: b.from.y + length * Math.sin(a),
    })
    const from = offset(0.41)
    const to = b.hit ? b.to : { ...b.to, x: b.to.x + 0.76 * Math.cos(a), y: b.to.y + 0.76 * Math.sin(a) }
    c.save()
    c.lineCap = 'round'
    c.globalAlpha = reduced.matches ? 1 : Math.min(1, (1 - t) * 2)
    line(from, to, '#ff41194d', 0.29)
    line(from, to, '#ff6936', 0.13)
    line(from, to, '#fffada', 0.052)
    dot(from.x, from.y, 0.115, '#fff9c1')
    if (b.hit) {
      dot(to.x, to.y, 0.27, '#fffacd')
      c.beginPath()
      c.arc(to.x, to.y, (b.killed ? 0.75 : 0.45) + (reduced.matches ? 0 : t * 0.5), 0, 2 * Math.PI)
      c.strokeStyle = b.killed ? '#ff674e' : '#ffb859'
      c.lineWidth = 0.075
      c.stroke()
      if (b.damage) {
        c.translate(to.x, to.y + (to.r === 0 ? 1.27 : -1.02))
        c.scale(1 / 32, 1 / 32)
        c.font = 'bold 18px system-ui'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.lineWidth = 4
        c.strokeStyle = '#130d16'
        c.fillStyle = '#ffba8d'
        const loss = b.hull === undefined ? '−' + b.damage :
          [b.absorbed && '−'+b.absorbed+' shield', b.hull && '−'+b.hull+' hull'].filter(Boolean).join(' · ')
        c.strokeText(loss, 0, 0)
        c.fillText(loss, 0, 0)
      }
    }
    c.restore()
  }
}

const targetingRed = '#ff394b'

export function drawTargetLine(from: Cell, to: Cell) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y)
  if (distance < 0.8) return
  const end = {
    ...to,
    x: to.x + (from.x - to.x) * 0.8 / distance,
    y: to.y + (from.y - to.y) * 0.8 / distance,
  }
  c.save()
  c.setLineDash([0.24, 0.12])
  line(from, end, '#160a19', 0.12)
  line(from, end, targetingRed, 0.075)
  c.restore()
}

export function drawCrosshair(target: Cell) {
  c.save()
  c.translate(target.x, target.y)
  c.lineCap = 'round'
  c.beginPath()
  c.arc(0, 0, 0.88, 0, 2 * Math.PI)
  for (let i = 0; i < 4; i++) {
    c.moveTo(0.69, 0)
    c.lineTo(1.09, 0)
    c.rotate(Math.PI / 2)
  }
  c.strokeStyle = '#160a19'
  c.lineWidth = 0.16
  c.stroke()
  c.strokeStyle = targetingRed
  c.lineWidth = 0.09
  c.stroke()
  c.restore()
}
