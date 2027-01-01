import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { vectorEncounter } from './vectorEncounter'
import {
  scene,
  solution,
  entryDistance,
  cast,
  spacing,
  withinRange,
  rockRadius,
} from '../src/simulation/geometry'
import { match, uniformBalance, validBalance, validateConfig } from '../src/config'
import { generateScenario, scenarioCode } from '../src/simulation/scenario'
import { trackingDeadline } from '../src/simulation/tracking'
import { width, height } from '../src/board'

function send(r: Run, text: string) {
  const cmd = parse(r, text)
  assert.ok(cmd.commit, text + ' ' + cmd.text)
  return cmd.commit()
}
function duel(i = 57) {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i, e: 100 })
  return new Run(layout)
}
test('vector tangent, near miss and origin contact', () => {
  const start = { x: 0, y: 0 },
    direction = { x: 1, y: 0 }
  assert.equal(entryDistance(start, direction, { x: 2, y: 1 }, 1), 2)
  assert.equal(entryDistance(start, direction, { x: 2, y: 1.00001 }, 1), Infinity)
  assert.equal(entryDistance(start, direction, { x: -0.5, y: 0 }, 1), 0)
})
test('off-axis preview, launch lock, save and precise first contact', () => {
  const r = duel()
  const u = r.ships[0]
  const preview = solution(scene(r), u, { target: 'S2', key: 'S2' })
  assert.equal(preview.contact.id, 'S2')
  send(r, 'S1WFS2')
  r.advance(Math.abs(u.rotation))
  assert.ok(u.weapons[0].fireAt)
  const copy = decodeRun(encodeRun(r), structuredClone(r.layout))
  for (const game of [r, copy]) {
    game.advance(game.laser.launch)
    assert.deepEqual(game.beams[0].to, preview.contact.p)
    assert.equal(game.beams[0].hit, 'S2')
  }
})

test('three moving captains track during recharge and replay independently of frame sizes, viewers and reloads', () => {
  function play(frame: number, restore: boolean) {
    let r = vectorEncounter()
    const advanceTo = (end: number) => {
      while (r.now < end) r.advance(Math.min(end - r.now, frame))
    }
    r.paused = false
    advanceTo(153)
    assert.equal(r.fleet[1].charge, 0)
    assert.ok(r.fleet.every((u) => u.facing !== 300 && u.weapons[0].target === ''))
    if (restore) {
      r.switchTo(2)
      r = decodeRun(encodeRun(r), structuredClone(r.layout))
    }
    advanceTo(641)
    assert.equal(r.ships[2].weapons[0].fireAt, 680)
    if (restore) {
      r = decodeRun(encodeRun(r), structuredClone(r.layout))
      r.switchTo(1)
      r.paused = true
      r.advance(2000)
      assert.equal(r.now, 641)
      r.paused = false
    }
    advanceTo(1100)
    assert.deepEqual(
      r.beams.map((b) => [b.source, b.at, b.struck]),
      [
        ['S3', 680, 'S1@2'],
        ['S1', 880, 'S1@2'],
        ['S2', 1080, 'S1@2'],
      ],
    )
    assert.equal(trackingDeadline(r), Infinity)
    const beams = r.beams.slice()
    advanceTo(4500)
    assert.equal(r.completedOrders, 7)
    return { beams, ships: r.ships }
  }
  assert.deepEqual(play(17, true), play(5000, false))
})

test('fixed bearings and range boundaries use physical distance, with no beam cutoff', () => {
  const r = new Run(fresh()),
    u = r.ships[0],
    world = scene(r)
  for (let i = 0; i < 6; i++) {
    const { p } = cast(world, u, i * r.laser.rotation)
    assert.ok(Math.min(Math.abs(p.x), Math.abs(p.y), Math.abs(p.x - width), Math.abs(p.y - height)) < 1e-8)
  }
  assert.ok(withinRange({ x: 0, y: 0 }, { x: spacing * 3, y: 0 }, 3))
  assert.ok(!withinRange({ x: 0, y: 0 }, { x: spacing * 3 + 0.001, y: 0 }, 3))
  r.layout.rocks.push(93)
  r.layout.objectIds!.push('O1')
  assert.match(parse(r, 'S1WFO1').text, /Out of range/)
  send(r, 'S1WFH89')
  r.advance(80)
  assert.equal(r.beams[0].struck, 'O1')
  assert.ok(Math.abs(r.beams[0].to.x - r.ships[0].p.x - 6 * spacing + rockRadius) < 1e-8)
  r.asteroids[93] = 0
  assert.equal(cast(scene(r), u, 0).p.x, width)
})

test('presets, VC7 snapshots, VC6 defaults and rejected unsafe inputs', () => {
  assert.throws(() => validateConfig({ ...match, balance: 'invalid' }))
  const rows = uniformBalance()
  assert.ok(validBalance(rows))
  rows.Scout.travel = 0
  assert.ok(!validBalance(rows))
  rows.Scout.travel = 136
  const r = new Run(fresh())
  const code = scenarioCode(100, 1, match.scenario, rows)
  const layout = generateScenario(r, code)
  rows.Scout.travel = 100
  assert.equal(layout.balance!.Scout.travel, 136)
  const old = generateScenario(r, code.replace('VC7', 'VC6').replace(/B[.0-9-]+$/, ''))
  assert.deepEqual(old.balance, uniformBalance())
  assert.deepEqual(old.ships, layout.ships)
  assert.deepEqual(old.rocks, layout.rocks)
  delete rows.Fighter
  assert.ok(!validBalance(rows))
})

test('locked shots reject interruption and migrate a v15 deadline with no second payment', () => {
  const r = duel(90)
  send(r, 'S1WFS2P10')
  for (const order of ['S1WD', 'S1WQ1D', '!S1WC10', '!S1Status', 'S1!']) {
    const cmd = parse(r, order)
    assert.match(cmd.commit?.() ?? cmd.text, /committed/)
  }
  r.advance(13)
  const saved = JSON.parse(encodeRun(r))
  saved.ships[0].weapons[0].bearing = 300
  assert.throws(() => decodeRun(JSON.stringify(saved), structuredClone(r.layout)))
  delete saved.ships[0].weapons[0].bearing
  delete saved.layout.balance
  saved.rules = 15
  const migrated = decodeRun(JSON.stringify(saved), structuredClone(saved.layout))
  migrated.advance(67)
  assert.equal(migrated.beams[0].at, 80)
  assert.equal(migrated.fleet[0].charge, 10)
  assert.equal(migrated.fleet[0].weapons.length, 0)
})

test('leaving range drops lock without spending, Wait reacquires without changing course', () => {
  const r = duel(92)
  const u = r.fleet[0]
  u.facing = 600
  send(r, 'S1WFS2')
  send(r, 'S2NTE')
  r.advance(900)
  assert.equal(u.weapons[0].waiting, 'Out of range')
  assert.equal(u.charge, 20)
  assert.equal(r.reports.length, 1)
  send(r, 'A1W')
  send(r, 'S2NTW')
  r.advance(900)
  assert.equal(r.reports.length, 0)
  assert.equal(u.queue.length, 0)
  assert.equal(u.weapons[0].waiting, undefined)
  r.advance(Math.abs(u.rotation) + r.laser.launch)
  assert.equal(r.beams[0].hit, 'S2')
  assert.equal(u.charge, 0)
})

test('coincident contacts resolve by stable key and friendly blind fire waits', () => {
  const r = duel(88)
  const u = r.fleet[0]
  const world = scene(r)
  const second = world.bodies.get('S2')!
  const rock = { ...second, key: 'O1', ship: undefined }
  world.bodies.set('O1', rock)
  assert.equal(cast(world, u, 0).id, 'O1')
  world.bodies.delete('S2')
  world.bodies.set('S2', second)
  assert.equal(cast(world, u, 0).id, 'O1')
  send(r, 'S1WFE')
  assert.deepEqual(r.reports[0].choices, ['Wait', 'Cancel'])
  send(r, 'A1W')
  r.advance(500)
  assert.equal(r.beams.length, 0)
  assert.equal(u.charge, 20)
  send(r, 'S2NTNE')
  r.advance(900)
  assert.equal(r.beams.length, 1)
  assert.equal(r.beams[0].hit, undefined)
})

test('a destroyed target cannot recall another committed shot', () => {
  const r = duel(90)
  r.paused = true
  r.addShip(74)
  r.paused = false
  const victim = r.fleet[1]
  victim.hull = 1
  victim.shield = 0
  send(r, 'S1WFS2')
  r.advance(40)
  const other = r.fleet[2]
  other.facing = solution(scene(r), other, { target: 'S2', key: 'S2' }).bearing
  send(r, 'S3WFS2')
  r.advance(40)
  assert.ok(!r.fleet.includes(victim))
  const copy = decodeRun(encodeRun(r), structuredClone(r.layout))
  copy.advance(40)
  assert.equal(copy.beams.length, 2)
  assert.equal(copy.beams[1].target, 'S2')
  assert.equal(copy.beams[1].struck, undefined)
  assert.equal(copy.fleet[1].charge, 0)
})

test('mixed speeds respect a slower leader and movement energy remains integral', () => {
  const r = new Run({ ...fresh(), ships: [] })
  r.paused = true
  r.addShip(87, 1, match.scenario.types[0])
  r.addShip(88, 1, match.scenario.types[3])
  r.paused = false
  send(r, 'S2NTE3')
  send(r, 'S1NTE3')
  for (let i = 0; i < 80; i++) {
    r.advance(50)
    const [a, b] = r.fleet
    assert.ok(a.p.i < b.p.i)
    assert.ok(r.fleet.every((u) => Number.isSafeInteger(u.e)))
  }
  assert.deepEqual(
    r.fleet.map((u) => u.p.i),
    [90, 91],
  )
})

test('dense simultaneous volley resolves each emitter exactly once', () => {
  const r = new Run({ ...fresh(), ships: [], seed: 'VOLLEY-014' })
  r.paused = true
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 6; col++) r.addShip(row * 16 + col)
  }
  for (let i = 0; i < r.ships.length; i += 2) {
    send(r, 'S' + (i + 1) + 'WFS' + (i + 2))
  }
  r.paused = false
  r.advance(80)
  assert.equal(new Set(r.beams.map((b) => b.source)).size, 30)
  assert.equal(r.beams.length, 30)
  assert.equal(
    r.beams.reduce((sum, b) => sum + b.damage, 0),
    600,
  )
  assert.equal(r.completedOrders, 30)
  assert.equal(trackingDeadline(r), Infinity)
})
