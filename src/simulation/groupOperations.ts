import type { Crew } from './players'
import type { Order, Pilot, Run } from './sandbox'

type Progress = { remaining?: Record<string, number> }
export type Operation = Progress & { queue: (Order & Progress)[]; held: boolean }

// A replacement takes the first queue position immediately, even while the
// pilot still has to land the last committed step of the previous order.
export function scheduledOrders(u: Pilot) {
  return u.interrupt ? [...u.interrupt, ...u.queue.slice(1)] : u.queue
}

export function membership(groups: Run['groups'], ship: string) {
  for (const [id, group] of groups) if (group.members.includes(ship)) return id
}

// The pilot executes only the current leg. Keep the personal backlog separate
// so a fast arrival cannot start it while the rest of the group is moving.
function suspend(run: Run, u: Pilot) {
  if (u.personal) return
  const queue = scheduledOrders(u).slice()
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

export function assignNow(run: Run, u: Pilot, orders: Order[], clear = false) {
  if (!run.fleet.includes(u)) return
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
  for (const ship of run.fleet) if (ship.duty === id) ship.duty = undefined
}

export function updateGroupQueue(run: Run, id: string, operation: Operation, after: Order[], resume: boolean) {
  const active = operation.queue[0]
  if (active !== after[0]) {
    // Members can be at different points in a directional leg. Keep their
    // individual distances with the leg if it is moving to a later slot.
    if (after.includes(active) && active.d < 8) {
      active.remaining = { ...active.remaining, ...operation.remaining }
      for (const ship of run.fleet) {
        if (ship.duty !== id) continue
        const current = scheduledOrders(ship)[0]
        const committed = !ship.interrupt && ship.action?.move && run.now > ship.action.start
        active.remaining[ship.id] = current ? Math.max(0, current.left - (committed ? 1 : 0)) : 0
      }
    }
    active.formation = undefined
    resetDuty(run, id)
  }
  operation.queue = after
  if (resume && operation.held) {
    operation.held = false
    for (const ship of run.fleet) if (ship.duty === id) ship.held = false
  }
  run.schedule()
}

function clearMembers(run: Run, members: string[], id: string) {
  for (const u of run.fleet) {
    if (!members.includes(u.id)) continue
    if (u.duty && u.duty !== id && run.operations.has(u.duty)) {
      u.personal = {queue: [], held: false}
      continue
    }
    u.personal = undefined
    u.duty = undefined
    run.issue(u, [], 'replaceAll')
  }
}

export function enqueueGroup(run: Run, id: string, orders: Order[], urgent: boolean, hold = false) {
  run.batch(() => {
    const operation = run.operations.get(id) ?? { queue: [], held: hold }
    if (urgent) {
      operation.queue = []
      operation.remaining = undefined
      operation.held = false
      clearMembers(run, run.groups.get(id)!.members.filter(member => !orders[0]?.omit?.includes(member)), id)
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
      clearMembers(run, run.groups.get(into)!.members, into)
    } else if (dest.queue.length) run.operations.set(into, dest)
  })
}

// Called inside the scheduler with nested scheduling disabled.
export function synchronize(run: Run, crew: Crew, fleet: Pilot[], replace: (u: Pilot, orders: Order[], held: boolean) => void) {
  let changed = false
  for (const u of fleet) {
    if (u.duty === 'now' && !u.queue.length && !u.interrupt) {
      u.duty = undefined
      changed = true
    }
  }
  for (const [id, operation] of crew.operations) {
    const group = crew.groups.get(id)
    const members = fleet.filter((u) => group?.members.includes(u.id))
    if (!members.length) operation.queue.length = 0
    let eligible = members.filter(u => !operation.queue[0]?.omit?.includes(u.id))
    if (operation.queue.length && !eligible.length) {
      operation.queue.shift()
      changed = true
      continue
    }
    // A new held group queue must not interrupt individual assignments.
    if (operation.held && operation.queue.length && !members.some(u => u.duty === id)) continue
    // A ship has one duty. New overlapping operations wait as a unit.
    // Joining two already active groups must not deadlock either operation.
    const busy = (u: Pilot) => u.duty && u.duty !== id && crew.operations.has(u.duty) &&
      crew.groups.get(u.duty)?.members.includes(u.id)
    if (eligible.some(busy) && !eligible.some(u => u.duty === id)) continue
    let participants = eligible.filter(u => u.duty !== 'now' && !busy(u))
    if (participants.length && participants.every((u) => u.duty === id && !u.queue.length && !u.interrupt)) {
      operation.queue.shift()
      operation.remaining = undefined
      for (const u of fleet) if (u.duty === id) u.duty = undefined
      changed = true
      eligible = members.filter(u => !operation.queue[0]?.omit?.includes(u.id))
      if (operation.queue.length && (!eligible.length || eligible.some(busy))) continue
      participants = eligible.filter(u => u.duty !== 'now')
    }
    const current = operation.queue[0]
    if (!current || !group) {
      crew.operations.delete(id)
      changed = true
      continue
    }
    if (current.remaining) {
      operation.remaining = current.remaining
      delete current.remaining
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
      replace(u, remaining === 0 ? [] : [order], operation.held)
      changed = true
    }
  }
  for (const u of fleet) {
    if (u.personal && u.duty !== 'now' && (!u.duty || !crew.operations.has(u.duty) ||
      !crew.groups.get(u.duty)?.members.includes(u.id))) {
      const personal = u.personal
      u.personal = undefined
      u.duty = undefined
      for (const order of personal.queue)
        if (order.goal || order.follow || order.patrol) order.path = undefined
      replace(u, personal.queue, personal.held)
      changed = true
    }
  }
  return changed
}
