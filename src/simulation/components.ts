import { ships } from '../config'
import type { Pilot, Run } from './sandbox'

export const components = ['Engines', 'Weapons', 'Shield generator', 'Reactor'] as const
export type Component = (typeof components)[number]
export function systems(rules = ships, initial: { maxHull?: number; maxShield?: number } = {}) {
  return {
    hull: initial.maxHull ?? rules.hull,
    shield: initial.maxShield ?? rules.shield,
    maxHull: initial.maxHull ?? rules.hull,
    maxShield: initial.maxShield ?? rules.shield,
    integrity: { Engines: 100, Weapons: 100, 'Shield generator': 100, Reactor: 100 },
    progress: { production: 0, charging: 0, recovery: 0 },
    shieldNext: false,
  }
}

export function discharge(u: Pilot, amount: number) {
  const returned = Math.min(amount, u.battery - u.e)
  u.charge -= amount
  u.progress.charging = 0
  u.e += returned
  return amount - returned
}

export function speed(u: Pilot, rules: typeof ships) {
  const min = rules.minimumSpeedPercent
  return u.integrity.Engines ? min + Math.floor(((100 - min) * u.integrity.Engines) / 100) : 0
}

export function rates(u: Pilot, rules: typeof ships) {
  return {
    production: u.e < u.battery ? rules.production * u.integrity.Reactor : 0,
    charging: u.charge < (u.chargeTarget ?? 0) && !u.weaponHeld ? rules.charging * u.integrity.Weapons : 0,
    recovery: u.shield < u.maxShield ? rules.recovery * u.integrity['Shield generator'] : 0,
  }
}

const jobs = ['production', 'charging', 'recovery'] as const
// One completed point costs tick * 100 units of work. A starved consumer
// can wait with one ready point, but cannot accumulate a burst of transfers.
export function powerDeadline(run: Run, u: Pilot) {
  const rate = rates(u, run.systems)
  const unit = run.laser.tick * 100
  let next = Infinity
  for (const job of jobs) {
    const left = unit - u.progress[job]
    if (rate[job] && left > 0) next = Math.min(next, run.now + Math.ceil(left / rate[job]))
  }
  return next
}

export function accrue(run: Run, delta: number) {
  const unit = run.laser.tick * 100
  for (const u of run.ships) {
    const rate = rates(u, run.systems)
    for (const job of jobs) {
      if (!rate[job]) u.progress[job] = 0
      else if (u.progress[job] < unit) u.progress[job] += rate[job] * delta
    }
  }
}

export function distribute(run: Run, u: Pilot) {
  const unit = run.laser.tick * 100
  const p = u.progress
  const r = run.systems
  while (p.production >= unit && u.e < u.battery) {
    p.production -= unit
    u.e++
  }
  if (u.e === u.battery) p.production = 0
  const reserve =
    u.action?.move ||
    (u.queue.length &&
      !u.held &&
      !u.report &&
      (!u.action || u.action.kind === 'rest') &&
      u.integrity.Engines &&
      (u.integrity.Reactor || u.e >= r.movement) &&
      u.queue[0].left)
      ? r.movement
      : 0
  const rate = rates(u, r)
  while (u.e > reserve) {
    const shield = rate.recovery && p.recovery >= unit && u.shield < u.maxShield
    const laser = rate.charging && p.charging >= unit && u.charge < (u.chargeTarget ?? 0)
    if (!shield && !laser) break
    if (shield && (!laser || u.shieldNext)) {
      p.recovery -= unit
      u.shield++
      u.shieldNext = false
    } else {
      p.charging -= unit
      u.charge++
      u.shieldNext = true
    }
    u.e--
  }
  if (!rate.charging || u.charge >= (u.chargeTarget ?? 0)) p.charging = 0
  if (!rate.recovery || u.shield === u.maxShield) p.recovery = 0
}

export type Impact = { power: number; focus?: Component; source: string }
export function damageShip(u: Pilot, hits: Impact[], rules: typeof ships) {
  const total = hits.reduce((n, h) => n + h.power, 0)
  const absorbed = Math.min(total, u.shield)
  u.shield -= absorbed
  // Largest remainders give each beam its proportional share of the shield.
  const parts = hits.map((h) => ({
    ...h,
    blocked: Math.floor((h.power * absorbed) / total),
    remainder: (h.power * absorbed) % total,
  }))
  parts.sort((a, b) => b.remainder - a.remainder || (a.source < b.source ? -1 : 1))
  const extra = absorbed - parts.reduce((n, h) => n + h.blocked, 0)
  let hull = 0
  const before = { ...u.integrity }
  for (const [i, h] of parts.entries()) {
    const through = h.power - h.blocked - Number(i < extra)
    if (!through) continue
    // General hits cycle through systems as the hull deteriorates.
    const system =
      h.focus ?? components[Math.floor((u.maxHull - u.hull + hull) / rules.laser) % components.length]
    const loss = h.focus
      ? through * rules.focusedDamage
      : Math.ceil((through * rules.incidentalPercent) / 100)
    u.integrity[system] = Math.max(0, u.integrity[system] - loss)
    hull += h.focus ? Math.ceil((through * rules.focusedHullPercent) / 100) : through
  }
  hull = Math.min(u.hull, hull)
  u.hull -= hull
  const changes = components.filter((k) => before[k] !== u.integrity[k])
  return { absorbed, hull, changes }
}

// Report permanent stalls once, including ships other group members are waiting on.
export function reportPowerBlock(run: Run, u: Pilot) {
  const waiting = u.queue[0]?.left && !u.held && !u.report && !u.action?.move
  const reason =
    waiting && !u.integrity.Engines
      ? 'Our engines are disabled.'
      : waiting && !u.integrity.Reactor && u.e < run.systems.movement
        ? 'Our reactor is disabled and we lack power to move.'
        : undefined
  const group = u.duty?.startsWith('G') ? u.duty : undefined
  const message =
    reason &&
    reason +
      (group
        ? ' We are holding up ' +
          group +
          '. Inspect ' +
          group +
          'NQ or use ' +
          u.id +
          'ML to leave the group.'
        : ' Travel is on hold. Inspect ' + u.id + 'NQ to change orders.')
  if (message && message !== u.powerBlock)
    run.crews.get(u.owner)!.events.push({ sender: u.id + ' Captain', ack: message })
  u.powerBlock = message
}
