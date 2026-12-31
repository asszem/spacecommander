// Use the resolved labels stored in chat history so replay never needs the current fleet.
function list(items: string[]) {
  return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)
}

function queueOrder(system: string, args: string) {
  const [position, action, other] = args.split(' ')
  const queue = system.toLowerCase() + ' queue'
  const id = system[0] + 'Q'
  if (!position) return 'show me the ' + queue
  if (position === 'Next') return 'execute the next order in the ' + queue
  const order = id + position
  switch (action) {
    case 'Swap': return 'swap ' + order + ' with ' + id + other
    case 'Top': return 'replace the first order with ' + order
    case 'Bottom': return 'move ' + order + ' to the bottom of the queue'
    case 'Execute': return 'execute ' + order
    case 'Delete': return 'delete ' + order
    default: return 'execute ' + order
  }
}

function fireOrder(action: string, follow: boolean) {
  const target = /(?:Target (\w+)|Hex (\d+))/.exec(action)
  const aim = target?.[1] ?? (target ? 'hex ' + target[2] : 'the target')
  const power = /Power (\d+%?)/.exec(action)?.[1]
  const focus = /Focus (.+)$/.exec(action)?.[1]
  const shot = follow ? 'follow ' + aim + ' and fire one shot' : 'fire on ' + aim
  const energy = !power ? ' at full power' : power.endsWith('%') ? ' with ' + power + ' of stored charge' : ' with ' + power + ' energy'
  return shot + energy + (focus ? '. Focus on the ' + focus.toLowerCase() : '')
}

function navigation(action: string) {
  if (action.startsWith('Travel Direction ')) {
    const legs = [...action.slice(17).matchAll(/([A-Za-z]+)(?: (\d+))?/g)]
    return 'travel ' + legs.map(([, heading, distance = '1']) =>
      distance + (distance === '1' ? ' hex ' : ' hexes ') + heading.toLowerCase()).join(', then ')
  }
  if (action.startsWith('Travel Hex ')) return 'travel to hex ' + action.slice(11)
  if (action.startsWith('Travel Target ')) return 'travel to the current position of ' + action.slice(14)
  if (action.startsWith('Follow ')) return 'follow ' + action.slice(7)
  if (action.startsWith('Patrol ')) {
    const points = action.slice(7).split(' ')
    return points.length === 1 ? 'patrol out to ' + points[0] + ' and back' : 'patrol through ' + points.join(', then ')
  }
  if (action === 'Stop') return 'stop and hold position'
  if (action === 'Resume') return 'resume your course'
  if (action === 'Recalculate route') return 'recalculate your route'
}

function management(action: string) {
  const [verb, ...args] = action.split(' ')
  const target = args.at(-1)
  if (action === 'Leave group') return 'leave all groups'
  if (action.startsWith('Add to group')) return 'join ' + target
  if (action.startsWith('Transfer to group')) return 'transfer to ' + target
  if (action.startsWith('Create group')) return 'form a new group called ' + target
  if (verb === 'Disband') return 'disband the group'
  if (verb === 'Combine') {
    const groups = args.filter(id => /^G\d+$/.test(id))
    return 'combine' + (groups.length ? ' with ' + list(groups) : ' forces') +
      (args.includes('Clear') ? ' and clear your orders' : ' and retain your orders')
  }
  if (verb === 'Add' || verb === 'Remove') {
    const ships = args[0] === 'All' ? 'all ships' : list(args)
    return verb === 'Add' ? 'add ' + ships + ' to your group' : 'remove ' + ships + ' from your group'
  }
}

function instruction(system: string, action: string) {
  if (action === 'Queue' || action.startsWith('Queue ')) return queueOrder(system, action.slice(6))
  if (system === 'Management') return management(action)
  if (system === 'Navigation') return navigation(action)
  if (system === 'Follow and Fire' || action.startsWith('Fire')) return fireOrder(action, system === 'Follow and Fire')
  if (action.startsWith('Charge')) {
    const level = action.slice(10)
    return 'charge the laser to ' + (!level || level === 'Maximum' ? 'maximum' : level + (level.endsWith('%') ? '' : ' energy'))
  }
  if (action.startsWith('Discharge')) {
    const amount = action.slice(10)
    if (!amount || amount === 'All') return 'discharge the laser completely'
    return 'discharge ' + amount + (amount.endsWith('%') ? ' of the stored charge' : ' energy from the laser')
  }
  if (system === 'Help') return 'show me your command guide'
  if (system === 'Comm') return 'open a direct channel'
  if (!system || system === 'Status') return 'report your status'
  if (system === 'cancel') return 'cancel all orders'
}

function alertReply(action: string) {
  if (/^Wait/i.test(action)) return 'wait for clearance' + (action.length > 4 ? ' and report every ' + action.slice(5) : '')
  if (/^Find Way$/i.test(action)) return 'find a way around the obstacle'
  if (/^Cancel Order$/i.test(action)) return 'cancel the current order'
  if (action === 'Stop') return 'stop and hold position'
  if (action.startsWith('Follow')) return 'follow ' + (action.slice(7) || 'the target')
  if (action.startsWith('Move')) return 'move to the new position of ' + (action.slice(5) || 'the target')
  return 'give me a report'
}

export function spokenOrder(label: string): { text: string; name?: string } {
  if (label === 'Execute') return { text: 'All stations, execute your orders.' }
  if (label === 'Close') return { text: 'Close this channel and put me back on crew comms.' }
  if (label === 'XO Status') return { text: 'XO, give me a fleet status report.' }
  if (label.startsWith('XO Help')) return { text: 'XO, show me ' + (label.slice(8) ? 'how to use ' + label.slice(8) : 'the command guide') + '.' }
  if (label === 'Group list') return { text: 'XO, list our groups and their members.' }
  const alert = /^Alert (\d+)\s*(.*)/.exec(label)
  if (alert) return { text: 'For A' + alert[1] + ', ' + alertReply(alert[2]) + '.' }
  const cancel = /^([SG]\d+)!$/.exec(label)
  if (cancel) return { text: cancel[1] + ', cancel all orders.' }
  const match = /^(Queued )?(!?)([SG]\d+(?: '.*')?(?:,? [SG]\d+)*)(?: (Follow and Fire|\w+)(?: (.*))?)?$/.exec(label)
  if (!match) return { text: 'Carry out this order — ' + label + '.' }
  const [, queued, urgent, address, system = '', raw = ''] = match
  const who = address.replace(/,? (?=[SG]\d+$)/, ' and ')
  const name = system === 'Management' ? /^(?:(Add .+?) )?Name (.+)$/.exec(raw) : null
  if (name) return {
    text: who + ', ' + (name[1] ? management(name[1]) + ' and name the group ' : 'change your name to '),
    name: name[2],
  }
  const policy = system === 'Navigation' ? / (After group orders|Now, then rejoin|Leave group)$/.exec(raw) : null
  const action = policy ? raw.slice(0, policy.index) : raw
  let order = instruction(system, action)
  if (!order) return { text: who + ', carry out the order to ' + (action || system) + '.' }
  if (policy?.[1] === 'After group orders') order += ' after your group orders'
  if (policy?.[1] === 'Now, then rejoin') order += ' now, then rejoin your group'
  if (policy?.[1] === 'Leave group') order = 'leave your group and ' + order
  if (queued) order = 'queue the following order. ' + order[0].toUpperCase() + order.slice(1)
  return { text: (urgent ? 'Priority order! ' : '') + who + ', ' + order + '.' }
}
