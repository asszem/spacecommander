import { width, height, type Cell } from '../board'
import type { MappedOrder } from '../commands/orderMap'
import { backdrop, color as ownerColor, ctx as c, dot, line } from './arena'

type Route = Pick<MappedOrder, 'index' | 'start' | 'route' | 'targets' | 'patrol' | 'blocked'>

function color(order: Route) {
  return order.blocked ? '#ff9672' : order.index ? '#a8caff' : '#ffe09b'
}

// Place the tip inside the receiving hex, clear of the departing ship.
export function patrolArrow(from: Cell, to: Cell, ink: string) {
  if (from.i === to.i) return
  c.save()
  c.translate(to.x, to.y)
  c.rotate(Math.atan2(to.y - from.y, to.x - from.x))
  c.beginPath()
  c.moveTo(-0.2, 0)
  c.lineTo(-0.65, -0.22)
  c.lineTo(-0.55, 0)
  c.lineTo(-0.65, 0.22)
  c.closePath()
  c.fillStyle = ink
  c.fill()
  c.restore()
}

export function drawOrderRoutes(orders: Route[]) {
  c.save()
  for (const order of orders) {
    const ink = color(order)
    let last = order.start
    c.setLineDash(order.index ? [0.19, 0.13] : [])
    for (const point of order.route) {
      line(last, point, ink, 0.08)
      if (order.patrol) patrolArrow(last, point, ink)
      last = point
    }
    for (const target of order.targets) {
      dot(target.x, target.y, 0.87, ink + '24')
      c.strokeStyle = ink
      c.lineWidth = 0.07
      c.stroke()
    }
  }
  c.restore()
}

export function drawOrderLabels(orders: MappedOrder[]) {
  if (!orders.length) return
  const multiple = orders.some((order) => order.ship !== orders[0].ship)
  const placed: { x: number; y: number; w: number }[] = []
  c.save()
  c.scale(1 / 32, 1 / 32)
  c.font = 'bold 13px system-ui'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const order of orders) {
    const ink = color(order)
    const prefix = multiple ? order.ship + ' ' : ''
    const label = prefix + 'NQ' + (order.index + 1) + ' · ' + order.label
    const w = c.measureText(label).width + 16
    const target = order.targets.at(-1)!
    const x = Math.max(w / 2, Math.min(width * 32 - w / 2, target.x * 32))
    const y0 = target.y * 32
    let y = y0
    for (let i = 0; i < height * 3; i++) {
      const candidate = y0 + (i % 2 ? 1 : -1) * (40 + 24 * Math.floor(i / 2))
      if (candidate < 12 || candidate > height * 32 - 12) continue
      if (placed.every((p) => Math.abs(p.x - x) >= (p.w + w) / 2 + 3 || Math.abs(p.y - candidate) >= 23)) {
        y = candidate
        break
      }
    }
    placed.push({ x, y, w })
    c.strokeStyle = ink
    c.lineWidth = 1.5
    c.beginPath()
    c.moveTo(target.x * 32, y0 + Math.sign(y - y0) * 28)
    c.lineTo(x, y)
    c.stroke()
    c.fillStyle = '#091528'
    c.beginPath()
    c.roundRect(x - w / 2, y - 10, w, 20, 6)
    c.fill()
    c.stroke()
    c.textAlign = 'left'
    let left = x - (w - 16) / 2
    for (const token of label.split(/([SC]\d+)/)) {
      c.fillStyle = ink
      if (/^[SC]\d+$/.test(token)) {
        const owner = ownerColor(token)
        c.strokeStyle = backdrop(owner)
        c.lineWidth = 3
        c.strokeText(token, left, y)
        c.fillStyle = owner
      }
      c.fillText(token, left, y)
      left += c.measureText(token).width
    }
  }
  c.restore()
}
