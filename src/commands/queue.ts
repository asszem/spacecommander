import { scheduledOrders, updateGroupQueue } from '../simulation/groupOperations'
import { describe, persistent, type Order, type Pilot, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export function navigationList(queue: Order[]) {
  return queue.map(navigationLine).join('\n')
}

function navigationLine(order: Order, index: number) {
  const action = order.d < 8 ? 'Travel ' : ''
  const target = order.entityId ? ' (' + order.entityId + ')' : ''
  return 'NQ' + (index + 1) + ' ' + action + describe(order).replaceAll(' · ', ', ') + target
}

function shipQueue(u: Pilot) {
  return u.personal?.queue ?? scheduledOrders(u)
}

export function queuedReply(queue: Order[], orders: Order[], note = '') {
  const positions = orders.map(order => queue.indexOf(order)).filter(i => i >= 0)
  if (!positions.length) return ''
  const ids = positions.map(i => 'NQ' + (i + 1))
  const subject = ids.length === 1 ? 'this order' : 'these orders'
  return 'Captain, we have queued ' + subject + ' as ' + ids.join(', ') + '.' + note + '\n' + navigationList(queue)
}

export function issueNavigation(run: Run, u: Pilot, orders: Order[], urgent: boolean, mode?: 'queue') {
  const reply = run.issue(u, orders, urgent ? 'replaceAll' : 'append', !urgent && mode === 'queue')
  if (urgent) return reply
  const queue = shipQueue(u)
  const first = queue.indexOf(orders[0])
  if (first < 0) return reply
  const note = u.personal ? ' We will resume individual orders after group duty.'
    : u.held ? ' We will hold the queue until you send ' + u.id + 'NQ1E.'
    : queue.slice(0, first).some(persistent) ? ' This is behind a continuous order. Use ! to replace it and clear the queue.'
    : ''
  if (!mode && first === 0 && !note && orders.length === 1) return reply
  return queuedReply(queue, orders, note)
}

// A deferred leg will start from a different hex. Discard its planned path,
// and don't repeat a directional step the pilot has already committed to.
function deferred(run: Run, u: Pilot, order: Order): Order | undefined {
  if (order.goal || order.follow || order.patrol)
    return { ...order, path: undefined, origin: undefined, trail: undefined, marks: undefined, past: undefined }
  if (order.path?.length) return { d: 8, left: 0, goal: order.path.at(-1) }
  if (u.action?.move && run.now > u.action.start)
    return order.left > 1 ? { ...order, left: order.left - 1 } : undefined
  return order
}

function updateShip(run: Run, u: Pilot, before: Order[], after: Order[], resume: boolean) {
  if (u.personal) {
    u.personal.queue = after
    return
  }
  if (u.interrupt) {
    // A previous replacement is waiting for the committed step to finish.
    u.interrupt = after.slice(0, 1)
    u.queue.splice(1, Infinity, ...after.slice(1))
    if (resume) u.held = false
    return
  }
  if (before[0] === after[0]) {
    u.queue.splice(1, Infinity, ...after.slice(1))
    if (resume) {
      u.held = false
      run.schedule()
    }
    return
  }
  const moved = after.indexOf(before[0])
  if (moved >= 0) {
    const remaining = deferred(run, u, before[0])
    after.splice(moved, 1, ...(remaining ? [remaining] : []))
  }
  u.queue.splice(1, Infinity, ...after.slice(1))
  run.issue(u, after.slice(0, 1), 'replace', !resume && !!u.held)
}

// The hierarchy has resolved prefixes and separated arguments before dispatch.
export function navigationQueue(run: Run, id: string, args: string, urgent: boolean, u?: Pilot): Preview {
  const state = u ? u.personal : run.operations.get(id)
  const entries = () => u ? shipQueue(u) : run.operations.get(id)?.queue ?? []
  const queue = entries()
  const personal = !!u?.personal
  const held = state?.held ?? u?.held
  const next = held ? 0 : 1
  const prefix = id + 'NQ'
  const options = (labels: string[], position = '', swap = false) => u && !personal
    ? { queueChoices: labels.map(label => {
        const key = position && !swap ? label[0] : label === 'Next' ? 'N' : label
        return { label: !position && /^\d+$/.test(label) ? prefix + label : label,
          value: prefix + position + (swap ? 'S' : '') + key + ' ' }
      }) }
    : { commandOptions: {
        address: id + ' queue' + (position ? ' ' + position : '') + (swap ? ' Swap' : ''), options: labels,
      } }
  const numbers = queue.map((_, i) => String(i + 1))
  const list = () => {
    const orders = entries()
    if (!orders.length) return id + ' has no ' + (personal ? 'individual ' : u ? '' : 'group ') + 'orders.'
    const intro = personal ? 'Aye, Captain, these are my individual orders.'
      : held ? 'Aye, Captain, these orders are on hold.' : 'Aye, Captain, these are our orders.'
    return intro + '\n' + navigationList(orders)
  }
  if (!args) {
    if (!personal && queue[next]) numbers.push('Next')
    const note = personal ? 'Individual orders after group duty' : held ? 'Orders on hold' : ''
    const text = queue.length ? [note, navigationList(queue)].filter(Boolean).join('\n') : list()
    return { u, text, ...options(numbers), commit: list }
  }
  const [position, action, target] = args.split(' ')
  const advance = position === 'Next'
  if (advance && personal) return { u, text: 'Use Now, then rejoin to interrupt group orders.' }
  const index = advance ? next : Number(position) - 1
  const order = queue[index]
  const label = 'NQ' + (index + 1)
  if (!order) return { u, text: id + ' has no order at ' + label + '.' }
  const selected = { u, queueIndex: index }
  const line = navigationLine(order, index)
  const execute = !personal && (index > 0 || !!held)
  const choices = [
    ...(execute ? ['Execute'] : []), 'Delete',
    ...(!urgent && index > 0 ? ['Top'] : []),
    ...(!urgent && index < queue.length - 1 ? ['Bottom'] : []),
    ...(!urgent && queue.length > 1 ? ['Swap'] : []),
  ]
  const menu = !advance && !action ? options(choices, position) : {}
  if (!advance && !action && (!execute || !u)) return { ...selected, text: line, ...menu }
  const edit = action ?? 'Execute'
  if (edit === 'Execute' && !execute) return { ...selected, text: line }
  if (urgent && !['Delete', 'Execute'].includes(edit))
    return { ...selected, text: 'Remove ! to reorder the queue.' }
  if ((edit === 'Top' && index === 0) || (edit === 'Bottom' && index === queue.length - 1))
    return { ...selected, text: line + '\nThis order is already at the ' + edit.toLowerCase() + '.' }
  const other = Number(target) - 1
  const swapOrder = queue[other]
  if (edit === 'Swap' && (!swapOrder || other === index)) {
    const valid = numbers.filter((_, i) => i !== index)
    const hint = valid.length ? 'Choose another order to swap with ' + label + '.' : 'There is no other order to swap.'
    return { ...selected, text: line + '\n' + hint, ...options(valid, position, true) }
  }
  const text = edit === 'Swap' ? 'Swap ' + line + '\nwith ' + navigationLine(swapOrder, other)
    : edit === 'Top' ? line + '\nCancel NQ1 and move this order to the top.'
    : edit === 'Bottom' ? line + '\nMove this order to the bottom.'
    : edit + ' ' + line
  return {
    ...selected, ...menu, text,
    commit: () => {
      const current = entries()
      if (current[index] !== order || (edit === 'Swap' && current[other] !== swapOrder) ||
          (u ? u.personal !== state || !run.fleet.includes(u)
            : run.operations.get(id) !== state))
        return 'Our queue has changed. Please check ' + id + ' again.'
      const after = current.slice()
      const start = edit === 'Top' || edit === 'Execute'
      let reply: string
      if (edit === 'Swap') {
        after[index] = current[other]
        after[other] = order
        reply = 'I have swapped ' + label + ' and NQ' + target + '.'
      } else if (edit === 'Bottom') {
        after.push(...after.splice(index, 1))
        reply = 'I have moved ' + label + ' to the bottom.'
      } else if (edit === 'Delete') {
        after.splice(index, 1)
        reply = 'I have deleted ' + label + '.' + (!index && after.length && !personal ? ' We will start the next order.' : '')
      } else {
        if (urgent) after.splice(0, Infinity, order)
        else if (index !== 0) {
          after.splice(index, 1)
          after.splice(0, 1, order)
        }
        reply = personal ? 'I have canceled NQ1 and moved ' + label + ' to the top of my individual orders.'
          : index === 0 ? 'I will resume NQ1.' : 'I have canceled NQ1. I will start ' + label + ' now.'
      }
      const resume = start || (edit === 'Delete' && !index)
      if (u) updateShip(run, u, current, after, resume)
      else if (state) updateGroupQueue(run, id, state, after, resume)
      return reply + '\n' + (navigationList(entries()) || 'We have no further orders.')
    },
  }
}
