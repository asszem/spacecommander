import { distance, random, rays, type Cell } from '../board'
import { scene, solution, withinRange } from '../simulation/geometry'
import { replyLabel } from '../commands/replies'
import type { Run } from '../simulation/sandbox'

// Keep enemy observations limited to map positions and contact sensors.
export function observe(run: Run) {
  const contacts = run.ships
    .filter((u) => u.owner !== run.active)
    .map((u) => ({
      id: run.label(u),
      p: u.p,
      energy: u.e,
      charge: u.charge,
    }))
  const world = scene(run)
  const fleet = run.fleet.map((u) => {
    const targets = contacts.map(({ id }) => ({
      id,
      aim: solution(world, u, { target: id, key: run.targetKey(id) }),
    }))
    return {
      id: u.id,
      range: run.mobility(u).range,
      p: u.p,
      charge: u.charge,
      energy: u.e,
      hull: u.hull,
      shield: u.shield,
      systems: { ...u.integrity },
      pending: u.weapons.map((s) => s.target),
      route: (u.interrupt ?? u.queue).map((o) => o.follow ?? o.entityId ?? 'travel'),
      held: u.held,
      grouped: [...run.groups.values()].some((g) => g.members.includes(u.id)),
      inRange: targets.filter((c) => c.aim.inRange).map((c) => c.id),
      clear: targets.filter((c) => !c.aim.reason).map((c) => c.id),
    }
  })
  const alerts = run.reports.map((r) => ({
    ship: r.ship.id,
    ref: r.ref,
    at: r.at,
    choices: [...r.choices],
    weapon: !!r.weapon,
    blockedGoal: !!r.order.goal && !!run.obstacle(r.order.goal, r.ship),
  }))
  const occupied = new Set([...run.rocks, ...run.ships.map((u) => u.p.i)])
  return {
    contacts,
    fleet,
    alerts,
    occupied,
    profile: run.profile,
    seed: run.layout.seed,
    now: run.now,
  }
}

type View = ReturnType<typeof observe>
export type Intent = {
  ship: string
  hex?: number
  action: 'travel' | 'fire' | 'pursue' | 'follow' | 'reply'
  target: string
  reply?: string
  at?: number
  reason: string
}

// Prefer a full run along an open ray, ending in targeting range.
function maneuver(view: View, from: Cell, target: Cell, range: number) {
  let best: Cell | undefined
  let score = -Infinity
  for (const ray of rays[from.i]) {
    for (const p of ray.slice(0, view.profile.travelLength)) {
      if (view.occupied.has(p.i)) break
      const inRange = withinRange(p, target, range)
      const value =
        distance(from, p) +
        (inRange ? view.profile.travelLength : 0) -
        distance(p, target) / 2 +
        random(view.seed, view.now, from.i, p.i)
      if (value > score) {
        best = p
        score = value
      }
    }
  }
  return best
}

export function decide(view: View, cursor: number): Intent | undefined {
  if (!view.contacts.length) return
  const fleet = view.fleet.slice(cursor).concat(view.fleet.slice(0, cursor))
  for (const u of fleet) {
    const alert = view.alerts.find((a) => a.ship === u.id)
    if (alert) {
      // Rerouting cannot help when another ship is parked on the destination.
      const choices = alert.weapon
        ? ['Follow', 'Cancel']
        : alert.blockedGoal
          ? ['Cancel', 'Navigate']
          : ['Navigate', 'Stop', 'Cancel', 'Follow']
      const reply = choices.find((c) => alert.choices.includes(c))
      if (reply)
        return {
          ship: u.id,
          action: 'reply',
          target: alert.ref,
          reply,
          at: alert.at,
          reason: u.id + ' needs a decision on ' + alert.ref + '.',
        }
    }
    const targets = [...view.contacts].sort(
      (a, b) =>
        distance(u.p, a.p) - distance(u.p, b.p) ||
        a.energy - b.energy ||
        Number(a.id.slice(1)) - Number(b.id.slice(1)),
    )
    const ready = !!(u.charge && u.systems.Weapons && !u.pending.length)
    const shot = targets.find((c) => u.clear.includes(c.id))
    const move = !ready || !shot || random(view.seed, view.now, u.p.i, 'move') < view.profile.moveChance
    if (move && u.systems.Engines && u.systems.Weapons && (!u.route.length || u.held)) {
      const destination = maneuver(view, u.p, targets[0].p, u.range)
      if (destination)
        return {
          ship: u.id,
          action: 'travel',
          target: targets[0].id,
          hex: destination.i + 1,
          reason:
            u.id + ' is moving to H' + (destination.i + 1) + ' to reposition against ' + targets[0].id + '.',
        }
    }
    if (ready && shot)
      return {
        ship: u.id,
        action: 'fire',
        target: shot.id,
        reason: u.id + ' has ' + u.charge + ' charge and a clear shot at ' + shot.id + '.',
      }
    if (!u.systems.Engines || (u.route.length && !u.held)) continue
    const target = targets[0].id
    return {
      ship: u.id,
      action: ready && !u.inRange.includes(target) ? 'pursue' : 'follow',
      target,
      reason: target + ' is the nearest contact to ' + u.id + '.',
    }
  }
}

export function viable(view: View, intent: Intent) {
  const u = view.fleet.find((s) => s.id === intent.ship)
  if (!u || !view.contacts.length) return false
  if (intent.action === 'reply')
    return view.alerts.some(
      (a) =>
        a.ship === u.id && a.ref === intent.target && a.at === intent.at && a.choices.includes(intent.reply!),
    )
  if (!view.contacts.some((c) => c.id === intent.target)) return false
  if (intent.action === 'travel')
    return !!(
      u.systems.Engines &&
      (!u.route.length || u.held) &&
      intent.hex &&
      !view.occupied.has(intent.hex - 1)
    )
  if (intent.action === 'fire')
    return !!(u.charge && u.systems.Weapons && !u.pending.length && u.clear.includes(intent.target))
  return !!(
    u.systems.Engines &&
    (!u.route.length || u.held) &&
    (intent.action === 'follow' ||
      ((!u.inRange.includes(intent.target) || u.clear.includes(intent.target)) &&
        u.charge &&
        u.systems.Weapons &&
        !u.pending.length))
  )
}

export function spell(intent: Intent, form: number) {
  const { ship, target, action } = intent
  if (action === 'reply') {
    const label = replyLabel(intent.reply!)
    return target + (form === 0 ? label[0] : ' ' + label)
  }
  if (action === 'travel') return ship + ['NT', ' Nav Tra ', ' Navigation Travel '][form] + 'H' + intent.hex
  const verb = {
    fire: ['WF', ' Wea Fir ', ' Weapons Fire '],
    pursue: ['FF', ' Fol ', ' Follow and Fire '],
    follow: ['NF', ' Nav Fol ', ' Navigation Follow '],
  }[action][form]
  return ship + verb + target
}
