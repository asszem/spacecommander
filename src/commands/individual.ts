import { isPrefix } from './prefix'
import { assignNow } from '../simulation/groupOperations'
import type { Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

const options = ['After group orders', 'Now, then rejoin', 'Leave group']

export function individual(
  run: Run, groups: Run['groups'], id: string, command: string, parse: (text: string) => Preview,
): Preview {
  const affiliations = [...groups].filter(([, record]) => record.members.includes(id))
  if (!affiliations.length) return parse(command)
  const group = affiliations.map(([key]) => key).join(', ')
  const u = run.fleet.find((ship) => ship.id === id)
  if (!u) return parse(command)
  const leave = /^\s*s(?:hip)?\d+\s*(?:l|leave(?: group)?)\s*$/i.test(command)
  const candidate = /(?<=\d|\s)([anl][a-z, ]*)$/i.exec(command.trimEnd())
  const suffix = candidate && options.some((label) =>
    isPrefix(candidate[1].replace(',', ''), label.replace(',', '')),
  ) ? candidate : undefined
  let mode = suffix?.[1][0].toLowerCase()
  let base = suffix ? command.slice(0, suffix.index).trim() : command.trim()
  let draft: Preview = leave ? { u, text: id + ' · Leave ' + group } : parse(base)
  // A bare N is also a direction. A policy suffix needs a complete order before it.
  if (!leave && !draft.issuedOrders && suffix) {
    base = command.trim()
    draft = parse(base)
    mode = undefined
  }
  if (!leave && !draft.issuedOrders) return draft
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
  return {
    ...draft,
    commandOptions: mode ? undefined : { address: base, options },
    text: draft.text + ' · After group orders',
  }
}
