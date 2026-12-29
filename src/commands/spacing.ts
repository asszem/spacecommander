// Digits end an ID or distance. Keep multi-digit values and incomplete
// command names (such as "mo" for Tab completion) intact.
const actionBeforeParameter =
  /\b(move|patrol|follow|[mpf])(?=(?:(?:ship|[shon])\d+|h|\d+|(?:north(?:east|west)?|south(?:east|west)?|east|west|right|left|up|down|ne|nw|se|sw|[ewns])\d*)\b)/gi
const directionBeforeDistance =
  /\b(north(?:east|west)?|south(?:east|west)?|east|west|right|left|up|down|ne|nw|se|sw|[ewn])(?=\d)/gi

// A leading H is a display modifier. Preserve Help and explicit hex IDs.
export const hexPrefix = /^\s*h(?!elp|\d)[\s-]*/i

// Keep free-form names intact, including hyphens and digits.
export const namePrefix = /^\s*(g\d+)[\s-]*(?:name|n)(?:[\s-]+|$)/i
export function namedAddition(input: string) {
  const match = /^\s*(g\d+[\s-]*(?:add|a)[\s-]*(?:all|a|s(?:hip)?\d+(?:[\s,-]*s(?:hip)?\d+)*))[\s-]*(?:name\b|n)[\s-]*(.*)$/i.exec(input)
  if (match) return { addition: match[1], name: match[2].trim() }
}

export function separateTokens(input: string): string {
  input = input.replace(/^\s*group\s*(?=\d)/i, 'G').replace(/^\s*ship(?:\s+s?|s)(?=\d)/i, 'S')
  input = input.replace(/^\s*(?:group|g)[\s-]*(?=l)/i, 'G ')
  const help = /^\s*xo[\s-]*(?:help|h(?!e))[\s-]*([a-z]*)\s*$/i.exec(input)
  if (help) return 'XO help ' + help[1]
  // Protect the name from digit and hyphen splitting just as in group-first additions.
  const selected = /^\s*((?:s(?:hip)?\d+[\s,-]*)+g\d+)[\s-]*(?:add|a)[\s-]*(?:name\b|n)[\s-]*(.*)$/i.exec(input)
  if (selected) return separateTokens(selected[1]) + ' add n ' + selected[2].trim()
  const named = namedAddition(input)
  if (named) return separateTokens(named.addition) + ' n ' + named.name
  const name =
    namePrefix.exec(input) ?? /^\s*(g\d+)[\s-]*(?:name|n)(?!e\d*\b|w\d*\b|orth\b)(?=[a-z])/i.exec(input)
  if (name) return name[1] + ' n ' + input.slice(name[0].length)
  return input
    .replace(/([a-z0-9])-(?=[a-z0-9])/gi, '$1 ')
    .replace(/\bxo(?=h|s)/gi, '$& ')
    .replace(/\b(help|status)(?=(?:s(?:hip)?\d+|xo)\b)/gi, '$1 ')
    .replace(/(\d)(?=[a-z])/gi, '$1 ')
    .replace(/\b(add|a)(?=a(?:ll)?\b|s(?:hip)?\d*\b)/gi, '$1 ')
    .replace(actionBeforeParameter, '$1 ')
    .replace(directionBeforeDistance, '$1 ')
}

export function expandCommand(input: string) {
  const spaced = separateTokens(input)
  if (namePrefix.test(spaced) || namedAddition(spaced)) return spaced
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
  const reply = /^(a\d+(?:\s+s\d+)?)\s+([a-z]+)$/.exec(input)
  if (!reply) return input
  const verbs: Record<string, string> = {
    w: 'wait',
    s: alertChoices?.includes('Remain') ? 'remain' : 'stop',
    n: 'navigate',
    r: 'recharge',
    rem: 'remain',
    c: 'cancel',
    f: 'follow',
    m: 'move',
  }
  return reply[1] + ' ' + (Object.hasOwn(verbs, reply[2]) ? verbs[reply[2]] : reply[2])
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
