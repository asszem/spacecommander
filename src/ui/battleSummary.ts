import { outcome } from '../ai/commander'
import { match } from '../config'
import type { Player } from '../simulation/players'
import type { Run } from '../simulation/sandbox'

type Highlight = { text: string; color?: string }
export type Line = (string | Highlight)[]
const value = (text: string): Highlight => ({ text })
const name = (player: Player): Highlight => ({
  text: player.name,
  color: player.color,
})
const count = (n: number, unit: string) => value(n + ' ' + unit + (n === 1 ? '' : 's'))

export function battleStats(run: Run) {
  const fleets = run.players
    .map((player) => ({
      player,
      size: run.ships.filter((ship) => ship.owner === player.id).length,
    }))
    .filter((fleet) => fleet.size)
    .sort((a, b) => b.size - a.size)
  let commands = 0
  for (const crew of run.crews.values())
    for (const entry of crew.history) if (typeof entry !== 'string' && 'command' in entry) commands++
  return {
    fleets,
    commands,
    ships: run.ships.length,
    lost: run.layout.ships.length - run.ships.length,
    distance: run.hexesTravelled,
    seconds: Math.floor((run.now * match.tickMs) / run.laser.tick / 1000),
    result: outcome(run),
  }
}

type Stats = ReturnType<typeof battleStats>

function standings({ fleets, result, ships }: Stats): Line[] {
  const first = fleets[0]
  const last = fleets.at(-1)!
  if (result === 'draw')
    return [
      ['It’s a ', value('draw'), '. Even the victory parade needs a rescue tug.'],
      ['The last ships took each other off the scoreboard. ', value('Nobody wins'), ' this one.'],
    ]
  if (!first)
    return [
      ['We have ', value('zero ships'), ' and a spectacular view of empty space.'],
      ['The field is ', value('empty'), '. I’m calling dibs on the best parking spot.'],
    ]
  if (result !== undefined)
    return [
      [name(first.player), ' wins! The victory lap is clear for ', count(ships, 'ship'), '.'],
      ['Only ', name(first.player), ' has a fleet left. Somebody cue the confetti cannons!'],
    ]
  if (fleets.length === 1)
    return [
      [name(first.player), ' has the whole field to play with. Good luck picking a parking spot!'],
      ['I count ', count(ships, 'ship'), ' for ', name(first.player), ' and nobody to argue with.'],
    ]
  const lines: Line[] = [
    [
      count(fleets.length, 'player'),
      ' are chasing one trophy with ',
      count(ships, 'ship'),
      '. My money’s on the trophy.',
    ],
    [
      'Keep an eye on those ',
      count(ships, 'ship'),
      '. All ',
      count(fleets.length, 'player'),
      ' have designs on the same trophy.',
    ],
  ]
  if (first.size === last.size) {
    lines.push([
      'It’s dead even on numbers. Everyone has ',
      count(first.size, 'ship'),
      ' and a perfectly good reason to be nervous.',
    ])
  } else {
    lines.unshift(
      first.size === fleets[1].size
        ? ['It’s crowded at the top! The biggest fleets are tied at ', count(first.size, 'ship'), ' apiece.']
        : [name(first.player), ' leads with ', count(first.size, 'ship'), '. That’s quite a target!'],
    )
    if (last.size !== fleets.at(-2)!.size)
      lines.splice(1, 0, [name(last.player), ' trails with ', count(last.size, 'ship'), '. I do love a comeback.'])
  }
  return lines
}

// Add new situational lines here. Only eligible lines enter the rotation.
function highlights({ seconds, lost, commands, distance }: Stats): Line[] {
  const lines: Line[] = []
  if (lost) lines.push(['We’ve lost ', count(lost, 'ship'), ' so far. The salvage crews are taking notes.'])
  if (seconds) {
    const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    lines.push(['The battle clock reads ', value(clock), '. I’ve barely blinked.'])
  }
  if (distance)
    lines.push([
      'The fleets have covered ',
      distance === 1 ? value('1 hex') : value(distance + ' hexes'),
      ' between them. Who’s paying for fuel?',
    ])
  if (commands)
    lines.push([
      'I’ve heard ',
      count(commands, 'command'),
      ' over the radio. Someone get these captains a glass of water.',
    ])
  return lines
}

export function battleSummary(run: Run, visit: number): Line {
  const stats = battleStats(run)
  const openers = standings(stats)
  const extras = highlights(stats)
  const opener = openers[visit % openers.length]
  return extras.length ? [...opener, ' ', ...extras[visit % extras.length]] : opener
}
