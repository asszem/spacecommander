import { replyLabel } from './replies'
import type { Pilot, Run } from '../simulation/sandbox'

// Brackets mark exactly the prefix accepted as a shortcut in this context.
const guide = [
  [
    'Ship', 'Ship orders',
    [
      'S1,S2 [m]ove NE 3 · Order both ships once.',
      'S1 [m]ove NE 3 · Travel northeast three hexes.',
      'S1 [m]ove H12 · Target a hex, ship or asteroid.',
      'S1 [p]atrol H12 H34 · Repeat a route.',
      'S1 [f]ollow S2 · Stay beside a ship or asteroid.',
      'S1 [s]tatus · Position, energy and orders.',
      'S1 [h]elp · Available commands and replies.',
      'S1qn · Replace the current order with the next one.',
      'S1q3 / S1q3e · Start Q3 now and keep the other waiting orders.',
      'S1q3d · Delete Q3. Ship status lists the current numbers.',
      'S1 [sto]p · Hold the queue.',
      'S1 [r]esume · Continue a held queue.',
    ],
  ],
  [
    'Group', 'Groups',
    [
      'S1S2G1[a] · Add the selected ships to G1.',
      'G1 [a]dd S1 S2 · Create or extend a group.',
      'G1 [a]dd S2 S3 [n]ame Red Wing · Name the group as you create it.',
      'G1 [a]dd [a]ll · Include every live ship.',
      'G1 [n]ame Red Wing · Up to 20 characters.',
      'Gwing [s]tatus · Use four or more letters of a group name. Tab completes the ID after three.',
      'G1 · Show status for every member. Use G1 in place of S1 for orders.',
      'G1 [m]ove NE 3 · Order every member together.',
      'G1!mNE3 · Clear every member’s group and individual orders, then move northeast three hexes.',
      'G1 [m]ove H12 · The first ship takes H12. The others stop on free neighboring hexes.',
      'G1 [rc] · Recalculate active routes around obstacles and other ships.',
      'G1 [d]isband · Remove the group.',
      'G [l]ist · Ask the XO for all groups and their ships.',
    ],
  ],
  [
    'XO', 'Bridge',
    [
      'XO [h]elp · Show this guide.',
      'XO [h]elp group · Show only group commands.',
      'XO [s]tatus · Report on all ships.',
      '[E]xecute · Resume. Space pauses or resumes.',
    ],
  ],
  [
    'Alert', 'Alert replies',
    [
      'A1 [w]ait / [f]ind way / [c]ancel · Wait, detour or cancel the order. A1n also finds a way.',
      'S1A1 · Open A1 if it belongs to S1. Tab cycles through replies.',
      'A1w · Wait for clearance and resume automatically.',
      'A1w5sec · Report every 5 seconds while blocked. Use s, sec, m or min.',
      'A1 [r]echarge / [s]tay at position / [c]ancel · Low energy.',
      'A1 [f]ollow / [m]ove / [s]top · Target moved.',
    ],
  ],
  [
    'Typing', 'Typing orders',
    [
      'G1AS1S2 · Spaces and hyphens are optional between tokens.',
      'S1 M S · Move south. S1 S requests status.',
      '! · Replace the active order and clear the queue. Comma submits orders together.',
      'H S1 status · Show hex numbers until Enter or Escape.',
      'H Enter / Alt+H / Alt+X · Toggle permanent hex numbers.',
      'Tab · Complete a command. ↑ ↓ · Browse history outside plotting.',
    ],
  ],
] as const

const topics = [
  ...guide.map(([topic]) => topic),
  'Move', 'Patrol', 'Follow', 'Status', 'Help', 'Stop', 'Resume', 'Add', 'Name', 'Disband', 'Execute',
]

export function helpTopics(paused: boolean) {
  return topics.filter((topic) => paused || topic !== 'Execute')
}

export type Guide = { heading: string; rows: string[] }[]

export function commandGuide(paused: boolean, topic = ''): Guide {
  const sections: Guide = []
  for (const [section, heading, examples] of guide) {
    const rows = examples.filter((row) => {
      if (!paused && row.startsWith('[E]xecute')) return false
      if (!topic || topic === section) return true
      // Only match shortcut-marked commands in the example, never the description.
      const example = row.split(' · ')[0]
      return [...example.matchAll(/\[([a-z]+)\]([a-z]*)/gi)].some(
        ([, key, rest]) => (key + rest).toLowerCase() === topic.toLowerCase(),
      )
    })
    if (rows.length) sections.push({ heading, rows })
  }
  return sections
}

export function guideText(sections: Guide) {
  return sections.map(({ heading, rows }) =>
    [heading, ...rows].join('\n').replaceAll('[', '').replaceAll(']', ''),
  ).join('\n\n')
}

export function help(run: Run, ship: Pilot) {
  const id = ship.id
  const target = run.ships.find((u) => u.id !== id)?.id ?? run.layout.objectIds?.[0]
  const lines = [
    'Captain, here are the orders we can take.',
    id + ' move NE 3 · Burn three hexes northeast.',
    id + ' m H12 · Navigate to a hex. Use a ship or asteroid ID for its current location.',
    id + ' patrol H12 H34 · Repeat between waypoints. One waypoint returns to the start.',
    target ? id + ' follow ' + target + ' · Stay beside a ship or asteroid.' : '',
    id + ' or ' + id + ' status · Position, energy and orders.',
    id + ' help · Available ship commands.',
    'Use m, p or f for short. Add ! to replace the active order and clear the queue.',
    ship.queue.length ? id + ' stop · End the order and hold the queue.' : '',
    ship.held ? id + ' resume · Continue a held queue.' : '',
  ]
  if (ship.report) lines.push(ship.report.ref + ' · Reply with ' + ship.report.choices.map(replyLabel).join(', ') + '.')
  return lines.filter(Boolean).join('\n')
}
