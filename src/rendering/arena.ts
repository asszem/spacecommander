import { drawGrid } from './grid'
import { height, width, random, pick, distance, type Cell, type Unit } from '../board'
import { ids, view } from '../config'
import { identityOwner } from '../simulation/players'
import type { Run } from '../simulation/sandbox'

export let playerColor = view.colors[0]
const playerColors = new Map<number, string>()
export const ownerColor = (owner: number) => playerColors.get(owner) ?? '#acbed6'
const contactColors = new Map<string, string>()
export function updateShipColors(run: Run) {
  playerColor = run.player.color
  playerColors.clear()
  for (const player of run.players) playerColors.set(player.id, player.color)
  contactColors.clear()
  run.player.contacts.forEach((uid, index) => {
    const owner = identityOwner(uid)
    contactColors.set('C' + (index + 1), ownerColor(owner))
  })
}
export function color(id: string) {
  if (/^C\d/.test(id)) return contactColors.get(id) ?? '#acbed6'
  return /^[SG']/.test(id) ? playerColor : view.colors[ids.indexOf(id[0])] ?? playerColor
}

export function luminance(ink: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(ink.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
// Choose the higher contrast backing for arbitrary player-selected sRGB colors.
export function backdrop(ink: string) {
  return luminance(ink) > 0.179 ? '#000' : '#fff'
}
export const canvas = document.querySelector('canvas')!
export const ctx = canvas.getContext('2d')!
let scale = 1,
  ox = 0,
  oy = 0
export function boardPoint(e: MouseEvent) {
  return { x: (e.offsetX - ox) / scale, y: (e.offsetY - oy) / scale }
}
export function at(e: MouseEvent) {
  const { x, y } = boardPoint(e)
  return pick(x, y)
}
export function line(a: Pick<Cell, 'x' | 'y'>, b: Pick<Cell, 'x' | 'y'>, c: string, w: number) {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.strokeStyle = c
  ctx.lineWidth = w
  ctx.stroke()
}
export function dot(x: number, y: number, r: number, c: string) {
  ctx.fillStyle = c
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
export function selectionGlow(x: number, y: number, radius: number) {
  const outer = radius * 1.65
  const glow = ctx.createRadialGradient(x, y, 0, x, y, outer)
  glow.addColorStop(0, '#ffb52e18')
  glow.addColorStop(0.6, '#ffda73dc')
  glow.addColorStop(0.76, '#ffad3055')
  glow.addColorStop(1, '#ffad3000')
  ctx.save()
  ctx.fillStyle = glow
  ctx.fillRect(x - outer, y - outer, outer * 2, outer * 2)
  ctx.restore()
}
let lattice: HTMLCanvasElement
let sky: HTMLCanvasElement
function background(w: number, h: number) {
  sky = document.createElement('canvas')
  sky.width = canvas.width
  sky.height = canvas.height
  const c = sky.getContext('2d')!
  c.scale(devicePixelRatio, devicePixelRatio)
  c.fillStyle = '#050b19'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 80; i++) {
    const x = random(i) * w,
      y = h * (0.85 - (0.7 * x) / w + 0.5 * (random(i, 2) - 0.5)),
      r = w * (0.04 + random(i, 3) * 0.26)
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, i % 3 ? '#1e70b510' : '#7451cb16')
    g.addColorStop(1, '#11214d00')
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  for (let i = 0; i < w * 1.6; i++) {
    const size = random(i, 1) ** 6 * 1.6 + 0.45
    c.fillStyle = 'rgba(194,226,255,' + (0.12 + random(i, 2) * 0.62) + ')'
    c.fillRect(random(i, 3) * w, random(i, 4) * h, size, size)
  }
  lattice = document.createElement('canvas')
  lattice.width = canvas.width
  lattice.height = canvas.height
  const grid = lattice.getContext('2d')!
  grid.setTransform(
    scale * devicePixelRatio,
    0,
    0,
    scale * devicePixelRatio,
    ox * devicePixelRatio,
    oy * devicePixelRatio,
  )
  drawGrid(grid, w, h, scale)
}
export function base(ships: Unit[], moving: Unit[], opacity = 1) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = devicePixelRatio
  scale = Math.min((w - 10) / width, (h - 10) / height)
  ox = (w - scale * width) / 2
  oy = (h - scale * height) / 2
  if (!sky || canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
    background(w, h)
  }
  ctx.resetTransform()
  ctx.drawImage(sky, 0, 0)
  if (opacity) {
    ctx.globalAlpha = opacity
    ctx.drawImage(lattice, 0, 0)
    ctx.globalAlpha = 1
  }
  ctx.setTransform(scale * d, 0, 0, scale * d, ox * d, oy * d)
  if (opacity < 1) {
    ctx.save()
    ctx.strokeStyle = '#92c3f339'
    ctx.lineWidth = 0.035
    ctx.strokeRect(0, 0, width, height)
    ctx.restore()
  }
  for (const [i, a] of ships.entries())
    for (const [j, b] of ships.entries()) {
      if (i >= j || a.id[0] !== b.id[0] || distance(a.p, b.p) !== 1) continue
      const from = moving[i].p,
        to = moving[j].p
      if (Math.hypot(from.x - to.x, from.y - to.y) < 1.9) line(from, to, color(a.id) + '9a', 0.075)
    }
}
export const silhouettes = [
  'M0 -51L39 35L12 21L0 30L-12 21L-39 35Z',
  'M0 -50L16 -9L38 -25L32 32L0 19L-32 32L-38 -25L-16 -9Z',
  'M0 -53L35 2L22 38L0 20L-22 38L-35 2Z',
  'M0 -51L13 -12L36 8L42 35L0 15L-42 35L-36 8L-13 -12Z',
  'M0 -48L36 -4L30 24L-30 24L-36 -4Z',
  'M0 -50L17 2L42 -22L27 36L-27 36L-42 -22L-17 2Z',
]
export const hulls = silhouettes.map((x) => new Path2D(x))
export function ship(
  s: Unit,
  selected = false,
  angle = Math.atan2(height / 2 - s.p.y, width / 2 - s.p.x) + Math.PI / 2,
) {
  const { x, y } = s.p,
    c = color(s.id)
  ctx.save()
  ctx.translate(x, y)
  if (selected) selectionGlow(0, 0, 0.78)
  dot(0, 0, 0.78, c + '19')
  if (selected) {
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 0.05
    ctx.stroke()
  }
  ctx.save()

  ctx.rotate(angle)
  ctx.scale(0.011, 0.011)
  ctx.shadowBlur = 10
  ctx.shadowColor = c
  dot(0, 30, 7, 'white')
  ctx.fillStyle = c
  ctx.fill(hulls[ids.indexOf(s.id[0])])
  ctx.shadowBlur = 0
  ctx.fillStyle = '#101e32'
  ctx.fill(new Path2D('M0 -28 L12 15 L0 9 L-12 15Z'))
  dot(0, -4, 4, '#fff')
  ctx.restore()
  ctx.restore()
}
export function values(s: Unit, exact: boolean, occupied: { x: number; y: number; w: number }[]) {
  const size = Math.max(12, Math.round(scale * 0.44))
  ctx.save()
  // Draw labels at CSS pixel size so glyph rasterization never uses a fractional pixel font.
  ctx.translate(s.p.x, s.p.y)
  ctx.scale(1 / scale, 1 / scale)
  ctx.font = 'bold ' + size + 'px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  function label(text: string, y: number, c: string) {
    const w = (ctx.measureText(text).width + 2) / scale
    const offset =
      [0, -0.38, 0.38, -0.75, 0.75].find((dx) => {
        const x = s.p.x + dx
        return (
          x >= w / 2 &&
          x <= width - w / 2 &&
          !occupied.some(
            (p) => Math.abs(p.x - x) < (p.w + w) / 2 && Math.abs(p.y - s.p.y - y) < (size * 1.04) / scale,
          )
        )
      }) ?? 0
    occupied.push({ x: s.p.x + offset, y: s.p.y + y, w })
    ctx.save()
    ctx.translate(Math.round(offset * scale), Math.round(y * scale))
    ctx.strokeStyle = '#040916'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeText(text, 0, 0)
    ctx.fillStyle = c
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  label(String(s.e), 0.57, 'white')
  if ('charge' in s && s.charge) label(scale < 23 && !exact ? '◈' : '◈' + s.charge, -0.58, '#ffce78')
  ctx.restore()
}
export function world(e: MouseEvent) {
  const r = canvas.getBoundingClientRect()
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale }
}
export const pixels = () => scale
