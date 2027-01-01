import { committed, lockedMessage, cancelWeapons } from '../simulation/weaponOrders'
import type { Pilot, Run } from '../simulation/sandbox'
import { navigationList, navigationQueue } from './queue'
import type { Preview } from './sandbox'

export function groupSummary(run: Run, id: string, ships: Pilot[]) {
  const operation = run.operations.get(id)
  const total = (value: (ship: Pilot) => number) => ships.reduce((sum, ship) => sum + value(ship), 0)
  const lasers = ships.filter(ship => ship.integrity.Weapons > 0)
  const power = lasers.reduce((sum, ship) => sum + ship.charge, 0)
  const weaponOrders = new Set(ships.flatMap(ship =>
    ship.weapons.filter(shot => shot.group === id).map(shot => shot.id)))
  return [
    `${id} has ${ships.length} operational ship${ships.length === 1 ? '' : 's'}.`,
    'Members: ' + ships.map(ship => ship.id + (ship.name ? " '" + ship.name + "'" : '')).join(', '),
    'Hull: ' + total(ship => ship.hull),
    'Shield: ' + total(ship => ship.shield),
    'Energy: ' + total(ship => ship.e),
    'Firepower:',
    `We have ${power} charge across ${lasers.length} working laser${lasers.length === 1 ? '' : 's'}.`,
    'Group weapon orders: ' + weaponOrders.size,
    'Navigation:',
    !operation ? 'We have no group navigation orders.' : operation.held && 'Group navigation is on hold.',
    operation && navigationList(operation.queue),
  ].filter(Boolean).join('\n')
}

export function groupQueue(run: Run, id: string, body: string): Preview | undefined {
  const urgent = body.length > 1 && body.endsWith('!')
  if (urgent) body = body.slice(0, -1).trimEnd()
  const state = run.operations.get(id)
  if (body === '!') return {
    text: 'Cancel all group orders for ' + id,
    commit: () => {
      if (committed(run.fleet,id)) return lockedMessage
      cancelWeapons(run, run.fleet, id)
      run.operations.delete(id)
      run.schedule()
      return `I will cancel all group orders for ${id}. The ships will resume their individual queues.`
    },
  }
  if (/^(sto|stop|resume)$/i.test(body)) {
    if (!state) return { text: id + ' has no group orders.' }
    const hold = !/^resume$/i.test(body)
    return {
      text: (hold ? 'Hold ' : 'Resume ') + id,
      commit: () => {
        if (urgent && hold) {
          run.operations.delete(id)
          run.schedule()
          return 'I have stopped ' + id + ' and cleared its navigation queue.'
        }
        if (urgent) state.queue.splice(1)
        state.held = hold
        for (const u of run.fleet) {
          if (u.duty !== id) continue
          u.held = hold
          if (hold && u.action?.move && run.now <= u.action.start) u.action = undefined
        }
        run.schedule()
        return hold ? `I will hold the orders for ${id}.` : `I will resume the orders for ${id}.`
      },
    }
  }
  if (/^Queue(?: |$)/i.test(body)) return navigationQueue(run, id, body.slice(5).trim(), urgent)
}
