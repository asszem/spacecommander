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
  for (const command of ['S1 NTE 4, S1 NTNW', 'S1 Np H92 H94', 'S1 NT H92']) {
    const run = new Run(fresh())
    parse(run, command).commit!()
    run.advance(600)
    if (command.includes('NW')) parse(run, 'S1 NTW!').commit!()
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
  parse(run, 'S1 NTE').commit!()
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
  parse(run, 'S1 NTE').commit!()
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
  parse(run, 'S1 NTE').commit!()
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
  assert.equal(saved.ships[0].e, 100)
})

function blockedShip() {
  const layout = fresh()
  layout.ms = 1000
  layout.rocks.push(88)
  const run = new Run(layout)
  parse(run, 'S1 NTE, S1 NTW').commit!()
  run.advance(4000)
  run.events.length = 0
  return run
}

test('Wait accepts seconds and minutes and rejects invalid intervals', () => {
  for (const [command, ms] of [
    ['A1w3s', 3000], ['A1w4sec', 4000], ['A1w1m', 60000], ['A1w2min', 120000],
    ['A1 S1 wait 5 sec', 5000], ['S1 A1 wait 2 min', 120000],
  ] as const) {
    const run = blockedShip()
    assert.match(parse(run, command).commit!(), /report back every/)
    assert.equal(run.ships[0].action?.reportEveryMs, ms)
    run.advance(ms - 1)
    assert.equal(run.events.length, 0)
    run.advance(1)
    assert.equal(run.events.length, 1)
  }
  const run = blockedShip()
  for (const invalid of ['S1NTw5s', 'A1w0s', 'A1w5', 'A1w2h', 'A1w1.5m', 'A1w9999999999999999sec'])
    assert.equal(parse(run, invalid).commit, undefined)
})

test('Wait reports repeat across pauses, speed changes and saves without reopening the alert', () => {
  const run = blockedShip()
  parse(run, 'A1w5sec').commit!()
  assert.match(parse(run, 'S1 status').commit!(), /report back every 5 seconds/)
  run.advance(2000)
  run.paused = true
  run.advance(60000)
  const saved = restore(run)
  saved.paused = false
  saved.layout.ms = 1500
  saved.advance(1999)
  assert.equal(saved.events.length, 0)
  saved.advance(1)
  assert.equal(saved.events.length, 1)
  saved.advance(6667)
  assert.equal(saved.events.length, 3)
  assert.equal(saved.reports.length, 0)
  parse(saved, 'S1 Nstop').commit!()
  saved.advance(6000)
  assert.equal(saved.events.length, 3)
})

test('Wait resumes the original queue on clearance without waiting for a reporting deadline', () => {
  for (const reply of ['A1w', 'A1w2m']) {
    const run = blockedShip()
    assert.match(parse(run, reply).commit!(), /resume automatically/)
    run.advance(30000)
    assert.equal(run.events.length, 0)
    assert.equal(run.ships[0].e, 100)
    run.layout.rocks.length = 0
    run.schedule(true)
    assert.equal(run.ships[0].action?.kind, 'move')
    assert.match(JSON.stringify(run.events), /route is clear/)
    run.advance(120000)
    assert.equal(run.ships[0].queue.length, 0)
    assert.equal(run.events.length, 1)
  }
})

test('ship names survive a saved run and still address the same ship', () => {
  const run = new Run(fresh())
  parse(run, 'S1 Mname Night Watch').commit!()
  const saved = restore(run)
  assert.equal(parse(saved, 'Swatch').sender, "S1 'Night Watch' Bridge")
})
