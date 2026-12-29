import { headings, type Pilot } from '../simulation/sandbox'
import { matchingReplies } from './replies'

// Digits end an ID or distance. Keep multi-digit values and incomplete
// command names (such as "mo" for Tab completion) intact.
const actionBeforeParameter =
  /\b(move|patrol|follow|[mpf])(?=(?:(?:ship|[shonc])\d+|h|\d+|(?:north(?:east|west)?|south(?:east|west)?|east|west|right|left|up|down|ne|nw|se|sw|[ewns])\d*)\b)/gi
const directionBeforeDistance =
  /\b(north(?:east|west)?|south(?:east|west)?|east|west|right|left|up|down|ne|nw|se|sw|[ewn])(?=\d)/gi

function uniquePrefix(prefix: string, words: readonly string[]) {
  const matches = words.filter((word) => word.startsWith(prefix.toLowerCase()))
  return matches.length === 1 ? matches[0] : undefined
}

export function actionOrder(group: boolean) {
  return [
    'status', 'help', 'move', 'patrol', 'follow', 'fire', 'follow and fire', 'charge', 'discharge', 'queue weapon',
    ...(group ? [] : ['queue']),
    'stop', 'resume',
    ...(group ? ['add', 'name', 'disband', 'recalculate route', 'combine', 'queue', 'remove'] : ['name']),
  ]
}

export function availableActions(ships: Pilot[], group: boolean) {
  return actionOrder(group).filter((action) => {
    if (!group && (action === 'queue' || action === 'name')) return ships.length === 1
    if (group && action === 'stop') return ships.some((u) => u.duty?.startsWith('G'))
    if (action === 'stop') return ships.length && ships.every((u) => u.queue.length)
    if (action === 'resume') return group ? ships.some((u) => u.duty?.startsWith('G') && u.held) : ships.length && ships.every((u) => u.held)
    return true
  })
}

export function groupVerb(body: string, ships: Pilot[]) {
  const prefix = body.toLowerCase()
  const options = availableActions(ships, true)
  // Preserve explicit shortcuts and the status/stop ambiguity.
  if (prefix === 'd') return 'disband'
  if (prefix === 'rc') return 'recalculate route'
  if (prefix === 'r') return 'resume'
  if (['s', 'st', 'n', 'a', 'm', 'p', 'f'].includes(prefix)) return body
  return uniquePrefix(prefix, options) ?? body
}

// Resolve partial verbs only with an argument. Exact shortcuts take precedence
// (for example MO3 means move to asteroid O3).
function withArguments(input: string) {
  if (/^\s*a\d+\b/i.test(input)) return input
  return input.replace(/\b([a-z]{2,})(?=\s+\S|\d)/gi, (token, letters, index) => {
    const words = ['move', 'patrol', 'follow']
    if (/^\s*g\d+\s+$/i.test(input.slice(0, index))) words.push('add')
    for (let n = Math.min(letters.length, 6); n >= 2; n--) {
      const verb = uniquePrefix(letters.slice(0, n), words)
      if (!verb) continue
      const rest = letters.slice(n)
      if (!rest && verb === token.toLowerCase()) return token
      return verb + (rest || /\d/.test(input[index + n]) ? ' ' : '') + rest
    }
    return token
  })
}

// A leading H is a display modifier. Preserve Help and explicit hex IDs.
export const hexPrefix = /^\s*h(?!elp|\d)[\s-]*/i

// Keep free-form names intact, including hyphens and digits.
// Bare N and N followed by a distance still mean north for ships.
export const shipNamePrefix = /^\s*(s(?:hip)?\s*\d+)[\s-]*(?:name(?:[\s-]+|$)|n(?!orth|(?:a|am|av|avi|avig|aviga|avigat|avigate|[ew]\d*)\b)(?=[\p{L}]|[\s-]+[^\s\d-])[\s-]*)/iu
export const namePrefix = /^\s*(g\d+)[\s-]*(?:name|n)(?:[\s-]+|$)/i
export function namedAddition(input: string) {
  const match = /^\s*(g\d+[\s-]*(?:add|a)[\s-]*(?:all|a|s(?:hip)?\d+(?:[\s,-]*s(?:hip)?\d+)*))[\s-]*(?:na(?:me?)?\b|n)[\s-]*(.*)$/i.exec(input)
  if (match) return { addition: match[1], name: match[2].trim() }
}

export function separateTokens(input: string): string {
  input = input.replace(/^\s*group\s*(?=\d)/i, 'G').replace(/^\s*ship(?:\s+s?|s)(?=\d)/i, 'S')
  input = input.replace(/^\s*(?:group|g)[\s-]*(?=l)/i, 'G ')
  if (/^\s*xo[\s-]*hel?\s*$/i.test(input)) return input.trim().replace(/^xo[\s-]*/i, 'XO ')
  const help = /^\s*xo[\s-]*h(?:e(?:lp?)?)?[\s-]*([a-z]*)\s*$/i.exec(input)
  if (help) return 'XO help ' + help[1]
  const rename = shipNamePrefix.exec(input)
  if (rename) return rename[1] + ' name ' + input.slice(rename[0].length)
  // Protect the name from digit and hyphen splitting just as in group-first additions.
  const selected = /^\s*((?:s(?:hip)?\d+[\s,-]*)+g\d+)[\s-]*(?:add|a)[\s-]*(?:na(?:me?)?\b|n)[\s-]*(.*)$/i.exec(input)
  if (selected) return separateTokens(selected[1]) + ' add n ' + selected[2].trim()
  const named = namedAddition(input)
  if (named) return separateTokens(named.addition) + ' n ' + named.name
  const name =
    namePrefix.exec(input) ?? /^\s*(g\d+)[\s-]*(?:name|n)(?!e\d*\b|w\d*\b|orth\b)(?=[a-z])/i.exec(input)
  if (name) return name[1] + ' n ' + input.slice(name[0].length)
  const spaced = input
    .replace(/([a-z0-9])-(?=[a-z0-9])/gi, '$1 ')
    .replace(/\bxo(?=h|s)/gi, '$& ')
    .replace(/\b(help|status)(?=(?:s(?:hip)?\d+|xo)\b)/gi, '$1 ')
    .replace(/(\d)(?=[a-z])/gi, '$1 ')
    .replace(/\b(add|a)(?=a(?:ll)?\b|s(?:hip)?\d*\b)/gi, '$1 ')
    .replace(actionBeforeParameter, '$1 ')
  return withArguments(spaced)
    .replace(directionBeforeDistance, '$1 ')
    .replace(/\b(move|m)\s*([a-z]{2,})(?=\d|\s|!|$)/gi, (token, move, prefix) => {
      const direction = uniquePrefix(prefix, headings.slice(0, 8))
      return direction && direction !== prefix.toLowerCase() ? move + ' ' + direction + ' ' : token
    })
}

export function expandCommand(input: string) {
  // Put priority first so Tab can append parameters without stranding ! mid-command.
  const spaced = separateTokens(input)
    .replace(/^\s*(g\d+(?:\s+g\d+)+)\s*!\s*/i, '!$1 ')
    .replace(/^\s*(g\d+(?:\s+g\d+)+\s+(?:m(?:ove)?|c(?:ombine)?)[^!]*)!\s*$/i, '!$1')
  if (shipNamePrefix.test(spaced) || namePrefix.test(spaced) || namedAddition(spaced)) return spaced
  // A heading makes the number a distance, even when it precedes the heading.
  const patrol = /\b(p|patrol)\b/i.test(spaced)
  const destination =
    /\b(m|move)\b/i.test(spaced) &&
    (shipSelection(spaced)?.body ?? spaced)
      .replace(/\b(?:s(?:hip)?\d+|g\d+|move|m|\d+)\b/gi, '')
      .replace(/[!\s]/g, '') === ''
  return patrol || destination ? spaced.replace(/\b(\d+)\b/g, 'H$1') : spaced
}

// Only expand a shortcut in a position where it has one meaning.
export function shortcuts(input: string, alertChoices?: string[]) {
  if (input.length >= 2 && 'execute'.startsWith(input)) return 'execute'
  const shipReply = /^(s(?:hip)?\d+)\s+([a-z_ ]{2,})$/.exec(input)
  if (shipReply && alertChoices && !['st', 'sta', 'sto', 'stop'].includes(shipReply[2])) {
    const matches = matchingReplies(alertChoices, shipReply[2])
    if (matches.length === 1) return shipReply[1] + ' ' + matches[0].toLowerCase()
  }
  const partial = /^(s(?:hip)?\d+|g\d+|xo)\s+([a-z]{2,})$/.exec(input)
  if (partial) {
    const match = uniquePrefix(partial[2], partial[1] === 'xo' ? ['help', 'status'] : ['help', 'status', 'stop', 'resume'])
    if (match) return partial[1] + ' ' + match
  }
  const request = /^(s(?:hip)?\d+|g\d+|xo)\s+(h|s|r|sto)$/.exec(input)
  if (request) {
    const verbs: Record<string, string> = {
      h: 'help',
      s: 'status',
      r: 'resume',
      sto: 'stop',
    }
    return request[1] + ' ' + verbs[request[2]]
  }
  const reply = /^(a\d+(?:\s+s\d+)?)\s+([a-z_ ]+)$/.exec(input)
  if (!reply || !alertChoices) return input
  const matches = matchingReplies(alertChoices, reply[2])
  if (matches.length === 1) return reply[1] + ' ' + matches[0].toLowerCase()
  if (reply[2] === 'rem') return reply[1] + ' remain'
  if (reply[2] === 's') return reply[1] + ' stop'
  return input
}

// Read the entire group address before interpreting the action or its arguments.
export function groupSelection(spaced: string) {
  const match = /^(g\d+(?:\s+g\d+)+)(?:\s+(.*))?$/i.exec(spaced.replace(/^!\s*|!$/g, '').trim())
  if (!match) return
  return { ids: match[1].toUpperCase().split(/\s+/), body: match[2] ?? '' }
}

// Only leading ship IDs are recipients. IDs after a verb are targets.
export function shipSelection(spaced: string) {
  const match = /^\s*(!?)\s*(s(?:hip)?\d+(?:[\s,]+s(?:hip)?\d+)*)/i.exec(spaced)
  if (!match) return
  const ids = match[2]
    .toUpperCase()
    .replace(/SHIP/g, 'S')
    .split(/[\s,]+/)
  return {
    ids: [...new Set(ids)],
    multiple: ids.length > 1,
    urgent: match[1],
    body: spaced.slice(match[0].length).trimStart(),
  }
}
