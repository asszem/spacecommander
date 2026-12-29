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
