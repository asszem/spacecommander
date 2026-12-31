import { cells, random } from '../board'
import { view } from '../config'
import { beamDuration } from '../simulation/lasers'
import type { Run } from '../simulation/sandbox'
import { ctx as c, dot, ownerColor } from './arena'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
// Fixed in marker space so changing course never moves a fracture.
const fractures = [
  new Path2D('M.65 -.56 L.44 -.35 .47 -.23 .31 -.12'),
  new Path2D('M-.66 .57 L-.4 .36 -.43 .22 -.26 .11 M.47 -.23 L.37 -.29 .32 -.4'),
  new Path2D('M.6 .62 L.46 .34 .33 .29 .39 .15 .27 .04 M-.43 .22 L-.51 .13'),
  new Path2D('M-.62 -.61 L-.43 -.33 -.31 -.29 -.4 -.15 -.29 -.07 M.33 .29 L.23 .36'),
]

function plate(chips: number) {
  const shape = new Path2D()
  let start = 0
  for (const [angle, x, y] of [
    [.78, .46, .34], [2.4, -.4, .36], [3.91, -.43, -.33], [5.59, .44, -.35],
  ].slice(0, chips)) {
    shape.arc(0, 0, .81, start, angle - .21)
    shape.lineTo(x, y)
    shape.lineTo(.68 * Math.cos(angle + .08), .68 * Math.sin(angle + .08))
    start = angle + .2
    shape.lineTo(.81 * Math.cos(start), .81 * Math.sin(start))
  }
  shape.arc(0, 0, .81, start, Math.PI * 2)
  shape.closePath()
  return shape
}

const plates = [0, 1, 2, 3, 4].map(plate)

export function drawMarker(ink: string, loss: number, highlight?: string) {
  const shape = plates[loss >= .9 ? 4 : loss >= .75 ? 3 : loss >= .6 ? 2 : loss >= .45 ? 1 : 0]
  c.save()
  c.clip(shape)
  c.fillStyle = ink
  c.fillRect(-1, -1, 2, 2)
  const bevel = c.createRadialGradient(-.2, -.3, 0, 0, 0, .81)
  bevel.addColorStop(0, '#ffffff35')
  bevel.addColorStop(.56, '#ffffff00')
  bevel.addColorStop(.81, '#00000000')
  bevel.addColorStop(.88, '#00000025')
  bevel.addColorStop(.91, '#ffffff48')
  bevel.addColorStop(1, '#00000042')
  c.fillStyle = bevel
  c.fillRect(-1, -1, 2, 2)
  c.lineJoin = 'round'
  for (const [index, path] of fractures.entries()) {
    if (loss <= index / 4) break
    c.save()
    c.lineWidth = .032 + loss * .026
    c.strokeStyle = '#00000065'
    c.stroke(path)
    c.translate(0, .027 + loss * .012)
    c.lineWidth = .022
    c.strokeStyle = '#ffffff73'
    c.stroke(path)
    c.restore()
  }
  c.restore()
  c.strokeStyle = highlight ?? '#071326'
  c.lineWidth = highlight ? .075 : .035
  c.stroke(highlight ? plates[0] : shape)
}

const shard = new Path2D('M-1 -.5 L.8 -.8 1 .25 -.5 .65Z')

export function drawWrecks(run: Run) {
  for (const { i, at, owner } of run.wrecks) {
    const { x, y } = cells[i]
    const t = reduced.matches ? 1 : Math.min(1, (run.now - at) / beamDuration)
    const spread = 1 - (1 - t) ** 3
    c.save()
    c.translate(x, y)
    dot(0, 0, .59, '#06091280')
    for (let k = 0; k < 10; k++) {
      c.save()
      c.rotate(k * 2.4 + i)
      c.translate((.14 + random(i, k) * .68) * spread, 0)
      c.rotate(k + spread * 4)
      const size = .16 - k * .011
      c.scale(size, size)
      c.globalAlpha = .76
      c.fillStyle = k % 3 ? '#788497' : ownerColor(owner)
      c.fill(shard)
      c.restore()
    }
    if (t < 1) {
      c.globalAlpha = 1 - t
      const radius = .72 + spread * .68
      const fire = c.createRadialGradient(0, 0, 0, 0, 0, radius)
      fire.addColorStop(0, '#fffddd')
      fire.addColorStop(.28, '#ffb52e')
      fire.addColorStop(.62, '#ff4316ac')
      fire.addColorStop(1, '#ff320000')
      c.fillStyle = fire
      c.fillRect(-radius, -radius, radius * 2, radius * 2)
      c.lineCap = 'round'
      c.lineWidth = .06
      for (let k = 0; k < view.particles; k++) {
        c.rotate(2.4)
        const r = spread * (.65 + random(at, i, k) * 1.15)
        c.beginPath()
        c.moveTo(r, 0)
        c.lineTo(r + .32 * (1 - t), 0)
        c.strokeStyle = k % 2 ? '#ff8532' : '#fff3ba'
        c.stroke()
      }
    }
    c.restore()
  }
}
