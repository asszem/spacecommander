import { movementProgress } from './movement'
import { cells, rays, type Cell } from '../board'

import type { Run, Pilot } from './sandbox'
import { chargeTotal, fireAmount, powerFor, requestWeapon, removeShot, retire, type Shot } from './weaponOrders'

export const beamDuration = 500
export const axes = ['E', 'NE', 'NW', 'W', 'SW', 'SE']
export type Beam = {
  at: number
  from: Cell
  to: Cell
  d: number
  power: number
  damage: number
  hit?: string
  killed: boolean
}

export function aim(run: Run, u: Pilot, shot: Pick<Shot, 'target' | 'key'>) {
  const { target, key } = shot
  const p = key
    ? run.entity(target, u.owner, key)
    : target.startsWith('H')
      ? cells[Number(target.slice(1)) - 1]
      : undefined
  const d = p ? rays[u.p.i].findIndex((ray) => ray.includes(p)) : axes.indexOf(target)
  const angle = d >= 0 ? d : p && p !== u.p ? (Math.atan2(u.p.y - p.y, p.x - u.p.x) * 3) / Math.PI : undefined
  return { d, angle }
}

export function lane(run: Run, u: Pilot, d: number) {
  const ray = rays[u.p.i][d]
  for (const p of ray) {
    const ship = run.ships.find((v) => v.p === p)
    if (ship) return { p, ship, id: run.label(ship, u.owner) }
    const i = run.layout.rocks.indexOf(p.i)
    if (i >= 0 && run.rockEnergy(p.i)) return { p, id: run.layout.objectIds![i] }
  }
  return { p: ray.at(-1) ?? u.p }
}

// The first occupied hex can be hit, but nothing behind it can.
export function visibleFireHexes(run: Run, ships: Pilot[]) {
  const visible = new Set<number>()
  for (const [index, ship] of ships.entries()) {
    const hits = new Set<number>()
    for (const [d, ray] of rays[ship.p.i].entries()) {
      const end = lane(run, ship, d).p
      for (const cell of ray) {
        hits.add(cell.i)
        if (cell === end) break
      }
    }
    if (!index) for (const i of hits) visible.add(i)
    else for (const i of visible) if (!hits.has(i)) visible.delete(i)
  }
  return visible
}

function tell(run: Run, u: Pilot, ack: string) {
  run.crews.get(u.owner)!.events.push({ sender: u.id + ' Captain', ack })
}

// One angular unit is one unit of turning time. Integer rotation is independent of frame partitioning.
function orient(run: Run, u: Pilot, angle?: number) {
  const turn = run.laser.rotation
  const desired = angle ?? u.action?.move?.d
  const delta =
    desired === undefined ? 0 : ((Math.round(desired * turn) - u.facing + 9 * turn) % (6 * turn)) - 3 * turn
  u.rotation = delta
}
export function rotate(run: Run, delta: number) {
  const circle = run.laser.rotation * 6
  for (const u of run.ships) {
    const step = Math.sign(u.rotation) * Math.min(Math.abs(u.rotation), delta)
    u.facing = (u.facing + step + circle) % circle
    u.rotation -= step
  }
}
export function weaponDeadline(run: Run, u: Pilot) {
  const shot = u.weapons[0]
  return Math.min(
    u.refillAt ?? Infinity,
    shot?.chargeAt ?? Infinity,
    shot?.fireAt ?? Infinity,
    shot?.ready && u.rotation ? run.now + Math.abs(u.rotation) : Infinity,
  )
}
export function busy(u: Pilot) {
  const shot = u.weapons[0]
  return !!(u.refillAt || shot?.chargeAt || shot?.fireAt)
}

// Rest can restore free energy while a refill is paused at the reserve.
function refill(run: Run, u: Pilot, goal: number) {
  const canCharge = () => u.charge < goal && u.e > run.laser.reserve && !u.recover
  if (canCharge() && u.refillAt === run.now) {
    u.e--
    u.charge++
    u.refillAt = undefined
  }
  u.refillAt = canCharge() ? (u.refillAt ?? run.now + run.laser.charge) : undefined
}

function prepare(run: Run, u: Pilot) {
  const rules = run.laser
  const crew = run.crews.get(u.owner)!
  if (u.weaponHeld) u.refillAt = undefined
  for (const s of u.weapons.slice()) {
    if (
      (s.group && !crew.groups.get(s.group)?.members.includes(u.id)) ||
      (s.key && !run.entity(s.target, u.owner, s.key))
    ) {
      if (!s.group) tell(run, u, 'I cancelled the shot at ' + s.target + (s.storedOnly ? ' and kept the charge.' : ' and returned any stored energy.'))
      removeShot(run, u, s)
    }
  }
  while (u.weapons.length && !u.weaponHeld) {
    const shot = u.weapons[0]
    const { d, angle } = aim(run, u, shot)
    orient(run, u, angle)
    const available = u.e + u.charge
    const amount =
      shot.amount ??
      (shot.storedOnly ? fireAmount(u.charge, shot.power) : !shot.target
        ? chargeTotal(available, u.charge, shot.power, rules.reserve, shot.legacyTotal)
        : shot.power === 'stored' ? (u.chargeTarget ?? u.charge) : powerFor(available, shot.power, rules.reserve))
    if (shot.storedOnly && (amount <= 0 || amount > u.charge)) {
      removeShot(run, u, shot)
      tell(run, u, 'I cancelled the shot because there was not enough stored charge.')
      continue
    }
    const setting = !shot.target && shot.legacyTotal === undefined
    const automatic = setting || (!shot.storedOnly && shot.power === 'stored' && u.chargeTarget)
    if (!automatic) u.refillAt = undefined
    if (!shot.storedOnly && amount > 0 && amount < u.charge && (setting || shot.target)) {
      u.e += u.charge - amount
      u.charge = amount
    }
    if (automatic && amount > 0) {
      shot.amount = amount
      refill(run, u, amount)
      if (u.charge < amount) return
      if (setting) {
        u.chargeTarget = amount
        u.weapons.shift()
        continue
      }
    }
    if (!shot.target && shot.chargeAt && amount >= available) {
      removeShot(run, u, shot)
      tell(run, u, 'I cancelled charging and returned the energy to keep us alive.')
      continue
    }
    if ((!shot.storedOnly && amount < u.charge) || (!shot.target && (amount >= available || amount === u.charge))) {
      u.weapons.shift()
      tell(run, u, 'I skipped the unsafe weapon order and kept the stored charge.')
      continue
    }
    if (
      amount <= 0 ||
      amount > available ||
      (amount === available && !shot.approved && (shot.amount !== undefined || shot.power === 'M'))
    ) {
      removeShot(run, u, shot)
      tell(
        run,
        u,
        'We cannot afford the shot at ' + shot.target + '. I cancelled it and returned the charge.',
      )
      continue
    }
    const card = crew.weaponAlerts.find((r) => r.weapon?.id === shot.id && r.weapon.amounts[u.id])
    if (card?.weapon?.lethal) return
    if (!shot.approved && amount === available) {
      requestWeapon(run, u, shot, true, amount)
      return
    }
    shot.amount = amount
    if (shot.target && d < 0 && !shot.group && !shot.tracking && !card)
      requestWeapon(run, u, shot, false, amount)
    if (d >= 0 && card) {
      retire(run, card, 'Firing angle acquired')
      shot.tracking = true
    }
    if (shot.storedOnly || u.charge === amount) shot.ready = true
    if (!shot.ready) {
      shot.chargeAt ??= run.now + rules.charge
      if (shot.chargeAt > run.now) return
      // An approved lethal shot spends the final point only when the beam exists.
      if (u.e > 1) {
        u.e--
        u.charge++
        shot.ready = u.charge === amount
      } else shot.ready = true
      shot.chargeAt = shot.ready ? undefined : run.now + rules.charge
      if (!shot.ready) return
    }
    if (!shot.target) {
      u.weapons.shift()
      continue
    }
    if (d < 0 || u.rotation) shot.fireAt = undefined
    else shot.fireAt ??= run.now + rules.launch
    return
  }
  if (!u.weapons.length) refill(run, u, u.chargeTarget ?? 0)
  orient(run, u)
}

export function prepareWeapons(run: Run) {
  for (const u of run.ships) {
    const wasBusy = busy(u)
    prepare(run, u)
    if (busy(u) !== wasBusy && u.action?.kind === 'rest') {
      u.action.start = run.now
      u.action.at = run.now + run.laser.tick
    }
  }
}

export function resolveWeapons(run: Run) {
  prepareWeapons(run)
  const shots = run.ships.flatMap((u) => {
    const shot = u.weapons[0]
    if (shot?.fireAt !== run.now) return []
    const { d } = aim(run, u, shot)
    return [{ u, shot, d, contact: lane(run, u, d) }]
  })
  if (!shots.length) return
  const progress = movementProgress(run)
  const pose = (u: Pilot) => {
    const f = progress.get(u) ?? 0
    const to = u.action?.to ?? u.p
    return { ...u.p, x: u.p.x + f * (to.x - u.p.x), y: u.p.y + f * (to.y - u.p.y) }
  }
  const hits = new Map<Pilot | number, number>()
  const losses = new Map<Pilot | number, number>()
  for (const { u, shot, contact } of shots) {
    const power = shot.amount!
    if (shot.storedOnly) u.charge -= power
    else {
      u.e -= power - u.charge
      u.charge = 0
    }
    removeShot(run, u, shot)
    run.completedOrders++
    if (contact.id) {
      const key = contact.ship ?? contact.p.i
      hits.set(key, (hits.get(key) ?? 0) + power)
    }
    tell(
      run,
      u,
      'We fired ' +
        power +
        ' energy at ' +
        shot.target +
        (contact.id ? ' and hit ' + contact.id + '.' : '. The shot missed.'),
    )
  }
  for (const [target, total] of hits) {
    if (typeof target === 'number') {
      const damage = Math.min(total, run.rockEnergy(target))
      losses.set(target, damage)
      run.asteroids[target] = run.rockEnergy(target) - damage
      const owners = new Set(shots.filter((s) => s.contact.p.i === target).map((s) => s.u.owner))
      for (const owner of owners) {
        const id = run.layout.objectIds![run.layout.rocks.indexOf(target)]
        run.crews
          .get(owner)!
          .events.push(
            id +
              ' lost ' +
              damage +
              ' energy. ' +
              (run.asteroids[target] ? run.asteroids[target] + ' remains.' : 'It was destroyed.'),
          )
      }
    } else {
      const damage = Math.min(target.e, total)
      losses.set(target, damage)
      target.e -= damage
      const friendly = shots
        .filter((s) => s.contact.ship === target && s.u.owner === target.owner)
        .map((s) => s.u.id)
      const reaction = friendly.length
        ? (damage > target.e ? 'What the hell, ' : 'Watch your fire, ') +
          friendly.join(', ') +
          '?! You hit us! '
        : ''
      tell(
        run,
        target,
        reaction +
          'We lost ' +
          damage +
          ' energy. ' +
          (target.e ? 'We have ' + target.e + ' left.' : 'We are going down!'),
      )
    }
  }
  const notified = new Set<string>()
  for (const { u, d, contact, shot } of shots) {
    const left = contact.ship?.e ?? run.rockEnergy(contact.p.i)
    const killed = !!contact.id && !left
    const key = contact.ship ?? contact.p.i
    const damage = losses.get(key) ?? 0
    const observer = u.owner + '-' + contact.id
    if (contact.id && contact.ship && contact.ship.owner !== u.owner && !notified.has(observer)) {
      notified.add(observer)
      run.crews
        .get(u.owner)!
        .events.push(
          contact.id + ' lost ' + damage + ' energy in this volley.' + (killed ? ' It was destroyed.' : ''),
        )
    }
    const first = !run.beams.some((b) => b.at === run.now && b.to.i === contact.p.i && b.hit)
    run.beams.push({
      at: run.now,
      from: pose(u),
      to: contact.ship ? pose(contact.ship) : contact.p,
      d,
      power: shot.amount!,
      damage: first ? damage : 0,
      hit: contact.id,
      killed,
    })
  }
  run.beams = run.beams.slice(-256)
  return (
    run.ships.some((u) => !u.e) ||
    [...hits.keys()].some((target) => typeof target === 'number' && !run.rockEnergy(target))
  )
}
