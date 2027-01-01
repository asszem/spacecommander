import { quickOrder, type Quick } from './quick'
import { hierarchy } from './hierarchy'
import { weaponCommand } from './weapon'
import { committed, lockedMessage, cancelWeapons } from '../simulation/weaponOrders'
import { contactCommand, playerCommand } from './player'
import { individual, policySuffix } from './individual'
import { enqueueGroup } from '../simulation/groupOperations'
import { issueNavigation, navigationQueue, queuedReply } from './queue'
import { replyLabel, replyCommand, replyTitle, tokenizeReply } from './replies'
import { intervalLabel } from '../simulation/obstruction'
import { shipNames, shipAddress, renameShip } from './shipAddress'
import { groupAddress } from './groupAddress'
import { commitMembers, groupAdd, groupCommand, combineGroups } from './groups'
import { alertTitle, inquiry } from './status'
import {
  expandCommand,
  groupSelection,
  hexPrefix,
  namedAddition,
  namePrefix,
  separateTokens,
  shipSelection,
  shortcuts,
} from './spacing'
import { location, projected } from './location'
import {
  persistent,
  describe,
  headings,
  trace,
  type Run,
  type Order,
  type Pilot,
  type Report,
} from '../simulation/sandbox'
import type { Cell } from '../board'
export const short = ['e', 'ne', 'nw', 'w', 'sw', 'se', 'n', 's']
const aliases = new Map([...short, ...headings.slice(0, 8)].map((s, i) => [s, i % 8]))
aliases.set('right', 0).set('left', 3).set('up', 6).set('down', 7)
export type Preview = {
  quick?: Quick
  comm?: string
  path?: string
  policy?: string
  ambiguous?: boolean
  needsTravelPolicy?: boolean
  membershipNote?: string
  plot?: string
  firePower?: string
  fireSummary?: string
  fireHexes?: Set<number>
  aim?: { target: string; key?: string }
  switchId?: number
  asteroidId?: string
  asteroidChoices?: string[]
  sensorContact?: { id: string; energy: number; charge: number }
  contactName?: string
  contactChoices?: Preview['playerChoices']
  playerChoices?: { label: string; value: string; color: string }[]
  hexPrefix?: boolean
  resolvedCommand?: string
  commandOptions?: { address: string; options: string[] }
  queueIndex?: number
  queueChoices?: { label: string; value: string }[]
  shipChoices?: { label: string; value: string }[]
  groupChoices?: { label: string; value: string }[]
  guide?: import('./help').Guide
  statusIds?: string[]
  sender?: string
  groupMembers?: string[]
  issuedOrders?: Order[]
  batch?: Preview[]
  // Preserve command boundaries before splitting recipients and removing a trailing Execute.
  commandParts?: Preview[]
  memberPreviews?: Preview[]
  approach?: number
  patrolStart?: number
  overlay?: boolean
  follow?: boolean
  match?: string
  text: string
  recognized?: string
  missing?: string
  note?: string
  completion?: string
  u?: Pilot
  route?: Cell[]
  danger?: number
  canTarget?: boolean
  waypoints?: Cell[]
  cursor?: Cell
  invalidTarget?: string
  commit?: (mode?: 'queue') => string
  report?: Report
  alertSender?: Pilot
  execute?: boolean
}
export function parse(run: Run, input: string): Preview {
  return quickOrder(run, input, command => parseExpanded(run, command))
}

export function inspectAsteroid(run: Run, input: string): Preview | undefined {
  const match = /^\s*(o[a-z]*)\s*(\d*)\s*$/i.exec(input)
  if (!match || !'object'.startsWith(match[1].toLowerCase())) return
  const id = 'O' + match[2]
  const asteroidChoices = run.objects.filter(value => value.startsWith(id))
  if (!asteroidChoices.includes(id))
    return { asteroidChoices, text: asteroidChoices.length ? 'Choose an asteroid.' : 'No matching asteroid.' }
  return {
    asteroidChoices, asteroidId: id, cursor: run.entity(id),
    text: 'Spectral analysis identifies ' + id + ' as a Potato-class asteroid with a starch-rich crust.',
  }
}

export function parseExpanded(run: Run, input: string): Preview {
  const asteroid = inspectAsteroid(run, input)
  if (asteroid) return asteroid
  const issuer = run.active
  const draft = playerCommand(run, input) ?? contactCommand(run, input) ?? parseOrders(run, input)
  const order = (draft.issuedOrders ?? draft.memberPreviews?.[0]?.issuedOrders)?.[0]
  const contact = draft.aim?.target ?? order?.follow ?? order?.entityId ??
    (draft.contactName ? input.trim().match(/ (C\d+)$/i)?.[1] : input.trim())?.toUpperCase()
  if (contact && /^C\d+$/.test(contact) && (!draft.contactName || draft.contactChoices?.some(c => c.label === contact))) {
    const ship = run.ships.find(u => u.owner !== run.active && run.label(u) === contact)
    if (ship) {
      draft.sensorContact = { id: contact, energy: ship.e, charge: ship.charge }
      if (!draft.path) draft.cursor = ship.p
    }
  }
  // Group edits and queue commands also carry authority, even without a pilot preview.
  for (const item of new Set([draft, ...(draft.batch ?? [])])) {
    const commit = item.commit
    if (commit)
      item.commit = mode => (run.active === issuer ? commit(mode) : 'This command belongs to another player.')
  }
  return draft
}

function parseOrders(run: Run, input: string): Preview {
  const commands = splitOrders(input, run.groups).map((part) =>
    part
      .replace(/^(\s*!?\s*)(sh(?:ip?)?|gr(?:o(?:up?)?)?|al(?:e(?:rt?)?)?)\s*(?=\d)/i,
        (_, before, label) => before + label[0])
      .replace(/^\s*gr(?:o(?:up?)?)?\s*(?=l(?:i(?:st?)?)?\s*$)/i, 'G ')
      .replace(/^\s*x(?=\s*(?:$|[hs]))/i, 'XO'),
  )
  // Stage membership edits so later commands see them without mutating a draft.
  const groups = new Map(run.groups)
  const immediateCharge = new Map<Pilot, number>()
  const pendingCharge = new Map<Pilot, number>()
  const group = (value: string) => groupCommand(run, groups, value, (order) => single(run, order))
  const names = shipNames(run)
  const batch = commands.map((input): Preview => {
    const { command, matches } = shipAddress(input, names)
    if (matches) return { text: 'Choose a ship with Tab.', shipChoices: matches }
    const named = groupAddress(command.replace(/^\s*!\s*/, ''), groups)
    if (named.matches)
      return {
        text: 'Choose a group with Tab.',
        groupChoices: named.matches.map((option) => ({
          ...option,
          value: (/^\s*!/.test(command) ? '!' : '') + option.value,
        })),
      }
    const attached = /^((?:s\d+\s*)+)(g\D.*)$/i.exec(named.command)
    if (attached) named.command = attached[1] + ' ' + groupAddress(attached[2], groups).command
    const value = (/^\s*!/.test(command) ? '!' : '') + named.command
    const alert = /^\s*(!?)\s*((?:[sg]\d+\s*)?)(!?)\s*(a\d+[^!]*)(!?)\s*$/i.exec(value)
    const priorityReply = alert && (alert[1] || alert[3] || alert[5])
    if (alert && (alert[1] + alert[3] + alert[5]).length > 1) return { text: 'Use a single priority marker.' }
    const result = hierarchy(run, groups, priorityReply ? alert[2] + alert[4] : value, (internal) => {
      const target = shipAddress(internal, names)
      if (target.matches) return { text: 'Choose a ship with Tab.', shipChoices: target.matches }
      return renameShip(run, names, target.command) ?? parseCommand(target.command)
    })
    if (priorityReply && result.report && result.commit) {
      const { report, commit } = result
      result.commit = () => {
        if (!run.reports.includes(report) || report.answered) return 'That alert has expired.'
        // Keep the active order until the reply resolves it.
        const group = report.order.groupSender?.split(' ')[0]
        if (report.weapon) {
          for (const ship of run.fleet)
            if (ship.weapons[0]?.id === report.weapon.id) ship.weapons.splice(1)
        } else if (group) run.operations.get(group)?.queue.splice(1)
        else report.ship.queue.splice(1)
        return commit()
      }
    }
    if (value !== command) result.resolvedCommand ??= value
    if (command !== input) result.resolvedCommand ??= command
    return result
  })
  function parseCommand(command: string): Preview {
    const queue = /^(!?)(S\d+) Queue(?: (.*))?$/.exec(command)
    if (queue) {
      const ship = run.fleet.find(u => u.id === queue[2])
      if (ship) return navigationQueue(run, ship.id, queue[3] ?? '', !!queue[1], ship)
    }
    // Accept the priority marker immediately after the selected group IDs too.
    command = command.replace(/^\s*((?:g(?:roup)?\s*\d+\s*)+)![ \t]*(?=\S)/i, '!$1 ')
    const urgentGroup = /^\s*!\s*g/i.test(command)
    const address = groupAddress(urgentGroup ? command.replace(/^\s*!\s*/, '') : command, groups)
    const weapon = weaponCommand(run, (urgentGroup ? '!' : '') + address.command, groups, pendingCharge, immediateCharge)
    if (weapon) return weapon
    const spaced = separateTokens(address.command).trim()
    if (/^!?\s*c\d|^g\d+\s+(?:add|a|remove)\s+.*\bc\d/i.test(spaced) && !namedAddition(spaced))
      return { text: 'A contact belongs to another player. Use it as a Travel, Follow or Fire target.' }
    const combine = combineGroups(run, groups, spaced, urgentGroup)
    if (combine) return combine
    // Joint moves enqueue one operation per selected group.
    const combined = groupSelection(spaced)
    if (combined) {
      const members = new Set<string>()
      for (const id of combined.ids) {
        const live = groups.get(id)?.members.filter((member) => run.fleet.some((u) => u.id === member))
        if (!live?.length) return { text: id + ' has no live ships.' }
        for (const member of live) members.add(member)
      }
      if (!/^(?:m|move)\b/i.test(combined.body))
        return { text: 'Choose a joint move or combine the selected groups.', groupMembers: [...members] }
      const urgent = urgentGroup || spaced.endsWith('!')
      const drafts = [...members].map((id) => single(run, id + ' ' + combined.body + (urgent ? '!' : '')))
      const draft = drafts.find((item) => !item.issuedOrders) ?? drafts[0]
      const ready = drafts.every((item) => item.issuedOrders)
      return {
        ...draft,
        groupMembers: [...members],
        memberPreviews: drafts,
        commit: ready
          ? mode => {
              const added = new Map<string, Order[]>()
              run.batch(() => {
                const addressed = new Set<string>()
                for (const id of new Set(combined.ids)) {
                  const members = run.groups.get(id)!.members
                  const omit = members.filter((member) => addressed.has(member))
                  if (omit.length < members.length) {
                    const orders = draft.issuedOrders!.map(order => ({ ...order, omit }))
                    enqueueGroup(run, id, orders, urgent, mode === 'queue')
                    added.set(id, orders)
                  }
                  for (const member of members) addressed.add(member)
                }
              })
              if (!urgent) {
                const replies = [...added].map(([id, orders]) => {
                  const reply = queuedReply(run.operations.get(id)?.queue ?? [], orders)
                  return reply && id + '\n' + reply
                }).filter(Boolean)
                if (replies.length) return replies.join('\n')
              }
              return 'I have sent the move order to ' + combined.ids.join(', ') + '.'
            }
          : undefined,
      }
    }
    if (urgentGroup) {
      // Only orders may carry a leading !, never group management commands.
      if (address.matches)
        return {
          text: 'Choose a group with Tab.',
          groupChoices: address.matches.map(({ label, value }) => ({ label, value: '!' + value })),
        }
      if (!/^g\d+\s+/i.test(spaced) || groupAdd.test(spaced) || namePrefix.test(spaced))
        return { text: 'Use ! with a movement order.' }
      return { ...group(spaced + '!'), resolvedCommand: '!' + spaced }
    }
    if (address.matches) return { text: 'Choose a group with Tab.', groupChoices: address.matches }
    const groupAlert = /^(g\d+)\s+(a\d+)\b(.*)$/i.exec(spaced)
    if (groupAlert) {
      const [, id, ref, suffix] = groupAlert
      const report = run.reports.find((r) => r.ref === ref.toUpperCase())
      if (!report) return { text: 'No active alert with that number.' }
      const owner = report.members ? report.ship.duty : report.ship.id
      if (owner !== id.toUpperCase()) return { text: 'Alert belongs to ' + owner }
      const resolvedCommand = report.ref + suffix
      return { ...single(run, resolvedCommand), resolvedCommand }
    }
    if (/^g/i.test(spaced)) {
      const result = group(spaced)
      if (address.command !== command) result.resolvedCommand = address.command
      return result
    }
    const selection = shipSelection(spaced)
    if (!selection) return single(run, command)
    const { ids, multiple, urgent, body } = selection
    const alertId = /^(a\d+)\b/i.exec(body)?.[1].toUpperCase()
    if (!urgent && !multiple && alertId) {
      const report = run.reports.find((r) => r.ref === alertId)
      if (!report) return { text: 'No active alert with that number.' }
      if (report.members) return { text: 'Use ' + alertId + ' to reply to ' + report.order.groupSender + '.' }
      if (report.ship.id !== ids[0]) return { text: 'Alert belongs to ' + report.ship.id }
      const resolvedCommand = alertId + body.slice(alertId.length)
      return { ...single(run, resolvedCommand), resolvedCommand }
    }
    if (!urgent && /^g/i.test(body)) {
      const target = groupAddress(body, groups)
      const prefix = ids.join(' ') + ' '
      if (target.matches)
        return {
          text: 'Choose a group with Tab.',
          groupChoices: target.matches.map(({ label, value }) => ({ label, value: prefix + value })),
          groupMembers: ids,
        }
      const add = /^(g\d+)\s+(?:a|add)(\s+n(?:\s+.*)?)?$/i.exec(target.command)
      if (add) return { ...group(add[1] + ' add ' + ids.join(' ') + (add[2] ?? '')), groupMembers: ids }
      if (/^g\d+\s*$/i.test(target.command) && target.command !== body)
        return { text: 'Add selected ships', resolvedCommand: prefix + target.command, groupMembers: ids }
    }
    if (!multiple) {
      const draft = individual(run, groups, ids[0], command, (value) => single(run, value))
      // Keep directional targeting and Tab completion until the address is submitted.
      if (!urgent && !body && draft.u)
        return { ...draft, ...inquiry(run, draft.u.id.toLowerCase() + ' status') }
      return draft
    }

    const unavailable = ids.find((id) => !run.fleet.some((ship) => ship.id === id))
    if (unavailable) return { text: unavailable + ' is unavailable.', groupMembers: ids }
    const orders = ids.map((id) =>
      individual(run, groups, id, urgent + id + ' ' + body, (value) => single(run, value)),
    )
    // A shared travel choice only applies to the grouped ships in a mixed selection.
    const policy = orders.find(order => order.policy)?.policy
    const suffix = policy && /^move /i.test(body) && policySuffix(body.trimEnd())
    if (suffix) {
      const travel = body.trimEnd().slice(0, -suffix.length).trimEnd()
      orders.forEach((order, i) => {
        if (!order.policy) orders[i] = single(run, urgent + ids[i] + ' ' + travel)
      })
    }
    const invalid = orders.findIndex((order, i) => !order.commit || order.u?.id !== ids[i])
    const first = orders[0]
    const result = invalid < 0 ? first : orders[invalid]
    return {
      ...result,
      policy: result.policy ?? policy,
      commandOptions: result.needsTravelPolicy && result.commandOptions
        ? { ...result.commandOptions, address: command.trim() }
        : orders.every((order) => order.commandOptions) && first.commandOptions
          ? { ...first.commandOptions, address: command.trim() }
          : undefined,
      statusIds: result.statusIds && ids,
      groupMembers: ids,
      batch: orders,
      recognized: result.recognized?.replace(/^S\d+\b/, ids.join(' ')),
      completion: first.completion?.replace(/S\d+|Ship\d+/i, ids.join(' ')),
      commit: invalid < 0 ? mode => commitMembers(run, orders, mode).join('\n') : undefined,
    }
  }
  if (batch.length === 1) {
    if (hexPrefix.test(input)) batch[0].hexPrefix = true
    return batch[0]
  }
  if (batch.some((item) => item.comm)) return { text: 'Open a direct channel separately.' }
  const last = batch.at(-1)!
  const seen = new Set<Pilot>()
  for (const [i, item] of batch.entries()) {
    if (item.execute && i === batch.length - 1) break
    if (!item.commit) {
      if (i === batch.length - 1)
        return commands[i].trim()
          ? last
          : {
              text: 'Next command',
              missing: 'Next command · Tab to choose a ship',
            }
      return {
        text: 'Command ' + (i + 1) + ' · ' + (item.execute ? 'Put Execute last.' : item.text),
      }
    }
    for (const order of item.batch ?? [item]) {
      if (!order.u || order.sender) continue
      if (order.report && seen.has(order.u))
        return {
          text: 'Reply to ' + order.report.ref + ' before other orders for ' + order.u.id + '.',
        }
      seen.add(order.u)
    }
  }
  // All commands are validated before any queue changes. No time passes between submissions.
  const orders = (last.execute ? batch.slice(0, -1) : batch).flatMap((item) => item.batch ?? [item])
  return {
    ...last,
    commandParts: batch,
    batch: orders,
    commit: mode => orders.map((item) => item.commit!(mode)).join('\n'),
  }
}

export function splitOrders(input: string, groups?: Run['groups']) {
  const commands: string[] = []
  for (const part of input.replace(hexPrefix, '').split(',')) {
    const last = commands.at(-1)
    if (last && /now$/i.test(last) && 'thenrejoin'.startsWith(part.toLowerCase().replace(/\s/g, ''))) {
      commands[commands.length - 1] += ',' + part
      continue
    }
    const leg = /^\s*([a-z]+)\s+(\d+)\s*!?\s*$/i.exec(separateTokens(part))
    const previousInput = commands.at(-1) ?? ''
    const prior = separateTokens(
      (groups ? groupAddress(previousInput, groups).command : previousInput).replace(
        /^(\s*g\d+)[ -]*m(?:anagement)?[ -]*(?=a)/i,
        '$1 ',
      ),
    )
    const previous = shipSelection(prior)
    const recipient = previous?.body === '' && /^\s*s(?:hip)?\d/i.test(part)
    const member =
      groupAdd.test(prior) &&
      !namedAddition(prior) &&
      (/^\s*S(?:hip)?\d+(?:\s+S(?:hip)?\d+)*\s*$/i.test(separateTokens(part)) ||
        (!!namedAddition(prior + ',' + part) && !/^\s*s\d+\s*n(?:avigation|[tfpsrq])/i.test(part)))
    if (recipient || member || (commands.length && leg && aliases.has(leg[1].toLowerCase())))
      commands[commands.length - 1] += ',' + part
    else commands.push(part)
  }
  return commands
}

function single(run: Run, input: string): Preview {
  input = expandCommand(input)
  const result = interpret(run, input)
  if (/^\s*xo\s+help\b/i.test(input)) return result
  result.overlay = /\b(m|move|p|patrol|h\d*)\b/i.test(input)
  result.follow = !result.report && /\b(f|follow)\b/i.test(input)
  result.match = input.trimEnd().toUpperCase().match(/\b[HSOC]\d*(?=!?$)/)?.[0]
  return result
}
function interpret(run: Run, input: string): Preview {
  const normalized = input.trim().toLowerCase()
  const cancel = /^s(?:hip)?(\d+)\s*!$/.exec(normalized)
  if (cancel) {
    const id = 'S' + cancel[1]
    const u = run.fleet.find((ship) => ship.id === id)
    if (!u) return { text: id + ' is unavailable.' }
    const overflow = Math.max(0, u.e + u.charge - u.battery)
    const text = id + ' · Cancel all orders and discharge the laser' + (overflow ? ' · Vent ' + overflow + ' excess energy' : '')
    return {
      u,
      text,
      recognized: id + ' cancel all orders',
      commit: () => {
        if (committed([u])) return lockedMessage
        cancelWeapons(run, [u])
        if (u.personal) u.personal.queue.length = 0
        run.issue(u, [], 'replaceAll')
        return id + ' · Yes, Captain. We will cancel all orders and stop after any step already underway.'
      },
    }
  }
  const timed = /^((?:a\d+(?:\s+s\d+)?|s(?:hip)?\d+)\s+)(wait|wai|wa|w)\s*(\d+)\s*(s|sec|m|min)$/.exec(
    normalized,
  )
  if (timed && timed[1].startsWith('s') && timed[2] === 'w')
    return { text: 'Use wait for clearance or W followed by a distance to move west.' }
  const interval = timed ? Number(timed[3]) * (timed[4].startsWith('m') ? 60000 : 1000) : 0
  if (timed && (!interval || !Number.isSafeInteger(interval)))
    return { text: 'Use a positive whole interval, such as A1w5sec or A1w2min.' }
  const alertId = /^([as]\d+)\b/.exec(normalized)?.[1].toUpperCase()
  const choices = alertId?.startsWith('A')
    ? run.reports.find((report) => report.ref === alertId || report.ship.id === alertId)?.choices
    : undefined
  const raw = tokenizeReply(shortcuts(timed ? timed[1] + 'wait' : normalized, choices))
  if (/help|status|^xo$/.test(raw)) return inquiry(run, raw)
  if (raw === 'e' || raw === 'execute')
    return {
      text: run.paused ? 'Resume simulation' : 'Already running',
      note: run.paused ? 'Resume simulation' : 'Already running',
      recognized: run.paused ? 'execute' : undefined,
      completion: run.paused && raw === 'e' ? 'execute ' : undefined,
      execute: true,
    }
  if (raw.indexOf('!') !== raw.lastIndexOf('!')) return { text: 'Use a single ! before or after the order.' }
  const response = /^(a\d+)(?:\s+(s\d+))?\s+(follow|move)$/.exec(raw)
  if (response) {
    const [, id, attached, verb] = response
    const report = run.reports.find((r) => [r.ref, r.ship.id].includes(id.toUpperCase()))
    if (report?.choices.includes('Follow') && (!attached || attached.toUpperCase() === report.ship.id)) {
      if (report.members && (attached || !id.startsWith('a'))) return { text: 'Reply with ' + report.ref }
      const text = (report.order.groupSender ?? report.ship.id) + ' · ' + verb + ' ' + report.order.entityId
      return {
        text,
        recognized: text,
        u: report.ship,
        sender: report.order.groupSender,
        groupMembers: report.members?.map((m) => m.ship.id),
        report,
        commit: () => run.answer(report, verb),
      }
    }
  }
  const urgent = raw.startsWith('!') || raw.endsWith('!')
  if (/\b(f|follow|p|patrol|[ohc]\d*)\b/.test(raw) || (raw.match(/\bs(?:hip)?\d+\b/g)?.length ?? 0) > 1)
    return location(run, raw, urgent)
  let u: Pilot | undefined,
    ref: Report | undefined,
    d: number | undefined,
    n: number | undefined,
    verb = ''
  const reply = () =>
    ['wait', 'stop', 'navigate', 'cancel', 'resume'].includes(verb)
  const recognized = () =>
    [
      ref?.ref,
      u?.id,
      verb === 'm' ? 'move' : reply() ? replyTitle(verb) : verb,
      d === undefined ? '' : headings[d],
      interval ? 'every ' + intervalLabel(interval) : '',
      n ? n + ' ' + (n === 1 ? 'hex' : 'hexes') : '',
      urgent ? 'Immediately!' : '',
    ]
      .filter(Boolean)
      .join(' ')
  const error = (text: string) => ({
    text,
    u,
    recognized: recognized(),
    note: text,
  })
  let last = ''

  const [first, ...legs] = raw.replace(/^!|!$/, '').split(',')
  const extra: Order[] = []
  for (const leg of legs) {
    const match = /^\s*([a-z]+)\s+(\d+)\s*$/.exec(leg)
    if (!match || !aliases.has(match[1]) || !Number.isSafeInteger(+match[2]) || +match[2] < 1)
      return error('Use a direction and distance after each comma.')
    extra.push({ d: aliases.get(match[1])!, left: +match[2] })
  }
  for (const word of first.trim().split(/\s+/).filter(Boolean)) {
    const token = replyCommand(word)
    const previous = last
    last = token
    if (/^s(?:hip)?\d+$/.test(token)) {
      if (u) return error('Use one ship ID.')
      u = run.fleet.find((v) => v.id === token.replace(/^ship/, 's').toUpperCase())
      if (!u)
        return error(
          'Choose a live ship · ' +
            run.fleet
              .slice(0, 6)
              .map((v) => v.id)
              .join(' '),
        )
    } else if (/^a\d+$/.test(token)) {
      if (ref) return error('Use one alert.')
      ref = run.reports.find((v) => v.ref === token.toUpperCase() && !v.answered)
      if (!ref) return error('No active alert with that number.')
    } else if (aliases.has(token)) {
      if (d !== undefined) return error('Choose one direction.')
      d = aliases.get(token)
    } else if (/^\d+$/.test(token)) {
      if (n !== undefined || !Number.isSafeInteger(+token) || +token < 1)
        return error('Use one positive whole distance.')
      n = +token
    } else if ((token === 'hex' || token === 'hexes') && /^\d+$/.test(previous)) {
      if (token !== (n === 1 ? 'hex' : 'hexes')) return error('Use 1 hex or multiple hexes.')
    } else if (
      ['move', 'm', 'wait', 'stop', 'navigate', 'cancel', 'resume'].includes(
        token,
      ) &&
      !verb
    )
      verb = token
    else return error('Command is not recognized.')
  }
  if (extra.length && (!u || d === undefined || !n))
    return error('Start with a ship, direction and distance.')
  if (ref?.members && u) return error('Reply with ' + ref.ref + ' alone.')
  if (ref && u && ref.ship !== u) return error('Alert belongs to ' + ref.ship.id)
  u ??= ref?.ship
  const ship = u
  const action =
    d === undefined
      ? 'Travel' + (n ? ' ' + n : '') + ' · Choose direction · E NE NW W SW SE N S'
      : 'Travel ' + describe({ d, left: n ?? 1 })
  if ((ref || reply()) && (d !== undefined || n || (urgent && verb !== 'stop' && verb !== 'resume') || verb === 'move' || verb === 'm'))
    return error('Use a reply alone with the ship or alert ID.')
  const expanded =
    last === 'm'
      ? 'move'
      : /^s\d+$/.test(last)
        ? 'Ship' + last.slice(1)
        : aliases.has(last)
          ? headings[aliases.get(last)!]
          : undefined
  const draft = input.trim().replace(/!$/, '').trimEnd()
  const finish = (value: string) => value + (raw.endsWith('!') ? '!' : '') + ' '
  const completion =
    expanded && expanded !== last ? finish(draft.slice(0, -last.length) + expanded) : undefined
  const missing = [
    !ship ? 'Ship ID' : '',
    !reply() && !ref && !verb && d === undefined ? 'move' : '',
    !reply() && !ref && d === undefined ? 'direction' : '',
    !reply() && !ref && !n ? '1 hex' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  if (!ship) {
    const choices =
      run.fleet
        .slice(0, 6)
        .map((v) => v.id)
        .join(' ') || 'Right-click to place one'
    return {
      text: 'Choose ship · ' + choices,
      recognized: recognized(),
      missing,
      completion,
      note: choices,
    }
  }
  if (ref || reply()) {
    if (verb === 'resume' && !ref && ship.held)
      return {
        u,
        recognized: recognized(),
        completion,
        text: ship.id + ' · Resume queue',
        commit: () => {
          if (urgent) ship.queue.splice(1)
          ship.held = false
          run.schedule()
          return ship.id + ' · Yes, Captain. We will resume the queue.'
        },
      }
    const r = ship.report
    if (!ref && verb === 'stop' && ship.queue.length)
      return {
        u,
        text: 'Stop ' + ship.id,
        commit: () => run.issue(ship, [], urgent ? 'replaceAll' : 'replace', true),
      }
    if (!ref || !r || verb === 'resume') return error('No matching request from ' + ship.id)
    if (r.members && !ref) return error('Use ' + r.ref + ' to reply to ' + r.order.groupSender + '.')
    const groupMembers = r.members?.map((m) => m.ship.id)
    const title = alertTitle(r) + ' ' + r.text
    if (!verb)
      return {
        u,
        report: r,
        groupMembers,
        recognized: recognized(),
        missing: r.choices.map(replyLabel).join(' · '),
        note: title,
        completion: /^a\d+$/.test(raw) ? (r.members ? r.ref + ' ' : r.ref + ' ' + ship.id + ' ') : undefined,
        text: title + ' ' + r.choices.map(replyLabel).join(' · '),
      }
    const legacyStop = verb === 'stop' && r.choices.includes('Wait')
    if (!legacyStop && !r.choices.some((c) => c.toLowerCase() === verb))
      return error('Choose ' + r.choices.map(replyLabel).join(' / '))
    const path = verb === 'navigate' && !r.members ? run.detour(ship) : undefined
    const searching = verb === 'navigate' && !path
    return {
      u,
      report: r,
      sender: r.order.groupSender,
      groupMembers,
      recognized: recognized(),
      note: searching ? 'Search for an open route' : undefined,
      completion,
      text:
        (r.order.groupSender ?? ship.id) +
        ' · ' +
        replyLabel(verb) +
        (interval ? ' · Report every ' + intervalLabel(interval) : '') +
        (path
          ? ' ' +
            path.length +
            ' hexes · ' +
            (path.length - r.order.left) * run.systems.movement +
            ' extra energy before production'
          : ''),
      route: path,
      commit: () => run.answer(r, verb, interval),
    }
  }
  const title =
    'Ship ' +
    ship.id +
    ' · ' +
    action +
    (urgent
      ? ' · Immediately!' + (ship.queue.length ? ' Clears queue and replaces ' + describe(ship.queue[0]) : '')
      : '')
  const ahead = projected(run, ship, urgent)
  if (d === undefined)
    return {
      u,
      text: title,
      canTarget: n === undefined,
      route: n === undefined && ahead.length ? trace(ship, ahead).route : undefined,
      recognized: recognized(),
      missing,
      completion,
      note: ship.report
        ? ship.report.choices.map(replyLabel).join(' / ')
        : ship.held
          ? 'Resume'
          : 'E NE NW W SW SE N S',
    }
  const order: Order = { d, left: n ?? 1 }
  const orders = [order, ...extra]
  const suffix = extra.map((o) => ' → ' + describe(o)).join('')
  const { route, edge } = trace(ship, [...ahead, ...orders])
  const block = route.find((p) => run.obstacle(p, ship))
  const warning =
    (!urgent && ship.queue.some(persistent)
      ? ' · Queued behind continuous order · use ! to clear the queue'
      : '') +
    (block ? ' · ' + run.obstacle(block, ship) + ' ahead' : '') +
    (edge ? ' · Board edge' : '')
  return {
    u,
    recognized: recognized() + suffix,
    invalidTarget: edge
      ? 'Board edge'
      : block
        ? run.obstacle(block, ship) + ' in the way'
        : route.at(-1) === ship.p
            ? 'Already on this hex'
            : undefined,
    missing,
    completion: n ? completion : finish(draft + ' 1 hex'),
    note:
      (urgent && ship.queue.length ? 'Clears queue and replaces ' + describe(ship.queue[0]) : '') + warning,
    text: title + suffix + warning,
    route,
    issuedOrders: orders,
    commit: mode => issueNavigation(run, ship, orders, urgent, mode),
  }
}
