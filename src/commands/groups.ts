import { guideText, selectionHelp } from './help'
import { firstOfficer } from './status'
import { groupVerb, namedAddition, namePrefix } from './spacing'
import { hex, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export const groupAdd = /^\s*g\d+\s*(?:add|a)(?=\s|s\d|$)/i

function liveMembers(run: Run, members: string[]) {
  return members.filter((id) => run.ships.some((ship) => ship.id === id))
}

function idList(ids: string[]) {
  return ids.length < 2 ? ids.join('') : ids.slice(0, -1).join(', ') + ' and ' + ids.at(-1)
}

function commander(id: string, name?: string) {
  return name ? `${id} '${name}' commander` : `${id} commander`
}

// Accept the action after the first group or after the entire selection.
export function combineGroups(run: Run, groups: Run['groups'], input: string, urgent: boolean): Preview | undefined {
  const match = /^(G\d+)\s+(?:(G\d+(?:\s+G\d+)*)\s+C(?:OMBINE)?|C(?:OMBINE)?\s*(G\d+(?:\s+G\d+)*))\s*([^!]*)?(!?)$/.exec(input.toUpperCase())
  if (!match) return
  const into = match[1]
  const sources = (match[2] ?? match[3]).split(/\s+/)
  if (urgent && match[5]) return { text: 'Use a single ! to clear orders when combining.' }
  const ids = [into, ...sources]
  if (new Set(ids).size !== ids.length) return { text: 'Choose distinct groups to combine.' }
  const missing = ids.find((id) => !groups.has(id))
  if (missing) return { text: missing + ' does not exist.' }

  const first = groups.get(into)!
  const from = idList(sources)
  const option = (match[4] ?? '').trim().replace(/\s+/g, ' ')
  const retain = /^(R|RETAIN(?: ORDERS)?)$/.test(option)
  const clear = /^(C|CLEAR(?: ORDERS)?)$/.test(option)
  const cancel = urgent || !!match[5] || clear
  if (retain && cancel) return { text: 'Remove ! to retain orders.' }
  const combineChoices = cancel || retain ? undefined : {
    address: ids.join(' ') + ' combine',
    options: ['Retain orders', 'Clear orders'].filter((label) => label.toUpperCase().startsWith(option)),
  }
  if (option && !retain && !clear)
    return { text: 'Choose Retain orders or Clear orders.', combineChoices }
  const members = [...new Set(ids.flatMap((id) => groups.get(id)!.members))]
  const combined = { name: first.name, members }
  const live = liveMembers(run, members)
  groups.set(into, combined)
  for (const id of sources) groups.delete(id)
  const recognized = 'Combine ' + from + ' into ' + into + (cancel ? ' and clear orders' : ' and retain orders')
  return {
    sender: commander(into, first.name),
    groupMembers: live,
    combineChoices,
    recognized,
    text: recognized + ' · ' + (live.length ? idList(live) : 'No live ships'),
    commit: () => {
      run.groups.set(into, combined)
      for (const id of sources) run.groups.delete(id)
      if (cancel) {
        for (const ship of run.ships)
          if (live.includes(ship.id)) run.issue(ship, [], 'replaceAll')
      }
      const reply = `Captain, I've combined ${from} into ${into}. `
      if (!live.length) return reply + 'We have no ships left.'
      return reply + (cancel
        ? `I've cancelled all orders for ${idList(live)}. Any step underway will finish first.`
        : `${idList(live)} will keep their orders.`)
    },
  }
}

export function groupCommand(
  run: Run,
  groups: Run['groups'],
  input: string,
  shipCommand: (value: string) => Preview,
): Preview {
  if (/^g (l|li|lis|list)$/i.test(input)) {
    const lines = Array.from(groups, ([id, { name, members }]) => {
      const label = name ? `${id} '${name}'` : id
      const ships = liveMembers(run, members)
      return label + (ships.length ? ' includes ' + idList(ships) + '.' : ' has no ships left.')
    })
    return {
      sender: firstOfficer,
      recognized: 'Group list',
      text: firstOfficer + ' · All groups',
      commit: () => lines.join('\n') || 'We have no groups, Captain.',
    }
  }
  const address = /^(g\d+)\s*(.*)$/i.exec(input)
  if (!address) return { text: 'G1 add S1 S2 · G1 add all · G1 d' }
  const id = address[1].toUpperCase()
  const group = groups.get(id)
  const sender = commander(id, group?.name)
  const body = address[2] || 'status'
  const update = (members: string[], name: string, reply: string): Preview => {
    const next = { members, name }
    groups.set(id, next)
    const label = commander(id, name)
    return {
      sender: label,
      text: label + ' · ' + members.join(', '),
      commit: () => {
        run.groups.set(id, next)
        return reply
      },
    }
  }
  const result = interpret()
  result.groupMembers = (groups.get(id) ?? group)?.members
  return result

  function interpret(): Preview {
    if (groupAdd.test(input)) {
      const named = namedAddition(input)
      if (named && (!named.name || [...named.name].length > 20))
        return { text: 'Enter a group name of 1–20 characters.' }
      const list = (named?.addition ?? input)
        .replace(groupAdd, '')
        .trim()
        .toUpperCase()
        .replace(/SHIP(?=\d)/g, 'S')
      const live = run.ships.map((u) => u.id)
      const ids = /^(ALL|A)$/.test(list) ? live : list.split(/[\s,]+/)
      if (!ids.length || ids.some((s) => !/^S\d+$/.test(s))) return { text: id + ' add S1 S2 or all' }
      const missing = ids.find((s) => !live.includes(s))
      if (missing) return { text: missing + ' is unavailable.' }
      const requested = [...new Set(ids)]
      const members = [...new Set([...(group?.members ?? []), ...requested])]
      const added = members.slice(group?.members.length ?? 0)
      const reply = !group
        ? `Captain, I've formed ${id} with ${idList(members)}.`
        : added.length
          ? `I've added ${idList(added)} to ${id}, Captain. We now have ${idList(liveMembers(run, members))}.`
          : `${idList(requested)} already ${requested.length === 1 ? 'belongs' : 'belong'} to ${id}, Captain.`
      return update(members, named?.name ?? group?.name ?? '', named ? reply + ` We'll go by '${named.name}'.` : reply)
    }
    if (!group) return { text: 'Create ' + id + ' with ' + id + ' add S1 or ' + id + ' add all.' }
    if ('disband'.startsWith(body.toLowerCase()) || /^delete$/i.test(body)) {
      groups.delete(id)
      return {
        sender,
        text: 'Disband ' + sender,
        commit: () => {
          run.groups.delete(id)
          return `I've disbanded ${id}, Captain. The ships will keep their existing orders.`
        },
      }
    }
    if (namePrefix.test(input)) {
      const name = input.replace(namePrefix, '').trim()
      if (!name || [...name].length > 20) return { text: 'Enter a group name of 1–20 characters.' }
      return update(group.members, name, `Captain, ${id} is now called '${name}'.`)
    }
    const members = liveMembers(run, group.members)
    if (!members.length) {
      const text = 'Captain, I have no ships left in ' + id + '.'
      return /^(s|status)$/i.test(body) ? { sender, text, commit: () => text } : { text: sender + ' has no live ships.' }
    }
    const pilots = run.ships.filter((u) => members.includes(u.id))
    const verb = groupVerb(body, pilots)
    if (/^(?:recalc|recalc?ulate)(?:\s*route)?$/i.test(verb)) {
      return {
        sender,
        recognized: id + ' recalculate route',
        text: sender + ' · Recalculate active routes',
        commit: () => {
          const pilots = run.recalculateRoutes(members)
          return pilots.length
            ? `Captain, I've ordered ${idList(pilots)} to recalculate their routes. They'll keep their destinations and queued orders.`
            : `Captain, no ships in ${id} have an active route I can recalculate.`
        },
      }
    }
    if (/^(h|help)$/i.test(verb)) {
      const guide = selectionHelp(run, id, pilots)
      return { sender, guide, text: sender + ' · Group commands', commit: () => guideText(guide) }
    }
    const orders = members.map((ship) => shipCommand(ship + ' ' + verb))
    const { overlay, match, follow } = orders[0]
    // Keep individual routes for drawing without submitting members as separate commands.
    const map = { overlay, match, follow, memberPreviews: orders }
    for (const [i, order] of orders.entries()) {
      if (!order.commit || order.u?.id !== members[i]) return { ...map, text: members[i] + ' · ' + order.text }
    }
    const first = orders[0].issuedOrders?.[0]
    const goal = first?.entityId ? undefined : first?.goal
    const urgent = body.endsWith('!') && !!first
    const shared = goal && orders.length > 1
    linkGroupOrders(orders, sender)
    return {
      sender,
      ...map,
      cursor: goal,
      statusIds: orders[0].statusIds && members,
      text: sender + ' · ' + (body === '!' ? 'Cancel all orders' : body) + ' · ' + members.join(', ') +
        (urgent ? ' · Clears all group and individual orders for these ships.' : ''),
      commit: () => {
        const replies = commitMembers(run, orders).map((reply) => reply.replace(/^S\d+ · /, ''))
        const cleared = urgent ? "I've cleared all group and individual orders for " + idList(members) + '. ' : ''
        if (shared)
          return cleared + `Captain, the first ship to reach ${hex(goal)} will take that hex. The others will take free neighboring hexes.`
        if (!orders[0].sender && replies.every((reply) => reply === replies[0]))
          return (
            cleared + `I've passed your order to ${idList(members)}. ` + replies[0].replace(/^Yes, Captain\. /, '')
          )
        return cleared + replies.map((reply, i) => members[i] + ' Bridge\n' + reply).join('\n')
      },
    }
  }
}

export function linkGroupOrders(orders: Preview[], sender?: string) {
  // Each leg has its own identity, even when the same group repeats an order.
  const members = orders.map((preview) => preview.u!.id)
  const formations = orders.length > 1
    ? orders[0].issuedOrders?.map((order) =>
        order.follow || order.entityId ? undefined : { claimed: false, members: order.goal ? members : undefined },
      )
    : undefined
  for (const preview of orders) {
    for (const [index, order] of (preview.issuedOrders ?? []).entries()) {
      if (sender) order.groupSender = sender
      order.formation = formations?.[index]
    }
  }
}

export function commitMembers(run: Run, orders: Preview[]) {
  const first = orders[0].issuedOrders?.[0]
  const commit = () => orders.map((order) => order.commit!())
  return first?.formation && first.patrol ? run.issuePatrolGroup(commit) : commit()
}
