import { view } from '../config'
import { drawPortrait, playerPortrait, type Portrait } from './kavics'
import { aim, lane } from '../simulation/lasers'
import { drawBeams, drawCharge, drawCrosshair, drawTargetLine } from './laser'
import { movementProgress } from './movement'
import { drawOrderLabels, drawOrderRoutes, patrolArrow } from './orderMap'
import type { MappedOrder } from '../commands/orderMap'
import { cells, random, type Cell } from '../board'
import { backdrop, base, ownerColor, ctx as c, dot, line, playerColor, selectionGlow, silhouettes } from './arena'
import { trace, type Pilot, type Run } from '../simulation/sandbox'
import type { Preview } from '../commands/sandbox'
const hull = new Path2D(silhouettes[0])
const rock = document.querySelector<HTMLImageElement>('#asteroids img')!
function asteroid(i: number, x: number, y: number) {
  c.save()
  c.translate(x, y)
  c.rotate((random(i) - .5) * 1.2)
  if (rock.naturalWidth) c.drawImage(rock, -.76, -.76, 1.52, 1.52)
  else dot(0, 0, .64, '#938579')
  c.restore()
}

function shipIcon(ink: string, heading: number, pig?: Portrait) {
  c.save()
  if (pig) {
    drawPortrait(c, pig, heading, ink)
  } else {
    c.rotate(Math.PI / 2 - heading)
    c.scale(0.008, 0.008)
    c.strokeStyle = backdrop(ink)
    c.lineWidth = 5
    c.stroke(hull)
    c.fillStyle = ink
    c.fill(hull)
  }
  c.restore()
}

type EditorPreview = { player?: number | null; from?: number; blocked: boolean }

export function draw(run: Run, preview: Preview, hover?: Cell, mapped: MappedOrder[] = [], useProfiles = false, editing?: EditorPreview) {
  function icon(owner: number) {
    const portrait = useProfiles ? playerPortrait(run.roster, owner) : undefined
    return portrait?.image.naturalWidth ? portrait : undefined
  }
  base([], [])
  // Setup hit tests use the occupied hex, even halfway through a committed step.
  const progress = editing ? new Map<Pilot, number>() : movementProgress(run)
  const displayedOrders = editing ? [] : run.fleet
  function position(u: Pilot) {
    const to = u.action?.to
    const f = progress.get(u)
    if (!to || !f) return u.p
    return { ...u.p, x: u.p.x + (to.x - u.p.x) * f, y: u.p.y + (to.y - u.p.y) * f }
  }
  if (preview.fireHexes) {
    for (const i of preview.fireHexes) dot(cells[i].x, cells[i].y, 0.81, '#62e1ff30')
  }
  if (hover && (!preview.fireHexes || preview.fireHexes.has(hover.i))) dot(hover.x, hover.y, 0.78, '#78d8ff25')
  const inspected = new Set(mapped.map((order) => order.ship))
  for (const u of displayedOrders) {
    const member = preview.groupMembers?.includes(u.id)
    if (u.report && !mapped.some(order => order.ship === u.id && order.index === 0)) {
      const current = u.queue[0]
      if (current) {
        const { route } = trace(u, [current])
        const goal = current.follow ? run.entity(current.follow, u.owner, current.targetKey) : current.goal
        drawOrderRoutes([{
          index: 0, start: u.p, route, blocked: true, patrol: !!current.patrol,
          targets: current.patrol ?? (goal ? [goal] : route.slice(-1)),
        }])
      }
    }
    if (inspected.has(u.id) || (preview.u !== u && preview.alertSender !== u && !member)) continue
    const order = member ? (preview.memberPreviews ?? preview.batch)?.findLast((item) => item.u === u) : undefined
    const draft = order?.route ?? (preview.u === u && preview.route)
    const { route, edge } = draft ? { route: draft, edge: false } : trace(u, u.queue.slice(0, 1))
    const patrolStart = draft ? (order ?? preview).patrolStart : u.queue[0]?.patrol ? 0 : undefined
    let last = u.p,
      blocked = false
    for (const [i, p] of route.entries()) {
      const obstacle = run.obstacle(p, u)
      const color =
        obstacle
          ? '#ff846e'
          : i < (draft ? ((order ?? preview).approach ?? 0) : (u.queue[0]?.approach ?? 0))
            ? '#dd96ff'
            : draft
              ? '#ffe09b'
              : playerColor
      c.globalAlpha = blocked ? 0.45 : 1
      line(last, p, color, 0.055)
      if (patrolStart !== undefined && i >= patrolStart) patrolArrow(last, p, color)
      else dot(p.x, p.y, 0.1, color)
      if (obstacle || i === route.length - 1) {
        dot(p.x, p.y, 0.7, color + '20')
        c.strokeStyle = color
        c.lineWidth = 0.06
        c.stroke()
      }
      blocked ||= !!obstacle
      last = p
    }
    if (edge) dot(last.x, last.y, 0.79, '#ff836740')
    c.globalAlpha = 1
  }
  drawOrderRoutes(mapped)
  // Mark the selected position even when a firing ray would hit an obstruction first.
  function targetPosition(spec: Preview['aim']) {
    if (!spec) return
    if (!spec.key) return spec.target.startsWith('H') ? cells[Number(spec.target.slice(1)) - 1] : undefined
    const destination = run.entity(spec.target, run.active, spec.key)
    const tracked = destination && run.ships.find(ship => ship.p === destination)
    return tracked ? position(tracked) : destination
  }
  const marker = targetPosition(preview.aim)
  const crosshairs = new Map<number, Cell>()
  if (marker) crosshairs.set(marker.i, marker)
  const firing = new Set<Pilot>()
  for (const u of displayedOrders) {
    const shot = u.weapons[0]
    if (shot && run.crew.weaponAlerts.some(({ weapon }) => weapon?.id === shot.id && weapon.amounts[u.id])) {
      firing.add(u)
      const target = targetPosition(shot)
      if (target) {
        crosshairs.set(target.i, target)
        drawTargetLine(position(u), target)
      } else {
        const { d } = aim(run, u, shot)
        if (d >= 0) drawTargetLine(position(u), lane(run, u, d).p)
      }
    }
    if (preview.u !== u && !preview.groupMembers?.includes(u.id) && !inspected.has(u.id)) continue
    if (marker && (preview.u === u || preview.groupMembers?.includes(u.id))) {
      drawTargetLine(position(u), marker)
      continue
    }
    if (firing.has(u) && !preview.aim) continue
    const selectedShot = preview.aim ?? shot
    if (!selectedShot) continue
    const { d } = aim(run, u, selectedShot)
    if(d<0)continue
    const {p,id}=lane(run,u,d)
    c.save()
    c.setLineDash([.18,.12])
    line(u.p,p,'#ffb25b',.06)
    if(id)dot(p.x,p.y,.85,'#ff814744')
    c.restore()
  }
  const focus = marker ?? preview.cursor
  if (focus) selectionGlow(focus.x, focus.y, 0.91)
  for (const i of run.rocks) {
    const { x, y } = cells[i]
    c.save()
    if (editing?.from === i) c.globalAlpha = 0.4
    if (preview.overlay) {
      c.translate(x, y + 0.28)
      c.scale(0.65, 0.65)
      c.translate(-x, -y)
    }
    asteroid(i, x, y)
    c.textAlign = 'center'
    c.font = 'bold .48px system-ui'
    c.fillStyle = preview.follow ? '#fff39c' : 'white'
    c.fillText(run.objects[run.rocks.indexOf(i)], x, y + 0.07, 1.1)
    c.font='bold .35px system-ui'
    c.fillText(String(run.rockEnergy(i)),x,y+.47,1)
    c.restore()
  }
  for (const u of run.ships) {
    if (editing?.from === u.p.i && hover !== u.p) continue
    const { x, y } = position(u)
    c.save()
    c.translate(x, y)
    const pig = icon(u.owner)
    const own = u.owner === run.active
    const id = editing ? u.id : run.label(u)
    const ink = ownerColor(u.owner)
    const sender = (preview.alertSender ?? preview.report?.ship) === u
    const member = own && (sender || inspected.has(u.id) || preview.groupMembers?.includes(u.id))
    if (member || preview.u === u) selectionGlow(0, 0, member ? 0.95 : 0.81)
    if (member) {
      dot(0, 0, 0.95, sender ? '#ffe37899' : '#ffe09b36')
      c.strokeStyle = '#ffe09b'
      c.lineWidth = 0.065
      c.stroke()
    }
    dot(0, 0, 0.81, '#08182dea')
    c.strokeStyle = sender ? '#ffe378' : own && (u.report || firing.has(u)) ? '#ff9672' : preview.u === u || preview.follow ? '#ffe09b' : ink
    c.lineWidth = 0.05
    c.stroke()
    if(own)drawCharge(u)
    shipIcon(ink, Math.PI * u.facing / (3 * run.laser.rotation), pig)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold .46px system-ui'
    c.strokeStyle = backdrop(ink)
    c.lineWidth = 0.11
    c.lineJoin = 'round'
    const groups = own ? [...run.groups].filter(([, g]) => g.members.includes(id)).map(([key]) => key) : []
    const labelY = groups.length ? -0.68 : -0.58
    c.strokeText(id, 0, labelY, 1.22)
    c.fillStyle = ink
    c.fillText(id, 0, labelY, 1.22)
    if (groups.length) {
      const label = groups.join(' ')
      c.font = 'bold .29px system-ui'
      c.strokeText(label, 0, -0.33, 1.25)
      c.fillText(label, 0, -0.33, 1.25)
    }
    // Paired left/right gauges leave the nose and group labels clear.
    for (const [x, fraction, color] of [
      [-0.62,u.hull/run.systems.hull,u.hull<=run.systems.hull/4?'#ff785f':'#88f2b0'],
      [0.62,u.shield/(run.systems.shield || 1),'#71bcff'],
    ] as const) {
      c.fillStyle = '#283647'
      c.fillRect(x-0.052,-0.32,0.104,0.64)
      c.fillStyle = color
      c.fillRect(x-0.052,0.32-fraction*0.64,0.104,fraction*0.64)
    }
    c.font = 'bold .4px system-ui'
    c.fillStyle = u.e <= 5 ? '#ff9672' : '#edf6ff'
    const scanned = preview.sensorContact?.id === id
    if (own || scanned) {
      const energy = scanned || u.weapons.length || u.charge ? u.e + ' | ' + u.charge : String(u.e)
      const energyY = pig ? 0.73 : 0.56
      if (pig) {
        c.strokeStyle = '#08182d'
        c.strokeText(energy, 0, energyY, 1.32)
      }
      c.fillText(energy, 0, energyY, 1.32)
    }
    c.restore()
  }

  if (preview.overlay) {
    // Use whole font sizes so small labels survive browser font rounding.
    c.save()
    c.scale(1 / 32, 1 / 32)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const rocks = new Set(run.rocks)
    const raised = new Set(rocks)
    if (preview.waypoints || preview.memberPreviews) {
      for (const draft of preview.memberPreviews ?? [preview])
        for (const point of draft.route ?? []) raised.add(point.i)
    }
    const ships = new Set<number>()
    for (const ship of run.ships) {
      ships.add(ship.p.i)
      const action = ship.action
      if (action?.to && progress.get(ship)) ships.add(action.to.i)
    }
    c.lineWidth = 0.6
    const style = view.hexNumbers
    c.shadowColor = style.glowColor
    c.shadowBlur = 3
    c.lineJoin = 'round'
    for (const p of cells) {
      if (preview.fireHexes && !preview.fireHexes.has(p.i)) continue
      const hit = preview.match && preview.match.length > 1 && ('H' + (p.i + 1)).startsWith(preview.match)
      c.font = '800 ' + (hit ? style.matchFontSize : style.fontSize) + 'px system-ui'
      const label = String(p.i + 1)
      const overShip = ships.has(p.i)
      const y = p.y * 32 - (!overShip && raised.has(p.i) ? 17 : 0)
      if (overShip || rocks.has(p.i)) {
        // Trace the digits instead of masking the entire hull with a label box.
        c.save()
        c.shadowBlur = 0
        c.strokeStyle = '#031021dc'
        c.lineWidth = 3.2
        c.strokeText(label, p.x * 32, y, 40)
        c.lineWidth = 1.15
        c.strokeStyle = hit ? style.occupiedMatchColor : style.occupiedColor
        c.strokeText(label, p.x * 32, y, 40)
        c.restore()
        continue
      }
      c.strokeStyle = hit ? style.matchColor : style.color
      c.strokeText(label, p.x * 32, y, 40)
    }
    c.restore()
  }
  if (editing && hover) {
    c.save()
    c.translate(hover.x, hover.y)
    if (!editing.blocked) {
      c.globalAlpha = 0.75
      if (editing.player) {
        const ink = ownerColor(editing.player)
        dot(0, 0, 0.81, '#08182d')
        c.strokeStyle = ink
        c.lineWidth = 0.07
        c.stroke()
        shipIcon(ink, 0, icon(editing.player))
      } else asteroid(editing.from ?? hover.i, 0, 0)
    } else {
      const invalid = editing.from !== undefined && editing.from !== hover.i
      dot(0, 0, 0.86, invalid ? '#ff725533' : '#ffffff10')
      c.strokeStyle = invalid ? '#ff8669' : '#b5ebff'
      c.lineWidth = 0.06
      c.stroke()
    }
    c.restore()
  }
  if (!editing) drawBeams(run)
  drawOrderLabels(mapped)
  for (const target of crosshairs.values()) drawCrosshair(target)
  for (const point of preview.waypoints ?? []) {
    dot(point.x, point.y, 0.39, '#ffe09b33')
    c.strokeStyle = '#ffe09b'
    c.lineWidth = 0.055
    c.stroke()
  }
  if (preview.cursor) {
    const { x, y } = preview.cursor
    c.save()
    c.translate(x, y)
    c.strokeStyle = '#ffe09b'
    c.lineWidth = 0.085
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3)
      c.beginPath()
      c.moveTo(-0.22, -0.82)
      c.lineTo(0, -0.95)
      c.lineTo(0.22, -0.82)
      c.stroke()
    }
    c.restore()
  }
}
