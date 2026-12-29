import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { defaults, validate } from '../src/config'

function scenario(second = 91, energy = 400) {
  const layout = fresh()
  layout.ships[0].e = energy
  layout.ships.push({ id: 'S2', i: second, e: energy })
  return new Run(layout)
}
function send(r: Run, raw: string) {
  const draft = parse(r, raw)
  assert.ok(draft.commit, raw + ': ' + draft.text)
  return draft.commit()
}
function reload(r: Run) {
  return decodeRun(encodeRun(r), structuredClone(r.layout))
}

test('weapon settings are positive and movement costs do not depend on rotation', () => {
  for (const key of ['rotation', 'asteroid', 'reserve'])
    assert.throws(() => validate({ ...defaults, rules: { ...defaults.rules, [key]: 0 } }))
  const r = scenario(),
    control = scenario()
  send(control, 'S1NE3')
  send(r, 'S1NE3, S1FiWP10')
  const [u] = r.ships
  r.advance(679)
  assert.equal(u.rotation, 0)
  assert.equal(u.charge, 10)
  assert.equal(u.weapons[0].fireAt, 680)
  r.advance(1)
  assert.equal(r.beams[0].d, 3)
  r.advance(70)
  control.advance(750)
  assert.equal(u.p, control.ships[0].p)
  assert.equal(u.e, control.ships[0].e - 10)
})
test('concurrent 120 degree turn, 100 energy, partial charge and replay', () => {
  const r = scenario()
  send(r, 'S1FiNWP100')
  r.advance(200)
  assert.deepEqual([r.ships[0].e, r.ships[0].charge, r.ships[0].facing], [375, 25, 200])
  r.paused = true
  r.advance(9999)
  const copy = reload(r)
  copy.paused = r.paused = false
  for (let i = 0; i < 680; i++) copy.advance(1)
  r.advance(679)
  assert.equal(r.beams.length, 0)
  r.advance(1)
  assert.equal(r.beams[0].power, 100)
  assert.equal(r.ships[0].e, 300)
  assert.equal(encodeRun(copy), encodeRun(r))
})
test('movement on the launch timestamp interrupts aim and keeps charge', () => {
  const r = scenario()
  send(r, 'S2NE')
  r.advance(20)
  send(r, 'S1FiS2P100')
  r.advance(880)
  assert.equal(r.beams.length, 0)
  assert.equal(r.ships[0].charge, 100)
  assert.equal(r.reports.length, 1)
  send(r, 'A1W')
  r.advance(1000)
  assert.equal(r.ships[0].e, 301)
  send(r, 'S2SW')
  r.advance(1030)
  assert.equal(r.beams[0].power, 100)
  assert.equal(r.ships[0].charge, 0)
})
test('follow and fire is one shot, and Fire never reinterprets Follow', () => {
  const r = scenario()
  for (const raw of [
    'S1FS2P30',
    'S1FiS2',
    'S1FiS1P10',
    'S1FiS2P0',
    'S1FiS2P-1',
    'S1FiS2P101%',
    'S1FiS2P401',
    'S1FiS2P1.5',
    'S1FiS2P30, C1E',
  ])
    assert.ok(!parse(r, raw).commit, raw)
  send(r, 'S1 Follow and Fire S2 P 30')
  r.advance(5000)
  assert.equal(r.ships[0].queue[0].follow, 'S2')
  assert.equal(r.ships[0].weapons.length, 0)
  assert.equal(
    r.crew.events.filter((e) => typeof e !== 'string' && 'ack' in e && e.ack.includes('We fired')).length,
    1,
  )
})
test('discharge restores energy immediately and holds only the weapon queue', () => {
  const r = scenario(91, 101)
  send(r, 'S1W2, S1FiS2P50%, S1FiEP10, S1FiEP20')
  r.advance(200)
  const u = r.ships[0]
  assert.equal(u.weapons[0].amount, 50)
  send(r, 'S1QW2D')
  r.paused = true
  send(r, 'S1Di')
  assert.deepEqual([u.charge, u.e, u.weaponHeld, u.weapons.length, u.queue.length], [0, 101, true, 1, 1])
  send(r, 'S1QWN')
  assert.equal(u.weapons[0].amount, 20)
  send(r, 'S1!')
  assert.equal(u.weapons.length, 0)
})
test('PM is safe, explicit sacrifices require bound approval and pay at launch', () => {
  const r = scenario()
  send(r, 'S1FiS2PM')
  assert.equal(r.ships[0].weapons[0].amount, 390)
  send(r, 'S1FiS2P100%!')
  assert.equal(r.ships[0].charge, 0)
  const copy = reload(r)
  send(r, 'A1C')
  assert.equal(r.ships[0].weapons.length, 0)
  send(copy, 'A1Y')
  copy.advance(3279)
  assert.equal(copy.ships[0].e, 1)
  const committed = reload(copy)
  committed.advance(1)
  assert.equal(committed.ships.length, 1)
  assert.equal(committed.beams[0].power, 400)
  assert.equal(committed.ships[0].e, 3)
  assert.ok(!parse(scenario(91, 10), 'S1FiEPM').commit)
})
test('simultaneous fire and a kill one unit before launch', () => {
  for (const delay of [0, 1]) {
    const r = scenario(91, 100)
    r.ships[1].facing = 600
    send(r, 'S1FiS2P50')
    r.advance(delay)
    send(r, 'S2FiS1P50')
    r.advance(480)
    assert.equal(r.beams.length, delay ? 1 : 2)
    assert.equal(r.ships.length, delay)
  }
})
test('blocked shots hit first contact, refund an interrupted survivor and report friendly fire', () => {
  const r = scenario(91, 100)
  r.paused = true
  r.addShip(89)
  r.ships[2].e = 100
  send(r, 'S3FiS2P90, S1FiS2P20')
  r.paused = false
  r.advance(240)
  assert.equal(r.ships[2].e, 80)
  assert.equal(r.ships[2].charge, 0)
  assert.equal(r.ships[1].e, 100)
  assert.match(JSON.stringify(r.events), /Watch your fire/)
})
test('destroyed asteroids remain in the authored layout but no longer block fire or travel', () => {
  const l = fresh()
  l.rocks = [88, 90]
  let r = new Run(l)
  send(r, 'S1FiO2P60, S1FiO1P40, S1FiO2P20')
  r.advance(560)
  assert.equal(r.rockEnergy(88), 40)
  r = reload(r)
  r.advance(640)
  assert.deepEqual(r.objects, ['O2'])
  assert.equal(r.rockEnergy(90), 80)
  send(r, 'S1E')
  r.advance(900)
  assert.equal(reload(r).ships[0].p.i, 88)
  assert.equal(new Run(r.layout).rockEnergy(88), 100)
})
test('unavailable group angles silently wait and simultaneous lethal confirmations share a card', () => {
  const r = scenario(54)
  r.paused = true
  r.addShip(90)
  r.paused = false
  send(r, 'G1AS1S2')
  send(r, 'G1FiS3P30')
  r.advance(320)
  assert.equal(r.reports.length, 0)
  assert.equal(r.ships[0].weapons.length, 0)
  assert.equal(r.ships[1].charge, 30)
  send(r, 'G1Di')
  assert.ok(r.groups.has('G1'))
  send(r, 'G1FiEP100%')
  assert.equal(r.reports.length, 1)
  assert.deepEqual(Object.keys(r.reports[0].weapon!.amounts), ['S1', 'S2'])
  const copy = reload(r)
  send(copy, 'A1C')
  assert.equal(copy.ships[1].weapons.length, 0)
  send(copy, 'G1D')
  assert.equal(copy.groups.size, 0)
})

test('overlapping groups take turns with the same emitter and restore its personal backlog', () => {
  const r = scenario()
  send(r, 'S1FiEP80')
  r.advance(64)
  send(r, 'G1AS1, G2AS1')
  send(r, 'G1FiEP10, G2FiEP20')
  const u = r.ships[0]
  assert.deepEqual(
    u.weapons.map((s) => s.power),
    ['10', '20', '80'],
  )
  assert.equal(u.e, 400)
  r.advance(160)
  assert.equal(u.weapons[0].group, 'G2')
  send(r, 'G2!')
  assert.equal(u.weapons[0].power, '80')
  r.advance(720)
  assert.equal(u.e, 310)
})
test('queued group shot can be moved ahead of other waiting shots', () => {
  const r = scenario()
  send(r, 'G1AS1, G1FiEP10, G1FiEP20, G1FiEP30')
  send(r, 'G1QW3')
  assert.match(send(r, 'G1QW'), /QW1 · Fire E P30/)
  send(r, 'G1QWN')
  assert.equal(r.ships[0].weapons[0].power, '20')
})
test('a destroyed target releases pursuers, refunds pending shots and keeps location orders', () => {
  const r = scenario()
  r.ships[1].e = 10
  r.paused = true
  r.addShip(85)
  r.paused = false
  send(r, 'S3FFS2P100, S3MS2, S1FiS2P10')
  r.advance(160)
  assert.deepEqual(
    r.ships.map((u) => u.id),
    ['S1', 'S3'],
  )
  const u = reload(r).ships[1]
  assert.equal(u.queue[0].goal?.i, 91)
  assert.equal(u.weapons.length, 0)
  assert.deepEqual([u.charge, u.e], [0, 400])
})
test('a changed budget, another crew and a stale alert cannot approve a lethal shot', () => {
  const r = scenario()
  r.editPlayer('Anna', '#ffff00')
  send(r, 'S1FiEP100%')
  const approve = parse(r, 'A1Y').commit!
  r.switchTo(2)
  approve()
  assert.equal(r.ships[0].weapons[0].approved, undefined)
  r.switchTo(1)
  r.advance(1000)
  approve()
  assert.equal(r.reports[0].weapon!.amounts.S1, 401)
  assert.equal(r.reports[0].ref, 'A2')
  approve()
  assert.equal(r.ships[0].weapons[0].approved, undefined)
})
test('old saves acquire facing and empty weapons, invalid deadlines fail closed', () => {
  const r = scenario()
  send(r, 'S1E')
  const data = JSON.parse(encodeRun(r))
  data.rules = 5
  for (const u of data.ships) {
    delete u.facing
    delete u.weapons
  }
  assert.equal(decodeRun(JSON.stringify(data), r.layout).ships[0].queue.length, 1)
  send(r, 'S1FiEP10')
  const invalid = JSON.parse(encodeRun(r))
  invalid.ships[0].weapons[0].chargeAt = 0
  assert.throws(() => decodeRun(JSON.stringify(invalid), r.layout))
})
