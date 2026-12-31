import { cells, random, step, type Cell } from '../board'
import { view } from '../config'

type Glint = { cell: Cell; direction: number; delay: number; edges: number }
type Cluster = { age: number; duration: number; brightness: number; glints: Glint[] }

// Each cluster fans out, converges or sweeps around a junction. Adjacent edges
// catch the light at slightly different times without a moving point at the tip.
export function cluster(seed: number): Cluster {
  const sample = (key: string) => random('idle', seed, key)
  const origin = cells[Math.floor(sample('origin') * cells.length)]
  const axis = Math.floor(sample('axis') * 6)
  const count = 2 + Math.floor(sample('count') * 4)
  const pattern = Math.floor(sample('pattern') * 3)
  const duration = 850 + sample('duration') * 800
  const spread = duration * (.23 + .35 * sample('spread'))
  const glints: Glint[] = [{
    cell: origin, direction: axis, delay: pattern === 1 ? spread : 0, edges: 6,
  }]
  for (let i = 0; i < count; i++) {
    const direction = (axis + (pattern === 2 ? i : Math.floor(i * 6 / count))) % 6
    const cell = step(origin, direction)
    if (!cell) continue
    const delay = pattern === 2 ? (i + 1) / count : pattern === 1 ? 0 : 1
    glints.push({
      cell, direction,
      delay: spread * (delay + .2 * sample('delay' + i)),
      edges: 2 + Math.floor(sample('length' + i) * 3),
    })
  }
  return { age: 0, duration, brightness: .14 + sample('brightness') * .09, glints }
}

const corners = Array.from({ length: 6 }, (_, j) => {
  const angle = (j - .5) * Math.PI / 3
  return { x: Math.cos(angle), y: Math.sin(angle) }
})

export class AmbientLights {
  private clusters: Cluster[] = []
  private next = 0

  reset() {
    this.clusters = []
    this.next = 0
  }

  advance(now: number, delta: number, idle: boolean) {
    const active = this.clusters.length > 0
    for (const light of this.clusters) light.age += delta
    this.clusters = this.clusters.filter(light => light.age < light.duration)
    this.next -= delta
    if (idle && this.next <= 0 && this.clusters.length < 4) {
      this.clusters.push(cluster(now))
      this.next = 300 + 350 * random('idle gap', now)
    }
    return active || this.clusters.length > 0
  }

  draw(c: CanvasRenderingContext2D) {
    c.strokeStyle = view.grid.move
    for (const { age, duration, brightness, glints } of this.clusters) {
      for (const { cell, direction, delay, edges } of glints) {
        const t = (age - delay) / (duration - delay)
        if (t <= 0 || t >= 1) continue
        for (let i = 0; i < edges; i++) {
          const phase = (t - .22 * i / (edges - 1)) / .78
          if (phase <= 0 || phase >= 1) continue
          const j = (6 - direction + i) % 6
          const a = corners[j], b = corners[(j + 1) % 6]
          const intensity = brightness * Math.sin(phase * Math.PI) ** 2
          c.beginPath()
          c.moveTo(cell.x + a.x, cell.y + a.y)
          c.lineTo(cell.x + b.x, cell.y + b.y)
          c.globalAlpha = intensity * .14
          c.lineWidth = .12
          c.stroke()
          c.globalAlpha = intensity
          c.lineWidth = .036
          c.stroke()
        }
      }
    }
  }
}
