import { cells, distance, random, type Cell } from '../board'
import { view } from '../config'
import { beamDuration } from '../simulation/lasers'
import type { Pilot, Run } from '../simulation/sandbox'

const half = Math.sqrt(3) / 2
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const palette = view.grid

export function drawGrid(c: CanvasRenderingContext2D, width: number, height: number, scale: number) {
  // Tile beyond the playable cells, drawing only three edges per decorative hex.
  // The canvas clips the outermost tiles without changing board or pointer coordinates.
  const cols = Math.ceil(width / (2 * half * scale)) + 1
  const rows = Math.ceil(height / (1.5 * scale)) + 1
  c.save()
  c.lineWidth = Math.max(.024, .75 / scale)
  c.strokeStyle = palette.line
  c.beginPath()
  for (let r = -rows; r <= rows; r++) {
    for (let col = -cols; col <= cols; col++) {
      const x = (2 * col + 1 + r % 2) * half
      const y = 1 + r * 1.5
      c.moveTo(x - half, y - .5)
      c.lineTo(x, y - 1)
      c.lineTo(x + half, y - .5)
      c.lineTo(x + half, y + .5)
    }
  }
  c.globalAlpha = .23
  c.stroke()

  // Stroke the playable area as one path so shared edges don't brighten twice.
  c.beginPath()
  for (const { x, y } of cells) {
    c.moveTo(x, y - 1)
    c.lineTo(x + half, y - .5)
    c.lineTo(x + half, y + .5)
    c.lineTo(x, y + 1)
    c.lineTo(x - half, y + .5)
    c.lineTo(x - half, y - .5)
    c.closePath()
  }
  c.globalAlpha = .47
  c.stroke()
  c.restore()
}

// In local coordinates each unit step follows a hex edge along the firing or travel axis.
function pulse(c: CanvasRenderingContext2D, head: number, side: number, ink: string, strength: number) {
  const start = Math.max(0, head - 2.4)
  if (head <= start || strength <= 0) return
  const y = (t: number) => side * (.5 + .5 * Math.abs(1 - t % 2))
  const glow = c.createLinearGradient(start * half, 0, head * half, 0)
  glow.addColorStop(0, ink + '00')
  glow.addColorStop(.72, ink + '99')
  glow.addColorStop(1, ink)
  c.beginPath()
  c.moveTo(start * half, y(start))
  for (let j = Math.floor(start) + 1; j < head; j++) c.lineTo(j * half, y(j))
  c.lineTo(head * half, y(head))
  c.strokeStyle = glow
  c.globalAlpha = strength * .18
  c.lineWidth = .16
  c.stroke()
  c.globalAlpha = strength
  c.lineWidth = .047
  c.stroke()
  c.fillStyle = ink
  c.beginPath()
  c.arc(head * half, y(head), .055, 0, 2 * Math.PI)
  c.fill()
}

// Presentation time advances only during play. Pointer feedback stays responsive
// even at slow simulation speeds, without changing simulation state or saves.
type Ripple = { cell: Cell; age: number }
const ripples: Ripple[] = []
const rippleMs = 540
const ambientMs = 1250
let ambientAge = 0
let ambientCell: Cell | undefined
let direction = 0

export function resetGridLights() {
  ripples.length = 0
  ambientAge = 0
  ambientCell = undefined
}

export function rippleGrid(cell: Cell) {
  if (reduced.matches) return
  if (ripples.length >= 8) ripples.shift()
  ripples.push({ cell, age: 0 })
}

export function advanceGridLights(run: Run, delta: number) {
  const active = ripples.length > 0 || !!ambientCell
  if (reduced.matches) {
    resetGridLights()
    return active
  }
  for (const ripple of ripples) ripple.age += delta
  while (ripples.length && ripples[0].age >= rippleMs) ripples.shift()

  ambientAge += delta
  if (ambientCell && ambientAge >= ambientMs) {
    ambientCell = undefined
    ambientAge = -300 - random(run.now, 'gap') * 1100
  }
  if (!ambientCell && ambientAge >= 0 && !run.beams.length && !run.ships.some(u => u.action?.move)) {
    ambientCell = cells[Math.floor(random(run.now, 'spark') * cells.length)]
    direction = Math.floor(random(run.now, 'axis') * 6)
    ambientAge = 0
  }
  // Also repaint the first frame after the last light fades.
  return active || !!ambientCell
}

function drawRipples(c: CanvasRenderingContext2D) {
  if (ambientCell) {
    const t = ambientAge / ambientMs
    c.save()
    c.translate(ambientCell.x, ambientCell.y)
    c.rotate(direction * Math.PI / 3)
    pulse(c, 6 * t, 1, palette.move, .43 * Math.sin(Math.PI * t))
    c.restore()
  }
  for (const { cell, age } of ripples) {
    const t = age / rippleMs
    c.save()
    c.translate(cell.x, cell.y)
    for (let j = 0; j < 6; j++) {
      c.rotate(Math.PI / 3)
      pulse(c, 1 + 3 * t, 1, palette.move, .68 * (1 - t) ** 2)
    }
    c.restore()
  }
}

export function gridLights(c: CanvasRenderingContext2D, run: Run, progress: Map<Pilot, number>) {
  if (reduced.matches || (!progress.size && !run.beams.length && !ambientCell && !ripples.length)) return
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.globalCompositeOperation = 'lighter'
  drawRipples(c)
  for (const [ship, t] of progress) {
    const to = ship.action?.to
    if (!to) continue
    c.save()
    c.translate(ship.p.x, ship.p.y)
    c.rotate(Math.atan2(to.y - ship.p.y, to.x - ship.p.x))
    const strength = .45 * Math.sin(Math.PI * t)
    for (const side of [-1, 1]) pulse(c, 1.5 + 2 * t, side, palette.move, strength)
    c.restore()
  }
  for (const beam of run.beams) {
    const t = (run.now - beam.at) / beamDuration
    // Beam endpoints may be interpolated mid-step. Keep sparks on the actual lattice.
    const from = cells[beam.from.i]
    const to = cells[beam.to.i]
    c.save()
    c.translate(from.x, from.y)
    c.rotate(-beam.d * Math.PI / 3)
    const head = (2 * distance(from, to) + 1) * (1 - (1 - t) ** 2)
    for (const side of [-1, 1]) pulse(c, head, side, palette.fire, .76 * (1 - t * t))
    c.restore()

    // Only the first beam in a simultaneous hit carries the volley damage.
    if (!beam.damage) continue
    c.save()
    c.translate(to.x, to.y)
    const arms = beam.killed ? 6 : 3
    for (let j = 0; j < arms; j++) {
      c.rotate(2 * Math.PI / arms)
      pulse(c, (beam.killed ? 5 : 2) * t, 1, beam.killed ? palette.destroy : palette.fire,
        (beam.killed ? .88 : .48) * Math.sin(Math.PI * t))
    }
    c.restore()
  }
  c.restore()
}
