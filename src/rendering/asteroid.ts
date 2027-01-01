import { rockRadius } from '../simulation/geometry'
import { random } from '../board'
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
// Bake the grit and impact pits once per model, independent of frame rate and zoom.
const sprites = models.map((rim, model) => {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 160
  const c = sprite.getContext('2d')!
  c.translate(80, 80)
  c.beginPath()
  for (const [j, [x, y]] of rim.entries()) {
    const [a, b] = rim[(j + rim.length - 1) % rim.length]
    const [u, v] = rim[(j + 1) % rim.length]
    c.lineTo(x + (a - x) * .28, y + (b - y) * .28)
    c.quadraticCurveTo(x, y, x + (u - x) * .28, y + (v - y) * .28)
  }
  c.closePath()
  c.lineWidth = 7
  c.strokeStyle = '#141927'
  c.stroke()
  c.clip()
  const light = c.createRadialGradient(-32, -40, 4, -26, -30, 94)
  light.addColorStop(0, '#d6c5a9')
  light.addColorStop(.52, '#968474')
  light.addColorStop(.86, '#564b49')
  light.addColorStop(1, '#37323b')
  c.fillStyle = light
  c.fillRect(-80, -80, 160, 160)
  for (const [j, [x, y]] of rim.entries()) {
    const [u, v] = rim[(j + 1) % rim.length]
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.lineTo(x * .38, y * .38)
    c.fillStyle = j % 3 ? '#21172345' : '#fff1cc42'
    c.fill()
  }
  for (let i = 0; i < 430; i++) {
    const x = random(model, i, 1) * 144 - 72
    const y = random(model, i, 2) * 144 - 72
    const r = 1 + random(model, i, 3) ** 4 * (i < 90 ? 15 : 5)
    c.beginPath()
    c.ellipse(x, y, r, r * .8, i, 0, Math.PI * 2)
    c.fillStyle = i % 4 ? '#26181946' : '#ffe5ae50'
    c.fill()
  }
  for (const [x, y, r] of [[-23 + model * 12, -13, 14], [31, 10, 8], [-21, 22, 6]]) {
    const pit = c.createLinearGradient(x, y - r, x + r / 2, y + r)
    pit.addColorStop(0, '#1e1522db')
    pit.addColorStop(.73, '#402e2544')
    pit.addColorStop(1, '#ffe6b5ba')
    c.fillStyle = pit
    c.beginPath()
    c.ellipse(x, y, r, r * .88, -.5, 0, Math.PI * 2)
    c.fill()
  }
  return sprite
})

export function asteroid(serial: number, x: number, y: number) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x,y,rockRadius,0,2*Math.PI)
  ctx.strokeStyle='#ebba8899'
  ctx.lineWidth=.035
  ctx.stroke()
  ctx.clip()
  ctx.drawImage(sprites[(serial - 1) % sprites.length], x - .8, y - .8, 1.6, 1.6)
  ctx.restore()
}
