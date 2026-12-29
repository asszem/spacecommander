import test from 'node:test'
import assert from 'node:assert/strict'
import { cells } from '../src/board'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'
import { encodeRun, decodeRun } from '../src/simulation/navigationSave'

function blocked() {
  const ships = [82, 86].map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 }))
  const run = new Run({ ...fresh(), ships, rocks: [83, 87], ms: 1000 })
  parse(run, 'G1Maa, G1 NTE, G1 NTW').commit!()
  run.advance(5000)
  return run
}

test('one group alert and one commander reply cover every blocked member across reload', () => {
  const run = blocked()
  assert.equal(run.events.length, 1)
  const saved = decodeRun(encodeRun(run), run.layout)
  assert.equal(saved.reports.length, 1)
  assert.equal(saved.ships[0].report, saved.ships[1].report)
  const reply = parse(saved, 'A1W5s')
  assert.equal(reply.sender, 'G1 commander')
  assert.deepEqual(reply.groupMembers, ['S1', 'S2'])
  assert.match(reply.commit!(), /G1.*S1, S2/s)
  assert.equal(saved.reports.length, 0)
  saved.advance(5000)
  assert.equal(saved.events.length, 1)
  assert.match(JSON.stringify(saved.events), /G1 commander.*S1, S2/)
  saved.layout.rocks = []
  saved.advance(1000)
  assert.equal(saved.events.length, 2)
  assert.match(JSON.stringify(saved.events[1]), /G1 commander.*clear.*S1, S2/)
})

test('cancel skips the current group order and keeps the next one', () => {
  const run = blocked()
  assert.match(parse(run, 'A1C').commit!(), /cancelled.*G1/)
  assert.equal(run.reports.length, 0)
  run.advance(2000)
  assert.deepEqual(run.ships.map((u) => u.p.i), [81, 85])
})

test('a temporary personal order reports independently of the remaining group', () => {
  const run = blocked()
  parse(run, 'S1 NTE now, then rejoin').commit!()
  run.advance(5000)
  assert.equal(run.reports.length, 2)
  const [personal, group] = run.ships.map((u) => u.report!)
  assert.equal(personal.order.groupSender, undefined)
  assert.equal(group.order.groupSender, 'G1 commander')
  assert.equal(group.ship.id, 'S2')
  assert.deepEqual(parse(run, group.ref).groupMembers, ['S2'])
  parse(run, group.ref + 'C').commit!()
  assert.equal(run.ships[0].report, personal)
})

test('different decisions stay separate and holding a group preserves its other alert', () => {
  const run = new Run({ ...fresh(), ships: [{ id: 'S1', i: 82, e: 1 }, { id: 'S2', i: 86, e: 100 }] })
  parse(run, 'G1Maa, G1 Npatrol H89 H90').commit!()
  run.layout.rocks.push(...cells.map((p) => p.i).filter((i) => i !== 82 && i !== 86))
  run.schedule(true)
  run.advance(35000)
  assert.equal(run.reports.length, 2)
  const [energy, route] = run.ships.map((u) => u.report!)
  assert.ok(energy.choices.includes('Recharge'))
  assert.ok(route.choices.includes('Navigate'))
  assert.match(parse(run, energy.ref + 'S').commit!(), /G1 resume/)
  assert.ok(run.operations.get('G1')?.held)
  assert.ok(run.ships.every((u) => u.held))
  assert.deepEqual(run.reports, [route])
})

for (const group of [false, true]) {
  test(`Always recharge repeats after reload for ${group ? 'group' : 'personal'} patrols only`, () => {
    const run = new Run({ ...fresh(), ships: [{ id: 'S1', i: 82, e: 1 }] })
    parse(run, group ? 'G1Maa, G1 Npatrol H84 H85' : 'S1 Npatrol H84 H85').commit!()
    parse(run, group ? 'A1A' : 'A1 Always recharge').commit!()
    assert.ok(run.ships[0].recover)
    const saved = decodeRun(encodeRun(run), run.layout)
    const ship = saved.ships[0]
    assert.equal(!!ship.alwaysRecharge, !group)
    assert.equal(!!saved.groups.get('G1')?.alwaysRecharge, group)
    saved.advance(11000)
    assert.equal(ship.e, 12)
    assert.ok(ship.action?.move)
    saved.advance(11000)
    assert.ok(ship.recover)
    assert.equal(saved.reports.length, 0)
    saved.advance(11000)
    assert.ok(ship.action?.move)
    assert.equal(saved.events.length, 0)
  })
}

test('group-first alerts verify ownership and accept names, shortcuts and timed replies', () => {
  const run = blocked()
  parse(run, 'G1 Mname Blue Wing').commit!()
  for (const address of ['g1a1', 'Group1 A1', 'G Blue Wing A1', 'gblue winga1', 'gwinga1']) {
    assert.equal(parse(run, address).report, run.reports[0], address)
    for (const suffix of ['w5s', 'f', ' Find way', 'c']) {
      const draft = parse(run, address + suffix)
      assert.ok(draft.commit, address + suffix)
      assert.equal(draft.text, parse(run, 'A1' + suffix).text)
    }
  }
  assert.equal(parse(run, 'G2A1C').commit, undefined)
  assert.equal(parse(run, 'G1A2W').commit, undefined)
  parse(run, 'G1A1W5s').commit!()
  assert.ok(run.ships.every((u) => u.action?.reportEveryMs === 5000))
})
