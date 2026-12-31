import { distance, rays } from '../board'
import { lane, axes } from '../simulation/lasers'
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
  const fleet = run.fleet.map((u) => ({
    id: u.id,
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
    aligned: contacts.filter((c) => rays[u.p.i].some((ray) => ray.includes(c.p))).map((c) => c.id),
    clear: axes.map((_, d) => lane(run, u, d).id).filter((id) => id?.startsWith('C')),
  }))
  const alerts = run.reports.map((r) => ({
    ship: r.ship.id,
    ref: r.ref,
    at: r.at,
    choices: [...r.choices],
    weapon: !!r.weapon,
  }))
  return { contacts, fleet, alerts }
}

type View = ReturnType<typeof observe>
export type Intent = {
  ship: string
  action: 'fire' | 'pursue' | 'follow' | 'reply'
  target: string
  reply?: string
  at?: number
  reason: string
}

export function decide(view: View, cursor: number): Intent | undefined {
  if (!view.contacts.length) return
  const fleet = view.fleet.slice(cursor).concat(view.fleet.slice(0, cursor))
  for (const u of fleet) {
    const alert = view.alerts.find((a) => a.ship === u.id)
    if (alert) {
      const reply = (alert.weapon ? ['Follow', 'Cancel'] : ['Navigate', 'Stop', 'Cancel', 'Follow']).find(
        (c) => alert.choices.includes(c),
      )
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
      action: ready && !u.aligned.includes(target) ? 'pursue' : 'follow',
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
  if (intent.action === 'fire')
    return !!(u.charge && u.systems.Weapons && !u.pending.length && u.clear.includes(intent.target))
  return !!(
    u.systems.Engines &&
    (!u.route.length || u.held) &&
    (intent.action === 'follow' ||
      ((!u.aligned.includes(intent.target) || u.clear.includes(intent.target)) &&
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
  const verb = {
    fire: ['WF', ' Wea Fir ', ' Weapons Fire '],
    pursue: ['FF', ' Fol ', ' Follow and Fire '],
    follow: ['NF', ' Nav Fol ', ' Navigation Follow '],
  }[action][form]
  return ship + verb + target
}
