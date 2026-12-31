import { view } from '../config'
import { cells } from '../board'
import { clearLostTargets, removeLost } from './destruction'
import { foldName, identity, suggestColor, type DisabledSlot, type Player } from './players'
import { fresh, type Run } from './sandbox'

export function emptyGame(run: Run) {
  const roster = structuredClone(run.roster)
  for (const player of roster.players) {
    player.contacts = []
    delete player.lastShip
  }
  return { ...fresh(), ms: run.layout.ms, ships: [], roster }
}

// Enabled players stay in slot order. Only disabled slots need separate storage.
export function setupSlots(run: Run) {
  const slots: (Player | DisabledSlot)[] = [...run.players]
  const disabled = (run.roster.disabled ??= [])
  for (const slot of disabled.sort((a, b) => a.index - b.index)) slots.splice(slot.index, 0, slot)
  while (slots.length < view.playerNames.length) {
    const index = slots.length
    const base = view.playerNames[index]
    let name = base
    for (let n = 2; slots.some((s) => foldName(s.name) === foldName(name)); n++) name = base + ' ' + n
    const slot = { index, name, color: suggestColor(slots) }
    disabled.push(slot)
    slots.push(slot)
  }
  return slots
}

export function toggleSlot(run: Run, index: number) {
  if (!run.paused) throw Error('Pause before editing.')
  const slots = setupSlots(run)
  const slot = slots[index]
  if ('id' in slot) {
    run.batch(() => {
      run.removePlayer(slot.id)
      clearLostTargets(run)
    })
    if (index < view.playerNames.length)
      run.roster.disabled!.push({ index, name: slot.name, color: slot.color })
  } else {
    const player = run.editPlayer(slot.name, slot.color)
    run.roster.disabled = run.roster.disabled!.filter((s) => s !== slot)
    run.players.pop()
    run.players.splice(slots.slice(0, index).filter((s) => 'id' in s).length, 0, player)
  }
}

// A null owner selects neutral asteroids.
export function editHex(run: Run, i: number, owner: number | null, remove: boolean) {
  if (!run.paused || !cells[i] || (!remove && owner !== null && !run.crews.has(owner)))
    return 'Invalid placement.'
  const layout = run.layout
  const ship = run.ships.find((u) => u.p.i === i)
  const rock = layout.rocks.indexOf(i)
  if (remove) {
    if (!ship && (rock < 0 || !run.rockEnergy(i))) return
    if (ship) {
      const player = run.players.find((p) => p.id === ship.owner)!
      player.lastShip ??= layout.ships.filter((s) => (s.owner ?? 1) === ship.owner).length
      layout.ships = layout.ships.filter((s) => identity(s) !== identity(ship))
      ship.hull = 0
      removeLost(run, false)
    } else {
      layout.lastRock ??= layout.rocks.length
      layout.rocks.splice(rock, 1)
      layout.objectIds!.splice(rock, 1)
      delete run.asteroids[i]
    }
    clearLostTargets(run)
  } else {
    const problem = destinationError(run, i)
    if (problem) return problem
    if (owner !== null) return run.addShip(i, owner)
    layout.lastRock = (layout.lastRock ?? layout.rocks.length) + 1
    layout.rocks.push(i)
    layout.objectIds!.push('O' + layout.lastRock)
  }
  run.schedule(true)
}

export function destinationError(run: Run, i: number, from?: number) {
  if (!cells[i]) return 'Choose a hex on the map.'
  if (run.ships.some((s) => s.p.i === i) || run.rocks.includes(i)) return 'This hex is occupied.'
  const moving = run.ships.find((s) => s.p.i === from)
  if (
    run.layout.rocks.includes(i) ||
    run.layout.ships.some((s) => s.i === i && (!moving || identity(s) !== identity(moving)))
  )
    return 'Reserved starting hex. Choose another hex.'
}

export function moveObject(run: Run, from: number, to: number) {
  if (!run.paused) return 'Pause before editing.'
  if (from === to) return
  const problem = destinationError(run, to, from)
  if (problem) return problem
  const ship = run.ships.find((s) => s.p.i === from)
  if (ship) {
    const start = run.layout.ships.find((s) => identity(s) === identity(ship))!
    start.i = to
    ship.p = cells[to]
    run.resolveReport(ship, 'Moved in Game Setup')
    // A drag replaces the unfinished step. Keep the orders but rebuild routes from the new hex.
    ship.action = undefined
    ship.heading = ship.vertical = ship.next = undefined
    if (ship.interrupt) {
      ship.queue.splice(0, 1, ...ship.interrupt)
      ship.interrupt = undefined
    }
    for (const order of [...ship.queue, ...(ship.personal?.queue ?? [])]) {
      if (!order.path) continue
      if (!order.goal && !order.follow && !order.patrol) order.goal = order.path.at(-1)
      order.path = undefined
    }
  } else {
    const index = run.layout.rocks.indexOf(from)
    if (index < 0 || !run.rockEnergy(from)) return 'Choose a ship or asteroid.'
    run.layout.rocks[index] = to
    if (run.asteroids[from] !== undefined) run.asteroids[to] = run.asteroids[from]
    delete run.asteroids[from]
  }
  run.schedule(true)
}
