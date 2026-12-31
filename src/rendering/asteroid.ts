import { ctx } from './arena'

// Each rim surrounds an offset ridge. Broad facets stay readable at board scale.
const models = [
  [
    [-67, -18],
    [-34, -59],
    [8, -52],
    [21, -67],
    [62, -28],
    [52, 6],
    [66, 24],
    [25, 59],
    [-18, 48],
    [-47, 56],
    [-65, 22],
  ],
  [
    [-72, -7],
    [-49, -47],
    [-6, -38],
    [35, -62],
    [63, -48],
    [54, -12],
    [72, 10],
    [44, 46],
    [-12, 54],
    [-24, 32],
    [-56, 37],
  ],
  [
    [-57, -41],
    [-15, -72],
    [20, -55],
    [29, -31],
    [59, -19],
    [48, 34],
    [7, 72],
    [-36, 51],
    [-31, 27],
    [-65, 10],
  ],
  [
    [-74, 4],
    [-46, -22],
    [-45, -48],
    [12, -60],
    [65, -27],
    [48, -1],
    [69, 32],
    [17, 43],
    [-4, 62],
    [-53, 43],
  ],
]
const stone = ['#373642', '#514d57', '#69636a', '#93878a', '#b5a69e', '#e1d1b9']

export function asteroid(serial: number, x: number, y: number) {
  const rim = models[(serial - 1) % models.length]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(0.01, 0.01)
  ctx.beginPath()
  for (const [a, b] of rim) ctx.lineTo(a, b)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 6
  ctx.strokeStyle = '#141927'
  ctx.stroke()
  ctx.fillStyle = stone[1]
  ctx.fill()
  for (let j = 0; j < rim.length; j++) {
    const [a, b] = rim[j]
    const [u, v] = rim[(j + 1) % rim.length]
    const light = (u - a) * 1.4 - (v - b)
    const shade = Math.min(5, Math.max(0, Math.round(2 + light / 29)))
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(u, v)
    ctx.lineTo(-10, -6)
    ctx.fillStyle = stone[shade]
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(u, v)
    ctx.lineTo(a * 0.57 - 6, b * 0.57 - 4)
    ctx.fillStyle = j % 3 ? '#18162b42' : '#ffe5c563'
    ctx.fill()
  }
  ctx.restore()
}
