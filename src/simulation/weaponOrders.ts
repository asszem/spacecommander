import { match } from '../config'
import { assignNow } from './groupOperations'
import type { Pilot, Run, Report } from './sandbox'

export type Shot = {
  id: number
  // An empty target stores energy without aiming or scheduling a launch.
  target: string
  key?: string
  power: string
  group?: string
  priority?: number
  tracking?: boolean
  storedOnly?: boolean
  legacyTotal?: boolean
  amount?: number
  approved?: boolean
  chargeAt?: number
  fireAt?: number
  ready?: boolean
}
export type WeaponAlert = {
  id: number
  lethal: boolean
  amounts: Record<string, number>
}
export function powerFor(free: number, power: string, reserve: number) {
  if (power === 'M') return free - reserve
  if (!/^[1-9]\d*%?$/.test(power)) return 0
  return power.endsWith('%') ? Math.floor((free * Number(power.slice(0, -1))) / 100) : Number(power)
}

export function fireAmount(stored: number, power: string) {
  return power === 'stored' ? stored : powerFor(stored, power, 0)
}

// Version 8 added to the store. Version 7 and current commands specify totals.
export function chargeTotal(available: number, stored: number, power: string, reserve: number, legacyTotal?: boolean) {
  if (legacyTotal !== false) return powerFor(available, power, reserve)
  return stored + Math.max(0, powerFor(available - stored, power, reserve))
}

export function weaponStatus(u: Pilot) {
  const shot = u.weapons[0]
  if (!shot && u.chargeTarget) {
    const state = u.charge === u.chargeTarget ? 'Ready' : u.refillAt ? 'Recharging' : 'Waiting for energy'
    return u.charge + ' stored · Auto-charge to ' + u.chargeTarget + ' · ' + state
  }
  if (!shot) return u.charge ? u.charge + ' stored · Laser idle' : 'Laser idle'
  const state = u.weaponHeld
    ? 'On hold'
    : shot.fireAt
      ? 'Firing'
      : shot.ready
        ? 'Charged'
        : shot.chargeAt || u.refillAt
          ? 'Charging'
          : shot.amount && shot.amount > u.charge ? 'Waiting for energy' : 'Pending'
  return (
    state +
    (u.rotation ? ' · Aiming' : '') +
    (shot.approved ? ' · Sacrifice approved' : '') +
    ' · ' +
    u.charge +
    '/' +
    (shot.amount ?? 'P' + shot.power) +
    (shot.target ? ' → ' + shot.target : ' stored')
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

export function requestWeapon(run: Run, u: Pilot, shot: Shot, lethal: boolean, amount: number) {
  const crew = run.crews.get(u.owner)!
  const prior = crew.weaponAlerts.find(
    (r) => shot.group && r.weapon?.id === shot.id && r.weapon.lethal === lethal && r.at === run.now,
  )
  if (prior?.weapon?.amounts[u.id]) return
  const amounts = prior?.weapon?.amounts ?? {}
  amounts[u.id] = amount
  const names = Object.entries(amounts)
    .map(([id, e]) => id + ' (' + e + ' energy)')
    .join(', ')
  const text = lethal
    ? 'Commander, are you sure?! Firing at ' +
      shot.target +
      ' will cost us everything. None of us will survive!\n' +
      names +
      '\nConfirm with Yes or cancel the shot.'
    : "I can't get a firing angle on " +
      shot.target +
      '. Our shot needs ' +
      amount +
      ' energy. How should we proceed?'
  if (prior) {
    prior.text = text
    run.alertRevision++
    return
  }
  let n = 1
  while (run.alerts(u.owner).some((r) => r.ref === 'A' + n) || (crew.released.get('A' + n) ?? 0) > run.now)
    n++
  const card: Report = {
    ship: u,
    ref: 'A' + n,
    at: run.now,
    text,
    weapon: { id: shot.id, lethal, amounts },
    order: { d: 8, left: 0, entityId: shot.target, groupSender: shot.group && shot.group + ' commander' },
    choices: lethal ? ['Yes', 'Cancel'] : shot.key ? ['Follow', 'Wait', 'Cancel'] : ['Wait', 'Cancel'],
  }
  crew.weaponAlerts.push(card)
  crew.events.push(card)
  if (run.active !== u.owner) crew.unread.add(card)
  run.alertRevision++
}

export function removeShot(run: Run, u: Pilot, shot: Shot, refund = true) {
  const index = u.weapons.indexOf(shot)
  if (index < 0) return
  if (!index) {
    if ((shot.chargeAt || shot.fireAt) && u.action?.kind === 'rest') {
      u.action.start = run.now
      u.action.at = run.now + run.laser.tick
    }
    if (refund && !shot.storedOnly) {
      u.e += u.charge
      u.charge = 0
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
  if (
    reply === 'Yes' &&
    (crew.length !== Object.keys(alert.amounts).length ||
      crew.some((u) => u.e + u.charge !== alert.amounts[u.id]))
  ) {
    run.schedule()
    return 'Our energy has changed. I have withdrawn the request and checked the order again.'
  }
  run.batch(() => {
    for (const u of crew) {
      const shot = u.weapons[0]
      if (reply === 'Cancel') removeShot(run, u, shot)
      else if (reply === 'Yes') shot.approved = true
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
  if (reply === 'Yes')
    return "Understood, Commander. We'll give them everything we've got. It's been an honor."
  if (reply === 'Cancel') return 'I have cancelled the shot.'
  return reply === 'Follow'
    ? 'I will follow the target and fire once.'
    : 'I will keep our course and wait for a firing opportunity.'
}

// A shared emitter serves one group at a time. Preserve its personal request
// behind all pending group work, returning any charge before changing shots.
export function enqueueShot(run: Run, u: Pilot, shot: Shot) {
  if (!run.fleet.includes(u)) return
  if (!shot.group) {
    u.weapons.push(shot)
    return
  }
  const index = u.weapons.findIndex((s) => !s.group)
  if (index < 0) {
    u.weapons.push(shot)
    return
  }
  if (!index) {
    const first = u.weapons[0]
    const { id, key, target, power, tracking, storedOnly, legacyTotal } = first
    removeShot(run, u, first)
    u.weapons.unshift({ id, key, target, power, tracking, storedOnly, legacyTotal })
    u.weaponHeld = false
  }
  u.weapons.splice(index, 0, shot)
}

export function cancelWeapons(run: Run, ships: Pilot[], group?: string, keepTarget = false) {
  for (const u of ships)
    if (run.fleet.includes(u)) {
      if (!group && !keepTarget) {
        u.chargeTarget = undefined
        u.e += u.charge
        u.charge = 0
      }
      for (const shot of u.weapons.slice()) if (!group || shot.group === group) removeShot(run, u, shot, !keepTarget)
    }
}
