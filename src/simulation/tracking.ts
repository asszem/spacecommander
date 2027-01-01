import type { Run, Pilot } from './sandbox'

// Recheck moving lines of sight every 10 simulation units, including crossings
// by third parties. No deadlines depend on display frames.
export const sample = 10
export function trackingDeadline(run: Run) {
  if (!run.ships.some((u) => u.action?.move)) return Infinity
  return run.ships.some((u) => {
    const shot = u.weapons[0]
    return (
      shot && !shot.fireAt && !u.weaponHeld && u.integrity.Weapons && (shot.target || u.weapons[1]?.target)
    )
  })
    ? run.now + sample - (run.now % sample)
    : Infinity
}

export function weaponDeadline(run: Run, u: Pilot) {
  const shot = u.weapons[0]
  if (shot?.fireAt) return shot.fireAt
  if (!shot?.ready || !u.rotation) return Infinity
  return run.now + Math.ceil((Math.abs(u.rotation) * 100 - (u.turnWork ?? 0)) / run.mobility(u).turn)
}

function turn(run: Run, u: Pilot, delta: number) {
  if (!u.rotation || !delta) return
  const work = delta * run.mobility(u).turn + (u.turnWork ?? 0)
  const step = Math.sign(u.rotation) * Math.min(Math.abs(u.rotation), Math.floor(work / 100))
  const circle = run.laser.rotation * 6
  u.facing = (u.facing + step + circle) % circle
  u.rotation -= step
  u.turnWork = u.rotation ? work % 100 : 0
}

export function rotate(run: Run, delta: number) {
  for (const u of run.ships) turn(run, u, delta)
}

export function orient(run: Run, u: Pilot, bearing?: number, order?: number) {
  const unit = run.laser.rotation
  const desired = bearing ?? (u.action?.move && u.action.move.d * unit)
  if (desired !== undefined) u.awaitingHeading = false
  const delta = () => (desired === undefined ? 0 : ((desired - u.facing + 9 * unit) % (6 * unit)) - 3 * unit)
  // Reconcile interpolated frame turns against the new center at a simulation
  // boundary. Only the same active order can use this interval's turning work.
  const prev = u.tracking
  if (order && prev?.order === order && prev.at < run.now && run.now - prev.at <= sample) {
    u.facing = prev.facing
    u.turnWork = prev.work
    u.rotation = delta()
    turn(run, u, run.now - prev.at)
  }
  u.rotation = delta()
  if (!u.rotation) u.turnWork = 0
  u.tracking = order ? { order, at: run.now, facing: u.facing, work: u.turnWork ?? 0 } : undefined
}
