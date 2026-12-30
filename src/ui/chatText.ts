import { splitOrders } from '../commands/sandbox'
import { namedAddition, namePrefix, shipNamePrefix, separateTokens } from '../commands/spacing'
import { tint } from './tint'
import { color, luminance } from '../rendering/arena'

// Match quoted names before their contents, including punctuation and IDs.
// IDs can be adjacent in compact orders such as G1MAS1S2.
const tokens =
  /(?<![\p{L}\d])'[^'\n]*(?:'[\p{L}\d][^'\n]*)*'|(?:ship|qw|nq|wq|[scagohq])\d+|\b(?:XO|Alt\+[HX]|Tab|Enter|Escape|help|status|execute|delete|top|bottom|swap|swapped|navigation|travel|weapons|hull|shield generator|shield|reactor|engines|disabled|focus|absorbed|vented|management|charge|move|patrol|follow|fire|fired|discharge|charged|laser|destroyed|hit|power|wait|stop|navigate|recalculate|resume|recharge|cancel|paused|braking|queued|idle|underway|recharging|lost|disbanded|formed)\b|\d+(?:\.\d+)?(?: energy| hex(?:es)?)?|\n|(?<=[.!?]) (?=[A-Z])/giu

function highlight(parent: HTMLElement, value: string, kind: string) {
  const span = document.createElement('span')
  span.className = 'chat-' + kind
  span.textContent = value
  if (['ship', 'name', 'group'].includes(kind)) {
    const ink = color(value.toUpperCase().replace(/^SHIP/, 'S'))
    tint(span, ink)
    // The alert card is the lighter of the chat and command detail surfaces.
    if (parent.closest('.alert, .active-alert, .warning') &&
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

export function chatText(parent: HTMLElement, text: string, multiline = false) {
  let offset = 0
  for (const match of text.matchAll(tokens)) {
    const value = match[0]
    parent.append(text.slice(offset, match.index))
    if (value.trim()) highlight(parent, value, tokenKind(value))
    else if (multiline) parent.append(document.createElement('br'))
    else parent.append(value)
    offset = match.index + value.length
  }
  parent.append(text.slice(offset))
}

export function chatMessage(parent: HTMLElement, text: string) {
  chatText(parent, text.replaceAll(' · ', ' — '), true)
}

export function chatCommand(parent: HTMLElement, text: string) {
  let offset = 0
  for (const command of splitOrders(text)) {
    const start = text.indexOf(command, offset)
    parent.append(text.slice(offset, start))
    if (offset) parent.append(document.createElement('br'))
    const normalized = separateTokens(command.replace(/^(\s*[sg]\d+)[ -]*m(?:anagement)?[ -]*(?=a|n)/i,'$1 '))
    const name = namedAddition(normalized)?.name ??
      (shipNamePrefix.test(normalized) ? normalized.replace(shipNamePrefix, '').trim() : undefined) ??
      (namePrefix.test(normalized) ? normalized.replace(namePrefix, '').trim() : '')
    const at = name ? command.lastIndexOf(name) : -1
    if (at < 0) chatText(parent, command)
    else {
      chatText(parent, command.slice(0, at))
      highlight(parent, name, 'name')
      parent.append(command.slice(at + name.length))
    }
    offset = start + command.length
  }
}
