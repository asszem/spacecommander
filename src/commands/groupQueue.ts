import { cancelWeapons } from '../simulation/weaponOrders'
import { describe, type Run } from '../simulation/sandbox'
import { resetDuty } from '../simulation/groupOperations'
import type { Preview } from './sandbox'

export function groupSummary(run: Run, id: string) {
  const operation = run.operations.get(id)
  if (!operation) return id + ' has no group orders.'
  return [id + (operation.held ? ' is on hold.' : ' has these orders.'),
    ...operation.queue.map((order, i) => 'NQ' + (i + 1) + ' · ' + describe(order))].join('\n')
}

export function groupQueue(run: Run, id: string, body: string): Preview | undefined {
  const urgent = body.length > 1 && body.endsWith('!')
  if (urgent) body = body.slice(0, -1).trimEnd()
  const state = run.operations.get(id)
  const match = /^q(?:ueue)?\s*(?:(n(?:ext)?)|(\d+)\s*(d(?:elete)?|e(?:xecute)?)?)?$/i.exec(body)
  if (body === '!') return {
    text: 'Cancel all group orders for ' + id,
    commit: () => {
      cancelWeapons(run,run.fleet,id)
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
  if (!match) return
  const queue = state?.queue ?? []
  const index = match[1] ? 1 : Number(match[2]) - 1
  const prefix = id + ' queue '
  if (!match[1] && !match[2]) return {
    text: groupSummary(run, id),
    commandOptions: { address: id + ' queue', options: queue.map((_, i) => String(i + 1)).concat(queue.length > 1 ? ['Next'] : []) },
    commit: () => groupSummary(run, id),
  }
  const order = queue[index]
  if (!order || !state) return { text: id + ' has no order at NQ' + (index + 1) + '.' }
  const remove = /^d/i.test(match[3])
  const text = prefix + (index + 1) + ' · ' + describe(order)
  if (!match[1] && !match[3]) return {
    queueIndex: index,
    text,
    commandOptions: { address: prefix + (index + 1), options: index ? ['Execute', 'Delete'] : ['Delete'] },
  }
  return {
    text,
    commit: () => {
      if (queue[index] !== order) return 'The queue has changed. Please check ' + id + ' again.'
      queue.splice(index, 1)
      if (!remove) queue.splice(0, urgent ? queue.length : 1, order)
      if (!index || !remove) {
        resetDuty(run, id)
        state.held = false
      }
      run.schedule()
      return `I have ${remove ? 'deleted' : 'started'} NQ${index + 1} for ${id}.\n` + groupSummary(run, id)
    },
  }
}
