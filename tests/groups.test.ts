import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'

function fleet() {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 20, e: 25 }, { id: 'S3', i: 40, e: 25 })
  return new Run(layout)
}

test('overlapping groups add once, order together and disband independently', () => {
  const run = fleet()
  parse(run, 'g1as2 s3').commit!()
  parse(run, 'g1 add s2,s3').commit!()
  parse(run, 'g4 add all').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, ['S2', 'S3'])
  assert.deepEqual(run.groups.get('G4')?.members, ['S1', 'S2', 'S3'])
  assert.equal(parse(run, 'g1').sender, 'G1 commander')
  assert.deepEqual(parse(run, 'g1').groupMembers, ['S2', 'S3'])
  assert.deepEqual(parse(run, 'g1 m').groupMembers, ['S2', 'S3'])
  assert.equal(parse(run, 's1').groupMembers, undefined)
  parse(run, 'g1 n Blue Team').commit!()
  const order = parse(run, 'g1mne2')
  assert.equal(order.sender, "G1 'Blue Team' commander")
  order.commit!()
  assert.deepEqual(
    run.ships.map((u) => u.queue.length),
    [0, 1, 1],
  )
  assert.equal(parse(run, 'g d g1').commit, undefined)
  assert.equal(parse(run, 'g1 disband').sender, "G1 'Blue Team' commander")
  parse(run, 'g1 d').commit!()
  assert.deepEqual([...run.groups.keys()], ['G4'])
  assert.equal(parse(run, 'g1 status').commit, undefined)
})

test('drafts and invalid group commands leave the run untouched', () => {
  const run = fleet()
  assert.equal(parse(run, 'g1 add s2,s8').commit, undefined)
  assert.equal(parse(run, 'g1 add all, g1 follow s2').commit, undefined)
  assert.equal(run.groups.size, 0)
  const batch = parse(run, 'g1 add s2,s3, g1 n 12345678901234567890, g1 status')
  assert.equal(run.groups.size, 0)
  batch.commit!()
  assert.equal(parse(run, 'g1 n 123456789012345678901').commit, undefined)
  assert.equal(parse(run, 'g1 status').sender, "G1 '12345678901234567890' commander")
})

test('group membership accepts mixed separators without splitting names or IDs', () => {
  for (const input of ['g1as1s2', 'g1a s1 s2', 'g1as1-s2', 'g1-add-s1-s2', 'g1adds1,s2']) {
    const run = fleet()
    parse(run, input).commit!()
    assert.deepEqual(run.groups.get('G1')?.members, ['S1', 'S2'], input)
    parse(run, 'g1nRed-2B').commit!()
    assert.equal(run.groups.get('G1')?.name, 'Red-2B')
    assert.equal(parse(run, 'g1s').commit!(), parse(run, 'g1 status').commit!())
    parse(run, 'g1d').commit!()
    assert.equal(run.groups.size, 0)
  }
})

test('shortcuts, hyphens and compact commands have equivalent results', () => {
  const run = fleet()
  for (const [short, full] of [
    ['xoh', 'XO help'],
    ['xo-s', 'XO status'],
    ['s1h', 'S1 help'],
    ['s1s', 'S1 status'],
    ['s1-m-ne-3', 'S1 move NE 3'],
    ['s1-f-s2', 'S1 follow S2'],
    ['s1-p-h12-h13', 'S1 patrol H12 H13'],
    ['s1-m-s', 'S1 move south'],
  ]) {
    const draft = parse(run, short)
    assert.ok(draft.commit, short)
    assert.equal(draft.text, parse(run, full).text, short)
  }
})

test('temporary selections deduplicate recipients and end after one order', () => {
  for (const prefix of ['s1s2', 's1 s2', 's1,s2', 's1-s2', 'ship1s2s2']) {
    const run = fleet()
    const draft = parse(run, prefix)
    assert.deepEqual(draft.groupMembers, ['S1', 'S2'])
    assert.equal(draft.commit, undefined)
    parse(run, prefix + 'mne2, s3w').commit!()
    assert.deepEqual(
      run.ships.map((u) => u.queue.map((o) => o.left)),
      [[2], [2], [1]],
    )
    assert.equal(run.groups.size, 0)
  }
})

test('temporary orders validate all recipients and preserve explicit targets', () => {
  const run = fleet()
  assert.equal(parse(run, 's1s8e').commit, undefined)
  assert.equal(parse(run, 's1s2fs2').commit, undefined)
  assert.deepEqual(
    run.ships.map((u) => u.queue.length),
    [0, 0, 0],
  )
  parse(run, 's1,s2fs3').commit!()
  assert.deepEqual(
    run.ships.map((u) => u.queue[0]?.follow),
    ['S3', 'S3', undefined],
  )
  parse(run, 's1s2s2g2a, g2 n Wing').commit!()
  parse(run, 's3 g2 add').commit!()
  assert.deepEqual(run.groups.get('G2'), {
    members: ['S1', 'S2', 'S3'],
    name: 'Wing',
  })
})

test('XO lists named and overlapping groups as of the list command', () => {
  const run = fleet()
  assert.equal(parse(run, 'g list').commit!(), 'No groups.')
  parse(run, 'g1as1s2, g1n Blue Team, g2as2s3').commit!()
  for (const command of ['g list', 'gl', 'g-list', 'Group list']) {
    const list = parse(run, command)
    assert.equal(list.sender, 'First Officer (XO)')
    assert.equal(list.commit!(), "G1 'Blue Team' · S1, S2\nG2 · S2, S3")
  }
  const batch = parse(run, 'g1d, g list, g2d')
  assert.equal(batch.commit!().split('\n')[1], 'G2 · S2, S3')
  assert.equal(parse(run, 'gl').commit!(), 'No groups.')
})
