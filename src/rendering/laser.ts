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
  // Separate nearby damage labels from successive volleys on a moving target.
  const labels: { x: number; y: number }[] = []
  for (const b of run.beams) {
    const t = (run.now - b.at) / beamDuration
    const { from, to } = b
    c.save()
    c.lineCap = 'round'
    c.globalAlpha = reduced.matches ? 1 : Math.min(1, (1 - t) * 2)
    line(from, to, '#ff41194d', 0.29)
    line(from, to, '#ff6936', 0.13)
    line(from, to, '#fffada', 0.052)
    dot(from.x, from.y, 0.115, '#fff9c1')
    if (b.hit) {
      c.beginPath()
      c.arc(to.x, to.y, (b.killed ? 0.75 : 0.45) + (reduced.matches ? 0 : t * 0.5), 0, 2 * Math.PI)
      c.strokeStyle = b.killed ? '#ff674e' : '#ffb859'
      c.lineWidth = 0.075
      c.stroke()
      if (b.damage) {
        const side = to.y < 3 ? 1 : -1
        let y = to.y + side * 1.12
        while (labels.some((label) => Math.abs(label.x - to.x) < 3 && Math.abs(label.y - y) < 0.6))
          y += side * 0.64
        labels.push({ x: to.x, y })
        c.translate(to.x, y)
        c.scale(1 / 32, 1 / 32)
        c.font = 'bold 16px system-ui'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.lineWidth = 4
        c.strokeStyle = '#130d16'
        c.fillStyle = '#ffba8d'
        const loss =
          b.hull === undefined
            ? '−' + b.damage
            : [b.absorbed && '−' + b.absorbed + ' shield', b.hull && '−' + b.hull + ' hull']
                .filter(Boolean)
                .join(' | ')
        c.strokeText(loss, 0, 0)
        c.fillText(loss, 0, 0)
      }
    }
    c.restore()
  }
}

const targetingRed = '#ff394b'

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
