import { match, ids, type Setup } from '../config'
export function random(...parts: (string | number)[]) {
  let h = 2166136261
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export const directions = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
]
const { columns: w, rows: h } = match
export const width = (w + 0.5) * Math.sqrt(3),
  height = 1.5 * h + 0.5
export const cells = Array.from({ length: w * h }, (_, i) => {
  const r = Math.floor(i / w),
    q = (i % w) - Math.floor(r / 2)
  return { i, q, r, x: Math.sqrt(3) * (q + r / 2 + 0.5), y: 1 + r * 1.5 }
})
export type Cell = (typeof cells)[number]
export type Unit = { id: string; p: Cell; e: number }
export function distance(a: Cell, b: Cell) {
  const q = a.q - b.q,
    r = a.r - b.r
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}
function neighbor(p: Cell, [dq, dr]: number[]) {
  const r = p.r + dr,
    col = p.q + dq + Math.floor(r / 2)
  return col >= 0 && col < w ? cells[r * w + col] : undefined
}
export const rays = cells.map((p) =>
  directions.map((d) => {
    const path: Cell[] = []
    for (let a = neighbor(p, d); a; a = neighbor(a, d)) path.push(a)
    return path
  }),
)
export const neighbors = cells.map((p) => rays[p.i].flatMap((ray) => ray.slice(0, 1)))
export const step = (p: Cell, d: number): Cell | undefined => rays[p.i][d]?.[0]
export function pick(x: number, y: number) {
  return cells.find((p) => {
    const dx = Math.abs(p.x - x),
      dy = Math.abs(p.y - y)
    return dx <= Math.sqrt(3) / 2 && dy + dx / Math.sqrt(3) <= 1
  })
}
export function groups<T extends Unit>(ships: T[]) {
  const left = new Set(ships.filter((s) => s.e > 0)),
    result: T[][] = []
  for (const s of left) {
    const g = [s]
    left.delete(s)
    for (const a of g)
      for (const b of left)
        if (a.id[0] === b.id[0] && distance(a.p, b.p) === 1) {
          left.delete(b)
          g.push(b)
        }
    result.push(g)
  }
  return result
}
export function deploy(s: Setup) {
  const fleets = ids.slice(0, s.players).split('')
  const free = new Set(cells)
  const offset = Math.floor(random(s.seed, 'rotation') * s.players) + s.rotation
  const teams = fleets.map((f, i) => {
    const angle =
      (2 * Math.PI * ((offset + i) % s.players)) / s.players + (s.players === 4 ? Math.PI * 1.25 : Math.PI)
    const scale = 0.41 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)))
    const x = width * (0.5 + scale * Math.cos(angle)),
      y = height * (0.5 + scale * Math.sin(angle))
    return {
      f,
      units: [] as Unit[],
      rank: cells
        .map((p) => ({ p, score: Math.hypot(p.x - x, p.y - y) + random(s.seed, f, p.i) * 2.7 }))
        .sort((a, b) => a.score - b.score),
    }
  })
  for (let i = 1; i <= s.ships; i++)
    for (const { f, units, rank } of teams) {
      const p = rank.find(
        ({ p }) => free.has(p) && (!units.length || units.some((u) => distance(u.p, p) === 1)),
      )?.p
      if (!p) throw Error('Deployment blocked')
      units.push({ id: f + i, p, e: s.energy })
      free.delete(p)
    }
  return teams.flatMap((t) => t.units)
}
