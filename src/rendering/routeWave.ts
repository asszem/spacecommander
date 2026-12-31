import type { Cell } from '../board'
import { view } from '../config'

export type VisibleRoute = { start: Cell; route: Cell[] }
type Wave = {
  path: VisibleRoute
  samples: ReturnType<typeof samplePath>
  age: number
  skipped: number
  opacity: number
}

const fadeMs = 260
const periodMs = 1650
const wavelength = 2.4
const samplesPerHex = 14

// Blend the two edge normals at a bend. At a reversal the offsets naturally
// shrink to zero, so the strands meet instead of jumping across the path.
function samplePath({ start, route }: VisibleRoute) {
  const cells = [start, ...route]
  const normals = route.map((to, i) => {
    const from = cells[i]
    const angle = Math.atan2(to.y - from.y, to.x - from.x)
    return { x: -Math.sin(angle), y: Math.cos(angle) }
  })
  const samples = []
  for (const [i, to] of route.entries()) {
    const from = cells[i]
    const normal = normals[i]
    for (let j = i ? 1 : 0; j <= samplesPerHex; j++) {
      const t = j / samplesPerHex
      const neighbor = normals[t < .5 ? i - 1 : i + 1] ?? normal
      const blend = Math.max(0, .5 - 2 * Math.min(t, 1 - t))
      const distance = i + t
      const radius = .3 * Math.min(1, distance * 3, (route.length - distance) * 3)
      samples.push({
        distance,
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        nx: radius * (normal.x + (neighbor.x - normal.x) * blend),
        ny: radius * (normal.y + (neighbor.y - normal.y) * blend),
      })
    }
  }
  return samples
}

// A moving ship consumes the front of its route. Keep the twist in world space.
function continues(previous: VisibleRoute, next: VisibleRoute) {
  const offset = previous.route.length - next.route.length
  if (offset < 0 || (offset ? previous.route[offset - 1] : previous.start) !== next.start) return false
  return next.route.every((cell, i) => cell === previous.route[i + offset])
}

export class RouteWaves {
  private visible: Wave[] = []
  private fading: Wave[] = []

  reset() {
    this.visible = []
    this.fading = []
  }

  show(paths: VisibleRoute[]) {
    const previous = this.visible
    this.visible = []
    for (const path of paths) {
      if (!path.route.length) continue
      const index = previous.findIndex(wave => continues(wave.path, path))
      if (index < 0) {
        this.visible.push({ path, samples: samplePath(path), age: 0, skipped: 0, opacity: 1 })
        continue
      }
      const [wave] = previous.splice(index, 1)
      if (wave.path.route.length !== path.route.length) {
        wave.skipped += wave.path.route.length - path.route.length
        wave.path = path
        wave.samples = samplePath(path)
      }
      this.visible.push(wave)
    }
    for (const wave of previous) if (wave.age > 0) this.fading.push(wave)
  }

  advance(ms: number) {
    const repaint = !!(this.visible.length || this.fading.length)
    // Freeze the twist and reveal point of superseded paths while they fade.
    for (const wave of this.fading) wave.opacity -= ms / fadeMs
    this.fading = this.fading.filter(wave => wave.opacity > 0)
    for (const wave of this.visible) wave.age += ms
    return repaint
  }

  *strands() {
    for (const wave of [...this.visible, ...this.fading]) {
      if (!wave.age) continue
      const length = wave.path.route.length + wave.skipped
      const reach = wave.age / Math.min(150, 2400 / length)
      const opacity = Math.min(1, wave.age / 140) * wave.opacity
      const turns = (wave.age % periodMs) / periodMs
      const points = []
      for (const { distance, x, y, nx, ny } of wave.samples) {
        const along = distance + wave.skipped
        if (along > reach) break
        const phase = 2 * Math.PI * (along / wavelength - turns)
        const offset = Math.sin(phase)
        points.push({ x, y, dx: nx * offset, dy: ny * offset, near: Math.cos(phase) >= 0 })
      }
      if (points.length > 1) yield { points, opacity }
    }
  }

  draw(c: CanvasRenderingContext2D) {
    if (!this.visible.length && !this.fading.length) return
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.lineJoin = c.lineCap = 'round'
    for (const { points, opacity } of this.strands()) {
      // Swap brightness and width every half turn to give crossings depth.
      const front = new Path2D()
      const back = new Path2D()
      for (const side of [-1, 1]) {
        let path: Path2D | undefined
        let last = points[0]
        for (const p of points) {
          const next = p.near === (side === 1) ? front : back
          if (path !== next) {
            path = next
            path.moveTo(last.x + side * last.dx, last.y + side * last.dy)
          }
          path.lineTo(p.x + side * p.dx, p.y + side * p.dy)
          last = p
        }
      }
      c.strokeStyle = view.grid.move
      c.globalAlpha = .5 * opacity
      c.lineWidth = .036
      c.stroke(back)
      c.globalAlpha = .15 * opacity
      c.lineWidth = .15
      c.stroke(front)
      c.strokeStyle = view.hexNumbers.matchColor
      c.globalAlpha = .74 * opacity
      c.lineWidth = .05
      c.stroke(front)
    }
    c.restore()
  }
}
