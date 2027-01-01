import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Run, fresh } from '../src/simulation/sandbox'
import { identity, validateRoster } from '../src/simulation/players'
import { parse } from '../src/commands/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { choices } from '../src/ui/completion'

function setup() {
  const run = new Run(fresh())
  run.paused = true
  run.editPlayer('András', run.player.color, 1)
  run.editPlayer('Anna', '#ff8669')
  run.addShip(90, 2)
  return run
}

function send(run: Run, command: string) {
  const draft = parse(run, command)
  assert.ok(draft.commit, command + ' · ' + draft.text)
  return draft.commit()
}

function restore(run: Run) {
  validateRoster(run.layout)
  return decodeRun(encodeRun(run), structuredClone(run.layout))
}

test('each observer has a stable ship and contact registry including late joiners', () => {
  let run = setup()
  run.editPlayer('Bea', '#000001')
  run.addShip(10, 3)
  run.addShip(11)
  run.editPlayer('Dave', '#000002')
  for (const game of [run, restore(run), new Run(structuredClone(run.layout))]) {
    const labels = (owner: number) => game.ships.map((u) => game.label(u, owner))
    assert.deepEqual(labels(1), ['S1', 'C1', 'C2', 'S2'])
    assert.deepEqual(labels(2), ['C1', 'S1', 'C2', 'C3'])
    assert.deepEqual(labels(3), ['C1', 'C2', 'S1', 'C3'])
    assert.deepEqual(labels(4), ['C1', 'C2', 'C3', 'C4'])
  }
  run.wrecks.push({ x: 1, y: 1, i: 90, at: 0, owner: 2 })
  run.removePlayer(2)
  run = restore(run)
  assert.deepEqual(run.wrecks, [])
  run.addShip(90, 3)
  assert.deepEqual(run.contacts, ['C2', 'C3'])
  assert.equal(parse(run, 'S1 Nf C1').commit, undefined)
  assert.throws(() => run.addShip(90, 3))
  run.player.contacts[0] = 'S4@9999'
  assert.throws(() => validateRoster(run.layout))
})

test('authority includes direct requests, stale commits, groups and atomic batches', () => {
  const run = setup()
  const draft = parse(run, 'G1 Madd all')
  for (const text of [
    'C1 m E',
    'C1 status',
    'S1 C1',
    'S1 C1 m',
    'G1 Madd C1',
    'S1NTe, C1e',
    'S1NTe, Player Anna',
    'S1NTe, G1MaC1',
  ]) {
    assert.equal(parse(run, text).commit, undefined, text)
  }
  assert.match(run.issue(run.ships[1], [{ d: 0, left: 1 }], 'append'), /your own/)
  send(run, 'S1 Mname Falcon, G1 Madd all name Blue Wing')
  send(run, 'Player Anna')
  draft.commit!()
  assert.equal(run.groups.size, 0)
  assert.doesNotMatch(send(run, 'XO'), /Falcon/)
  send(run, 'S1 Mname Falcon, G1 Madd all name Blue Wing')
  send(run, 'G1NFC1')
  assert.equal(run.fleet[0].queue[0].targetKey, identity(run.ships[0]))
  send(run, 'Player András')
  assert.deepEqual(run.groups.get('G1')?.members, ['S1'])
  assert.equal(run.operations.size, 0)
  assert.deepEqual(choices(run, 'G1NTT', parse(run, 'G1NTT')).options.map((o) => o.label), ['C1'])
  assert.ok(parse(run, 'G1NTTC1').commit)
  send(run, 'G1 NT C1')
  const copy = restore(run)
  assert.equal(copy.fleet[0].queue[0].goal, copy.ships[1].p)
  assert.equal(copy.ships[1].queue[0].follow, 'C1')
  assert.deepEqual(
    copy.ships.map((u) => u.id),
    ['S1', 'S1'],
  )
})

test('switches and recoloring during pursuit never change the physical result', () => {
  const run = setup()
  send(run, 'S1NFC1')
  run.paused = false
  run.advance(550)
  send(run, 'Player Anna')
  send(run, 'S1 NTe 2')
  const copy = restore(run)
  send(run, 'Player ANDrÁs')
  run.editPlayer('András', '#112233', 1)
  for (let i = 0; i < 10; i++) {
    run.advance(500)
    copy.advance(500)
    assert.deepEqual(run.ships, copy.ships)
  }
  assert.deepEqual(
    run.ships.map((u) => u.p.i),
    [91, 92],
  )
  assert.equal(run.ships[0].queue[0].follow, 'C1')
})

test('simultaneous private A1 alerts survive reload without cross-crew replies', () => {
  let run = setup()
  run.layout.rocks.push(88, 91)
  run.layout.objectIds = ['O1', 'O2']
  send(run, 'S1 NTe')
  send(run, 'Player Anna')
  send(run, 'S1 NTe')
  run.paused = false
  run.advance(6000)
  run = restore(run)
  assert.equal(run.crews.get(1)!.unread.size, 1)
  const report = run.reports[0]
  assert.equal(report.ref, 'A1')
  assert.equal(run.crew.history[0], report)
  const reply = parse(run, 'A1 Cancel')
  run.switchTo(1)
  assert.equal(run.crew.unread.size, 0)
  assert.equal(run.reports[0].ref, 'A1')
  assert.match(run.answer(report, 'cancel'), /expired/)
  reply.commit!()
  send(run, 'A1 Cancel')
  assert.equal(run.reports.length, 0)
  run.switchTo(2)
  assert.equal(run.reports[0], report)
})

test('deleted targets invalidate decisions and cannot be replaced by a new ship', () => {
  let run = setup()
  send(run, 'S1 Nf C1, S1 NT C1')
  run.switchTo(2)
  run.removePlayer(2)
  assert.equal(run.active, 1)
  assert.throws(() => run.removePlayer(1))
  run.editPlayer('Anna', '#ff8669')
  run.addShip(90, 3)
  run = restore(run)
  assert.deepEqual(run.contacts, ['C2'])
  assert.match(run.reports[0].text, /lost contact with C1/)
  send(run, 'A1 cancel')
  assert.match(run.reports[0].text, /lost contact with C1/)
  assert.equal(new Run(run.layout).ships.length, 2)
})

test('player matching, completion and rename preserve accents and command context', () => {
  const run = setup()
  run.editPlayer('Anna Maria', '#121212')
  for (const input of ['Player An', 'Player Other', 'Player Anna!', 'Player Anna, E', 'Player Anna rename']) {
    assert.equal(parse(run, input).commit, undefined, input)
  }
  assert.deepEqual(
    choices(run, 'Player An', parse(run, 'Player An')).options.map((c) => c.label),
    ['András', 'Anna', 'Anna Maria'],
  )
  assert.equal(parse(run, 'pAn').commit, undefined)
  assert.equal(parse(run, 'P Anna').switchId, 2)
  send(run, 'panna')
  assert.equal(run.active, 2)
  send(run, 'Player Anna M')
  assert.equal(run.active, 3)
  send(run, 'Player Réka Jane rename')
  assert.equal(run.player.name, 'Réka Jane')
  assert.equal(run.active, 3)
  assert.throws(() => run.editPlayer('AnnA', '#000000'))
  assert.throws(() => run.editPlayer('Jack', run.player.color))
  assert.throws(() => run.editPlayer('Jack rename', '#000000'))
  assert.equal(run.now, 0)
  assert.ok(run.paused)
})

test('legacy saves adopt the original fleet and validate immutable target bindings', () => {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 90, e: 100 })
  const run = new Run(layout)
  send(run, 'S1 Nf S2, G1 Madd all')
  const data = JSON.parse(encodeRun(run))
  data.rules = 4
  delete data.layout.roster
  for (const u of data.ships) delete u.owner
  delete data.ships[0].queue[0].targetKey
  const restored = decodeRun(JSON.stringify(data), structuredClone(data.layout))
  assert.equal(restored.ships[0].queue[0].targetKey, 'S2')
  assert.deepEqual(restored.groups.get('G1')?.members, ['S1', 'S2'])
  data.ships[0].queue[0].targetKey = 'S1'
  assert.throws(() => decodeRun(JSON.stringify(data), restored.layout))
})

test('overlapping groups serialize shared duty and a joint order moves a shared ship once', () => {
  let run = setup()
  send(run, 'G1Maa, G2Maa, G1 NTE, G2 NTE')
  assert.equal(run.fleet[0].duty, 'G1')
  run = restore(run)
  run.paused = false
  run.advance(5000)
  assert.equal(run.fleet[0].p.i, 89)
  send(run, 'G1G2 NT W')
  run.advance(5000)
  assert.equal(run.fleet[0].p.i, 88)
  send(run, 'S1ML')
  assert.deepEqual(
    [...run.groups.values()].map((g) => g.members),
    [[], []],
  )
})

test('multi-digit contacts, group targets and local ship numbers stay distinct', () => {
  const run = setup()
  run.editPlayer('Bea', '#00ff88')
  run.addShip(70, 3)
  for (let i = 0; i < 10; i++) run.addShip(i, 2)
  run.addShip(71)
  send(run, 'S1NFC12, S2 NT C1')
  assert.equal(run.fleet[0].queue[0].targetKey, identity(run.ships.at(-2)!))
  assert.equal(run.fleet[1].queue[0].goal, run.ships[1].p)
  send(run, 'G1Maa, G1 Nf C2')
  assert.ok(run.fleet.every((u) => u.queue[0].targetKey === identity(run.ships[2])))
  assert.deepEqual(restore(run).contacts, run.contacts)
})

test('Contact suggests other players, then only their observer-local IDs', () => {
  const run = setup()
  run.editPlayer('Anna Maria', '#121212')
  run.addShip(10, 3)
  run.addShip(11)
  send(run, 'Player Anna')
  function labels(input: string) {
    const preview = parse(run, input)
    assert.equal(preview.commit, undefined)
    return choices(run, input, preview).options.map(option => option.label)
  }
  assert.deepEqual(labels('c'), ['András', 'Anna Maria'])
  assert.deepEqual(labels('Contact And'), ['C1', 'C3'])
  assert.deepEqual(labels('can'), ['András', 'Anna Maria'])
  assert.deepEqual(labels('cand'), ['C1', 'C3'])
  assert.deepEqual(labels('candrás'), ['C1', 'C3'])
  assert.deepEqual(labels('Contact ANDRÁS '), ['C1', 'C3'])
  assert.deepEqual(labels('c Anna Maria'), ['C2'])
  assert.deepEqual(labels('Contact András C2'), [])
  const ship = run.ships.find(u => run.label(u) === 'C1')!
  ship.e -= 17
  ship.charge = 17
  for (const command of ['C1', 'Contact András C1', 'S1NFC1', 'S1WFC1P30'])
    assert.deepEqual(parse(run, command).sensorContact, { id: 'C1', energy: ship.e, charge: 17 }, command)
  assert.equal(parse(run, 'Contact András C2').sensorContact, undefined)
})

test('repeat Fire Target after recharge tracks a contact that moved off axis', () => {
  const run = setup()
  run.switchTo(2)
  send(run, 'S1NTNE')
  run.switchTo(1)
  run.paused = false
  send(run, 's1wfftc1')
  run.advance(5 * run.laser.tick)
  const shooter = run.fleet[0]
  assert.equal(shooter.charge, run.systems.laser)
  assert.equal(shooter.weapons.length, 0)
  assert.equal(run.completedOrders, 2)
  assert.deepEqual(parse(run, 'S1WFFT').commandOptions?.options, ['C1'])
  for (const command of ['s1wfftc1', 'S1 WF Ful Tar C1', 'S1 Weapons Fire Full Target C1', 'S1 FC1']) {
    const draft = parse(run, command)
    assert.ok(draft.commit, command + ' ' + draft.text)
    assert.match(draft.text, /Clear to fire/)
  }
  assert.equal(parse(run, 'S1WFFTC2').commit, undefined)
  send(run, 'S1 FC1')
  run.advance(1)
  assert.equal(shooter.charge, run.systems.laser)
  assert.equal(parse(run, 'S1WFFTC1').commit, undefined, 'pending shot already reserves the charge')
  assert.equal(run.reports.length, 0)
  run.switchTo(2)
  send(run, 'S1NTSW')
  run.switchTo(1)
  run.advance(5 * run.laser.tick)
  assert.equal(shooter.weapons.length, 0)
  assert.equal(run.completedOrders, 4)
  assert.ok(run.ships[1].shield < run.systems.shield)
})

test('Fire Target waits behind an intervening ship and accepts repeated clear shots', () => {
  const run = setup()
  run.paused = false
  for (const command of ['s1wfftc1', 's1wfftc1', 's1 fc1']) {
    send(run, command)
    run.advance(5 * run.laser.tick)
  }
  assert.equal(run.completedOrders, 3)
  run.paused = true
  run.addShip(89)
  assert.match(parse(run, 'S1WFFTC1').text, /Blocked by S2/)
  send(run, 'S1 FC1')
  assert.equal(run.fleet[0].weapons[0].waiting, 'Blocked by S2')
})

test('player rename enforces both name length boundaries', () => {
  const run = setup()
  for (const name of ['Jo', '1234567890123']) {
    const command = parse(run, 'Player ' + name + ' rename')
    assert.match(command.text, /3–12/)
    assert.equal(command.commit, undefined)
  }
  for (const name of ['Joe', '123456789012']) {
    parse(run, 'Player ' + name + ' rename').commit!()
    assert.equal(run.player.name, name)
  }
})
