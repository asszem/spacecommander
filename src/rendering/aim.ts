import type { Cell } from '../board'
import type { Preview } from '../commands/sandbox'
import { cast, scene, solution, spacing } from '../simulation/geometry'
import { identity } from '../simulation/players'
import type { Run, Pilot } from '../simulation/sandbox'
import { ctx as c, line, dot } from './arena'

export function drawAim(
  run: Run,
  progress: Map<Pilot, number>,
  fleet: Pilot[],
  preview: Preview,
  inspected: Set<string>,
  crosshairs: Map<number, Cell>,
) {
  const firing = new Set<Pilot>()
  if (
    !fleet.length ||
    (!preview.u && !preview.groupMembers && !inspected.size && !run.crew.weaponAlerts.length)
  )
    return firing
  const world = scene(run, progress)
  for (const u of fleet) {
    const active = u.weapons[0]
    const alert =
      active && run.crew.weaponAlerts.some(({ weapon }) => weapon?.id === active.id && weapon.amounts[u.id])
    if (alert) firing.add(u)
    const selected = preview.u === u || preview.groupMembers?.includes(u.id)
    if (!alert && !selected && !inspected.has(u.id)) continue
    const source = world.bodies.get(identity(u))!.center
    if (selected) {
      c.save()
      c.beginPath()
      c.arc(source.x, source.y, spacing * run.mobility(u).range, 0, Math.PI * 2)
      c.fillStyle = '#57dfff09'
      c.fill()
      c.setLineDash([0.2, 0.12])
      c.strokeStyle = '#74dbffa8'
      c.lineWidth = 0.04
      c.stroke()
      c.restore()
      for (const body of world.bodies.values()) {
        if (body.ship?.owner === u.owner) continue
        const result = solution(world, u, { target: body.key, key: body.key })
        if (!result.inRange) continue
        c.save()
        if (result.reason) c.setLineDash([0.12, 0.15])
        c.beginPath()
        c.arc(body.center.x, body.center.y, body.radius + 0.08, 0, Math.PI * 2)
        c.strokeStyle = result.reason ? '#ffbf6a88' : '#85f6dc'
        c.lineWidth = 0.05
        c.stroke()
        c.restore()
      }
    }
    const shot = selected && preview.aim ? preview.aim : active?.target ? active : u.weapons[1]
    if (!shot?.target) continue
    const aim = solution(world, u, shot)
    if (alert && aim.point) crosshairs.set(aim.point.i, aim.point)
    const locked = shot === active && active.bearing !== undefined
    const contact = locked ? cast(world, u, active.bearing!) : aim.contact
    c.save()
    c.setLineDash([0.24, 0.12])
    line(contact.from, contact.p, '#160a19', 0.12)
    line(contact.from, contact.p, locked ? '#fffada' : '#ff394b', 0.075)
    dot(contact.p.x, contact.p.y, 0.11, '#fffada')
    c.restore()
  }
  return firing
}
