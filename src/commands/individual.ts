import { isPrefix } from './prefix'
import { assignNow } from '../simulation/groupOperations'
import { headings, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

const options = ['After group orders', 'Now, then rejoin', 'Leave group']

function matchesPolicy(value: string) {
  return options.some(label => isPrefix(value.replace(',', ''), label.replace(',', '')))
}

export function policySuffix(command: string) {
  for (const match of command.matchAll(/(?<=\d|\s)[anl]/gi)) {
    const suffix = command.slice(match.index)
    if (matchesPolicy(suffix)) return suffix
  }
}

// A heading may be immediately followed by a group priority, without a distance.
export function directionPolicy(args: string) {
  const directions = headings.slice(0, 8)
  for (const match of args.matchAll(/[anl]/gi)) {
    const before = /^([a-z]+)(?:\s*\d+)?\s*$/i.exec(args.slice(0, match.index))
    if (!before) continue
    const heading = before[1].toLowerCase()
    const suffix = args.slice(match.index)
    const valid = /^(e|ne|nw|w|sw|se|n|s)$/.test(heading) ||
      directions.includes(heading) || directions.filter(word => word.startsWith(heading)).length === 1
    if (valid && matchesPolicy(suffix)) return suffix
  }
}

export function individual(
  run: Run, groups: Run['groups'], id: string, command: string, parse: (text: string) => Preview,
): Preview {
  const affiliations = [...groups].filter(([, record]) => record.members.includes(id))
  if (!affiliations.length) return parse(command)
  const group = affiliations.map(([key]) => key).join(', ')
  const u = run.fleet.find((ship) => ship.id === id)
  if (!u) return parse(command)
  const leave = /^\s*s(?:hip)?\d+\s*(?:l|leave(?: group)?)\s*$/i.test(command)
  const suffix = policySuffix(command.trimEnd())
  let mode = suffix?.[0].toLowerCase()
  let base = suffix ? command.trimEnd().slice(0, -suffix.length).trim() : command.trim()
  let draft: Preview = leave ? { u, text: id + ' · Leave ' + group } : parse(base)
  // A bare N is also a direction. A policy suffix needs a complete order before it.
  if (!leave && !draft.issuedOrders && suffix) {
    base = command.trim()
    draft = parse(base)
    mode = undefined
  }
  if (!leave && !draft.issuedOrders) return draft
  if (mode && !leave) {
    draft.policy = options.find(label => label[0].toLowerCase() === mode)
    draft.completion = undefined
  }
  const orders = draft.issuedOrders ?? []
  const urgent = base.startsWith('!') || base.endsWith('!')
  if (mode === 'a' && urgent) return { text: 'Remove ! to queue this after group orders.' }
  if (leave || mode === 'l') {
    const updates = affiliations.map(([key, record]) => {
      const next = { ...record, members: record.members.filter(member => member !== id) }
      groups.set(key, next)
      return [key, next] as const
    })
    return {
      ...draft, text: draft.text + (leave ? '' : ' · Leave ' + group),
      commit: () => {
        for (const [key, next] of updates) run.groups.set(key, next)
        if (orders.length) assignNow(run, u, orders, urgent)
        else run.schedule()
        return `I've left ${group}, Captain. ` + (orders.length ? 'I will carry out your order now.' : 'I will resume my individual queue.')
      },
    }
  }
  if (mode === 'n' || urgent) return {
    ...draft, text: draft.text + ' · Now, then rejoin ' + group,
    commit: () => {
      assignNow(run, u, orders, urgent)
      return `I will carry out this order now, then rejoin ${group}.`
    },
  }
  if (!mode && /^s\d+ move\b/i.test(base) && draft.commit) {
    return {
      ...draft,
      commit: undefined,
      needsTravelPolicy: true,
      commandOptions: { address: base, options },
      text: draft.text + ' · Choose A to wait for group orders, N to go now and rejoin or L to leave the group.',
    }
  }
  return {
    ...draft,
    commandOptions: mode ? undefined : { address: base, options },
    text: draft.text + ' · After group orders',
  }
}
