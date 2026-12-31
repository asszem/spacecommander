import { hex, type Pilot, type Run } from '../simulation/sandbox'
import { playerColor } from '../rendering/arena'
import { tint } from './tint'

function activity(ship: Pilot) {
  if (ship.report) return ship.report.ref
  if (ship.held) return 'On hold'
  if (ship.action?.kind === 'brake') return 'Braking'
  if (ship.action?.kind === 'retry' || ship.rest) return 'Waiting'
  if (ship.action?.kind === 'yield') return 'Holding'
  const order = ship.queue[0]
  if (order?.patrol) return 'Patrol'
  if (order?.follow) return 'Follow'
  if (order || ship.action?.kind === 'move') return 'Travel'
  if (ship.weapons.length) return 'Weapons'
  return 'Idle'
}

export function showSetupStats(bar: HTMLElement, run: Run, index?: number) {
  const ship = run.ships.find(u => u.p.i === index)
  if (!ship) {
    bar.textContent = 'Hover over a ship or use the arrow keys on the board to inspect it.'
    return
  }
  const owner = run.players.find(p => p.id === ship.owner)!
  const badge = document.createElement('b')
  badge.textContent = owner.name + ' · ' + ship.id
  tint(badge, owner.color)
  const identity = document.createElement('span')
  identity.append(badge, ship.type ?? '')
  bar.replaceChildren(identity)
  field(bar, 'Hex', hex(ship.p))
  field(bar, 'Hull', ship.hull)
  field(bar, 'Shield', ship.shield)
  field(bar, 'Energy', ship.e)
  field(bar, 'Laser', ship.charge)
}

function field(bar: HTMLElement, label: string, value: string | number) {
  const item = document.createElement('span')
  const highlight = document.createElement('b')
  highlight.textContent = String(value)
  item.append(label + ' ', highlight)
  bar.append(item)
}

export function showSelection(bar: HTMLElement, run: Run, recipients: readonly string[], asteroidId?: string) {
  const rock = asteroidId && run.entity(asteroidId)
  if (rock && asteroidId) {
    bar.replaceChildren()
    field(bar, 'Asteroid', asteroidId)
    field(bar, 'Hex', hex(rock))
    field(bar, 'Hull', run.rockEnergy(rock.i))
    return
  }
  const fleet = run.fleet
  const ids = [...new Set(recipients)].filter(id => run.groups.has(id) || fleet.some(u => u.id === id))
  if (!ids.length) {
    bar.textContent = 'No selection'
    return
  }
  const members = new Set(ids.flatMap(id => run.groups.get(id)?.members ?? [id]))
  const ships = fleet.filter(u => members.has(u.id))
  const single = ids.length === 1 && !run.groups.has(ids[0])
  const identity = document.createElement('span')
  bar.replaceChildren(identity)
  for (const id of ids) {
    const badge = document.createElement('b')
    badge.textContent = id
    tint(badge, playerColor)
    identity.append(badge)
  }
  const name = ids.length === 1 && (run.groups.get(ids[0]) ?? ships[0])?.name
  if (name) {
    const label = document.createElement('span')
    label.className = 'selection-name'
    label.textContent = label.title = name
    identity.append(label)
  }

  if (single) field(bar, 'Hex', hex(ships[0].p))
  else field(bar, 'Ships', ships.length)
  for (const [label, key] of [['Hull', 'hull'], ['Shield', 'shield'], ['Energy', 'e'], ['Laser', 'charge']] as const)
    field(bar, label, ships.reduce((total, u) => total + u[key], 0))
  const states = new Set(ships.map(activity))
  field(bar, 'Status', states.size > 1 ? 'Mixed' : states.values().next().value ?? 'Empty')
}
