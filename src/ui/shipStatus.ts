import { hex, type Pilot, type Run } from '../simulation/sandbox'
import { luminance, playerColor } from '../rendering/arena'
import { shipTypeIcon } from './shipTypeIcon'

function shipBadge(text: string, color: string, ship?: Pilot) {
  const badge = document.createElement('b')
  badge.className = 'owned'
  badge.style.color = luminance(color) < 0.23 ? `color-mix(in srgb, ${color}, white 60%)` : color
  if (ship) {
    badge.append(shipTypeIcon(ship.type))
    if (ship.type) badge.title = ship.type
  }
  badge.append(text)
  return badge
}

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

export function showShipStats(bar: HTMLElement, run: Run, ship?: Pilot) {
  if (!ship) {
    bar.textContent = 'Hover over a ship or use the arrow keys on the board to inspect it.'
    return
  }
  const owner = run.players.find(p => p.id === ship.owner)!
  const badge = shipBadge(owner.name + ' · ' + ship.id, owner.color, ship)
  const identity = document.createElement('span')
  identity.append(badge, ship.type ?? '')
  bar.replaceChildren(identity)
  resources(bar, [ship])
  field(bar, 'Hex', hex(ship.p))
}

function resources(bar: HTMLElement, ships: Pilot[]) {
  for (const [label, current, capacity] of [
    ['Hull', 'hull', 'maxHull'],
    ['Shield', 'shield', 'maxShield'],
    ['Energy', 'e', 'battery'],
    ['Laser', 'charge', 'maxCharge'],
  ] as const) {
    const value = ships.reduce((total, ship) => total + ship[current], 0)
    const max = ships.reduce((total, ship) => total + ship[capacity], 0)
    field(bar, label, value, max)
  }
}

function field(bar: HTMLElement, label: string, value: string | number, max?: number) {
  const item = document.createElement('span')
  const highlight = document.createElement('b')
  highlight.textContent = String(value)
  item.append(label + ' ', highlight)
  if (max !== undefined) {
    const limit = document.createElement('small')
    limit.textContent = '/' + max
    item.append(limit)
  }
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
  for (const id of ids) identity.append(shipBadge(id, playerColor, single ? ships[0] : undefined))
  const name = ids.length === 1 && (run.groups.get(ids[0]) ?? ships[0])?.name
  if (name) {
    const label = document.createElement('span')
    label.className = 'selection-name'
    label.textContent = label.title = name
    identity.append(label)
  }

  if (!single) field(bar, 'Ships', ships.length)
  resources(bar, ships)
  const states = new Set(ships.map(activity))
  field(bar, 'Status', states.size > 1 ? 'Mixed' : states.values().next().value ?? 'Empty')
  if (single) field(bar, 'Hex', hex(ships[0].p))
}
