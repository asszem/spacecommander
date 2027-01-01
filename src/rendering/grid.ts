import { cells, type Cell } from '../board'
import { AmbientLights } from './ambient'
import { hexOutline } from './hexOutline'
import { RouteWaves, type VisibleRoute } from './routeWave'
import { view } from '../config'
import { beamDuration } from '../simulation/lasers'
import type { Pilot, Run } from '../simulation/sandbox'

const half = Math.sqrt(3) / 2
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let until = 0
let visible = false
let opacity = 0
export function gridOpacity(active: boolean, hidden: boolean) {
  const now = performance.now()
  if (visible && !active) until = now + 180
  visible = active && !hidden
  if (hidden || reduced.matches) until = 0
  opacity = visible ? 1 : until ? Math.min(1, Math.max(0, 1 - (now - until) / 160)) : 0
  return opacity
}
export function fadingGrid() {
  return !visible && opacity > 0
}
const palette = view.grid
const waves = new RouteWaves()

export function drawRouteWaves(c: CanvasRenderingContext2D, paths: VisibleRoute[]) {
  if (reduced.matches) return
  waves.show(paths)
  waves.draw(c)
}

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
  for (const cell of cells) hexOutline(c, cell)
  c.globalAlpha = .47
  c.stroke()
  c.restore()
}

// In local coordinates each unit step follows a hex edge along the firing or travel axis.
function pulse(c: CanvasRenderingContext2D, head: number, side: number, ink: string, strength: number, trail = 2.4, size = 1) {
  // A negative trail sends the bright end toward the origin.
  const start = Math.max(0, head - trail)
  if (head === start || strength <= 0) return
  const low = Math.min(start, head)
  const high = Math.max(start, head)
  const y = (t: number) => side * (.5 + .5 * Math.abs(1 - t % 2))
  const glow = c.createLinearGradient(start * half, 0, head * half, 0)
  glow.addColorStop(0, ink + '00')
  glow.addColorStop(.72, ink + '99')
  glow.addColorStop(1, ink)
  c.beginPath()
  c.moveTo(low * half, y(low))
  for (let j = Math.floor(low) + 1; j < high; j++) c.lineTo(j * half, y(j))
  c.lineTo(high * half, y(high))
  c.strokeStyle = glow
  c.globalAlpha = strength * .18
  c.lineWidth = .16 * size
  c.stroke()
  c.globalAlpha = strength
  c.lineWidth = .047 * size
  c.stroke()
  c.fillStyle = ink
  c.beginPath()
  c.arc(head * half, y(head), .055 * size, 0, 2 * Math.PI)
  c.fill()
}

// Presentation time advances only during play. Pointer feedback stays responsive
// even at slow simulation speeds, without changing simulation state or saves.
type Ripple = { cell: Cell; age: number; inward: boolean }
const ripples: Ripple[] = []
const rippleMs = 540
const ambient = new AmbientLights()

export function resetGridLights() {
  waves.reset()
  ripples.length = 0
  ambient.reset()
}

reduced.addEventListener('change', resetGridLights)

export function rippleGrid(cell: Cell, inward: boolean) {
  if (reduced.matches) return
  if (ripples.length >= 8) ripples.shift()
  ripples.push({ cell, age: 0, inward })
}

export function advanceRipples(delta: number) {
  if (reduced.matches) return false
  const active = ripples.length > 0
  for (const ripple of ripples) ripple.age += delta
  while (ripples.length && ripples[0].age >= rippleMs) ripples.shift()

  return active
}

export function advanceGridLights(run: Run, delta: number) {
  if (reduced.matches) return false
  const active = advanceRipples(delta)
  const route = waves.advance(delta)
  const idle = !route && !active && !run.beams.length && !run.ships.some(u => u.action?.move)
  // Also repaint the first frame after the last light fades.
  return ambient.advance(run.now, delta, idle) || route || active
}

function drawRipples(c: CanvasRenderingContext2D) {
  ambient.draw(c)
  for (const { cell, age, inward } of ripples) {
    const t = age / rippleMs
    c.save()
    c.translate(cell.x, cell.y)
    for (let j = 0; j < 6; j++) {
      c.rotate(Math.PI / 3)
      if (inward) {
        const approach = Math.min(1, t / .75)
        const fade = Math.min(1, (1 - t) * 4)
        pulse(c, 3 * (1 - approach) ** 2, 1, palette.move, (.32 + .55 * approach) * fade, -1.7, 1.15)
      } else {
        pulse(c, 1 + 3 * t, 1, palette.move, .68 * (1 - t) ** 2)
      }
    }
    c.restore()
  }
}

export function gridLights(c: CanvasRenderingContext2D, run: Run, progress: Map<Pilot, number>) {
  if (reduced.matches) return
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
    // Anchor the trails two hexes aft so both heads follow the stern on the grid.
    c.translate(-4 * half, 0)
    const strength = .62 * Math.sin(Math.PI * t)
    pulse(c, 3.2 + 2 * t, 1, palette.move, strength, 2.8, 1.15)
    pulse(c, 3 + 2 * t, -1, palette.move, strength * .85, 2.2, .95)
    c.restore()
  }
  for (const beam of run.beams) {
    const t = (run.now - beam.at) / beamDuration
    const { to } = beam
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
