import { position } from './geometry'
import { movementProgress } from './movement'
import { retire } from './weaponOrders'
import type { Run, Order } from './sandbox'

export function removeLost(run: Run, combat: boolean) {
  const dead = run.ships.filter((u) => !u.hull)
  const progress=movementProgress(run)
  for (const u of dead) {
    const {x,y}=position(u,progress)
    if (combat) run.wrecks.push({ x,y,i: u.p.i, at: run.now, owner: u.owner })
    run.resolveReport(u, combat ? 'Ship lost' : 'Removed in Game Setup')
    const crew = run.crews.get(u.owner)!
    for (const r of crew.weaponAlerts) if (r.weapon?.amounts[u.id]) retire(run, r, combat ? 'Ship lost' : 'Removed in Game Setup')
    for (const g of crew.groups.values()) g.members = g.members.filter((id) => id !== u.id)
    if (combat) crew.events.push(u.id + ' has been destroyed.')
  }
  run.ships = run.ships.filter((u) => u.hull)
  if (combat) clearLostTargets(run)
}

export function clearLostTargets(run: Run) {
  const lost = (o: Order, owner: number) => {
    // A Move retains its original destination even when its reference vanishes.
    if (o.entityId && !run.entity(o.entityId, owner, o.targetKey)) {
      o.entityId = undefined
      o.targetKey = undefined
    }
    return !!o.follow && !run.entity(o.follow, owner, o.targetKey)
  }
  for (const [owner, crew] of run.crews)
    for (const op of crew.operations.values()) op.queue = op.queue.filter((o) => !lost(o, owner))
  for (const u of run.ships) {
    const keep = (o: Order) => !lost(o, u.owner)
    if (u.personal) u.personal.queue = u.personal.queue.filter(keep)
    if (u.interrupt) u.interrupt = u.interrupt.filter(keep)
    if (u.report && u.queue[0]?.entityId && !run.entity(u.queue[0].entityId, u.owner, u.queue[0].targetKey))
      run.resolveReport(u, 'Target lost')
    if (u.queue[0] && !keep(u.queue[0])) {
      run.resolveReport(u, 'Target lost')
      u.action = undefined
      u.heading = undefined
      if (u.interrupt) {
        u.queue.splice(1, 0, ...u.interrupt)
        u.interrupt = undefined
      }
      if (u.duty && u.duty !== 'now') u.duty = undefined
    }
    u.queue = u.queue.filter(keep)
  }
}
