import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/commands/sandbox'
import { Run, fresh } from '../src/simulation/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { cells } from '../src/board'

function restore(run: Run) {
  return decodeRun(encodeRun(run), structuredClone(run.layout))
}

test('mid-flight and interrupted orders continue identically after restore', () => {
  for (const command of ['S1 E 4, S1 NW', 'S1 p H92 H94', 'S1 m H92']) {
    const run = new Run(fresh())
    parse(run, command).commit!()
    run.advance(600)
    if (command.includes('NW')) parse(run, 'S1 W!').commit!()
    const saved = restore(run)
    assert.equal(saved.ships[0].p, cells[run.ships[0].p.i])
    for (let i = 0; i < 15; i++) {
      run.advance(500)
      saved.advance(500)
      assert.equal(encodeRun(saved), encodeRun(run))
    }
  }
})

test('restored reports retain active queue references and cooldowns', () => {
  const layout = fresh()
  layout.rocks.push(layout.ships[0].i + 1)
  const run = new Run(layout)
  parse(run, 'S1 E').commit!()
  run.advance(4000)
  const saved = restore(run)
  const report = saved.reports[0]
  assert.equal(report.ship, saved.ships[0])
  assert.equal(report.order, saved.ships[0].queue[0])
  parse(saved, 'A1 wait').commit!()
  assert.equal(saved.reports.length, 0)
  assert.deepEqual(restore(saved).released, saved.released)
})

test('incompatible layouts and malformed saves are rejected', () => {
  const run = new Run(fresh())
  const data = JSON.parse(encodeRun(run))
  data.ships[0].action.at = 0
  assert.throws(() => decodeRun(JSON.stringify(data), fresh()))
  assert.throws(() => decodeRun(encodeRun(run), { ...fresh(), rocks: [1] }))
})

test('legacy notifications and reuse timers load as alerts', () => {
  const layout = fresh()
  layout.rocks.push(layout.ships[0].i + 1)
  const run = new Run(layout)
  parse(run, 'S1 E').commit!()
  run.advance(4000)
  const data = JSON.parse(encodeRun(run))
  data.ships[0].report.ref = 'N1'
  data.released = [['N2', 4000]]
  const saved = decodeRun(JSON.stringify(data), layout)
  assert.equal(saved.reports[0].ref, 'A1')
  assert.equal(saved.released.get('A2'), 4000)
  parse(saved, 'a1w').commit!()
  assert.equal(saved.reports.length, 0)
})

test('obstacle alerts count running time across speed changes, pauses and saves', () => {
  const layout = fresh()
  layout.rocks.push(88)
  layout.ms = 1000
  const run = new Run(layout)
  parse(run, 'S1 E').commit!()
  run.advance(1900)
  run.paused = true
  run.advance(60000)
  const saved = restore(run)
  saved.paused = false
  saved.layout.ms = 1500
  saved.advance(1999)
  assert.equal(saved.reports.length, 0)
  saved.advance(1)
  assert.match(saved.reports[0].text, /waiting for 4 sec at H88.*asteroid.*H89/)
  assert.equal(saved.ships[0].e, 400)
})
