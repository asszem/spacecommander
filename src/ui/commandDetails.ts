import { firstOfficer, statusRequest } from '../commands/status'
import type { Preview } from '../commands/sandbox'

const explanations: Record<string, string> = {
  Ship: 'Enter a ship number to check its status or give it orders.',
  Group: 'Choose a group to command its ships together.',
  XO: 'Ask the first officer for fleet status or command help.',
  H: 'Show or hide hex numbers on the map.',
  Alert: 'Choose an alert to read it and send a reply.',
  Player: 'Switch crews or rename your player.',
  Contact: 'Look up another player’s ships by contact ID.',
  Status: 'See energy, current orders and alerts in chat.',
  Help: 'See command examples in chat.',
  Comm: 'Open a direct channel so you can omit the ID from orders.',
  Close: 'Return to the crew channel.',
  Navigation: 'Plan a route, follow a target or manage movement orders.',
  Weapons: 'Charge the laser, fire a shot or return stored energy.',
  Management: 'Change names or group membership.',
  Travel: 'Move in a direction or travel to a destination.',
  Direction: 'Choose a heading and how many hexes to travel.',
  Follow: 'Stay beside the target as it moves.',
  Patrol: 'Repeat a route between waypoints.',
  Stop: 'Stop moving and hold the remaining orders.',
  Resume: 'Continue the held navigation orders.',
  'Recalculate route': 'Find a new route without clearing the orders.',
  Queue: 'Review pending orders or choose one to change.',
  Next: 'Resume a held queue or advance to the next order.',
  Delete: 'Remove the selected order from the queue.',
  Fire: 'Aim at a visible target or a fixed hex and fire once.',
  'Follow and Fire': 'Follow the target, fire once and keep following.',
  Power: 'Set the total energy for this shot, including stored charge.',
  Charge: 'Move free energy into the laser without firing.',
  Discharge: 'Return stored energy, cancel the active weapon order and hold the rest.',
  Maximum: 'Use the most energy possible while keeping the reserve.',
  Name: 'Enter a name of up to 20 characters.',
  Add: 'Add ships to this group or create it with those ships.',
  Remove: 'Release selected ships to resume their own orders.',
  Combine: 'Merge the selected groups into the first group.',
  Disband: 'Remove the group and resume individual ship orders.',
  'Transfer to group': 'Join an existing group or create one by entering a new ID.',
  'Add to group': 'Join an existing group.',
  'Create group': 'Form a new group and leave previous groups.',
  'Leave group': 'Leave the group and resume individual orders.',
  'Retain orders': 'Keep the groups’ orders when combining them.',
  'Clear orders': 'Discard the groups’ orders when combining them.',
}

export function explainChoice(label: string, preview: Preview) {
  const path = preview.path ?? ''
  const firing = path.includes('Fire')
  if (label === 'Navigation' && preview.navigationMembership)
    return explanations.Navigation + ' ' + preview.navigationMembership
  if (label === 'Target') return firing
    ? 'Choose a ship, contact or object in line of sight.'
    : 'Travel to the target’s current hex.'
  if (label === 'Hex') return firing
    ? 'Aim at a fixed hex by clicking it or entering its number.'
    : 'Click a hex or type its number to travel there.'
  if (label === 'All') return path.endsWith('Discharge')
    ? explanations.Discharge
    : 'Include every live ship in your fleet.'
  if (label.toLowerCase() === 'execute') return path.endsWith('Queue')
    ? 'Start the selected order now.'
    : 'Resume the simulation.'
  if (label === '50%' || label === '30') return preview.text
  return explanations[label]
}

export function explainMenu(preview: Preview, accepted: string, labels: string[]) {
  if (preview.queueIndex !== undefined) return preview.text
  if (preview.report || preview.playerChoices || preview.contactChoices) return preview.text
  if (preview.statusIds) return statusRequest(/^!?G/.test(preview.path ?? ''), preview.statusIds.length)
  if (preview.guide) return 'Press Enter to see command examples in chat.'
  if (!accepted && labels.includes('Ship')) return 'Choose a ship or group to give orders. Ask XO for fleet status or help.'
  if (accepted === 'Ship') return 'Choose a ship by ID or type its name.'
  if (accepted === 'Group' || accepted === 'G') return 'Choose a group, list groups or enter a new group number.'
  if (accepted === 'XO') return explanations.XO
  if (accepted === 'XO help') return 'Choose a topic or press Enter for the full guide.'
  if (accepted === 'A') return explanations.Alert
  if (preview.comm) return preview.comm === 'close' ? explanations.Close : explanations.Comm
  if (labels.includes('Close')) return preview.text + '. Give an order here or use Close to return to the crew.'
  const path = preview.path ?? ''
  if (preview.note && path.includes(' Management ')) return preview.note
  if (labels.length === 1 && labels[0] === 'Management') return 'Open Management to add ships to this group.'
  if (path.endsWith(' Travel Direction')) return preview.commit ? preview.text : explanations.Direction
  if (path.endsWith(' Travel Target')) return 'Choose a ship, contact or object to travel to its current hex.'
  if (path.endsWith(' Patrol')) return 'Select waypoints for a repeating route. Space pins a waypoint and Enter submits the patrol.'
  if (!preview.commit && path.endsWith(' Add')) return explanations.Add
  if (!preview.commit && path.endsWith(' Remove')) return explanations.Remove
  if (path.endsWith(' Navigation')) return explainChoice('Navigation', preview)
  if (path.endsWith(' Management')) return labels.length === 1 && labels[0] === 'Add'
    ? explanations.Add : explanations.Management
  if (path.endsWith(' Weapons')) return explanations.Weapons
  if (path.endsWith(' Travel') && labels.includes('Hex'))
    return 'Choose a direction or destination. Enter H42 or 42 to travel to hex 42.'
  if (path.endsWith(' Follow') || path.endsWith(' Follow and Fire'))
    return preview.aim ? preview.text : 'Choose a ship, contact or object to follow.'
  if (path.endsWith(' Queue') && preview.queueIndex === undefined && / Queue$/i.test(accepted))
    return 'Press Enter to see the queue in chat or select an order to change it.'
  if (path.endsWith(' Discharge') && preview.commit)
    return 'Enter returns all stored energy. Choose a percentage or amount to return less. This cancels the active weapon order and holds the rest.'
  if (preview.waypoints) return preview.note
  if (preview.commit || preview.sender || preview.text.includes('unavailable') || path.includes('Weapons'))
    return preview.text
  return preview.note
}

// Keep long reports in chat. For orders, use the actual response from the commit.
export function commandResult(order: Preview, reply: string) {
  if (order.guide) return 'The command guide is in chat.'
  if (order.statusIds) {
    const subject = order.path?.match(/^G\d+/)?.[0] ?? order.statusIds.join(', ')
    return 'Chat now shows the status of ' + subject + '.'
  }
  if (order.recognized === 'Group list') return 'The group list is in chat.'
  if (order.sender === firstOfficer && order.text.endsWith('Fleet status'))
    return 'The fleet status report is in chat.'
  if (order.path?.endsWith(' Queue') && order.text === reply) return 'The order queue is in chat.'
  const text = reply
    .replace(/^([SG]\d+) · Yes, Captain\. We will /, '$1 will ')
    .replace(/^Captain, /, '')
    .replace(/^([SG]\d+) · /, '$1 — ')
  if (text.length <= 180 && !text.includes('\n')) return text
  const first = text.split('\n')[0]
  return (first.length > 150 ? first.slice(0, 147) + '…' : first) + ' See chat for details.'
}
