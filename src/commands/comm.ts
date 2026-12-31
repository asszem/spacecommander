import { isPrefix } from './prefix'
import { commander } from './groups'
import { bridge } from './status'
import { quickOrder } from './quick'
import { inspectAsteroid, parseExpanded, splitOrders, type Preview } from './sandbox'
import type { Report, Run } from '../simulation/sandbox'
import type { Message } from '../simulation/players'

// Prefix each order independently. Commas within a plotted route still belong to one order.
export function addressed(input: string, id: string) {
  return splitOrders(id + ' ' + input)
    .map((part, i) => (i ? id + ' ' + part.trimStart() : part))
    .join(', ')
}

export function withoutAddress(value: string) {
  return value.replace(/^(!?)(?:[SG]\d+\s*)+/i, '$1')
}

export function channelSender(run: Run, id: string) {
  if (id.includes(' '))
    return id.split(' ').every(key => run.fleet.some(u => u.id === key)) ? id + ' Bridges' : undefined
  const group = run.groups.get(id)
  if (group) return commander(id, group.name)
  const ship = run.fleet.find((u) => u.id === id)
  return ship && bridge(ship)
}

function reportOwner(report: Report) {
  return report.order.groupSender?.split(' ')[0] ?? report.ship.id
}

export function recipientOf(order: Preview) {
  if (order.report) return reportOwner(order.report)
  return order.sender?.match(/^[GS]\d+(?= )/)?.[0] ?? order.u?.id
}

export function directPreview(run: Run, id: string, input: string): Preview {
  return inspectAsteroid(run, input) ?? quickOrder(run, input, text => directCommand(run, id, text.slice(id.length).trimStart()), id)
}

function directCommand(run: Run, id: string, input: string): Preview {
  const ship = run.fleet.find((u) => u.id === id)
  const blocked = (
    text = 'Only orders for ' + id + ' are available. Type Close to return to the crew channel.',
  ): Preview => ({ text, note: text, path: id, commandOptions: { address: id, options: [] } })
  if (!channelSender(run, id)) return blocked(id + ' is no longer available.')
  const value = input.trim()
  if (isPrefix(value, 'Close'))
    return {
      u: ship,
      text: 'Return to the crew channel.',
      comm: 'close',
      commandOptions: { address: id, options: ['Close'] },
    }
  const recipients = id.split(' ')
  const reports = run.reports.filter((r) => recipients.includes(reportOwner(r)))
  if (/^a$/i.test(value))
    return {
      u: ship,
      path: id,
      text: reports.length ? 'Choose an alert.' : 'No alerts for ' + id + '.',
      commandOptions: { address: 'A', options: reports.map((r) => r.ref) },
    }
  if (recipients.length > 1) {
    const ref = /^a\d+/i.exec(value.replace(/^!\s*/, ''))?.[0].toUpperCase()
    const alert = reports.find(r => r.ref === ref)
    if (alert) return input.includes(',') ? blocked('Send a shared channel alert reply separately.')
      : directPreview(run, reportOwner(alert), input)
  }
  const command = addressed(input, id)
  for (const part of splitOrders(command)) {
    const order = part.trim().slice(id.length).trimStart()
    if ((!order && !value) || order === '!') continue
    const body = order.replace(/^!\s*/, '').replace(/!$/, '').trim().toLowerCase()
    // Status shares S with ship addresses. Never let a second recipient into the selection.
    if (
      !body ||
      !(/^[nwmf]/.test(body) || 'status'.startsWith(body) || 'help'.startsWith(body) || /^a\d/.test(body))
    )
      return blocked()
    const alert = /^a\d+/.exec(body)?.[0].toUpperCase()
    if (alert && !reports.some((r) => r.ref === alert)) return blocked()
  }
  const draft = parseExpanded(run, command)
  if (
    draft.comm ||
    draft.execute ||
    (draft.batch ?? [draft]).some(
      (p) => p.commit && !recipients.includes(recipientOf(p) ?? ''),
    )
  )
    return blocked()
  if (!value) {
    draft.commit = undefined
    draft.statusIds = undefined
    draft.sender = undefined
    draft.text = 'Direct communication with ' + id
    if (draft.commandOptions)
      draft.commandOptions.options = draft.commandOptions.options.map((name) =>
        name === 'Comm' ? 'Close' : name,
      )
  }
  if (draft.guide) {
    for (const section of draft.guide)
      section.rows = section.rows.map((row) =>
        row.includes('[C]omm')
          ? '[C]lose · Return to the crew channel.'
          : row.replace(new RegExp('^' + id + '\\s*'), ''),
      )
  }
  return draft
}

export function inChannel(item: Message, id: string) {
  if (typeof item === 'string') return false
  if ('command' in item) return item.recipient === id
  if ('sender' in item) {
    const sender = item.sender.replace(/^A\d+ Alert from /, '')
    return id.split(' ').some(key => sender.startsWith(key + ' '))
  }
  return id.split(' ').includes(reportOwner(item))
}
