import type { Pilot, Run } from '../simulation/sandbox'

// Brackets mark exactly the prefix accepted as a shortcut in this context.
export const guide = [
  [
    'Ship orders',
    [
      'S1 [m]ove NE 3 · Travel northeast three hexes.',
      'S1 [m]ove H12 · Target a hex, ship or asteroid.',
      'S1 [p]atrol H12 H34 · Repeat a route.',
      'S1 [f]ollow S2 · Stay beside a ship or asteroid.',
      'S1 [s]tatus · Position, energy and orders.',
      'S1 [h]elp · Available commands and replies.',
      'S1 [sto]p · Hold the queue.',
      'S1 [r]esume · Continue a held queue.',
    ],
  ],
  [
    'Groups',
    [
      'G1 [a]dd S1 S2 · Create or extend a group.',
      'G1 [a]dd [a]ll · Include every live ship.',
      'G1 [n]ame Red Wing · Up to 20 characters.',
      'G1 · List members. Use G1 in place of S1 for orders.',
      'G1 [d]isband · Remove the group.',
    ],
  ],
  [
    'Bridge',
    [
      'XO [h]elp · Show this guide.',
      'XO [s]tatus · Report on all ships.',
      '[E]xecute · Resume. Space pauses or resumes.',
    ],
  ],
  [
    'Report replies',
    [
      'N1 [w]ait / [s]top / [n]avigate · Blocked route.',
      'N1 [r]echarge / [rem]ain / [c]ancel · Low energy.',
      'N1 [f]ollow / [m]ove / [s]top · Target moved.',
    ],
  ],
  [
    'Typing orders',
    [
      'G1AS1S2 · Spaces and hyphens are optional between tokens.',
      'S1 M S · Move south. S1 S requests status.',
      '! · Replace an order. Comma submits orders together.',
      'Tab · Complete a command. ↑ ↓ · Browse history outside plotting.',
    ],
  ],
] as const

export const guideText = guide
  .map(([heading, rows]) => [heading, ...rows].join('\n').replaceAll('[', '').replaceAll(']', ''))
  .join('\n\n')

export function help(run: Run, ship?: Pilot) {
  if (!ship) return guideText
  const id = ship.id
  const target = run.ships.find((u) => u.id !== id)?.id ?? run.layout.objectIds?.[0]
  const lines = [
    id + ' move NE 3 · Burn three hexes northeast.',
    id + ' m H12 · Navigate to a hex. Use a ship or asteroid ID for its current location.',
    id + ' patrol H12 H34 · Repeat between waypoints. One waypoint returns to the start.',
    target ? id + ' follow ' + target + ' · Stay beside a ship or asteroid.' : '',
    id + ' status · Position, energy and orders.',
    id + ' help · Available ship commands.',
    'Use m, p or f for short. Add ! to replace an order.',
    ship.queue.length ? id + ' stop · End the order and hold the queue.' : '',
    ship.held ? id + ' resume · Continue a held queue.' : '',
  ]
  if (ship.report) lines.push(ship.report.ref + ' · Reply with ' + ship.report.choices.join(', ') + '.')
  return lines.filter(Boolean).join('\n')
}
