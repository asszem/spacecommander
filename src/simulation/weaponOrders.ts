import { discharge, type Component } from './components'
import { match } from '../config'
import { assignNow } from './groupOperations'
import type { Pilot, Run, Report } from './sandbox'

export type Shot = {
  id: number
  // An empty target stores energy without aiming or scheduling a launch.
  target: string
  key?: string
  focus?: Component
  power: string
  group?: string
  priority?: number
  tracking?: boolean
  storedOnly?: boolean
  amount?: number
  fireAt?: number
  bearing?: number
  waiting?: string
  ready?: boolean
}
export type WeaponAlert = {
  id: number
  lethal?: false
  amounts: Record<string, number>
}
export function powerFor(free: number, power: string) {
  if (power === 'M') return free
  if (!/^[1-9]\d*%?$/.test(power)) return 0
  return power.endsWith('%') ? Math.floor((free * Number(power.slice(0, -1))) / 100) : Number(power)
}

export function fireAmount(stored: number, power: string) {
  return power === 'stored' ? stored : powerFor(stored, power)
}

export function weaponStatus(u: Pilot) {
  const shot = u.weapons[0]
  if (!u.integrity.Weapons)
    return (
      'Weapons disabled · ' +
      u.charge +
      ' stored' +
      (shot?.target ? ' · Blocked shot at ' + shot.target + (shot.focus ? ' · Focus ' + shot.focus : '') : '')
    )
  if (!shot && u.chargeTarget) {
    const state =
      u.charge === u.chargeTarget
        ? 'Ready'
        : u.e
          ? 'Recharging'
          : u.integrity.Reactor
            ? 'Waiting for energy'
            : 'No power · reactor disabled'
    return u.charge + ' stored · Auto-charge to ' + u.chargeTarget + ' · ' + state
  }
  if (!shot) return u.charge ? u.charge + ' stored · Laser idle' : 'Laser idle'
  const state = u.weaponHeld
    ? 'On hold'
    : shot.fireAt
      ? 'Committed'
      : shot.ready
        ? 'Charged'
        : u.e
          ? 'Charging'
          : shot.amount && shot.amount > u.charge
            ? 'Waiting for energy'
            : 'Pending'
  return (
    state +
    (u.tracking && !shot.waiting ? ' · Tracking ' + (shot.target || u.weapons[1]?.target) : '') +
    (u.rotation && u.tracking ? ' · Aiming' : '') +
    (shot.waiting ? ' · ' + shot.waiting : '') +
    ' · ' +
    u.charge +
    '/' +
    (shot.amount ?? 'P' + shot.power) +
    (shot.target ? ' → ' + shot.target + (shot.focus ? ' · Focus ' + shot.focus : '') : ' stored')
  )
}

export function retire(run: Run, r: Report, answer: string) {
  const crew = run.crews.get(r.ship.owner)!
  crew.weaponAlerts = crew.weaponAlerts.filter((x) => x !== r)
  crew.unread.delete(r)
  crew.released.set(r.ref, run.now + match.reportCooldown)
  r.answered = answer
  run.alertRevision++
}

export function requestWeapon(run: Run, u: Pilot, shot: Shot, amount: number) {
  const crew = run.crews.get(u.owner)!
  const amounts = { [u.id]: amount }
  const text =
    (shot.waiting === 'Out of range'
      ? 'We are out of range of ' + shot.target
      : 'We cannot fire at ' + shot.target + '. ' + shot.waiting) +
    '. Our shot needs ' +
    amount +
    ' energy. How should we proceed?'
  let n = 1
  while (run.alerts(u.owner).some((r) => r.ref === 'A' + n) || (crew.released.get('A' + n) ?? 0) > run.now)
    n++
  const card: Report = {
    ship: u,
    ref: 'A' + n,
    at: run.now,
    text,
    weapon: { id: shot.id, amounts },
    order: { d: 8, left: 0, entityId: shot.target, groupSender: shot.group && shot.group + ' commander' },
    choices: shot.key ? ['Follow', 'Wait', 'Cancel'] : ['Wait', 'Cancel'],
  }
  crew.weaponAlerts.push(card)
  crew.events.push(card)
  if (run.active !== u.owner) crew.unread.add(card)
  run.alertRevision++
}

export function removeShot(run: Run, u: Pilot, shot: Shot) {
  const index = u.weapons.indexOf(shot)
  if (index < 0) return
  if (!index) {
    // Deleting an unfinished Charge stops its transfers. Completed settings
    // survive shot cancellation and ordinary queue edits.
    if (!shot.target && shot.amount) {
      u.chargeTarget = undefined
      u.progress.charging = 0
    }
    for (const card of run.crews.get(u.owner)!.weaponAlerts) {
      if (card.weapon?.id === shot.id && card.weapon.amounts[u.id]) retire(run, card, 'Order changed')
    }
  }
  u.weapons.splice(index, 1)
  if (!u.weapons.length) u.weaponHeld = false
}

export function answerWeapon(run: Run, r: Report, reply: string) {
  const alert = r.weapon
  if (!alert || !run.crew.weaponAlerts.includes(r) || !r.choices.includes(reply))
    return 'That alert has expired.'
  const crew = run.fleet.filter((u) => alert.amounts[u.id] && u.weapons[0]?.id === alert.id)
  retire(run, r, reply)
  run.batch(() => {
    for (const u of crew) {
      const shot = u.weapons[0]
      if (reply === 'Cancel') removeShot(run, u, shot)
      else {
        shot.tracking = true
        if (reply === 'Follow') {
          const order = { follow: shot.target, d: 8, left: 0 }
          if (u.duty) assignNow(run, u, [order])
          else run.issue(u, [order], 'replace')
        }
      }
    }
  })
  if (reply === 'Cancel') return 'I have cancelled the shot.'
  return reply === 'Follow'
    ? 'I will follow the target and fire once.'
    : 'I will keep our course and wait for a firing opportunity.'
}

// A shared emitter serves one group at a time. Preserve its personal request
// behind all pending group work. Stored charge belongs to the ship.
export function enqueueShot(run: Run, u: Pilot, shot: Shot, append = false) {
  if (!run.fleet.includes(u)) return
  if (append || !shot.group) {
    u.weapons.push(shot)
    return
  }
  const index = u.weapons.findIndex((s) => !s.group && !s.fireAt)
  if (index < 0) {
    u.weapons.push(shot)
    return
  }
  if (!index) {
    const first = u.weapons[0]
    const { id, key, target, power, focus, tracking, storedOnly } = first
    removeShot(run, u, first)
    u.weapons.unshift({ id, key, target, power, focus, tracking, storedOnly })
    u.weaponHeld = false
  }
  u.weapons.splice(index, 0, shot)
}

export const lockedMessage =
  'We have committed to firing. Please wait for the shot before changing that order.'
export function committed(ships: Pilot[], group?: string) {
  return ships.some((u) => u.weapons[0]?.fireAt && (!group || u.weapons[0].group === group))
}

export function cancelWeapons(run: Run, ships: Pilot[], group?: string, keepTarget = false) {
  if (committed(ships, group)) return
  for (const u of ships)
    if (run.fleet.includes(u)) {
      if (!group && !keepTarget) {
        u.chargeTarget = undefined
        const lost = discharge(u, u.charge)
        if (lost)
          run.crew.events.push({
            sender: u.id + ' Captain',
            ack: 'We discharged the laser and vented ' + lost + ' excess energy.',
          })
      }
      for (const shot of u.weapons.slice()) if (!group || shot.group === group) removeShot(run, u, shot)
    }
}
