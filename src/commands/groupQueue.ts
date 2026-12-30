import { cancelWeapons } from '../simulation/weaponOrders'
import type { Run } from '../simulation/sandbox'
import { navigationList, navigationQueue } from './queue'
import type { Preview } from './sandbox'

export function groupSummary(run: Run, id: string) {
  const operation = run.operations.get(id)
  if (!operation) return id + ' has no group orders.'
  return [id + (operation.held ? ' is on hold.' : ' has these orders.'),
    navigationList(operation.queue)].join('\n')
}

export function groupQueue(run: Run, id: string, body: string): Preview | undefined {
  const urgent = body.length > 1 && body.endsWith('!')
  if (urgent) body = body.slice(0, -1).trimEnd()
  const state = run.operations.get(id)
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
  if (/^Queue(?: |$)/i.test(body)) return navigationQueue(run, id, body.slice(5).trim(), urgent)
}
