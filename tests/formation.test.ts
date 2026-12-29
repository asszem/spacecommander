import test from 'node:test'
import assert from 'node:assert/strict'
import { cells, neighbors } from '../src/board'
import { parse } from '../src/commands/sandbox'
import { Run, fresh } from '../src/simulation/sandbox'
import { encodeRun, decodeRun } from '../src/simulation/navigationSave'

function move(indices: number[], rocks: number[] = []) {
  const ships = indices.map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 }))
  const run = new Run({ ...fresh(), ships, rocks })
  parse(run, 'g1aa, g1mh88').commit!()
  return run
}

function checkArrival(run: Run) {
  run.advance(30000)
  const positions = run.ships.map((ship) => ship.p)
  assert.equal(new Set(positions).size, run.ships.length)
  assert.ok(positions.includes(cells[87]))
  assert.ok(positions.every((p) => p === cells[87] || neighbors[87].includes(p)))
  assert.ok(run.ships.every((u) => !u.queue.length && !u.report))
}

test('earliest arrival takes the center and others find open neighbors', () => {
  const run = move([83, 86, 90, 92], [71, 72])
  checkArrival(run)
  assert.equal(run.ships[1].p, cells[87])
  checkArrival(move([87, 86, 85]))
  checkArrival(move([80, 86, 88, 72, 71, 103, 104]))
  checkArrival(move([80, 82, 84, 86, 88, 90, 92]))
})

test('only one ship starts the final step and the claim survives reload', () => {
  const run = move([86, 88, 72, 71, 103, 104])
  assert.equal(run.ships.filter((u) => u.action?.to === cells[87]).length, 1)
  const saved = decodeRun(encodeRun(run), run.layout)
  checkArrival(saved)
})

test('later arrivals stay adjacent even after the first ship moves on', () => {
  const run = move([86, 80])
  parse(run, 'S1 E 2').commit!()
  run.advance(2000)
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(20000)
  assert.equal(saved.ships[0].p, cells[89])
  assert.ok(neighbors[87].includes(saved.ships[1].p))
  assert.equal(saved.ships[1].queue.length, 0)
})

test('an unreachable perimeter raises an alert and preserves the order', () => {
  const run = move([87, 80], neighbors[87].map((p) => p.i))
  assert.equal(run.reports.length, 0)
  run.advance(3000)
  assert.match(run.ships[1].report!.text, /free hex next to H88/)
  assert.equal(run.ships[1].queue[0].goal, cells[87])
})

function groupRoute(indices: number[], command: string, rocks: number[] = []) {
  const ships = indices.map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 }))
  const run = new Run({ ...fresh(), ships, rocks })
  parse(run, 'g1aa, ' + command).commit!()
  return run
}

test('head-on group patrols exchange occupied waypoints atomically across reload', () => {
  const run = groupRoute([86, 87], 'g1ph87h88')
  run.advance(500)
  const saved = decodeRun(encodeRun(run), run.layout)
  for (const game of [run, saved]) {
    game.advance(1500)
    assert.deepEqual(game.ships.map((u) => [u.p.i, u.e]), [[87, 99], [86, 99]])
    game.advance(40000)
    assert.equal(game.events.length, 0)
    assert.ok(game.ships.every((u) => u.e < 70))
  }
  assert.equal(encodeRun(saved), encodeRun(run))
})

test('crowded group patrols keep visiting both waypoints without collisions or lost orders', () => {
  const run = groupRoute([87, 88, 89, 90, 91, 92, 93], 'g1ph87h89')
  const visited = run.ships.map(() => new Set<number>())
  for (let i = 0; i < 600; i++) {
    run.advance(100)
    assert.equal(new Set(run.ships.map((u) => u.p)).size, 7)
    for (const [j, u] of run.ships.entries()) {
      if (i >= 300) visited[j].add(u.p.i)
      const order = u.queue[0]
      assert.equal(order.path?.length, order.marks?.length)
      assert.equal(order.trail?.length, order.past?.length)
    }
  }
  assert.equal(run.events.length, 0)
  assert.ok(visited.every((seen) => seen.has(86) && seen.has(88)))
})

test('a group column advances through a narrow corridor without leaving a ship behind', () => {
  const rocks = cells.filter((p) => p.i < 82 || p.i > 89).map((p) => p.i)
  const run = groupRoute([84, 83, 82], 'g1me5', rocks)
  run.advance(10000)
  assert.deepEqual(run.ships.map((u) => u.p.i), [89, 88, 87])
  assert.equal(run.events.length, 0)
})

test('an immovable group member gets a longer retry window than the asteroid blocking it', () => {
  const run = groupRoute([87, 86], 'g1me1', [88])
  run.advance(5000)
  assert.ok(run.ships[0].report)
  assert.equal(run.ships[1].report, undefined)
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(24999)
  assert.equal(saved.ships[1].report, undefined)
  saved.advance(1)
  assert.match(saved.ships[1].report!.text, /S1 is blocking H88/)
  assert.equal(saved.ships[1].queue[0].left, 1)
  saved.advance(10000)
  assert.equal(saved.events.length, 1)
})

test('a full group perimeter gets the longer window and resumes when a member moves away', () => {
  const run = move([87, 86, 88, 72, 71, 103, 104, 80])
  run.advance(4000)
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(5000)
  assert.equal(saved.reports.length, 0)
  parse(saved, 'S2 W 2').commit!()
  saved.advance(10000)
  assert.equal(saved.ships[7].p, cells[86])
  assert.equal(saved.ships[7].queue.length, 0)
  assert.equal(saved.events.length, 0)
})
