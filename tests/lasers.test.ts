import { enqueueShot } from '../src/simulation/weaponOrders'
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
// Seed pre-v10 orders directly to exercise saved shots that still charge before firing.
function legacyShot(r: Run, address: string, target: string, power: string) {
  const group = address.startsWith('G') ? address : undefined
  const members = group ? r.groups.get(group)!.members : [address]
  const id = r.nextShot++
  r.batch(() => {
    for (const u of r.fleet.filter(ship => members.includes(ship.id)))
      enqueueShot(r, u, { id, target, key: r.targetKey(target), power, group, tracking: !!group })
  })
}
function reload(r: Run) {
  return decodeRun(encodeRun(r), structuredClone(r.layout))
}

test('weapon settings are positive and movement costs do not depend on rotation', () => {
  for (const key of ['rotation', 'asteroid', 'reserve'])
    assert.throws(() => validate({ ...defaults, rules: { ...defaults.rules, [key]: 0 } }))
  const r = scenario(),
    control = scenario()
  send(control, 'S1NTNE3')
  send(r, 'S1NTNE3')
  legacyShot(r, 'S1', 'W', '10')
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
  legacyShot(r, 'S1', 'NW', '100')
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
  send(r, 'S2NTNE')
  r.advance(20)
  legacyShot(r, 'S1', 'S2', '100')
  r.advance(880)
  assert.equal(r.beams.length, 0)
  assert.equal(r.ships[0].charge, 100)
  assert.equal(r.reports.length, 1)
  send(r, 'A1W')
  r.advance(1000)
  assert.equal(r.ships[0].e, 301)
  send(r, 'S2NTSW')
  r.advance(1030)
  assert.equal(r.beams[0].power, 100)
  assert.equal(r.ships[0].charge, 0)
})
test('Follow and Fire is unavailable and Follow takes no power', () => {
  const r = scenario()
  for (const raw of [
    'S1NFS2P30',
    'S1WFS2',
    'S1WFS1P10',
    'S1WFS2P0',
    'S1WFS2P-1',
    'S1WFS2P101%',
    'S1WFS2P401',
    'S1WFS2P1.5',
    'S1WFS2P30, C1E',
  ])
    assert.ok(!parse(r, raw).commit, raw)
  for (const input of ['S1FFS2P30', 'S1 Follow and Fire S2 P 30'])
    assert.equal(parse(r, input).commit, undefined)
})
test('discharge restores energy immediately and holds only the weapon queue', () => {
  const r = scenario(91, 101)
  send(r, 'S1NTW2')
  legacyShot(r, 'S1', 'S2', '50%')
  legacyShot(r, 'S1', 'E', '10')
  legacyShot(r, 'S1', 'E', '20')
  r.advance(200)
  const u = r.ships[0]
  assert.equal(u.weapons[0].amount, 50)
  send(r, 'S1WQ2D')
  r.paused = true
  send(r, 'S1WD')
  assert.deepEqual([u.charge, u.e, u.weaponHeld, u.weapons.length, u.queue.length], [0, 101, true, 1, 1])
  send(r, 'S1WQN')
  assert.equal(u.weapons[0].amount, 20)
  send(r, 'S1!')
  assert.equal(u.weapons.length, 0)
})
test('PM is safe, explicit sacrifices require bound approval and pay at launch', () => {
  const r = scenario()
  legacyShot(r, 'S1', 'S2', 'M')
  assert.equal(r.ships[0].weapons[0].amount, 390)
  send(r, 'S1!')
  legacyShot(r, 'S1', 'S2', '100%')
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
  assert.ok(!parse(scenario(91, 10), 'S1WFEPM').commit)
})
test('simultaneous fire and a kill one unit before launch', () => {
  for (const delay of [0, 1]) {
    const r = scenario(91, 100)
    r.ships[1].facing = 600
    legacyShot(r, 'S1', 'S2', '50')
    r.advance(delay)
    legacyShot(r, 'S2', 'S1', '50')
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
  legacyShot(r, 'S3', 'S2', '90')
  legacyShot(r, 'S1', 'S2', '20')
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
  legacyShot(r, 'S1', 'O2', '60')
  legacyShot(r, 'S1', 'O1', '40')
  legacyShot(r, 'S1', 'O2', '20')
  r.advance(560)
  assert.equal(r.rockEnergy(88), 40)
  r = reload(r)
  r.advance(640)
  assert.deepEqual(r.objects, ['O2'])
  assert.equal(r.rockEnergy(90), 80)
  send(r, 'S1NTE')
  r.advance(900)
  assert.equal(reload(r).ships[0].p.i, 88)
  assert.equal(new Run(r.layout).rockEnergy(88), 100)
})
test('unavailable group angles silently wait and simultaneous lethal confirmations share a card', () => {
  const r = scenario(54)
  r.paused = true
  r.addShip(90)
  r.paused = false
  send(r, 'G1MAS1S2')
  legacyShot(r, 'G1', 'S3', '30')
  r.advance(320)
  assert.equal(r.reports.length, 0)
  assert.equal(r.ships[0].weapons.length, 0)
  assert.equal(r.ships[1].charge, 30)
  send(r, 'G1WD')
  assert.ok(r.groups.has('G1'))
  legacyShot(r, 'G1', 'E', '100%')
  assert.equal(r.reports.length, 1)
  assert.deepEqual(Object.keys(r.reports[0].weapon!.amounts), ['S1', 'S2'])
  const copy = reload(r)
  send(copy, 'A1C')
  assert.equal(copy.ships[1].weapons.length, 0)
  send(copy, 'G1MD')
  assert.equal(copy.groups.size, 0)
})

test('overlapping groups take turns with the same emitter and restore its personal backlog', () => {
  const r = scenario()
  legacyShot(r, 'S1', 'E', '80')
  r.advance(64)
  send(r, 'G1MAS1, G2MAS1')
  legacyShot(r, 'G1', 'E', '10')
  legacyShot(r, 'G2', 'E', '20')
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
  send(r, 'G1MAS1')
  legacyShot(r, 'G1', 'E', '10')
  legacyShot(r, 'G1', 'E', '20')
  legacyShot(r, 'G1', 'E', '30')
  send(r, 'G1WQ3')
  assert.match(send(r, 'G1WQ'), /WQ1 · Fire E P30/)
  send(r, 'G1WQN')
  assert.equal(r.ships[0].weapons[0].power, '20')
})
test('a destroyed target releases pursuers, refunds pending shots and keeps location orders', () => {
  const r = scenario()
  r.ships[1].e = 10
  r.paused = true
  r.addShip(85)
  r.paused = false
  send(r, 'S3NFS2')
  legacyShot(r, 'S3', 'S2', '100')
  send(r, 'S3NTShip2')
  legacyShot(r, 'S1', 'S2', '10')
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
  legacyShot(r, 'S1', 'E', '100%')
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
  send(r, 'S1NTE')
  const data = JSON.parse(encodeRun(r))
  data.rules = 5
  for (const u of data.ships) {
    delete u.facing
    delete u.weapons
  }
  assert.equal(decodeRun(JSON.stringify(data), r.layout).ships[0].queue.length, 1)
  legacyShot(r, 'S1', 'E', '10')
  const invalid = JSON.parse(encodeRun(r))
  invalid.ships[0].weapons[0].chargeAt = 0
  assert.throws(() => decodeRun(JSON.stringify(invalid), r.layout))
})

test('successive charges replace the target and percentages use total energy at activation', () => {
  const r = scenario()
  send(r, 'S1WC100,S1WC30,S1WC50%')
  r.advance(110 * r.laser.charge)
  const copy = reload(r)
  const u = copy.ships[0]
  assert.equal(u.weapons[0].amount, 200)
  copy.advance(160 * copy.laser.charge)
  assert.deepEqual([u.charge, u.e], [200, 200])
  send(copy, 'S1WCMax')
  copy.advance((200 - copy.laser.reserve) * copy.laser.charge)
  assert.deepEqual([u.charge, u.e], [400 - copy.laser.reserve, copy.laser.reserve])
})

test('partial discharge cancels the active order and preserves the remaining charge and queue', () => {
  const r = scenario()
  send(r, 'S1WC100,S1WC10')
  r.advance(61 * r.laser.charge)
  send(r, 'S1WD50%')
  const copy = reload(r)
  const u = copy.ships[0]
  assert.deepEqual([u.charge, u.e, u.weaponHeld, u.weapons.length], [31, 369, true, 1])
  send(copy, 'S1 Weapons Discharge 30')
  assert.deepEqual([u.charge, u.e], [1, 399])
  for (const arg of ['0', '50%', '101%', '2', '-1', 'A3'])
    assert.equal(parse(copy, 'S1WD' + arg).commit, undefined, arg)
  send(copy, 'S1WDA')
  assert.deepEqual([u.charge, u.e], [0, 400])
})

test('version 7 queued charges keep their original absolute totals', () => {
  const r = scenario()
  send(r, 'S1WC30,S1WC50')
  const data = JSON.parse(encodeRun(r))
  data.rules = 7
  data.ships[0].weapons[0].chargeAt = data.ships[0].refillAt
  delete data.ships[0].refillAt
  const copy = reload(decodeRun(JSON.stringify(data), r.layout))
  copy.advance(50 * copy.laser.charge)
  assert.equal(copy.ships[0].charge, 50)
  assert.equal(copy.ships[0].weapons.length, 0)
})

test('Full uses current charge during refill and explicit power only overrides one shot', () => {
  const r = scenario()
  const { charge, launch } = r.laser
  send(r, 'S1WC30,S1WFE')
  r.advance(30 * charge + launch)
  assert.deepEqual([r.ships[0].charge, r.ships[0].e], [0, 370])
  assert.equal(parse(r, 'S1WFE').commit, undefined)
  r.advance(12 * charge)
  const copy = reload(r)
  const u = copy.ships[0]
  assert.equal(u.charge, 12)
  send(copy, 'S1WFE')
  copy.advance(launch)
  assert.equal(copy.beams.at(-1)?.power, 12)
  copy.advance(30 * charge)
  assert.deepEqual([u.charge, u.e], [30, 328])
  send(copy, 'S1WFEP10')
  copy.advance(launch + 30 * charge)
  assert.deepEqual([u.charge, u.e, u.chargeTarget], [30, 318, 30])
  send(copy, 'S1WD')
  copy.advance(30 * charge)
  assert.deepEqual([u.charge, u.e, u.chargeTarget], [0, 348, undefined])
})

test('automatic refill pauses at the reserve and resumes after recovery', () => {
  const r = scenario(91, 25)
  const { charge, launch, tick, reserve } = r.laser
  send(r, 'S1WC10,S1WFE')
  r.advance(20 * charge + launch)
  const copy = reload(r)
  const u = copy.ships[0]
  assert.deepEqual([u.charge, u.e, u.refillAt], [5, reserve, undefined])
  copy.advance(5 * (tick + charge))
  assert.deepEqual([u.charge, u.e], [10, reserve])
})

test('version 8 queued charges stay additive and do not enable automatic charging', () => {
  const r = scenario()
  send(r, 'S1WC30,S1WC50')
  const data = JSON.parse(encodeRun(r))
  data.rules = 8
  data.ships[0].weapons[0].chargeAt = data.ships[0].refillAt
  delete data.ships[0].refillAt
  const copy = reload(decodeRun(JSON.stringify(data), r.layout))
  copy.advance(80 * copy.laser.charge)
  assert.deepEqual([copy.ships[0].charge, copy.ships[0].chargeTarget], [80, undefined])
})

test('fire previews show live charge and sum individually rounded shots', () => {
  const r = scenario()
  r.fleet[0].charge = 21
  r.fleet[1].charge = 31
  assert.match(parse(r, 'S1WF50%T').fireSummary!, /S1 has 21 stored/)
  assert.match(parse(r, 'S1S2WF').fireSummary!, /full power is 52/)
  for (const command of ['S1S2WF50%', 'S1S2WF50%E', 'S1S2WFEP50%'])
    assert.match(parse(r, command).fireSummary!, /S2 has 31 stored. Total potential damage is 25/)
  assert.doesNotMatch(parse(r, 'S1S2WF30E').fireSummary!, /potential damage/)
  assert.match(send(r, 'S1S2WF50%E'), /potential damage is 25/)
})
