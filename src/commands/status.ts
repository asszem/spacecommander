import { components, speed } from '../simulation/components'
import { scheduledOrders } from '../simulation/groupOperations'
import { busy } from '../simulation/lasers'
import { weaponStatus } from '../simulation/weaponOrders'
import { commandGuide, guideText, selectionHelp, helpTopics } from './help'
import { intervalLabel } from '../simulation/obstruction'
import { describe, hex, type Pilot, type Report, type Run } from '../simulation/sandbox'
import { orderMap } from './orderMap'
import type { Preview } from './sandbox'

export function bridge(ship: Pilot) {
  return ship.name ? `${ship.id} '${ship.name}' Bridge` : ship.id + ' Bridge'
}

export function alertTitle(report: Report) {
  const sender = report.order.groupSender ?? bridge(report.ship)
  return report.answered
    ? `${sender} reported alert ${report.ref}.`
    : `${sender} needs your reply to alert ${report.ref}.`
}

export function shipDetails(u: Pilot, paused: boolean) {
  const [active, ...queue] = scheduledOrders(u)
  const state =
    u.action?.kind === 'yield'
      ? 'Holding formation'
      : u.report
        ? 'Awaiting reply · ' + u.report.ref
        : u.action?.kind === 'brake'
          ? 'Braking'
          : u.held
            ? 'On hold'
            : u.rest || u.action?.kind === 'retry'
              ? 'Waiting'
              : u.action?.kind === 'rest'
                ? active?.follow
                  ? 'Adjacent'
                  : 'Idle'
                : 'In progress'
  const items = [
    'Hull ' + u.hull + ' · Shield ' + u.shield,
    u.e + ' energy',
    ...components.filter((k) => u.integrity[k] < 100).map((k) => k + ' ' + u.integrity[k] + '%'),
    u.weapons.length || u.charge || u.chargeTarget
      ? (u.weapons.length ? 'WQ1 · ' : '') + weaponStatus(u)
      : '',
    u.duty === 'now'
      ? 'Individual assignment'
      : u.duty
        ? u.duty + (active ? ' order' : ' · Waiting for group')
        : '',
    ...(u.personal?.queue ?? []).map((order, i) => 'Individual NQ' + (i + 1) + ' · ' + describe(order)),
    active ? 'NQ1 · ' + describe(active) : '',
    (paused ? 'Paused · ' : '') + (busy(u) && u.action?.kind === 'rest' ? 'Stationary' : state),
    ...queue.map((order, i) => 'NQ' + (i + 2) + ' · ' + describe(order)),
  ]
  return items.filter(Boolean)
}

function summary(u: Pilot, run: Run) {
  const [active, ...remaining] = orderMap(run, u)
  const lines = [`We are at ${hex(u.p)} with ${u.e} energy remaining.`]
  const r = run.systems
  lines.push(
    `Our hull is at ${u.hull}/${r.hull} and our shield is at ${u.shield}/${r.shield}.`,
    `Our reactor produces ${(r.production * u.integrity.Reactor) / 100} energy per tick. We reserve ${r.movement} for a step, then alternate ready laser and shield transfers when power is scarce.`,
    `Our travel speed is ${speed(u, r)}%. We can charge ${(r.charging * u.integrity.Weapons) / 100} laser points and restore ${(r.recovery * u.integrity['Shield generator']) / 100} shield points per tick.`,
    components.every((k) => u.integrity[k] === 100)
      ? 'All four systems are at 100% integrity.'
      : 'Component integrity · ' +
          components
            .map((k) => k + ' ' + (u.integrity[k] ? u.integrity[k] + '%' : 'disabled (0%)'))
            .join(' · '),
  )
  if (!u.e && !u.integrity.Reactor) lines.push('We have no power for movement, charging or shield recovery.')
  if (!u.weapons.length) lines.push(weaponStatus(u))
  if (u.weapons.length || !u.chargeTarget)
    lines.push('Automatic laser refill is ' + (u.chargeTarget ? 'set to ' + u.chargeTarget : 'off') + '.')
  if (u.weapons.length) {
    lines.push(
      'Here is our weapon queue.\n' +
        u.weapons
          .map(
            (s, i) =>
              'WQ' +
              (i + 1) +
              ' · ' +
              (i
                ? (s.target ? 'Fire ' + s.target + (s.focus ? ' Focus ' + s.focus : '') : 'Charge') +
                  (s.power === 'stored' ? ' · stored charge' : ' P' + s.power)
                : weaponStatus(u)),
          )
          .join('\n'),
    )
  }
  for (const r of run.crew.weaponAlerts)
    if (r.weapon?.amounts[u.id]) lines.push('We need your reply to ' + r.ref + '.')
  const group = [...run.groups]
    .filter(([, g]) => g.members.includes(u.id))
    .map(([id]) => id)
    .join(', ')
  if (group)
    lines.push(
      u.duty === 'now'
        ? `We will rejoin ${group} after this assignment.`
        : u.duty && !active
          ? `We are waiting for the rest of ${u.duty}.`
          : `We belong to ${group}.`,
    )
  if (u.personal?.queue.length)
    lines.push(
      'My individual queue is suspended.\n' +
        u.personal.queue.map((order, i) => 'NQ' + (i + 1) + ' · ' + describe(order)).join('\n'),
    )
  if (run.paused) lines.push('The simulation is paused.')
  if (active) lines.push(`The current order NQ1 is “${active.description}”.`)
  if (u.report) lines.push(`We need your reply to ${u.report.ref}.`)
  else if (u.action?.kind === 'yield') lines.push('We are waiting for another ship to take position.')
  else if (u.action?.kind === 'brake') lines.push('We are braking.')
  else if (u.held) lines.push('We are holding position until you tell us to resume.')
  else if (u.powerBlock) lines.push(u.powerBlock)
  else if (u.queue[0]?.left && u.e < r.movement && !u.action?.move)
    lines.push(
      u.integrity.Reactor
        ? 'We are waiting for enough energy to move.'
        : 'We cannot move. Our reactor is disabled and we lack power.',
    )
  else if (busy(u) && u.action?.kind === 'rest' && u.integrity.Weapons && (u.e || u.integrity.Reactor))
    lines.push(
      u.weapons[0]?.target
        ? 'We are stationary while we prepare to fire.'
        : 'We are stationary while we charge the laser.',
    )
  else if (u.action?.kind === 'retry') {
    lines.push('We are waiting for the route to clear.')
    if (u.action.reportEveryMs)
      lines.push('We will report back every ' + intervalLabel(u.action.reportEveryMs) + ' while blocked.')
  } else if (u.rest) lines.push('We are waiting before trying again.')
  else if (u.action?.kind === 'rest')
    lines.push(
      u.queue[0]?.follow ? `We are holding position alongside ${u.queue[0].follow}.` : 'We are idle.',
    )
  else lines.push('We are underway.')
  if (u.interrupt)
    lines.push(active && !u.held ? 'We will switch orders after this step.' : 'We will stop after this step.')
  if (remaining.length)
    lines.push(
      'We have queued these orders.\n' +
        remaining.map((o) => 'NQ' + (o.index + 1) + ' · ' + o.description).join('\n'),
    )
  else if (!u.weapons.length) lines.push('No further orders are queued.')
  return lines.join('\n')
}

export function statusRequest(group: boolean, count: number) {
  if (group) return 'Request a status report from the group commander.'
  return count > 1
    ? 'Request a status report from each selected ship’s captain.'
    : 'Request a status report from the ship’s captain.'
}

export const firstOfficer = 'First Officer'

export function inquiry(run: Run, input: string): Preview {
  const query = /^xo help(?: (.+))?$/.exec(input)
  if (query || input === 'help xo') {
    const prefix = query?.[1] ?? ''
    const matches = helpTopics(run.paused).filter((topic) => topic.toLowerCase().startsWith(prefix))
    if (prefix && matches.length !== 1) return { text: 'Choose a topic after XO Help.' }
    const topic = prefix ? matches[0] : ''
    const sections = commandGuide(run.paused, topic, run.players.length > 1)
    return {
      text: firstOfficer + ' · ' + (topic || 'Command guide'),
      sender: firstOfficer,
      guide: sections,
      recognized: topic ? 'XO help ' + topic : 'XO help',
      commit: () => guideText(sections),
    }
  }
  const guide = input.includes('help')
  const request =
    /^(?:(xo)(?:\s*(?:help|status))?|((?:ship|s)\d+)\s+(?:help|status)|(?:help|status)\s+(xo|(?:ship|s)\d+))$/.exec(
      input,
    )
  const target = request?.slice(1).find(Boolean)?.replace(/^ship/, 's').toUpperCase()
  if (target === 'XO') {
    return {
      text: firstOfficer + ' · Fleet status',
      sender: firstOfficer,
      commit: () =>
        run.fleet.map((u) => bridge(u) + '\n' + summary(u, run)).join('\n\n') ||
        'We have no ships left, Captain.',
    }
  }
  const u = run.fleet.find((ship) => ship.id === target)
  if (!u) return { text: 'Request ' + (guide ? 'help' : 'status') + ' from a live ship or XO.' }
  const sections = guide ? selectionHelp(run, u.id, [u]) : undefined
  return {
    u,
    guide: sections,
    statusIds: guide ? undefined : [u.id],
    text: guide ? 'Press Enter to see ship commands.' : statusRequest(false, 1),
    sender: bridge(u),
    commit: () => (sections ? guideText(sections) : summary(u, run)),
  }
}
