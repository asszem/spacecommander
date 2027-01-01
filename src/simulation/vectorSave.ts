import { width, height } from '../board'
import type { Run, Pilot } from './sandbox'
import type { Beam } from './lasers'
import type { Point } from './geometry'

const integer = (n: number) => Number.isSafeInteger(n) && n >= 0
export function onField(p: Point) {
  return (
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= -1e-8 &&
    p.x <= width + 1e-8 &&
    p.y >= -1e-8 &&
    p.y <= height + 1e-8
  )
}
export function validBeam(run: Run, b: Beam) {
  return (
    integer(b.at) &&
    b.at <= run.now &&
    integer(b.bearing) &&
    b.bearing < 6 * run.laser.rotation &&
    integer(b.power) &&
    b.power > 0 &&
    integer(b.damage) &&
    onField(b.from) &&
    onField(b.to) &&
    typeof b.source === 'string' &&
    typeof b.target === 'string' &&
    typeof b.killed === 'boolean' &&
    [b.hit, b.struck].every((s) => s === undefined || typeof s === 'string') &&
    [b.hull, b.absorbed].every((n) => n === undefined || integer(n))
  )
}

export function validTracking(run: Run, u: Pilot) {
  const t = u.tracking
  const head = u.weapons[0]
  if (
    t !== undefined &&
    (!t ||
      !integer(t.order) ||
      !integer(t.at) ||
      t.at > run.now ||
      !integer(t.facing) ||
      t.facing >= 6 * run.laser.rotation ||
      !integer(t.work) ||
      t.work >= 100 ||
      u.weaponHeld ||
      head?.fireAt ||
      t.order !== (head?.target ? head : u.weapons[1])?.id)
  )
    return false
  return (
    (u.turnWork === undefined || (integer(u.turnWork) && u.turnWork < 100)) &&
    u.weapons.every(
      (s) =>
        (s.waiting === undefined || typeof s.waiting === 'string') &&
        (s.fireAt === undefined
          ? s.bearing === undefined
          : s.bearing === u.facing && !u.rotation && s.fireAt <= run.now + run.laser.launch),
    )
  )
}
