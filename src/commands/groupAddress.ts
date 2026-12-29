import type { Run } from '../simulation/sandbox'
import { availableActions, separateTokens } from './spacing'

export type Address = {
  command: string
  matches?: { label: string; value: string }[]
}

const fold = (text: string) => text.normalize('NFC').toLowerCase()

// A name can contain spaces. Prefer a command after a separator, then a
// complete fragment, then a compact suffix such as "mH92" or "as2".
function commandSuffix(body: string) {
  if ('comm'.startsWith(body.toLowerCase())) return true
  if(/^(?:n(?:avigation|[tfpsrq])|w(?:eapons|[fcdq]|$)|m(?:anagement|[arcdnl])|ff)/i.test(body))return true
  if (body === '!' || /^(?:a\d+|q(?:ueue)?(?:n(?:ext)?|\d+[ed]?)|(?:remove|r)s\d+)/i.test(body)) return true
  const verb = separateTokens(body).trim().split(/\s+/)[0]
  if (verb && availableActions([], true).some((action) => action.startsWith(verb.toLowerCase()))) return true
  return /^(?:a|add|n|name|d|delete|disband|m|move|p|patrol|f|follow|s|status|h|help|sto|stop|r|resume|rc|recalc?ulate|wait|navigate|recharge|remain|cancel|[ew]|[ns][ew]|north(?:east|west)?|south(?:east|west)?|east|west|left|right|up|down|h\d+|\d+)!?$/i.test(verb)
}

export function groupAddress(input: string, groups: Run['groups']): Address {
  const raw = input.trimStart()
  const original = { command: input }
  const prefix = /^(?:group(?=\s)|g)[\s-]*/i.exec(raw)
  if (!prefix || /^group\s*$/i.test(raw)) return original
  const rest = raw.slice(prefix[0].length).trimEnd()
  if (!rest || /^(?:list|l)$/i.test(rest) || /^\d/.test(rest)) return original
  return matchAddress(input, rest, [...groups].map(([id, group]) => [id, group.name]), commandSuffix)
}

export function matchAddress(
  input: string, rest: string, names: [string, string][], suffix: (body: string) => boolean,
): Address {
  const original = { command: input }
  if (!names.length) return original
  const candidates: { text: string; body: string; rank: number }[] = []
  const longest = Math.max(...names.map(([, name]) => name.length))
  for (let i = Math.min(rest.length, longest); i > 0; i--) {
    const text = rest.slice(0, i)
    if (/[\s-]$/.test(text)) continue
    const tail = rest.slice(i)
    const body = tail.replace(/^[\s-]+/, '')
    const command = body && suffix(body)
    if (body && !command && tail === body) continue
    const rank = !body ? 1 : tail !== body && command ? 0 : 2
    candidates.push({ text: fold(text), body, rank })
  }
  for (const { text, body } of candidates.sort((a, b) => a.rank - b.rank)) {
    // Three letters can suggest an ID for Tab, but cannot address a group yet.
    const length = [...text].length
    if (length < 3 || (length === 3 && body)) continue
    const found = names.filter(([, name]) => fold(name).includes(text))
    if (!found.length) continue
    const exact = found.filter(([, name]) => fold(name) === text)
    const matches = (exact.length ? exact : found).map(([id, name]) => ({
      label: `${id} '${name}'`,
      value: id + ' ' + body,
    }))
    return length > 3 && matches.length === 1 ? { command: matches[0].value } : { command: input, matches }
  }
  return original
}
