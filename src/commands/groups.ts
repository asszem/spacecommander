import { queuedReply } from './queue'
import { isPrefix } from './prefix'
import { committed, lockedMessage, cancelWeapons } from '../simulation/weaponOrders'
import { combineOperations, enqueueGroup } from '../simulation/groupOperations'
import { groupQueue, groupSummary } from './groupQueue'
import { guideText, selectionHelp } from './help'
import { firstOfficer } from './status'
import { groupVerb, namedAddition, namePrefix } from './spacing'
import { describe, hex, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export const groupAdd = /^\s*g\d+\s*(?:add|a)(?=\s|s\d|$)/i

function liveMembers(run: Run, members: string[]) {
  return members.filter((id) => run.fleet.some((ship) => ship.id === id))
}

function idList(ids: string[]) {
  return ids.length < 2 ? ids.join('') : ids.slice(0, -1).join(', ') + ' and ' + ids.at(-1)
}

export function commander(id: string, name?: string) {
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
  const retain = isPrefix(option, 'Retain orders')
  const clear = isPrefix(option, 'Clear orders')
  const cancel = urgent || !!match[5] || clear
  if (retain && cancel) return { text: 'Remove ! to retain orders.' }
  const commandOptions = cancel || retain ? undefined : {
    address: ids.join(' ') + ' combine',
    options: ['Retain orders', 'Clear orders'].filter((label) => label.toUpperCase().startsWith(option)),
  }
  if (option && !retain && !clear)
    return { text: 'Choose Retain orders or Clear orders.', commandOptions }
  const members = [...new Set(ids.flatMap((id) => groups.get(id)!.members))]
  const combined = { ...first, members }
  const live = liveMembers(run, members)
  groups.set(into, combined)
  for (const id of sources) groups.delete(id)
  const recognized = 'Combine ' + from + ' into ' + into + (cancel ? ' and clear orders' : ' and retain orders')
  return {
    sender: commander(into, first.name),
    groupMembers: live,
    commandOptions,
    recognized,
    text: recognized + ' · ' + (live.length ? idList(live) : 'No live ships'),
    commit: () => {
      const ships = run.fleet.filter(u => live.includes(u.id))
      if (cancel && committed(ships)) return lockedMessage
      run.groups.set(into, combined)
      for (const id of sources) run.groups.delete(id)
      if(cancel)cancelWeapons(run,ships)
      else for(const u of ships)for(const shot of u.weapons)if(shot.group&&sources.includes(shot.group))shot.group=into
      combineOperations(run, into, sources, cancel)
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
  if (!address) {
    if (!groups.size) return { text: 'You have no groups yet. Enter a group number, then choose Management to add ships.' }
    return { text: 'Enter a group number or at least three characters of a group name. Type G List to see your groups.' }
  }
  const id = address[1].toUpperCase()
  const group = groups.get(id)
  const sender = commander(id, group?.name)
  const body = address[2] || 'status'
  const update = (members: string[], name: string, reply: string): Preview => {
    const next = { ...group, members, name }
    groups.set(id, next)
    const label = commander(id, name)
    return {
      sender: label,
      text: label + ' · ' + members.join(', '),
      commit: () => {
        run.groups.set(id, next)
        run.schedule()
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
      const live = run.fleet.map((u) => u.id)
      const ids = /^(ALL|A)$/.test(list) ? live : list.split(/[\s,]+/)
      if (!ids.length || ids.some((s) => !/^S\d+$/.test(s))) return { text: id + ' Management Add S1 S2 or All' }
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
    if (!group) return { text: 'Create ' + id + ' with ' + id + 'MAS1 or ' + id + 'MAA.' }
    const remove = /^(?:remove|r)\s*(s\d+(?:[ ,]+s\d+)*)$/i.exec(body)
    if (remove) {
      const ids = [...new Set(remove[1].toUpperCase().split(/[ ,]+/))]
      const missing = ids.find((ship) => !group.members.includes(ship))
      if (missing) return { text: missing + ' does not belong to ' + id + '.' }
      return update(group.members.filter((ship) => !ids.includes(ship)), group.name,
        `I've removed ${idList(ids)} from ${id}. They will resume their individual orders.`)
    }
    if ('disband'.startsWith(body.toLowerCase()) || /^delete$/i.test(body)) {
      groups.delete(id)
      return {
        sender,
        text: 'Disband ' + sender,
        commit: () => {
          run.groups.delete(id)
          run.schedule()
          return `I've disbanded ${id}, Captain. The ships will resume their individual orders.`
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
    const pilots = run.fleet.filter((u) => members.includes(u.id))
    const verb = groupVerb(body, pilots)
    const control = groupQueue(run, id, verb)
    if (control) return { sender, ...control }
    if (/^(?:recalc|recalc?ulate)(?:\s*route)?$/i.test(verb.replace(/!$/, ''))) {
      return {
        sender,
        recognized: id + ' recalculate route',
        text: sender + ' · Recalculate active routes',
        commit: () => {
          if (verb.endsWith('!')) run.operations.get(id)?.queue.splice(1)
          const pilots = run.recalculateRoutes(run.fleet.filter((u) => u.duty === id).map((u) => u.id))
          return pilots.length
            ? `Captain, I've ordered ${idList(pilots)} to recalculate their routes. They'll keep their destinations${verb.endsWith('!') ? ' and clear pending orders' : ' and queued orders'}.`
            : `Captain, no ships in ${id} have an active route I can recalculate.`
        },
      }
    }
    if (/^(h|help)$/i.test(verb)) {
      const guide = selectionHelp(run, id, pilots)
      return { sender, guide, text: sender + ' · Group commands', commit: () => guideText(guide) }
    }
    if (/^(s|status)$/i.test(verb)) return {
      sender,
      statusIds: members,
      text: sender + ' · Group status',
      commit: () => groupSummary(run, id, pilots),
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
    return {
      sender,
      ...map,
      cursor: goal,
      text: sender + ' · ' + body.replace(/^move/i,'Travel') + ' · ' + members.join(', ') +
        (urgent ? ' · Clears all group and individual orders for these ships.' : ''),
      commit: mode => {
        if (first) {
          enqueueGroup(run, id, orders[0].issuedOrders!, urgent, mode === 'queue')
          const action = first.d === 8 ? describe(first) : 'travel ' + describe(first)
          const cleared = urgent ? "I've cleared all group and individual orders for " + idList(members) + '. ' : ''
          const waiting = run.operations.get(id)?.held
            ? ' We will hold the queue until you send ' + id + 'NQ1E.'
            : pilots.some(u => u.duty && u.duty !== 'now' && u.duty !== id)
            ? ' We will wait for shared ships to finish their other group orders.' : ''
          const destination = shared ? ` The first ship to reach ${hex(goal)} will take that hex. The others will take free neighboring hexes.` : ''
          const queue = run.operations.get(id)?.queue
          if (!urgent && queue?.includes(first) && (mode === 'queue' || queue.indexOf(first) > 0 || orders[0].issuedOrders!.length > 1))
            return queuedReply(queue, orders[0].issuedOrders!, destination + waiting)
          return cleared + `I've ordered ${id} to ${action[0].toLowerCase() + action.slice(1)}.` + destination + waiting
        }
        const replies = commitMembers(run, orders).map((reply) => reply.replace(/^S\d+ · /, ''))
        if (!orders[0].sender && replies.every((reply) => reply === replies[0]))
          return (
            `I've passed your order to ${idList(members)}. ` + replies[0].replace(/^Yes, Captain\. /, '')
          )
        return replies.map((reply, i) => members[i] + ' Bridge\n' + reply).join('\n')
      },
    }
  }
}

export function commitMembers(run: Run, orders: Preview[], mode?: 'queue') {
  return run.batch(() => orders.map((order) => order.commit!(mode)))
}
