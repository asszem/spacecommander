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

export function showSelection(bar: HTMLElement, run: Run, recipients: readonly string[], asteroidId?: string) {
  const rock = asteroidId && run.entity(asteroidId)
  if (rock && asteroidId) {
    bar.replaceChildren()
    field('Asteroid', asteroidId)
    field('Hex', hex(rock))
    field('Hull', run.rockEnergy(rock.i))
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

  function field(label: string, value: string | number) {
    const item = document.createElement('span')
    const highlight = document.createElement('b')
    highlight.textContent = String(value)
    item.append(label + ' ', highlight)
    bar.append(item)
  }

  if (single) field('Hex', hex(ships[0].p))
  else field('Ships', ships.length)
  for (const [label, key] of [['Hull', 'hull'], ['Shield', 'shield'], ['Energy', 'e'], ['Laser', 'charge']] as const)
    field(label, ships.reduce((total, u) => total + u[key], 0))
  const states = new Set(ships.map(activity))
  field('Status', states.size > 1 ? 'Mixed' : states.values().next().value ?? 'Empty')
}
