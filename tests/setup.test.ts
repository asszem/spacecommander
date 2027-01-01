import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Run, fresh } from '../src/simulation/sandbox'
import { enablePlayers, editHex, moveObject, migratePlayerNames, emptyGame, setupSlots, toggleSlot } from '../src/simulation/setup'
import { encodeGame, decodeGame } from '../src/ui/gameFile'
import { parse } from '../src/commands/sandbox'

function save(run: Run) {
  return encodeGame(run, { preserve: true, hexes: false, model: 0, fraction: 0, channel: '' }, () => ({
    entries: [],
    legacy: 0,
  }))
}
function restore(run: Run) {
  return decodeGame(save(run), 1).run
}
function empty() {
  const run = new Run(emptyGame(new Run(fresh())))
  run.paused = true
  return run
}

test('manual placement caps each starting fleet independently and allows replacement', () => {
  const run = empty()
  enablePlayers(run)
  const [first, second] = run.players
  for (let i = 0; i < 15; i++) assert.equal(editHex(run, i, first.id, false), undefined)
  assert.match(editHex(run, 15, first.id, false)!, /15 ships/)
  assert.equal(editHex(run, 15, second.id, false), undefined)
  assert.equal(moveObject(run, 0, 16), undefined)
  editHex(run, 16, first.id, true)
  assert.equal(editHex(run, 16, first.id, false), undefined)
  assert.equal(run.ships.length, 16)
})

test('empty map and enabled slots survive save, restart and a fresh game', () => {
  const run = empty()
  assert.equal(setupSlots(run).length, 4)
  assert.throws(() => toggleSlot(run, 0))
  toggleSlot(run, 3)
  toggleSlot(run, 1)
  toggleSlot(run, 2)
  assert.deepEqual(
    run.players.map((p) => p.id),
    [1, 3, 4, 2],
  )
  run.addShip(12)
  toggleSlot(run, 0)
  assert.equal(run.active, 3)
  const copy = restore(run)
  assert.equal(copy.ships.length, 0)
  assert.equal(setupSlots(copy)[0].name, 'Bram')
  toggleSlot(copy, 0)
  assert.equal(copy.players[0].name, 'Bram')
  assert.notEqual(copy.players[0].id, 1)
  assert.equal(new Run(copy.layout).ships.length, 0)
  assert.equal(new Run(emptyGame(copy)).players.length, 4)
})

test('placement respects occupancy, moved starting cells and contact gaps', () => {
  let run = empty()
  toggleSlot(run, 1)
  run.addShip(10)
  run.addShip(25, 2)
  run.addShip(30, 2)
  assert.ok(editHex(run, 25, null, false))

  const ship = run.ships[1]
  run.switchTo(2)
  parse(run, 'G1MAS1').commit!()
  parse(run, 'G1 NTE 2').commit!()
  run.paused = false
  run.advance(2 * run.laser.tick)
  run.paused = true
  run.switchTo(1)
  assert.notEqual(ship.p.i, 25)
  assert.ok(editHex(run, 25, 1, false))
  parse(run, 'S1NFC1').commit!()
  run.ships[0].hull = 12
  const time = run.now
  editHex(run, ship.p.i, 1, true)
  assert.equal(run.ships[0].queue.length, 0)
  assert.equal(run.crews.get(2)!.groups.get('G1')?.members.length ?? 0, 0)
  run = restore(run)
  assert.equal(run.now, time)
  assert.equal(run.ships[0].hull, 12)
  run.addShip(25, 2)
  assert.deepEqual(run.contacts, ['C2', 'C3'])
  const restart = new Run(restore(run).layout)
  assert.deepEqual(
    restart.ships.map((s) => s.id),
    ['S1', 'S2', 'S3'],
  )
  assert.deepEqual(restart.contacts, ['C2', 'C3'])
})

test('asteroid and ship removal never recycles the last ID or old damage', () => {
  const run = empty()
  run.addShip(21)
  editHex(run, 21, null, true)
  run.addShip(21)
  assert.equal(run.ships[0].id, 'S2')
  for (const i of [1, 2, 3]) editHex(run, i, null, false)
  run.asteroids[2] = 1
  editHex(run, 2, 1, true)
  editHex(run, 3, null, true)
  const copy = restore(run)
  editHex(copy, 2, null, false)
  assert.deepEqual(restore(copy).objects, ['O1', 'O4'])
  assert.equal(copy.rockEnergy(2), copy.laser.asteroid)
})

test('version 11 overflow rosters remain playable, malformed slots and numbering are rejected', () => {
  const run = empty()
  for (let i = 2; i <= 5; i++) run.editPlayer('Crew ' + i, '#00000' + i)
  const data = JSON.parse(save(run))
  data.game.rules = 11
  const legacy = decodeGame(JSON.stringify(data), 1).run
  assert.equal(setupSlots(legacy).length, 5)
  toggleSlot(legacy, 4)
  assert.equal(setupSlots(restore(legacy)).length, 4)
  const bad = empty()
  setupSlots(bad)
  bad.roster.disabled![0].index = 4
  assert.throws(() => restore(bad))
  bad.roster.disabled = []
  bad.layout.lastRock = -1
  assert.throws(() => restore(bad))
})

test('deleting a weapon target clears its pending shots, without a combat loss report', () => {
  const run = empty()
  toggleSlot(run, 1)
  run.addShip(88)
  run.addShip(90, 2)
  run.ships[0].facing=300 // Still turning, before commitment.
  parse(run, 'S1WF5TC1').commit!()
  assert.equal(run.ships[0].weapons[0].target, 'C1')
  editHex(run, 90, 2, true)
  assert.equal(run.ships[0].weapons.length, 0)
  assert.doesNotMatch(JSON.stringify(run.crews.get(2)!.events), /destroyed/)
  run.addShip(90, 2)
  assert.deepEqual(restore(run).contacts, ['C2'])
})

test('dragging moves the original ship and asteroid with their identity, damage and orders', () => {
  const run = empty()
  toggleSlot(run, 1)
  run.addShip(10)
  run.addShip(25, 2)
  editHex(run, 40, null, false)
  run.asteroids[40] = 17
  run.switchTo(2)
  const ship = run.ships[1]
  ship.hull = 42
  parse(run, 'S1NTH29').commit!()
  run.paused = false
  run.advance(100)
  run.paused = true
  run.switchTo(1)
  const before = save(run)
  for (const to of [-1, 10, 40]) assert.ok(moveObject(run, 25, to))
  assert.deepEqual(JSON.parse(save(run)).game, JSON.parse(before).game)
  assert.equal(moveObject(run, 25, 60), undefined)
  assert.equal(moveObject(run, 40, 61), undefined)
  assert.equal(run.ships[1], ship)
  const loaded = restore(run)
  assert.equal(loaded.ships[1].p.i, 60)
  assert.equal(loaded.ships[1].hull, 42)
  assert.equal(loaded.ships[1].queue[0].goal?.i, 28)
  assert.equal(loaded.rockEnergy(61), 17)
  assert.equal(loaded.rockEnergy(40), run.laser.asteroid)
  for (const game of [loaded, new Run(loaded.layout)]) {
    assert.equal(game.entity('C1')?.i, 60)
    assert.equal(game.entity('O1')?.i, 61)
  }
  loaded.paused = false
  loaded.advance(10 * loaded.laser.tick)
  assert.equal(loaded.ships[1].p.i, 28)
})

test('saved placeholder names migrate once, without overwriting custom or conflicting names', () => {
  const run = empty()
  const slots = setupSlots(run)
  delete run.roster.namedSlots
  slots[0].name = 'Captain'
  slots[1].name = 'Player 2'
  slots[2].name = 'Pickard'
  slots[3].name = 'Player 4'
  toggleSlot(run, 1)
  const copy = restore(run)
  assert.ok(migratePlayerNames(copy))
  assert.deepEqual(setupSlots(copy).map(s => s.name), ['Bram', 'Ozzel', 'Pickard', 'Player 4'])
  copy.player.name = 'Captain'
  const saved = restore(copy)
  assert.equal(migratePlayerNames(saved), false)
  assert.equal(saved.player.name, 'Captain')
})

test('New Game resets enabled and disabled names by slot, keeping colors and ownership', () => {
  const run = empty()
  toggleSlot(run, 2)
  const slots = setupSlots(run)
  const defaults = slots.map(slot => slot.name)
  slots.forEach((slot, index) => { slot.name = 'Custom ' + index })
  toggleSlot(run, 0)
  const next = new Run(emptyGame(run))
  assert.deepEqual(setupSlots(next).map(slot => slot.name), defaults)
  assert.equal(next.player.name, defaults[2])
  assert.equal(next.player.color, slots[2].color)
  assert.equal(run.player.name, 'Custom 2')
})

test('older rosters regain all four slots without replacing active crews', () => {
  const run = empty()
  toggleSlot(run, 2)
  toggleSlot(run, 0)
  const crew = run.crew
  const player = run.player
  setupSlots(run)[0].name = player.name
  setupSlots(run)[0].color = player.color
  assert.ok(enablePlayers(run))
  assert.equal(run.players.length, 4)
  assert.equal(run.players[2], player)
  assert.equal(run.crew, crew)
  assert.equal(enablePlayers(run), false)
  assert.deepEqual(restore(run).players, run.players)
})
