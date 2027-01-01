import { cells } from '../src/board'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/commands/sandbox'
import { directPreview } from '../src/commands/comm'
import { fresh, Run } from '../src/simulation/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { components, damageShip } from '../src/simulation/components'
import { ships, validateShips } from '../src/config'

function scenario(second = 91) {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: second, e: 100 })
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

test('ship settings accept shieldless runs and reject invalid costs, capacities, rates and ratios', () => {
  validateShips({ ...ships, shield: 0 })
  for (const [key, value] of Object.entries({
    battery: 1,
    movement: 101,
    laser: -1,
    hull: 0,
    production: 0,
    charging: 1.5,
    recovery: 0,
    shield: -1,
    focusedHullPercent: 101,
    focusedDamage: 0,
    minimumSpeedPercent: 0,
    incidentalPercent: 101,
  }))
    assert.throws(() => validateShips({ ...ships, [key]: value }))
})

test('one affordable cruise step, idle and both transfers reproduce the energy table', () => {
  for (const [move, laser, shield, net] of [
    [0, 0, 0, 5],
    [1, 0, 0, 3],
    [0, 1, 0, 0],
    [1, 1, 0, -2],
    [0, 1, 1, -3],
    [1, 1, 1, -5],
  ]) {
    const r = scenario(),
      u = r.ships[0]
    u.e = 50
    if (laser) u.charge = 0
    if (shield) u.shield = 0
    if (move) send(r, 'S1NTW3')
    r.advance(1000)
    assert.deepEqual([u.e, u.charge, u.shield, u.p.i], [50 + net, laser ? 5 : 20, shield ? 3 : 40, 87 - move])
  }
})

test('zero energy still permits a first shot and full refill in four ticks without repeating', () => {
  const r = scenario(),
    [u, v] = r.ships
  u.e = 0
  send(r, 'S1WFS2')
  r.advance(80)
  assert.deepEqual([u.charge, v.shield, v.hull, u.e], [0, 20, 100, 0])
  r.advance(3999)
  assert.equal(u.charge, 19)
  r.advance(1)
  assert.equal(u.charge, 20)
  r.advance(10000)
  assert.equal(v.shield, 40)
  assert.equal(r.completedOrders, 1)
  assert.equal(r.reports.length, 0)
})

test('a waiting ship protects movement and shares scarce power without starving either store', () => {
  const r = scenario(),
    u = r.ships[0]
  u.e = u.charge = u.shield = 0
  send(r, 'S1NTW3')
  r.advance(399)
  assert.equal(u.action?.kind, 'rest')
  r.advance(1)
  assert.equal(u.action?.kind, 'move')
  r.advance(3600)
  assert.equal(u.p.i, 84)
  assert.equal(u.e + u.shield + u.charge, 14)
  assert.ok(u.shield >= 6 && u.charge >= 6)
  assert.equal(r.reports.length, 0)
  u.integrity.Reactor = 0
  r.advance(100000)
  assert.equal(u.e, 0)
  assert.equal(r.ships.length, 2)
})

test('no idle work is banked and partial discharge cancels only active work, holds the rest and reports overflow', () => {
  const r = scenario(),
    u = r.ships[0]
  r.advance(9999)
  send(r, 'S1NTW2')
  send(r, 'S1WFWP5,S1WFEP5,S1WCMax')
  send(r, 'S1WQ2D')
  assert.match(parse(r, 'S1WD50%').note!, /vent 10/)
  assert.match(send(r, 'S1WD50%'), /vented 10/)
  assert.deepEqual([u.charge, u.e, u.weaponHeld, u.weapons.length, u.queue.length], [10, 100, true, 1, 1])
  const copy = reload(r)
  send(copy, 'S1WQN')
  copy.advance(199)
  assert.equal(copy.ships[0].charge, 10)
  copy.advance(1)
  assert.equal(copy.ships[0].charge, 11)
  send(copy, 'S1WD')
  copy.advance(10000)
  assert.equal(copy.ships[0].charge, 0)
  assert.equal(copy.ships[0].p.i, 85)
})

test('Full uses current store, exact and rounded shots leave the rest and preserve the refill setting', () => {
  const r = scenario(56),
    u = r.ships[0]
  send(r, 'S1WC50%')
  assert.deepEqual([u.charge, u.chargeTarget, u.e], [10, 10, 100])
  send(r, 'S1WFE')
  r.advance(80)
  assert.equal(parse(r, 'S1WFE').commit, undefined)
  r.advance(1000)
  send(r, 'S1WFEP50%')
  r.advance(80)
  assert.deepEqual([u.charge, r.beams[0].power], [3, 2])
  send(r, 'S1WF2E')
  r.advance(80)
  assert.equal(u.charge, 1)
  r.advance(10000)
  assert.deepEqual([u.charge, u.chargeTarget], [10, 10])
  send(r, 'S1WCMax')
  r.advance(2000)
  assert.equal(u.charge, 20)
})

test('movement on the launch timestamp cannot recall a committed bearing', () => {
  const r = scenario()
  send(r, 'S2NTNE')
  // Use a long launch delay so the target can finish one whole step.
  r.laser.launch = r.ships[1].action!.at
  send(r, 'S1WFS2FE')
  const s = r.fleet[0].weapons[0]
  assert.equal(s.bearing, 0)
  assert.equal(s.fireAt, r.ships[1].action!.at)
  const copy = reload(r)
  copy.advance(r.laser.launch)
  assert.equal(copy.beams[0].bearing, 0)
  assert.equal(copy.beams[0].hit, undefined)
  assert.equal(copy.fleet[0].charge, 0)
})

test('group and direct Focus forms accept prefixes, preserve Full, direction, target and power boundaries', () => {
  const r = scenario()
  send(r, 'G1MAS1')
  for (const k of components) {
    const label = k.replaceAll(' ', '')
    for (let i = 1; i <= label.length; i++) {
      const suffix = label.slice(0, i)
      for (const raw of ['WFS2F' + suffix, 'FFS2P10Fo' + suffix, 'wea fir 10 tar S2 foc ' + suffix]) {
        const draft = directPreview(r, 'G1', raw)
        assert.ok(draft.commit, raw + ' ' + draft.text)
        assert.match(draft.text, new RegExp(k))
      }
    }
  }
  for (const cmd of [
    'S1WFS2PFullFE',
    'S1WFFTS2FW',
    'S1WFE',
    'S1WFSW',
    'S1 Weapons Fire Target Ship2 Focus Engines',
    'S1 Follow and Fire S2 Focus Shield generator',
    'S1folS2FR',
  ])
    assert.ok(parse(r, cmd).commit, cmd)
  const before = encodeRun(r)
  for (const cmd of [
    'S1WFS2F',
    'S1WFS2Foo',
    'S1WFEFE',
    'S1WFS1FE',
    'S1WFS2P0',
    'S1WFS2P-1',
    'S1WFS2P101%',
    'S1WFS2P1.5',
    'S1WFS2P21',
    'S1NFS2P10',
    'G1FFS2FE,S1WC21',
  ])
    assert.equal(parse(r, cmd).commit, undefined, cmd)
  assert.equal(encodeRun(r), before)
  assert.deepEqual(parse(r, 'S1WFS2F').commandOptions?.options, components)
  send(r, 'G1FFS2FR')
  assert.match(send(r, 'G1WQ'), /Focus Reactor/)
  r.advance(4000)
  assert.equal(r.ships[0].queue[0].follow, 'S2')
  assert.equal(r.ships[0].weapons.length, 0)
  assert.equal(r.ships[1].shield, 31)
})

test('shield absorbs first, general and focused penetration differ, five or seven full hits kill', () => {
  for (const initial of [0, 40]) {
    const r = scenario(),
      u = r.ships[1]
    u.shield = initial
    u.integrity['Shield generator'] = 0
    const shots = initial ? 7 : 5
    for (let i = 1; i <= shots; i++) {
      send(r, 'S1WFS2')
      r.advance(4080)
      assert.equal(r.ships.includes(u), i < shots)
    }
    assert.equal(u.hull, 0)
    assert.equal(u.e, 100)
    assert.equal(u.charge, 20)
  }
  for (const focus of [undefined, ...components]) {
    const u = scenario().ships[0]
    u.shield = 7
    damageShip(u, [{ source: 'S2', power: 20, focus }], ships)
    assert.deepEqual(
      [u.shield, u.hull, u.integrity[focus ?? 'Engines']],
      [0, focus ? 93 : 87, focus ? 74 : 96],
    )
    if (focus) {
      damageShip(
        u,
        [
          { source: 'S2', power: 20, focus },
          { source: 'S3', power: 20, focus },
        ],
        ships,
      )
      assert.equal(u.integrity[focus], 0)
      assert.equal(u.hull, 73)
    }
  }
})

test('mixed simultaneous impacts split limited shield by stable identity in either order', () => {
  for (const reverse of [true, false]) {
    const r = scenario()
    r.paused = true
    r.addShip(93)
    r.paused = false
    const [, v, w] = r.ships
    w.facing = 600
    v.shield = 7
    send(r, 'S1WFS2FE,S3WFS2')
    if (reverse) r.ships.reverse()
    r.advance(80)
    assert.deepEqual([v.hull, v.shield, v.integrity.Engines], [75, 0, 63])
  }
})

test('mutual destruction, or only one beam when the other is one unit late', () => {
  for (const delay of [0, 1]) {
    const r = scenario()
    for (const u of r.ships) {
      u.hull = 20
      u.shield = 0
    }
    r.ships[1].facing = 600
    send(r, 'S1WFS2')
    r.advance(delay)
    send(r, 'S2WFS1')
    r.advance(80)
    assert.equal(r.beams.length, delay ? 1 : 2)
    assert.equal(r.ships.length, delay)
  }
})

test('a friendly or asteroid already blocking a focused shot makes it wait', () => {
  const r = scenario()
  r.paused = true
  r.addShip(89)
  r.paused = false
  send(r, 'S1WFS2FR')
  r.advance(80)
  assert.equal(r.fleet[0].weapons[0].waiting, 'Blocked by S3')
  assert.equal(r.fleet[0].charge, 20)
  send(r, 'A1C')
  r.layout.rocks.push(88)
  r.layout.objectIds!.push('O1')
  send(r, 'S1WFS2FR')
  assert.equal(r.fleet[0].weapons[0].waiting, 'Blocked by O1')
  send(r, r.reports[0].ref + 'C')
  for (let i = 0; i < 5; i++) {
    r.advance(4000)
    send(r, 'S1WFO1')
    r.advance(80)
  }
  assert.equal(reload(r).rockEnergy(88), 0)
  assert.equal(new Run(r.layout).rockEnergy(88), 100)
  assert.equal(r.ships[1].shield, 40)
})

test('crossing after commitment intercepts with general damage and no piercing', () => {
  const r = scenario()
  r.paused = true
  r.addShip(73)
  r.paused = false
  r.ships[2].shield = r.ships[2].maxShield = 0
  send(r, 'S3NTSE')
  r.advance(460)
  send(r, 'S1WFS2FR')
  assert.equal(r.fleet[0].weapons[0].fireAt, 540)
  r.advance(80)
  const blocker = r.ships[2]
  assert.equal(r.beams[0].hit, 'S3')
  assert.equal(blocker.hull, 80)
  assert.ok(blocker.integrity.Reactor === 100)
  assert.match(JSON.stringify(r.events), /Watch your fire/)
  assert.equal(r.ships[1].shield, 40)
})

test('disabled engines finish the committed step while aiming, disabled weapons retain pending work during travel', () => {
  for (const system of ['Engines', 'Weapons'] as const) {
    const r = scenario(),
      [u, v] = r.ships
    u.shield = 0
    u.integrity[system] = 40
    v.facing = 600
    send(r, 'S1NTW3,S1WFW')
    r.advance(200)
    send(r, 'S2WFS1F' + system)
    r.advance(80)
    assert.equal(u.integrity[system], 0)
    const copy = reload(r)
    copy.advance(5000)
    const ship = copy.ships[0]
    assert.equal(ship.p.i, system === 'Engines' ? 86 : 84)
    assert.equal(ship.weapons.length, system === 'Engines' ? 0 : 1)
    assert.match(send(copy, 'S1S'), /disabled/i)
    if (system === 'Weapons') {
      assert.equal(ship.charge, 20)
      send(copy, 'S1WQ1D')
      assert.equal(ship.weapons.length, 0)
    }
  }
})

test('damaged rates preserve partial progress, disabled generator and reactor leave existing stores usable', () => {
  const r = scenario(),
    u = r.ships[0]
  u.e = 50
  u.charge = 0
  u.shield = 5
  r.advance(100)
  u.integrity.Weapons = 50
  u.integrity.Reactor = 0
  u.integrity['Shield generator'] = 0
  r.advance(200)
  assert.deepEqual([u.e, u.charge, u.shield], [49, 1, 5])
  r.advance(2000)
  assert.deepEqual([u.e, u.charge, u.shield], [44, 6, 5])
  damageShip(u, [{ source: 'S2', power: 5 }], r.systems)
  assert.equal(u.hull, 100)
})

test('paused focused preparation, impaired travel and transfers replay across frames and player switches', () => {
  const r = scenario(),
    u = r.ships[0]
  r.editPlayer('Anna', '#ffff00')
  u.integrity.Engines = 50
  u.charge = 8
  u.shield = 0
  u.e = 10
  send(r, 'S1NTW3,S1WFS2FR')
  r.advance(41)
  r.paused = true
  const copy = reload(r)
  copy.advance(10000)
  assert.equal(copy.now, 41)
  copy.switchTo(2)
  copy.layout.ms = 250
  copy.paused = r.paused = false
  for (let i = 0; i < 3200; i++) copy.advance(1)
  r.advance(3200)
  copy.switchTo(1)
  copy.layout.ms = r.layout.ms
  assert.deepEqual(copy.events, r.events)
  assert.deepEqual(JSON.parse(encodeRun(copy)), JSON.parse(encodeRun(r)))
})

test('overlapping groups take turns with the emitter and restore its personal backlog', () => {
  const r = scenario(55),
    u = r.ships[0]
  u.facing = 10
  send(r, 'S1WFEP5')
  send(r, 'G1MAS1,G2MAS1')
  send(r, 'G1WFEP3')
  send(r, 'G2WFEP4')
  assert.deepEqual(
    u.weapons.map((s) => s.power),
    ['3', '4', '5'],
  )
  r.advance(90)
  assert.equal(u.weapons[0].group, 'G2')
  assert.match(send(r, 'G2!'), /committed/)
  r.advance(160)
  assert.equal(u.charge, 8)
})

test('group queue edits and unavailable angles preserve independent stores', () => {
  const r = scenario(54)
  r.paused = true
  r.addShip(90)
  r.paused = false
  send(r, 'G1MAS1S2')
  r.ships[0].facing = 10
  send(r, 'G1WFS3P3,G1WFS3P4,G1WFS3P5FR')
  send(r, 'G1WQ3')
  assert.match(send(r, 'G1WQ'), /WQ1 Fire S3 Focus Reactor P5/)
  r.advance(90)
  assert.equal(r.reports.length, 0)
  assert.equal(r.ships[0].charge, 15)
  assert.equal(r.ships[1].charge, 20)
  assert.match(parse(r, 'G1WD').text, /committed/)
  r.advance(1000)
  send(r, 'G1WD')
  assert.ok(r.groups.has('G1'))
})

test('destroyed target releases pursuers, retains stored power and keeps location orders', () => {
  const r = scenario()
  r.ships[1].hull = 10
  r.ships[1].shield = 0
  r.paused = true
  r.addShip(85)
  r.paused = false
  r.ships[2].facing = 600
  send(r, 'S3NFS2,S3WFS2FE,S3NTShip2,S1WFS2')
  r.advance(80)
  const resumed = reload(r)
  resumed.advance(600)
  assert.equal(resumed.beams.length, 0)
  assert.deepEqual(resumed.wrecks, [{ x: cells[91].x, y: cells[91].y, i: 91, at: 80, owner: 1 }])
  const u = reload(r).ships[1]
  assert.equal(u.queue[0].goal?.i, 91)
  assert.equal(u.weapons.length, 0)
  assert.equal(u.charge, 20)
})

test('old saves keep navigation, cap stores and reject unsafe approvals, oversized shots and invalid deadlines', () => {
  const r = scenario()
  send(r, 'S1NTE')
  const data = JSON.parse(encodeRun(r))
  data.rules = 5
  for (const u of data.ships) {
    delete u.facing
    delete u.weapons
  }
  assert.equal(decodeRun(JSON.stringify(data), r.layout).ships[0].queue.length, 1)
  const old = JSON.parse(encodeRun(r))
  old.rules = 10
  Object.assign(old.ships[0], { charge: 200, e: 300, chargeTarget: 150 })
  const u = decodeRun(JSON.stringify(old), r.layout).ships[0]
  assert.deepEqual([u.e, u.charge, u.chargeTarget], [100, 20, 20])
  send(r, 'S1WFE')
  for (const change of [{ approved: true }, { power: '30' }, { fireAt: 0 }, { focus: 'Hull' }]) {
    const invalid = JSON.parse(encodeRun(r))
    Object.assign(invalid.ships[0].weapons[0], change)
    assert.throws(() => decodeRun(JSON.stringify(invalid), r.layout))
  }
})

test('fire previews sum individually rounded shots', () => {
  const r = scenario()
  r.fleet[0].charge = 11
  r.fleet[1].charge = 17
  assert.match(parse(r, 'S1S2WF').fireSummary!, /full power is 28/)
  for (const command of ['S1S2WF50%', 'S1S2WF50%E', 'S1S2WFEP50%'])
    assert.match(parse(r, command).fireSummary!, /S2 has 17 stored. Total potential damage is 13/)
  assert.match(send(r, 'S1S2WF50%E'), /potential damage is 13/)
})

test('interrupted Charge keeps only earned points and invalid discharge batches change nothing', () => {
  const r = scenario(),
    u = r.ships[0]
  assert.equal(parse(r, 'S1WC10,S1WD15').commit, undefined)
  assert.equal(u.charge, 20)
  u.e = 50
  send(r, 'S1WD')
  assert.equal(u.e, 70)
  send(r, 'S1WCMax')
  r.advance(555)
  send(r, 'S1WQ1D')
  r.advance(3000)
  assert.deepEqual([u.charge, u.chargeTarget, u.progress.charging], [2, undefined, 0])
  const e = u.e
  send(r, 'S1WD50%')
  assert.deepEqual([u.e, u.charge], [e + 1, 1])
})

test('v10 exact Charge and dependent stored shot migrate safely with a new rate', () => {
  const r = scenario()
  send(r, 'S1WD')
  send(r, 'S1WC10,S1WFS2')
  const old = JSON.parse(encodeRun(r))
  old.rules = 10
  old.ships[0].refillAt = 8
  delete old.ships[0].chargeTarget
  const copy = decodeRun(JSON.stringify(old), r.layout)
  copy.advance(2080)
  assert.equal(copy.beams[0].power, 10)
  assert.equal(copy.ships[0].chargeTarget, 10)
  old.ships[0].weapons[1].power = '100'
  assert.throws(() => decodeRun(JSON.stringify(old), r.layout))
})

test('a stalled group gets one private explanation and can release its immobilized member', () => {
  const r = scenario()
  r.ships[0].integrity.Engines = 0
  send(r, 'G1MAA,G1NTNE2')
  r.advance(5000)
  assert.equal(r.events.filter((e) => JSON.stringify(e).includes('holding up G1')).length, 1)
  const copy = reload(r)
  copy.advance(5000)
  assert.equal(copy.events.length, 0)
  send(copy, 'S1ML')
  assert.equal(copy.operations.size, 0)
})

test('every compact prefix of Follow and Fire or Focus accepts a ship and a component', () => {
  const r = scenario()
  for (const label of ['FollowandFire', 'Focus']) {
    for (let i = 1; i <= label.length; i++) {
      const prefix = label.slice(0, i)
      const cmd = label === 'Focus' ? 'WFS2' + prefix + 'Re' : 'S1' + prefix + 'S2FR'
      const draft = label === 'Focus' ? directPreview(r, 'S1', cmd) : parse(r, cmd)
      assert.ok(draft.commit, cmd)
      assert.match(draft.text, /Reactor/)
    }
  }
  assert.ok(parse(r, 'S1FF10TS2FE').commit)
})

test('a lethal hit produces one complete tactical report at impact', () => {
  const run = new Run(fresh())
  run.paused = true
  run.editPlayer('Anna', '#ffff00')
  run.addShip(90, 2)
  run.paused = false
  run.ships[1].shield = 0
  run.ships[1].hull = 14
  send(run, 'S1WFFTC1')
  run.advance(run.laser.launch - 1)
  assert.deepEqual(run.events, [])
  run.advance(1)
  assert.deepEqual(run.events, [{
    sender: 'S1 Tactical Officer',
    ack: 'We fired 20 energy at C1. C1 lost 0 shield and 14 hull in this volley. It was destroyed. We have 0 stored.',
  }])
  assert.equal(run.ships.length, 1)
})
