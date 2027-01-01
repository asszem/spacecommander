import assert from 'node:assert/strict'
import test from 'node:test'
import { cells } from '../src/board'
import { fresh, Run } from '../src/simulation/sandbox'
import { moveCursor, VisualMode } from '../src/ui/visualMode'

test('visual cursor stays on the board and reverses vertical hex steps', () => {
  const first = cells[0]
  const last = cells.at(-1)!
  for (const key of ['h', 'k']) assert.equal(moveCursor(first, key), first)
  for (const key of ['j', 'l']) assert.equal(moveCursor(last, key), last)
  assert.equal(moveCursor(moveCursor(first, 'j'), 'k'), first)
})

test('keyboard directions use the same columns as hjkl and reversible diagonal steps', () => {
  const origin = cells[Math.floor(cells.length / 2)]
  for (const [digit, letter] of [['4', 'h'], ['6', 'l'], ['2', 'j'], ['8', 'k']])
    assert.equal(moveCursor(origin, digit), moveCursor(origin, letter))
  for (const [digit, opposite] of [['7', '3'], ['9', '1']]) {
    const next = moveCursor(origin, digit)
    assert.ok(next.y < origin.y)
    assert.equal(next.x < origin.x, digit === '7')
    assert.equal(moveCursor(next, opposite), origin)
  }
  assert.equal(moveCursor(cells[0], '7'), cells[0])
})

test('visual locks use observer labels, live asteroids and unambiguous names', () => {
  const run = new Run(fresh())
  run.paused = true
  run.editPlayer('Anna', '#ffff00')
  run.addShip(91, 2)
  run.addShip(89)
  run.fleet[0].name = 'Orion'
  run.fleet[1].name = 'Oriole'
  run.layout.rocks.push(85)
  run.layout.objectIds!.push('O7')
  const mode = new VisualMode(run, '')
  assert.equal(mode.lookup(run, 's').lock, undefined)
  assert.equal(mode.lookup(run, 'ori').lock, undefined)
  for (const [query, id] of [['S Orion', 'S1'], ['Oriole', 'S2'], ['ship 1', 'S1'], ['c', 'C1'], ['Contact1', 'C1'], ['Object 7', 'O7'], ['o', 'O7'], ['o7', 'O7']]) {
    assert.equal(mode.lookup(run, query).lock?.id, id)
    assert.equal(mode.lookup(run, query).lock?.p, run.entity(id))
  }
  run.asteroids[85] = 0
  assert.equal(mode.lookup(run, 'O7').lock, undefined)
})
