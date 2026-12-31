import { commandAddress } from './hierarchy'
import { namedAddition, namePrefix } from './spacing'
import type { Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export type Quick = {
  options?: { label: string; value: string }[]
  parent: string
  command?: string
  canExpand?: boolean
  manage?: boolean
  creation?: string
}

const defaults = { H: 'NTH', F: 'WFFT' } as const

function expansion(key: string, saved: string | null) {
  return saved?.toUpperCase() ?? defaults[key === 'H' ? 'H' : 'F']
}

function aliasLabel(key: string, saved: string | null) {
  return key + '=' + expansion(key, saved)
}

type Read = (command: string) => Preview

function usable(p: Preview) {
  return !!(p.commit || p.comm || p.needsTravelPolicy || p.commandOptions?.options.length ||
    p.fireHexes || p.path?.endsWith(' Travel Hex') || p.path?.endsWith(' Target') ||
    p.canTarget || p.waypoints || p.missing)
}

function management(run: Run, raw: string, read: Read): Preview | undefined {
  if (!raw.includes(':')) return
  const match = /^(.*?):a(?:l(?:i(?:as?)?)?)?\s*(.*)$/i.exec(raw)
  if (!match) return
  const aliases = run.crew.aliases
  const source = match[1].trim()
  const args = match[2].trim().toUpperCase()
  const quick: Quick = { manage: true, options: [], parent: source }
  const reply = (text: string, action?: () => void): Preview => ({
    quick, text, note: text, recognized: raw,
    commit: action && (() => {
      if (run.crew.aliases !== aliases) return 'This alias belongs to another player.'
      action()
      return text
    }),
  })
  if (source) {
    const address = commandAddress.exec(source)
    const fragment = address?.[4].trim().toUpperCase()
    if (!fragment || !/^[a-z][a-z0-9 %.-]*$/i.test(fragment) || !usable(read(source)))
      return reply('Choose a valid addressed command or command prefix before :alias.')
    quick.creation = 'Create alias ' + args + '=' + fragment
    if (!/^[A-Z]+$/.test(args)) return reply('Enter an alias name using letters, for example :alias F.')
    return reply('I saved ' + args + '=' + fragment + '.', () => aliases.set(args, fragment))
  }
  if (!args) {
    quick.options = [{ label: 'Remove', value: ':alias remove ' }]
    const lines = [...aliases].map(([key, fragment]) => aliasLabel(key, fragment))
    return reply(lines.length ? 'Your aliases are\n' + lines.join('\n') : 'You have no aliases.', () => {})
  }
  const remove = /^R(?:E(?:M(?:O(?:VE?)?)?)?)?(?:\s*([A-Z]+))?$/.exec(args)
  if (!remove) return reply('Use :alias remove followed by an alias name.')
  const name = remove[1]
  quick.options = [...aliases].filter(([key]) => key.startsWith(name ?? ''))
    .map(([key, saved]) => ({ label: aliasLabel(key, saved), value: ':alias remove ' + key }))
  if (!name || !aliases.has(name)) return reply('Choose an existing alias to remove.')
  return reply('I removed the alias ' + name + '.', () => aliases.delete(name))
}

// Expand once at a typed space. Never feed an expansion back into alias lookup.
export function quickOrder(run: Run, input: string, read: Read, direct = ''): Preview {
  const raw = direct ? direct + ' ' + input : input
  if (!input.includes(' ') && !input.includes(':')) return read(raw)
  const admin = management(run, direct && input.trimStart().startsWith(':') ? input : raw, read)
  if (admin) return admin
  const aliases = [...run.crew.aliases].sort(([a], [b]) => b.length - a.length)
  const first = direct ? direct.length + 1 : 0
  let expanded = raw
  let quick: Quick | undefined
  let offset = 0
  for (const match of input.matchAll(/ +([^ ,]*)/g)) {
    const start = first + match.index
    const before = expanded.slice(0, start + offset).trimEnd()
    const part = before.split(',').at(-1)!.trim()
    const address = commandAddress.exec(part)
    if (!address || namePrefix.test(part) || namedAddition(part) ||
        /^(?:m(?:anagement)?\s*)n(?:a(?:me?)?)?/i.test(address[4]) || /\bname\b/i.test(part)) continue
    const root = !address[4]
    const token = match[1].toUpperCase()
    const tail = raw.slice(start + match[0].length)
    const options: NonNullable<Quick['options']> = []
    for (const [key, saved] of aliases) {
      const fragment = expansion(key, saved)
      if (saved === null && (!root || !/^s/i.test(address[2]))) continue
      const value = raw.slice(0, start) + ' ' + key
      if (!tail && key.startsWith(token) && token !== key) {
        const candidate = read(before + fragment)
        if (usable(candidate)) options.push({ label: aliasLabel(key, saved), value })
        continue
      }
      if (!token.startsWith(key)) continue
      const suffix = match[1].slice(key.length)
      if (suffix && !/^(?:\d|[scoh]\d)/i.test(suffix) && (saved === null || !/^[a-z]+\d+$/i.test(suffix))) continue
      const replacement = (direct && root ? ' ' : '') + fragment + suffix
      expanded = before + replacement + tail
      offset = expanded.length - raw.length
      quick = { parent: suffix || tail.trim() ? value : raw.slice(0, start), canExpand: !suffix && !tail.trim() }
      break
    }
    if (options.length && !tail && (!token || !run.crew.aliases.has(token))) {
      const draft = read(before)
      return { ...draft, commit: undefined, comm: undefined, text: 'Choose an alias or keep typing a command.',
        quick: { options, parent: raw.slice(0, start) } }
    }
  }
  if (!quick) return read(raw)
  const draft = read(expanded)
  quick.command = expanded
  quick.canExpand &&= usable(draft) && !draft.invalidTarget
  return { ...draft, quick, resolvedCommand: draft.resolvedCommand ?? expanded }
}
