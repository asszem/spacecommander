import { spokenOrder } from './spokenOrder'
import { firstOfficer } from '../commands/status'
import { splitOrders, type Preview } from '../commands/sandbox'
import type { Run } from '../simulation/sandbox'
import { previewTrail } from './commandTrail'
import { namedAddition, namePrefix, shipNamePrefix, separateTokens } from '../commands/spacing'
import { tint } from './tint'
import { color, luminance, playerColor } from '../rendering/arena'

// Match quoted names before their contents, including punctuation and IDs.
// IDs can be adjacent in compact orders such as G1MAS1S2.
const tokens =
  /(?<![\p{L}\d])'[^'\n]*(?:'[\p{L}\d][^'\n]*)*'|(?:ship|qw|nq|wq|[scagohq])\d+|\b(?:XO|Shift\+Space|Alt\+[HX]|Tab|Enter|Escape|help|status|execute|delete|top|bottom|swap|swapped|navigation|travel|weapons|hull|shield generator|shield|reactor|engines|disabled|focus|absorbed|vented|management|charge|move|patrol|follow|fire|fired|discharge|charged|laser|destroyed|hit|power|wait|stop|navigate|recalculate|resume|recharge|cancel|paused|braking|queued|idle|underway|recharging|lost|disbanded|formed)\b|\d+(?:\.\d+)?(?: energy| hex(?:es)?)?|\n|(?<=[.!?]) (?=[A-Z])/giu

const orderTokens = new RegExp(
  tokens.source + String.raw`|\b(?:report|open|close|priority order|queue|list|add|remove|name|join|transfer|form|combine|retain|clear|disband|leave|rejoin|find a way|switch|rename|maximum|full power|northwest|northeast|southwest|southeast|north|south|east|west|command guide|replace|show|change|hold position)\b`,
  tokens.flags,
)

function highlight(parent: HTMLElement, value: string, kind: string, expand = false) {
  const span = document.createElement('span')
  span.className = 'chat-' + kind
  span.textContent = expand && kind === 'ship'
    ? value.replace(/^s(?=\d)/i, 'Ship').replace(/^c(?=\d)/i, 'Contact')
    : value
  if (['ship', 'name', 'group'].includes(kind)) {
    const ink = kind === 'name' ? playerColor : color(value.toUpperCase().replace(/^SHIP/, 'S'))
    tint(span, ink)
    // Keep the backing only when the map color needs it against the surface.
    if (parent.closest('article, .active-alert, .warning') &&
        (luminance(ink) + 0.05) / (luminance('#182a42') + 0.05) >= 4.5)
      span.style.removeProperty('background-color')
  }
  parent.append(span)
}

function tokenKind(value: string) {
  if (value.startsWith("'")) return 'name'
  if (/^(?:s(?:hip)?|c)\d/i.test(value)) return 'ship'
  if (/^g\d/i.test(value)) return 'group'
  if (/^a\d/i.test(value)) return 'alert-id'
  if (/^[ho]\d/i.test(value)) return 'id'
  if (/^\d/.test(value)) return 'value'
  return 'key'
}

export function chatText(parent: HTMLElement, text: string, multiline = false, expand = false) {
  let offset = 0
  const pattern = parent.classList.contains('outgoing') ? orderTokens : tokens
  for (const match of text.matchAll(pattern)) {
    const value = match[0]
    parent.append(text.slice(offset, match.index))
    // Keep compact examples like S1NQ1E typeable in the transcript.
    const compact = expand && /^[SC]\d+$/i.test(value) && /[A-Z]/i.test(text[match.index + value.length] ?? '')
    if (value.trim()) highlight(parent, value, tokenKind(value), expand && !compact)
    else if (multiline) parent.append(document.createElement('br'))
    else parent.append(value)
    offset = match.index + value.length
  }
  parent.append(text.slice(offset))
}

export function captainOrders(run: Run, draft: Preview, text: string, queue = false) {
  const inputs = splitOrders(text, run.groups)
  return (draft.commandParts ?? [draft]).map((order, index) => {
    const input = inputs[index]?.trim() ?? text
    const steps = previewTrail(run, order, input)
    if (steps) {
      const queued = queue && !steps[0].label.startsWith('!') &&
        (order.issuedOrders || order.fireSummary || steps[2]?.label === 'Charge to' ||
          order.memberPreviews?.some(p => p.issuedOrders))
      return (queued ? 'Queued ' : '') + steps.map(step => step.label).join(' ')
    }
    if (order.execute) return 'Execute'
    if (order.comm) return order.comm === 'close' ? 'Close' : order.comm + ' Comm'
    if (order.sender === firstOfficer && !order.guide && !order.recognized) return 'XO Status'
    const group = order.sender?.match(/^G[0-9]+/)?.[0]
    if (group && input.endsWith('!') && !order.path) return group + '!'
    return order.recognized ?? order.path ?? order.resolvedCommand ?? input
  })
}

// Older saves contain only the original shorthand.
function legacyName(command: string) {
  const normalized = separateTokens(command.replace(/^(\s*[sg]\d+)[ -]*m(?:anagement)?[ -]*(?=a|n)/i,'$1 '))
  return namedAddition(normalized)?.name ??
    (shipNamePrefix.test(normalized) ? normalized.replace(shipNamePrefix, '').trim() : undefined) ??
    (namePrefix.test(normalized) ? normalized.replace(namePrefix, '').trim() : '')
}

export function chatCommand(parent: HTMLElement, text: string, orders?: string[]) {
  if (orders) {
    for (const [index, label] of orders.entries()) {
      if (index) parent.append(document.createElement('br'))
      const line = spokenOrder(label)
      chatText(parent, line.text, false, true)
      if (line.name) {
        highlight(parent, line.name, 'name')
        parent.append('.')
      }
    }
    return
  }
  let offset = 0
  for (const command of splitOrders(text)) {
    const start = text.indexOf(command, offset)
    parent.append(text.slice(offset, start))
    if (offset) parent.append(document.createElement('br'))
    const name = legacyName(command)
    const at = name ? command.lastIndexOf(name) : -1
    if (at < 0) chatText(parent, command, false, true)
    else {
      chatText(parent, command.slice(0, at), false, true)
      highlight(parent, name, 'name')
      parent.append(command.slice(at + name.length))
    }
    offset = start + command.length
  }
}
