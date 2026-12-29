import type { Order, Pilot, Run } from './sandbox'

export type Operation = { queue: Order[]; held: boolean; remaining?: Record<string, number> }

export function membership(groups: Run['groups'], ship: string) {
  for (const [id, group] of groups) if (group.members.includes(ship)) return id
}

// The pilot executes only the current leg. Keep the personal backlog separate
// so a fast arrival cannot start it while the rest of the group is moving.
function suspend(run: Run, u: Pilot) {
  if (u.personal) return
  const queue = u.interrupt ? [...u.interrupt, ...u.queue.slice(1)] : [...u.queue]
  if (!u.interrupt && u.action?.move && run.now > u.action.start && queue[0]) {
    // The committed step is consumed before the replacement takes effect.
    const active = queue[0]
    if (!active.goal && !active.follow && !active.patrol && !active.path) {
      if (active.left === 1) queue.shift()
      else queue[0] = { ...active, left: active.left - 1 }
    }
  }
  u.personal = { queue, held: !!u.held }
}

function restore(run: Run, u: Pilot) {
  const personal = u.personal!
  u.personal = undefined
  u.duty = undefined
  for (const order of personal.queue)
    if (order.goal || order.follow || order.patrol) order.path = undefined
  run.issue(u, personal.queue, 'replaceAll', personal.held)
}

export function assignNow(run: Run, u: Pilot, orders: Order[], clear = false) {
  run.batch(() => {
    const operation = u.duty && run.operations.get(u.duty)
    if (operation) {
      // A returning ship must not repeat a completed leg or restart a distance.
      const active = (u.interrupt ?? u.queue)[0]
      if (!active || active.d < 8) {
        const committed = !u.interrupt && u.action?.move && run.now > u.action.start
        operation.remaining ??= {}
        operation.remaining[u.id] = active ? active.left - (committed ? 1 : 0) : 0
      }
    }
    suspend(run, u)
    if (clear) u.personal = { queue: [], held: false }
    u.duty = 'now'
    run.issue(u, orders, 'replaceAll')
  })
}

export function resetDuty(run: Run, id: string) {
  const operation = run.operations.get(id)
  if (operation) operation.remaining = undefined
  for (const ship of run.ships) if (ship.duty === id) ship.duty = undefined
}

export function clearMembers(run: Run, members: string[]) {
  for (const u of run.ships) {
    if (!members.includes(u.id)) continue
    u.personal = undefined
    u.duty = undefined
    run.issue(u, [], 'replaceAll')
  }
}

export function enqueueGroup(run: Run, id: string, orders: Order[], urgent: boolean) {
  run.batch(() => {
    const operation = run.operations.get(id) ?? { queue: [], held: false }
    if (urgent) {
      operation.queue = []
      operation.remaining = undefined
      operation.held = false
      clearMembers(run, run.groups.get(id)!.members)
    }
    operation.queue.push(...orders)
    run.operations.set(id, operation)
  })
}

export function combineOperations(run: Run, into: string, sources: string[], clear: boolean) {
  run.batch(() => {
    const dest = run.operations.get(into) ?? { queue: [], held: false }
    for (const id of sources) {
      const source = run.operations.get(id)
      if (source) {
        for (const order of source.queue) dest.queue.push({ ...order, formation: undefined })
        run.operations.delete(id)
      }
    }
    if (clear) {
      run.operations.delete(into)
      clearMembers(run, run.groups.get(into)!.members)
    } else if (dest.queue.length) run.operations.set(into, dest)
  })
}

// Called inside the scheduler with nested scheduling disabled.
export function synchronize(run: Run) {
  let changed = false
  for (const u of run.ships) {
    if (u.duty === 'now' && !u.queue.length && !u.interrupt) {
      u.duty = undefined
      changed = true
    }
  }
  for (const [id, operation] of run.operations) {
    const group = run.groups.get(id)
    const members = run.ships.filter((u) => group?.members.includes(u.id))
    const participants = members.filter((u) => u.duty !== 'now')
    if (!members.length) operation.queue.length = 0
    if (participants.length && participants.every((u) => u.duty === id && !u.queue.length && !u.interrupt)) {
      operation.queue.shift()
      resetDuty(run, id)
      changed = true
    }
    const current = operation.queue[0]
    if (!current || !group) {
      run.operations.delete(id)
      continue
    }
    const sender = id + (group.name ? " '" + group.name + "'" : '') + ' commander'
    if (!current.follow && !current.entityId && participants.length > 1)
      current.formation ??= { claimed: false }
    if (current.formation && current.goal) current.formation.members = participants.map((u) => u.id)
    for (const u of participants) {
      if (u.duty === id) continue
      suspend(run, u)
      u.duty = id
      const remaining = operation.remaining?.[u.id]
      if (operation.remaining) delete operation.remaining[u.id]
      const order = { ...current, left: remaining ?? current.left, groupSender: sender }
      run.issue(u, remaining === 0 ? [] : [order], 'replaceAll', operation.held)
      changed = true
    }
  }
  for (const u of run.ships) {
    if (u.personal && u.duty !== 'now' && (!u.duty || !run.operations.has(u.duty) ||
      !run.groups.get(u.duty)?.members.includes(u.id))) {
      restore(run, u)
      changed = true
    }
  }
  return changed
}
