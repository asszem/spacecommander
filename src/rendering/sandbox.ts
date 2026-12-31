import { drawWrecks, drawMarker } from './damage'
import { shipPaths } from './shipPaths'
import { hexOutline } from './hexOutline'
import type { VisibleRoute } from './routeWave'
import { drawRouteWaves, gridLights } from './grid'
import { asteroid } from './asteroid'
import { view } from '../config'
import { drawPortrait, playerSlot, portraits, type Portrait } from './kavics'
import { aim, lane } from '../simulation/lasers'
import { drawBeams, drawCharge, drawCrosshair, drawTargetLine } from './laser'
import { movementProgress } from './movement'
import { drawOrderLabels, drawOrderRoutes, patrolArrow } from './orderMap'
import type { MappedOrder } from '../commands/orderMap'
import { cells, type Cell } from '../board'
import { backdrop, base, boardPoint, ownerColor, ctx as c, dot, line, playerColor, selectionGlow, hulls } from './arena'
import { trace, type Pilot, type Run } from '../simulation/sandbox'
import type { Preview } from '../commands/sandbox'
export function displayedFacing(ship: Pilot, rotation: number) {
  return ship.awaitingHeading ? 1.5 : ship.facing / rotation
}

function shipIcon(ink: string, heading: number, hull: Path2D, pig?: Portrait, highlight?: string, loss = 0) {
  c.save()
  drawMarker(ink, loss, highlight)
  if (pig) {
    drawPortrait(c, pig, heading, ink)
  } else {
    c.rotate(Math.PI / 2 - heading)
    c.scale(0.008, 0.008)
    c.fillStyle = backdrop(ink)
    c.fill(hull)
  }
  c.restore()
}

function drawId(id: string, ink: string, grouped = false, outline = backdrop(ink)) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold .46px system-ui'
  c.strokeStyle = outline
  c.lineWidth = 0.11
  c.lineJoin = 'round'
  const labelY = grouped ? -0.68 : -0.58
  c.strokeText(id, 0, labelY, 1.22)
  c.fillStyle = ink
  c.fillText(id, 0, labelY, 1.22)
}

// During a step, hit-test the ship where it was drawn, not at its departure hex.
const movingPositions = new Map<Pilot, Cell>()

export function boardEntity(run: Run, event: MouseEvent, cell: Cell) {
  const { x, y } = boardPoint(event)
  const ship = run.ships.findLast(u => {
    const pos = movingPositions.get(u)
    return pos ? Math.hypot(x - pos.x, y - pos.y) <= .81 : u.p === cell
  })
  if (ship) return { ship, id: run.label(ship) }
  const rock = run.layout.rocks.indexOf(cell.i)
  if (rock >= 0 && run.rockEnergy(cell.i)) return { id: run.layout.objectIds![rock] }
}

const classHulls = new Map(Object.entries(shipPaths).map(([name, path]) => [name, new Path2D(path)]))

type EditorPreview = { type?: string; player?: number | null; from?: number; blocked: boolean }

export function draw(run: Run, preview: Preview, hover?: Cell, mapped: MappedOrder[] = [], useProfiles = false, editing?: EditorPreview, spectator = false) {
  function icon(owner: number, heading: number, type?: string, highlight?: string, loss = 0) {
    const slot = playerSlot(run.roster, owner)
    const portrait = useProfiles ? portraits[slot % portraits.length] : undefined
    const pig = portrait?.image.naturalWidth ? portrait : undefined
    shipIcon(ownerColor(owner), heading, classHulls.get(type ?? '') ?? hulls[0], pig, highlight, loss)
    return pig
  }
  base([], [])
  drawWrecks(run)
  movingPositions.clear()
  // Setup hit tests use the occupied hex, even halfway through a committed step.
  const progress = editing ? new Map<Pilot, number>() : movementProgress(run)
  if (!editing) gridLights(c, run, progress)
  const displayedOrders = editing || spectator ? [] : run.fleet
  function position(u: Pilot) {
    const to = u.action?.to
    const f = progress.get(u)
    if (!to || !f) return u.p
    return { ...u.p, x: u.p.x + (to.x - u.p.x) * f, y: u.p.y + (to.y - u.p.y) * f }
  }
  const digits = preview.overlay && preview.match?.startsWith('H') ? preview.match.slice(1) : ''
  const dimmed = new Set<number>()
  if (digits || preview.fireHexes || preview.path?.endsWith('Travel Hex') || preview.match === 'H') {
    // Movement orders cannot use asteroid hexes as waypoints. Lasers can target them.
    const rocks = new Set(run.rocks)
    c.save()
    c.beginPath()
    for (const cell of cells) {
      const unavailable = preview.fireHexes ? !preview.fireHexes.has(cell.i) : rocks.has(cell.i)
      if (!unavailable && String(cell.i + 1).startsWith(digits)) continue
      dimmed.add(cell.i)
      hexOutline(c, cell)
    }
    c.fillStyle = '#01061265'
    c.fill()
    c.restore()
  }
  if (preview.fireHexes) {
    for (const i of preview.fireHexes) {
      if (!dimmed.has(i)) dot(cells[i].x, cells[i].y, 0.81, '#62e1ff30')
    }
  }
  const paths: VisibleRoute[] = [...mapped]
  const inspected = new Set(mapped.map((order) => order.ship))
  for (const u of displayedOrders) {
    const member = preview.groupMembers?.includes(u.id)
    if (u.report && !mapped.some(order => order.ship === u.id && order.index === 0)) {
      const current = u.queue[0]
      if (current) {
        const { route } = trace(u, [current])
        paths.push({ start: u.p, route })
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
    if (!u.report || draft) paths.push({ start: u.p, route })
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
  if (!editing && !spectator) drawRouteWaves(c, paths)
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
  const objects = run.objects
  for (const [index, i] of run.rocks.entries()) {
    const { x, y } = cells[i]
    c.save()
    if (editing?.from === i) c.globalAlpha = 0.4
    const id = objects[index]
    asteroid(Number(id.slice(1)), x, y)
    c.translate(x, y)
    if (preview.asteroidChoices) drawId(id, preview.follow ? '#fff39c' : '#ffffff')
    c.restore()
  }
  for (const u of run.ships) {
    if (editing?.from === u.p.i && hover !== u.p) continue
    const pos = position(u)
    if (pos !== u.p) movingPositions.set(u, pos)
    const { x, y } = pos
    c.save()
    c.translate(x, y)
    const own = !spectator && u.owner === run.active
    const id = editing || spectator ? u.id : run.label(u)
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
    const highlight = sender ? '#ffe378' : own && (u.report || firing.has(u)) ? '#ff9672'
      : preview.u === u || preview.follow ? '#ffe09b' : undefined
    const heading = Math.PI * displayedFacing(u, run.laser.rotation) / 3
    const pig = icon(u.owner, heading, u.type, highlight, 1 - u.hull / u.maxHull)
    if (own) drawCharge(u)
    const groups = own ? [...run.groups].filter(([, g]) => g.members.includes(id)).map(([key]) => key) : []
    drawId(id, pig ? '#ffffff' : backdrop(ink), groups.length > 0, pig ? '#071326' : ink)
    if (groups.length) {
      const label = groups.join(' ')
      c.font = 'bold .29px system-ui'
      c.strokeText(label, 0, -0.33, 1.25)
      c.fillText(label, 0, -0.33, 1.25)
    }
    // Paired left/right gauges leave the nose and group labels clear.
    for (const [x, fraction, color] of [
      [-0.62,u.hull/u.maxHull,u.hull<=u.maxHull/4?'#ff785f':'#88f2b0'],
      [0.62,u.shield/(u.maxShield || 1),'#71bcff'],
    ] as const) {
      c.fillStyle = '#081424'
      c.fillRect(x - 0.09, -0.36, 0.18, 0.72)
      c.fillStyle = '#374962'
      c.fillRect(x-0.052,-0.32,0.104,0.64)
      c.fillStyle = color
      c.fillRect(x-0.052,0.32-fraction*0.64,0.104,fraction*0.64)
    }
    c.font = 'bold .4px system-ui'
    const scanned = preview.sensorContact?.id === id
    if (own || scanned) {
      const energy = scanned || u.weapons.length || u.charge ? u.e + ' | ' + u.charge : String(u.e)
      const energyY = 0.58
      const low = u.e <= 5
      c.strokeStyle = pig || low ? '#071326' : ink
      c.lineWidth = 0.095
      c.strokeText(energy, 0, energyY, 1.32)
      c.fillStyle = low ? '#ff9672' : pig ? '#fff' : backdrop(ink)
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
    const raised = new Set<number>()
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
    c.lineJoin = 'round'
    for (const p of cells) {
      if (preview.fireHexes && !preview.fireHexes.has(p.i)) continue
      const dim = dimmed.has(p.i)
      const hit = digits && !dim
      c.globalAlpha = dim ? .24 : 1
      c.shadowBlur = dim ? 0 : 3
      c.font = '800 ' + (hit ? style.matchFontSize : style.fontSize) + 'px system-ui'
      const label = String(p.i + 1)
      const occupied = ships.has(p.i) || rocks.has(p.i)
      const y = p.y * 32 - (!occupied && raised.has(p.i) ? 17 : 0)
      if (occupied) {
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
    if (!editing.blocked && editing.player !== undefined) {
      c.globalAlpha = 0.75
      if (editing.player) {
        icon(editing.player, Math.PI / 2, editing.from === undefined ? editing.type : run.ships.find(u => u.p.i === editing.from)?.type)
      } else {
        const serial = editing.from === undefined
          ? (run.layout.lastRock ?? run.layout.rocks.length) + 1
          : Number(objects[run.rocks.indexOf(editing.from)].slice(1))
        asteroid(serial, 0, 0)
      }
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
