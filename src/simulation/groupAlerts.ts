import { match } from '../config'
import { resetDuty } from './groupOperations'
import { intervalLabel } from './obstruction'
import type { Pilot, Report, Run } from './sandbox'

function update(card: Report) {
  const members = card.members!
  const first = members[0]
  card.ship = first.ship
  card.order = first.order
  const prompt = card.choices.includes('Recharge')
    ? `Shall we recharge to ${match.recoveryReserve} energy and resume?`
    : 'How should we proceed?'
  card.text = ['Captain, we need instructions for our group order.',
    ...members.map(({ ship, text }) => ship.id + ' · ' + text), prompt].join('\n')
}

// Share one live card per group and reply set. Keep the individual details
// for saves and for members leaving the operation before a reply.
export function attachReport(active: Report[], detail: Report) {
  const { ship, order, choices } = detail
  if (!order.groupSender) return (ship.report = detail)
  const existing = active.find((r) => r.members && r.ship.duty === ship.duty &&
    r.order.groupSender === order.groupSender && r.choices.join() === choices.join())
  const card: Report = existing ?? { ...detail, members: [] }
  card.members!.push(detail)
  update(card)
  ship.report = card
  return card
}

export function detachReport(ship: Pilot) {
  const card = ship.report!
  ship.report = undefined
  if (!card.members || card.members.length === 1) return true
  card.members = card.members.filter((detail) => detail.ship !== ship)
  update(card)
  return false
}

export function groupReply(run: Run, card: Report, reply: string, interval: number, apply: (u: Pilot) => void) {
  const id = card.ship.duty!
  const operation = run.operations.get(id)
  const members = card.members!
  if (members.some(({ ship, order }) => ship.report !== card || ship.queue[0] !== order))
    return 'That alert has expired, Captain.'
  if (reply === 'move' || reply === 'follow') {
    if (!card.order.entityId || !run.entity(card.order.entityId)) return 'We cannot locate the target. Please select Stop.'
  }
  const original = { text: card.text, ship: card.ship, order: card.order, members }
  run.batch(() => {
    if (operation && (reply === 'cancel' || reply === 'stop')) {
      for (const ship of run.fleet) if (ship.duty === id) run.issue(ship, [], 'replaceAll')
      operation.queue.shift()
      resetDuty(run, id)
      return
    }
    for (const { ship } of members) apply(ship)
    if (operation && reply === 'remain') {
      operation.held = true
      for (const ship of run.fleet) if (ship.duty === id) ship.held = true
    }
  })
  Object.assign(card, original)
  const ids = members.map(({ ship }) => ship.id).join(', ')
  switch (reply) {
    case 'cancel':
    case 'stop': return `I have cancelled the current order for ${id}.`
    case 'remain': return `I will hold ${id} here. Use ${id} resume to continue.`
    case 'always': return `Ships in ${id} will automatically recharge to ${match.recoveryReserve} energy and resume whenever energy runs low.\nRecharging now · ${ids}`
    case 'recharge': return `${id} will resume once these ships recharge to ${match.recoveryReserve} energy.\n${ids}`
    case 'navigate': return `I will have these ships in ${id} look for an open route.\n${ids}`
    case 'wait': return `I will have the affected ships in ${id} wait for the route to clear and resume automatically.\n${ids}` +
      (interval ? '\nI will report back every ' + intervalLabel(interval) + ' while blocked.' : '')
    default: return `I will have these ships in ${id} ${reply === 'move' ? 'move to' : 'follow'} ${card.order.entityId}.\n${ids}`
  }
}
