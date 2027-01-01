import { cells, height, width, type Cell } from '../board'
import { movementProgress } from './movement'
import { identity } from './players'
import type { Pilot, Run } from './sandbox'
import type { Shot } from './weaponOrders'

export const axes = ['E', 'NE', 'NW', 'W', 'SW', 'SE']
export const puckRadius = 0.81
export const rockRadius = 0.76
export const spacing = Math.sqrt(3)
const epsilon = 1e-9
export type Point = Pick<Cell, 'x' | 'y'>
type Body = { key: string; center: Cell; radius: number; ship?: Pilot }

export function position(u: Pilot, progress: Map<Pilot, number>) {
  const f = progress.get(u),
    to = u.action?.to
  if (!f || !to) return u.p
  return { ...u.p, x: u.p.x + f * (to.x - u.p.x), y: u.p.y + f * (to.y - u.p.y) }
}

export function scene(run: Run, progress = movementProgress(run)) {
  const bodies = new Map<string, Body>()
  for (const ship of run.ships) {
    const key = identity(ship)
    bodies.set(key, {
      key,
      ship,
      center: position(ship, progress),
      radius: (puckRadius * run.mobility(ship).diameter) / 100,
    })
  }
  run.layout.rocks.forEach((i, j) => {
    const key = run.layout.objectIds![j]
    if (run.rockEnergy(i)) bodies.set(key, { key, center: cells[i], radius: rockRadius })
  })
  return { run, bodies }
}
export type Scene = ReturnType<typeof scene>

// Projection onto a unit ray. Clamp round-off at a tangent and at the emitter.
export function entryDistance(start: Point, dir: Point, center: Point, radius: number) {
  const x = center.x - start.x,
    y = center.y - start.y
  const along = x * dir.x + y * dir.y
  const disc = radius * radius - (x * dir.y - y * dir.x) ** 2
  if (disc < -epsilon) return Infinity
  const half = Math.sqrt(Math.max(0, disc))
  return along + half < -epsilon ? Infinity : Math.max(0, along - half)
}

function edge(p: number, d: number, limit: number) {
  return Math.abs(d) < epsilon ? Infinity : ((d > 0 ? limit : 0) - p) / d
}

export function cast(world: Scene, u: Pilot, bearing: number) {
  const { center, radius } = world.bodies.get(identity(u))!
  const radians = (-bearing * Math.PI) / (3 * world.run.laser.rotation)
  const dir = { x: Math.cos(radians), y: Math.sin(radians) }
  const from = { x: center.x + radius * dir.x, y: center.y + radius * dir.y }
  let distance = Math.min(edge(from.x, dir.x, width), edge(from.y, dir.y, height))
  let body: Body | undefined
  for (const other of world.bodies.values()) {
    if (other.ship === u) continue
    const t = entryDistance(from, dir, other.center, other.radius)
    if (t < distance - epsilon || (Math.abs(t - distance) <= epsilon && (!body || other.key < body.key))) {
      distance = t
      body = other
    }
  }
  const p = { x: from.x + distance * dir.x, y: from.y + distance * dir.y }
  return { from, p, body, ship: body?.ship, id: body?.ship ? world.run.label(body.ship, u.owner) : body?.key }
}

export function withinRange(a: Point, b: Point, range: number) {
  const length = Math.hypot(a.x - b.x, a.y - b.y)
  return length > epsilon && length <= range * spacing + epsilon
}

export function solution(world: Scene, u: Pilot, shot: Pick<Shot, 'target' | 'key'>) {
  const { run, bodies } = world
  const center = bodies.get(identity(u))!.center
  const point = shot.key
    ? bodies.get(shot.key)?.center
    : shot.target.startsWith('H')
      ? cells[Number(shot.target.slice(1)) - 1]
      : undefined
  const dx = point ? point.x - center.x : 0,
    dy = point ? point.y - center.y : 0
  const length = Math.hypot(dx, dy)
  const turn = run.laser.rotation
  const angle = point ? (Math.atan2(-dy, dx) * 3) / Math.PI : axes.indexOf(shot.target)
  const bearing = (Math.round(angle * turn) + 6 * turn) % (6 * turn)
  const contact = cast(world, u, bearing)
  const inRange = point ? withinRange(center, point, run.mobility(u).range) : angle >= 0
  const body = contact.body
  const occupied =
    body && point && Math.hypot(body.center.x - point.x, body.center.y - point.y) <= body.radius + epsilon
  const blocked = shot.key
    ? body?.key !== shot.key
    : contact.ship?.owner === u.owner ||
      (!!body &&
        !!point &&
        !occupied &&
        Math.hypot(contact.p.x - center.x, contact.p.y - center.y) < length - epsilon)
  const reason = !inRange
    ? 'Out of range'
    : blocked
      ? 'Blocked by ' + (contact.id ?? 'obstruction')
      : undefined
  return { point, bearing, contact, inRange, reason, occupied }
}

export function visibleFireHexes(run: Run, ships: Pilot[]) {
  const world = scene(run)
  const visible = new Set<number>()
  for (const p of cells)
    if (
      ships.length &&
      ships.every((u) => {
        const aim = solution(world, u, { target: 'H' + (p.i + 1) })
        return aim.inRange && (!aim.reason || aim.occupied)
      })
    )
      visible.add(p.i)
  return visible
}
