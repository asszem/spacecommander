import { replyLabel } from './replies'
import { actionOrder, availableActions } from './spacing'
import type { Pilot, Run } from '../simulation/sandbox'

export type Guide = { heading: string; rows: string[] }[]

// Brackets delimit the literal shortcut within a readable example.
const examples: Record<string, string[]> = {
  status: ['[s]tatus · Check position, energy and orders. The ID alone also requests status.'],
  help: ['[h]elp · Show commands for this selection.'],
  move: [
    '[m]ove [NE] 3 · Travel northeast. Distance defaults to one hex.',
    '[m]ove H12 · Target a hex, ship or asteroid by ID.',
  ],
  patrol: ['[p]atrol H12 H34 · Repeat a route. With one waypoint, return to the start.'],
  follow: ['[f]ollow S2 · Stay beside a ship or asteroid.'],
  queue: [
    '[q]ueue · Inspect orders by position.',
    '[q]ueue [n]ext · Start the next order or resume a held queue.',
    '[q]ueue 3 [e]xecute · Start Q3 now. The number alone also starts it.',
    '[q]ueue 3 [d]elete · Remove Q3. Deleting Q1 starts the next order if available, even when the queue is held.',
  ],
  stop: ['[sto]p · Stop and hold the remaining queue.'],
  resume: ['[r]esume · Continue a held queue.'],
  add: [
    '[a]dd S1 S2 · Create or extend the group.',
    '[a]dd [a]ll · Include every live ship.',
    '[a]dd S1 [n]ame Red Wing · Optionally name the group as you add ships.',
  ],
  name: ['[n]ame Red Wing · Set a name of 1–20 characters.'],
  remove: ['[r]emove S1 S2 · Release ships to their individual queues.'],
  combine: ['[c]ombine <other groups> · Keep this group and its name. Choose [r]etain orders (default) or [c]lear orders.'],
  disband: ['[d]isband · Discard group orders and resume individual queues.'],
  'recalculate route': ['[rc] · Recalculate routes without clearing orders. Use r to resume when all members are held.'],
}

const roots = [
  ['Ship', '[S]hip <number> (action) · Select a ship with S1.'],
  ['Group', '[G]roup <number> (action) · Select a group with G1 or list groups with GL.'],
  ['XO', '[XO] (action) · Ask the First Officer for fleet status or help.'],
  ['H', '[H] (command) · Toggle hex numbers or show them during a command.'],
  ['Alert', '[A]lert <number> (reply) · Inspect an active alert or answer it.'],
  ['Execute', '[E]xecute · Resume the simulation.'],
] as const

export function rootCommands(paused: boolean, alerts: boolean, hexPrefix = false) {
  return roots.filter(([label]) => {
    if (label === 'Execute') return paused
    if (label === 'Alert') return alerts
    if (label === 'H') return !hexPrefix
    return true
  })
}

const sections = ['Ship', 'Group', 'XO', 'Alert', 'Typing']
const topics = [...sections, 'Status', 'Help', 'Move', 'Patrol', 'Follow', 'Queue', 'Stop', 'Resume', 'Add', 'Name', 'Disband', 'Execute']

export function helpTopics(paused: boolean) {
  return topics.filter((topic) => paused || topic !== 'Execute')
}

export function topicKey(label: string, paused: boolean) {
  const others = helpTopics(paused).filter((topic) => topic !== label)
  for (let i = 1; i <= label.length; i++) {
    if (!others.some((topic) => topic.startsWith(label.slice(0, i)))) return label.slice(0, i)
  }
  return ''
}

function orders(id: string, actions: string[], target = 'S2') {
  const rows = actions.flatMap((action) => {
    if (action === 'name' && id.startsWith('S'))
      return [id + ' [name] Red Falcon · Set a name of 1–20 characters.']
    return examples[action].map((row) =>
      id + ' ' + (action === 'follow' ? row.replace('S2', target) : row),
    )
  })
  rows.push(id + (id.startsWith('G') ? '[!] · Clear group orders and resume individual queues.' : '[!] · Cancel all active and queued orders.'))
  return rows
}

export function commandGuide(paused: boolean, topic = ''): Guide {
  const guide: Guide = []
  function add(section: string, heading: string, rows: string[]) {
    if (topic && topic !== section) {
      if (sections.includes(topic) || (topic === 'Execute' && section !== 'XO')) return
      rows = rows.filter((row) => [...row.split(' · ')[0].matchAll(/\[([a-z]+)\]([a-z]*)/gi)].some(
        ([, key, rest]) => (key + rest).toLowerCase() === topic.toLowerCase(),
      ))
    }
    if (rows.length) guide.push({ heading, rows })
  }
  if (!topic) add('', 'Start here', rootCommands(paused, true).map(([, example]) => example))
  add('Ship', 'Ship orders', [
    ...orders('S1', actionOrder(false)),
    'Sfalcon · Use four or more letters of a unique ship name. Tab suggests IDs after three.',
    'S1S2 [m]ove NE 3 · Order both ships once.',
    'S1mH50 · Choose [a]fter group orders (default), [n]ow, then rejoin or [l]eave group.',
    'S1[l] · Leave the group and resume individual orders.',
    'S1 A1 · Inspect an alert for this ship.',
  ])
  add('Group', 'Groups', [
    '[G] [l]ist · List groups and their members.',
    ...orders('G1', actionOrder(true), 'S3'),
    'G1G2G3c or G1cG2G3 · Combine G2 and G3 into G1. Append ! to cancel all orders.',
    'Gwing · Use four or more letters of a unique name. Tab suggests IDs after three.',
    'G1![m]ove NE 3 · Clear every member’s queue before moving.',
  ])
  add('XO', 'Bridge', [
    'XO [h]elp · Show this guide.',
    'XO [h]elp [g]roup · Filter help by topic. Tab lists topics.',
    'XO [s]tatus · Report on all ships.',
    ...(paused && topic ? ['[E]xecute · Resume the simulation.'] : []),
  ])
  add('Alert', 'Alert replies', [
    'A1 [w]ait / [f]ind way / [c]ancel · Wait for clearance, detour or cancel a blocked order.',
    'A1 [w]ait 5[s] · Optionally report every 5 seconds. Use m for minutes.',
    'A1 [r]echarge / [s]tay at position / [c]ancel · Respond to low energy.',
    'A1 [f]ollow / [m]ove / [s]top · Respond to a moved target. Only available replies appear.',
  ])
  add('Typing', 'Typing orders', [
    'S1 [m]ove [S] 3 · Move south. S1s requests status and S1ms3 targets Ship3.',
    '[!] · Replace orders and clear the queue. Separate commands with commas.',
    '[H] S1 · Show hex numbers until Enter or Escape.',
    'Tab / Shift+Tab · Cycle choices. Space accepts one. Enter submits the command.',
  ])
  return guide
}

export function guideText(sections: Guide) {
  return sections.map(({ heading, rows }) =>
    [heading, ...rows].join('\n').replaceAll('[', '').replaceAll(']', ''),
  ).join('\n\n')
}

export function selectionHelp(run: Run, id: string, ships: Pilot[]): Guide {
  const group = id.startsWith('G')
  const target = run.ships.find((u) => !ships.includes(u))?.id ?? run.layout.objectIds?.[0]
  const actions = availableActions(ships, group).filter((action) => action !== 'follow' || target)
  const rows = orders(id, actions, target)
  if (group) return [{ heading: 'Groups', rows }]
  const ship = ships[0]
  if ([...run.groups.values()].some((record) => record.members.includes(id))) {
    rows.push(id + 'mH50 · Choose [a]fter group orders (default), [n]ow, then rejoin or [l]eave group.',
      id + '[l] · Leave the group and resume individual orders.')
  }
  if (ship.report) {
    const replies = ship.report.choices.map(replyLabel).map((label) => '[' + label[0] + ']' + label.slice(1))
    rows.push(ship.report.ref + ' ' + replies.join(', ') + ' · Choose a reply to the active alert.')
  }
  return [{ heading: 'Ship orders', rows }]
}
