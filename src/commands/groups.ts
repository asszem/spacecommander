import { firstOfficer } from './status'
import { namePrefix } from './spacing'
import type { Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export const groupAdd = /^\s*g\d+\s*(?:add|a)(?=\s|s\d|$)/i

function liveMembers(run: Run, members: string[]) {
  return members.filter((id) => run.ships.some((ship) => ship.id === id))
}

function commander(id: string, name?: string) {
  return name ? `${id} '${name}' commander` : `${id} commander`
}

export function groupCommand(
  run: Run,
  groups: Run['groups'],
  input: string,
  shipCommand: (value: string) => Preview,
): Preview {
  if (/^g (l|list)$/i.test(input)) {
    const lines = Array.from(groups, ([id, { name, members }]) => {
      const label = name ? `${id} '${name}'` : id
      return label + ' · ' + (liveMembers(run, members).join(', ') || 'No live ships.')
    })
    return {
      sender: firstOfficer,
      recognized: 'Group list',
      text: firstOfficer + ' · All groups',
      commit: () => lines.join('\n') || 'No groups.',
    }
  }
  const address = /^(g\d+)\s*(.*)$/i.exec(input)
  if (!address) return { text: 'G1 add S1 S2 · G1 add all · G1 d' }
  const id = address[1].toUpperCase()
  const group = groups.get(id)
  const sender = commander(id, group?.name)
  const body = address[2]
  const update = (members: string[], name: string): Preview => {
    const next = { members, name }
    groups.set(id, next)
    const label = commander(id, name)
    return {
      sender: label,
      text: label + ' · ' + members.join(', '),
      commit: () => {
        run.groups.set(id, next)
        return 'Members · ' + members.join(', ')
      },
    }
  }
  const result = interpret()
  result.groupMembers = (groups.get(id) ?? group)?.members
  return result

  function interpret(): Preview {
    if (groupAdd.test(input)) {
      const list = input
        .replace(groupAdd, '')
        .trim()
        .toUpperCase()
        .replace(/SHIP(?=\d)/g, 'S')
      const live = run.ships.map((u) => u.id)
      const ids = /^(ALL|A)$/.test(list) ? live : list.split(/[\s,]+/)
      if (!ids.length || ids.some((s) => !/^S\d+$/.test(s))) return { text: id + ' add S1 S2 or all' }
      const missing = ids.find((s) => !live.includes(s))
      if (missing) return { text: missing + ' is unavailable.' }
      return update([...new Set([...(group?.members ?? []), ...ids])], group?.name ?? '')
    }
    if (!group) return { text: 'Create ' + id + ' with ' + id + ' add S1 or ' + id + ' add all.' }
    if (/^(d|disband|delete)$/i.test(body)) {
      groups.delete(id)
      return {
        sender,
        text: 'Disband ' + sender,
        commit: () => {
          run.groups.delete(id)
          return 'Group disbanded.'
        },
      }
    }
    if (namePrefix.test(input)) {
      const name = input.replace(namePrefix, '').trim()
      if (!name || [...name].length > 20) return { text: 'Enter a group name of 1–20 characters.' }
      return update(group.members, name)
    }
    const members = liveMembers(run, group.members)
    if (!body) {
      const text = members.join(', ') || 'No live ships.'
      return { sender, text: sender + ' · ' + text, commit: () => text }
    }
    if (!members.length) return { text: sender + ' has no live ships.' }
    const orders = members.map((ship) => shipCommand(ship + ' ' + body))
    for (const [i, order] of orders.entries()) {
      if (!order.commit || order.u?.id !== members[i]) return { text: members[i] + ' · ' + order.text }
    }
    return {
      sender,
      text: sender + ' · ' + body + ' · ' + members.join(', '),
      commit: () =>
        orders
          .map((order, i) => members[i] + ' · ' + order.commit!().replace(/^S\d+ (?:· )?/, ''))
          .join('\n'),
    }
  }
}
