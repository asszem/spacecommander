import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { choices } from '../src/ui/completion'

function send(run: Run, s: string) {
  const p = parse(run, s)
  assert.ok(p.commit, s + ' ' + p.text)
  return p.commit()
}
test('system shortcuts never submit partial or obsolete actions', () => {
  const r = new Run(fresh())
  send(r, 'G1MAA')
  const before = encodeRun(r)
  for (const s of [
    'S1N',
    'S1W',
    'G1M',
    'S1NE3',
    'S1NS3',
    'S1FiC3P30',
    'S1QW',
    'G1Di',
    'S1MN3',
    'S1MNE3',
    'S1WFE',
    'S1WCP400',
    'S1FFE',
    'S1NTE, S1W, E',
    'S1E',
    'S1N3',
    'S1 move NE 3',
  ])
    assert.equal(parse(r, s).commit, undefined, s)
  assert.equal(encodeRun(r), before)
  for (const [d, dir] of ['E', 'NE', 'NW', 'W', 'SW', 'SE', 'N', 'S'].entries()) {
    assert.deepEqual(parse(r, 'S1NT' + dir + '3').issuedOrders, [{ d, left: 3 }])
  }
  send(r, 'S1MN 123')
  assert.equal(r.ships[0].name, '123')
  r.paused = true
  r.addShip(91)
  r.paused = false
  const options = choices(r, 'S1NT', parse(r, 'S1NT')).options
  assert.deepEqual(options.map((o) => o.label), ['Direction', 'Hex', 'Target'])
  const targets = choices(r, 'S1NTT', parse(r, 'S1NTT')).options
  assert.deepEqual(targets.map((o) => o.label), ['S2'])
  const value = targets[0].value
  assert.equal(value, 'S1 Navigation Travel Target S2 ')
  for (const invalid of ['S1NTT', 'S1NTTS1', 'S1NTTH42', 'S1NTTO99', 'S1NTTNE3'])
    assert.equal(parse(r, invalid).commit, undefined, invalid)
  assert.equal(parse(r, 'S1NTTS2').issuedOrders![0].entityId, 'S2')
  assert.equal(parse(r, value).issuedOrders![0].entityId, 'S2')
  assert.ok(parse(r, value + 'Now, then rejoin').commit)
})
test('Travel Target lists asteroids and excludes the selected group members', () => {
  const layout = fresh()
  layout.rocks.push(91)
  const run = new Run(layout)
  send(run, 'G1MAA')
  const input = 'G1 Navigation Travel Target'
  const options = choices(run, input, parse(run, input)).options
  assert.deepEqual(options.map((o) => o.label), ['O1'])
  assert.ok(parse(run, options[0].value).commit)
  assert.equal(parse(run, 'S1NTTO1').issuedOrders?.[0].entityId, 'O1')
})
test('Travel offers Direction and Hex and requires a valid destination', () => {
  const run = new Run(fresh())
  const labels = (input: string) => choices(run, input, parse(run, input)).options.map((o) => o.label)
  assert.deepEqual(labels('S1NT').slice(0, 2), ['Direction', 'Hex'])
  assert.deepEqual(labels('S1NTD'), ['E', 'NE', 'NW', 'W', 'SW', 'SE', 'N', 'S'])
  for (const tail of ['D', 'D42', 'DH42', 'H', 'Hex', 'H0', 'H99999', 'Hex NE'])
    assert.equal(parse(run, 'S1NT' + tail).commit, undefined, tail)
  for (const tail of ['DNW3', 'Direction Northwest 3'])
    assert.deepEqual(parse(run, 'S1NT' + tail).issuedOrders, [{ d: 2, left: 3 }])
  for (const tail of ['H42', '42', 'Hex 42'])
    assert.equal(parse(run, 'S1NT' + tail).issuedOrders?.[0].goal?.i, 41)
})
test('completed charge survives reload, discharge and top-up use only stored points', () => {
  const run = new Run(fresh())
  send(run, 'S1 Weapons Charge Power 100')
  run.advance(100 * run.laser.charge)
  const r = decodeRun(encodeRun(run), run.layout)
  const u = r.ships[0]
  assert.deepEqual([u.e, u.charge, u.weapons.length, u.rotation], [300, 100, 0, 0])
  assert.match(send(r, 'S1WQ'), /100 stored/)
  assert.equal(parse(r, 'S1WCP99').commit, undefined)
  assert.equal(parse(r, 'S1WFEP99').commit, undefined)
  send(run, 'S1WD')
  assert.equal(run.ships[0].e, 400)
  assert.match(parse(r, 'S1WFEP130').text, /30 additional/)
  send(r, 'S1WFEP130')
  r.advance(30 * r.laser.charge + r.laser.launch)
  assert.deepEqual([u.e, u.charge, r.beams[0].power], [270, 0, 130])
})
test('partial charge, queued stored shot and navigation survive reload independently', () => {
  const run = new Run(fresh())
  send(run, 'S1NPH92, S1WCP100')
  run.advance(20 * run.laser.charge)
  send(run, 'S1WFE')
  send(run, 'S1WCP90')
  send(run, 'S1WQ3D')
  const r = decodeRun(encodeRun(run), run.layout)
  assert.equal(r.ships[0].charge, 20)
  r.advance(80 * r.laser.charge + r.laser.launch)
  assert.equal(r.beams[0].power, 100)
  assert.ok(r.ships[0].queue[0].patrol)
  assert.equal(r.ships[0].weapons.length, 0)
})
test('008 shots retain amount, pursuit and deadlines', () => {
  const r = new Run(fresh())
  r.paused = true
  r.addShip(91)
  r.paused = false
  send(r, 'S1FFS2P100')
  r.advance(70)
  const data = JSON.parse(encodeRun(r))
  data.rules = 6
  const loaded = decodeRun(JSON.stringify(data), r.layout)
  assert.deepEqual(JSON.parse(encodeRun(loaded)).ships, data.ships)
})
test('group charge and dependent Fire validate as one batch and fire once per member', () => {
  const r = new Run(fresh())
  r.paused = true
  r.addShip(91)
  r.paused = false
  send(r, 'G1MAA,G1WCP30,G1WFE')
  assert.match(send(r, 'G1WQ'), /WQ2 · Fire E · stored charge/)
  r.advance(30 * r.laser.charge + r.laser.launch)
  assert.equal(r.beams.length, 2)
  assert.ok(r.ships.every((u) => !u.weapons.length && !u.charge))
})
test('a removed dependency never becomes maximum Fire', () => {
  const r = new Run(fresh())
  send(r, 'S1WCP40,S1WFE')
  r.advance(60)
  send(r, 'S1WQ1D')
  r.advance(500)
  assert.equal(r.beams.length, 0)
  assert.equal(r.ships[0].charge, 0)
  assert.equal(r.ships[0].weapons.length, 0)
})
