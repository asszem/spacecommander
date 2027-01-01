import { damageShip, discharge, type Impact } from './components'
import { identity } from './players'
import { orient } from './tracking'
import { cast, scene, solution, type Scene, type Point } from './geometry'

import type { Run, Pilot } from './sandbox'
import { fireAmount, powerFor, requestWeapon, removeShot, retire } from './weaponOrders'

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
export type Beam = Readonly<{
  at: number
  from: Point
  to: Point
  bearing: number
  source: string
  target: string
  struck?: string
  power: number
  absorbed?: number
  hull?: number
  damage: number
  hit?: string
  killed: boolean
}>

export function tacticalOfficer(u: Pilot) {
  return u.id + ' Tactical Officer'
}

function tell(run: Run, u: Pilot, ack: string) {
  run.crews.get(u.owner)!.events.push({ sender: u.id + ' Captain', ack })
}

export function busy(u: Pilot) {
  const shot = u.weapons[0]
  return !!(shot?.fireAt || (u.chargeTarget && u.charge < u.chargeTarget))
}

function prepare(run: Run, u: Pilot, world: Scene) {
  const rules = run.laser
  const crew = run.crews.get(u.owner)!
  const active = u.weapons[0]
  if (active?.fireAt && !u.integrity.Weapons) {
    active.fireAt = undefined
    active.ready = false
    active.bearing = undefined
  }
  for (const s of u.weapons.slice()) {
    if (s.fireAt) continue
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
    if (shot.fireAt) return
    const next = shot.target ? shot : u.weapons[1]
    const aim = next?.target && u.integrity.Weapons ? solution(world, u, next) : undefined
    orient(run, u, aim?.inRange ? aim.bearing : undefined, aim?.inRange ? next.id : undefined)
    shot.waiting = aim?.reason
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
    if (aim?.reason && !shot.group && !shot.tracking && !card) requestWeapon(run, u, shot, amount)
    if (!aim?.reason && card) {
      retire(run, card, 'Clear shot acquired')
      shot.tracking = true
    }
    shot.ready = true
    if (aim && !aim.reason && !u.rotation) {
      shot.fireAt = run.now + rules.launch
      shot.bearing = u.facing
      u.tracking = undefined
    }
    return
  }
  orient(run, u)
}

export function prepareWeapons(run: Run) {
  if (!run.ships.some((u) => u.weapons.length)) {
    for (const u of run.ships) orient(run, u)
    return
  }
  const world = scene(run)
  for (const u of run.ships) prepare(run, u, world)
}

export function resolveWeapons(run: Run) {
  const due = run.ships.filter((u) => u.weapons[0]?.fireAt === run.now)
  if (!due.length) return false
  const world = scene(run)
  const shots = due.map((u) => {
    const shot = u.weapons[0]
    return { u, shot, contact: cast(world, u, shot.bearing!) }
  })
  for (const { u, contact } of shots)
    run.emissions?.push({ type: u.type, hit: Boolean(contact.id), target: contact.ship?.type })
  const hits = new Map<Pilot | number, number>()
  const damage = new Map<Pilot, ReturnType<typeof damageShip>>()
  const losses = new Map<Pilot | number, number>()
  for (const { u, shot, contact } of shots) {
    const power = shot.amount!
    u.charge -= power
    removeShot(run, u, shot)
    run.completedOrders++
    if (contact.body) {
      const key = contact.ship ?? contact.body.center.i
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
  for (const { u, contact, shot } of shots) {
    const index = contact.body?.center.i
    const left = contact.ship?.hull ?? (index === undefined ? undefined : run.rockEnergy(index))
    const killed = left === 0
    const lost = index === undefined ? 0 : (losses.get(contact.ship ?? index) ?? 0)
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
        report.push(
          loss
            ? `${contact.id} lost ${loss.absorbed} shield and ${loss.hull} hull in this volley.`
            : `${contact.id} lost ${lost} energy.`,
        )
        if (killed) report.push('It was destroyed.')
        else if (!contact.ship) report.push(left + ' remains.')
      } else if (contact.id === shot.target) report.push('We hit the target.')
    }
    report.push(`We have ${u.charge} stored.`)
    run.crews.get(u.owner)!.events.push({ sender: tacticalOfficer(u), ack: report.join(' ') })
    const first = !run.beams.some((b) => b.at === run.now && b.struck === contact.body?.key && b.hit)
    run.beams.push({
      at: run.now,
      from: contact.from,
      to: contact.p,
      bearing: shot.bearing!,
      source: identity(u),
      target: shot.key ?? shot.target,
      struck: contact.body?.key,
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
