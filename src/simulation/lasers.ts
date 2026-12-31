import { damageShip, discharge, type Impact } from './components'
import { identity } from './players'
import { movementProgress } from './movement'
import { cells, rays, type Cell } from '../board'

import type { Run, Pilot } from './sandbox'
import { fireAmount, powerFor, requestWeapon, removeShot, retire, type Shot } from './weaponOrders'

const failure = {
  Engines: 'Our engines are disabled. We cannot start another step.',
  Weapons: 'Our weapons are disabled. We cannot charge or fire.',
  'Shield generator': 'Our shield generator is disabled. The shield cannot recover.',
  Reactor: 'Our reactor is disabled. We can only use stored energy.',
}
const impaired = {
  Engines: 'Our next steps will be slower.',
  Weapons: 'Our laser will take longer to charge.',
  'Shield generator': 'Our shield will recover more slowly.',
  Reactor: 'We are producing less energy.',
}

export const beamDuration = 500
export const axes = ['E', 'NE', 'NW', 'W', 'SW', 'SE']
export type Beam = {
  at: number
  from: Cell
  to: Cell
  d: number
  power: number
  absorbed?: number
  hull?: number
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

export function tacticalOfficer(u: Pilot) {
  return u.id + ' Tactical Officer'
}

function tell(run: Run, u: Pilot, ack: string) {
  run.crews.get(u.owner)!.events.push({ sender: u.id + ' Captain', ack })
}

// One angular unit is one unit of turning time. Integer rotation is independent of frame partitioning.
function orient(run: Run, u: Pilot, angle?: number) {
  const turn = run.laser.rotation
  const desired = angle ?? u.action?.move?.d
  // The placement pose is cosmetic. Keep first-shot turning time unchanged.
  if (desired !== undefined) u.awaitingHeading = false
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
    shot?.fireAt ?? Infinity,
    shot?.ready && u.rotation ? run.now + Math.abs(u.rotation) : Infinity,
  )
}
export function busy(u: Pilot) {
  const shot = u.weapons[0]
  return !!(shot?.fireAt || (u.chargeTarget && u.charge < u.chargeTarget))
}

function prepare(run: Run, u: Pilot) {
  const rules = run.laser
  const crew = run.crews.get(u.owner)!
  for (const s of u.weapons.slice()) {
    if (
      (s.group && !crew.groups.get(s.group)?.members.includes(u.id)) ||
      (s.key && !run.entity(s.target, u.owner, s.key))
    ) {
      if (!s.group) tell(run, u, 'I cancelled the shot at ' + s.target + ' and kept the charge.')
      removeShot(run, u, s)
    }
  }
  while (u.weapons.length && !u.weaponHeld) {
    const shot = u.weapons[0]
    const { d, angle } = aim(run, u, shot)
    orient(run, u, angle)
    if (!shot.target) {
      const amount = (shot.amount ??= powerFor(u.maxCharge, shot.power))
      u.chargeTarget = amount
      if (u.charge > amount) {
        const lost = discharge(u, u.charge - amount)
        if (lost) tell(run, u, 'Our battery was full. We vented ' + lost + ' energy.')
      }
      if (u.charge < amount) return
      u.weapons.shift()
      continue
    }
    if (!u.integrity.Weapons) {
      shot.fireAt = undefined
      shot.ready = false
      for (const card of crew.weaponAlerts)
        if (card.weapon?.id === shot.id && card.weapon.amounts[u.id]) retire(run, card, 'Weapons disabled')
      return
    }
    const amount = shot.amount ?? fireAmount(u.charge, shot.power)
    if (amount <= 0 || amount > u.charge) {
      removeShot(run, u, shot)
      tell(run, u, 'I cancelled the shot because there was not enough stored charge.')
      continue
    }
    shot.amount = amount
    const card = crew.weaponAlerts.find((r) => r.weapon?.id === shot.id && r.weapon.amounts[u.id])
    if (shot.target && d < 0 && !shot.group && !shot.tracking && !card) requestWeapon(run, u, shot, amount)
    if (d >= 0 && card) {
      retire(run, card, 'Firing angle acquired')
      shot.tracking = true
    }
    shot.ready = true
    if (d < 0 || u.rotation) shot.fireAt = undefined
    else shot.fireAt ??= run.now + rules.launch
    return
  }
  orient(run, u)
}

export function prepareWeapons(run: Run) {
  for (const u of run.ships) prepare(run, u)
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
  for (const { u, contact } of shots)
    run.emissions?.push({ type: u.type, hit: Boolean(contact.id), target: contact.ship?.type })
  const progress = movementProgress(run)
  const pose = (u: Pilot) => {
    const f = progress.get(u) ?? 0
    const to = u.action?.to ?? u.p
    return { ...u.p, x: u.p.x + f * (to.x - u.p.x), y: u.p.y + f * (to.y - u.p.y) }
  }
  const hits = new Map<Pilot | number, number>()
  const damage = new Map<Pilot, ReturnType<typeof damageShip>>()
  const losses = new Map<Pilot | number, number>()
  for (const { u, shot, contact } of shots) {
    const power = shot.amount!
    u.charge -= power
    removeShot(run, u, shot)
    run.completedOrders++
    if (contact.id) {
      const key = contact.ship ?? contact.p.i
      hits.set(key, (hits.get(key) ?? 0) + power)
    }
  }
  for (const [target, total] of hits) {
    if (typeof target === 'number') {
      const damage = Math.min(total, run.rockEnergy(target))
      losses.set(target, damage)
      run.asteroids[target] = run.rockEnergy(target) - damage
    } else {
      const impacts: Impact[] = shots
        .filter((s) => s.contact.ship === target)
        .map(({ u, shot }) => ({
          power: shot.amount!,
          source: identity(u),
          focus: shot.key === identity(target) ? shot.focus : undefined,
        }))
      const loss = damageShip(target, impacts, run.systems)
      damage.set(target, loss)
      losses.set(target, loss.hull + loss.absorbed)
      const friendly = shots
        .filter((s) => s.contact.ship === target && s.u.owner === target.owner)
        .map((s) => s.u.id)
      const reaction = friendly.length
        ? (loss.hull > target.hull ? 'What the hell, ' : 'Watch your fire, ') +
          friendly.join(', ') +
          '?! You hit us! '
        : ''
      tell(
        run,
        target,
        reaction +
          'Our shield absorbed ' +
          loss.absorbed +
          ' damage. We lost ' +
          loss.hull +
          ' hull points. ' +
          (target.hull
            ? 'We have ' +
              target.hull +
              ' hull left.' +
              loss.changes
                .map(
                  (k) =>
                    '\n' +
                    k +
                    ' integrity is at ' +
                    target.integrity[k] +
                    '%. ' +
                    (!target.integrity[k] ? failure[k] : impaired[k]),
                )
                .join('')
            : 'We are going down!'),
      )
    }
  }
  const notified = new Set<string>()
  for (const { u, d, contact, shot } of shots) {
    const left = contact.ship?.hull ?? run.rockEnergy(contact.p.i)
    const killed = !!contact.id && !left
    const key = contact.ship ?? contact.p.i
    const lost = losses.get(key) ?? 0
    const loss = contact.ship && damage.get(contact.ship)
    const observer = u.owner + '-' + contact.id
    // Damage is shared by simultaneous shots. Report the volley total once
    // per observing crew, alongside the shot that first hit this target.
    const focus = shot.focus ? ' focusing on ' + shot.focus : ''
    const report = [`We fired ${shot.amount} energy at ${shot.target}${focus}.`]
    if (!contact.id) report.push('The shot missed.')
    else {
      if (contact.id !== shot.target) {
        report.push(`We hit ${contact.id} first.`)
        if (shot.focus) report.push('The hit was general.')
      }
      if (contact.ship?.owner !== u.owner && !notified.has(observer)) {
        notified.add(observer)
        report.push(loss
          ? `${contact.id} lost ${loss.absorbed} shield and ${loss.hull} hull in this volley.`
          : `${contact.id} lost ${lost} energy.`)
        if (killed) report.push('It was destroyed.')
        else if (!contact.ship) report.push(left + ' remains.')
      } else if (contact.id === shot.target) report.push('We hit the target.')
    }
    report.push(`We have ${u.charge} stored.`)
    run.crews.get(u.owner)!.events.push({ sender: tacticalOfficer(u), ack: report.join(' ') })
    const first = !run.beams.some((b) => b.at === run.now && b.to.i === contact.p.i && b.hit)
    run.beams.push({
      at: run.now,
      from: pose(u),
      to: contact.ship ? pose(contact.ship) : contact.p,
      d,
      power: shot.amount!,
      damage: first ? lost : 0,
      absorbed: first ? loss?.absorbed : undefined,
      hull: first ? loss?.hull : undefined,
      hit: contact.id,
      killed,
    })
  }
  run.beams = run.beams.slice(-256)
  return (
    run.ships.some((u) => !u.hull) ||
    [...hits.keys()].some((target) => typeof target === 'number' && !run.rockEnergy(target))
  )
}
