import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { directPreview, inChannel } from '../src/commands/comm'

test('Comm opens only for a single live ship and Close is scoped to the open channel', () => {
  const run = new Run(fresh())
  for (const input of ['S1C', 'Ship 1 Comm', 's1 comm']) assert.equal(parse(run, input).comm, 'S1')
  for (const input of ['Close', 'S2C', 'G1C', 'S1NTE,S1C', 'S1C,E'])
    assert.equal(parse(run, input).comm, undefined, input)
  for (const prefix of ['c', 'CL', 'clo', 'Clos', 'Close'])
    assert.equal(directPreview(run, 'S1', prefix).comm, 'close', prefix)
  for (const invalid of ['', 'closed', 'clo S2'])
    assert.equal(directPreview(run, 'S1', invalid).comm, undefined, invalid)
  assert.equal(directPreview(run, 'S1', '').commit, undefined)
  assert.equal(inChannel({ sender: 'S10 Bridge', ack: 'Ready.' }, 'S1'), false)
})

test('direct commands keep one recipient across batches, while allowing other ships as targets', () => {
  const run = new Run(fresh())
  run.paused = true
  run.addShip(91)
  const read = (input: string) => directPreview(run, 'S2', input)
  for (const input of [
    'XO',
    'Player Anna',
    'E',
    'G1MAA',
    'S1NTW',
    'NTW,S1NTE',
    'NTW,E',
    'NTW,Close',
    'A1w',
  ]) {
    const draft = read(input)
    assert.equal(draft.commit, undefined, input)
    assert.equal(draft.execute, undefined, input)
    assert.equal(draft.comm, undefined, input)
  }
  assert.equal(read('NTTS1').issuedOrders?.[0].entityId, 'S1')
  assert.ok(read('H').guide)
  assert.deepEqual(read('S').statusIds, ['S2'])
  assert.ok(read('NTW1, NE 2').commit)
  const batch = read('NTW, NTE')
  assert.ok(batch.commit)
  batch.commit()
  assert.deepEqual(
    run.fleet.map((u) => u.queue.length),
    [0, 2],
  )
  read('!').commit!()
  assert.equal(run.fleet[1].queue.length, 0)
})

test('group direct communication scopes orders, management, and chat to one existing group', () => {
  const run = new Run(fresh())
  run.paused = true
  run.addShip(91)
  parse(run, 'G1MAS1nBlue').commit!()
  parse(run, 'G2MAS2').commit!()
  for (const input of ['G1C', 'Group 1 Comm', 'GBlue Comm'])
    assert.equal(parse(run, input).comm, 'G1', input)
  for (const input of ['G3C', 'G1G2C', 'S1G1C']) assert.equal(parse(run, input).comm, undefined)
  const read = (input: string) => directPreview(run, 'G1', input)
  for (const input of ['XO', 'S2NTW', 'G2NTW', 'NTW, G2NTE', 'G1G2NTE', 'E', 'Player Anna'])
    assert.equal(read(input).commit, undefined, input)
  for (const prefix of ['c', 'cl', 'Clo', 'clos', 'Close']) assert.equal(read(prefix).comm, 'close')
  assert.ok(read('H').guide?.[0].rows.some((row) => row.startsWith('[C]lose')))
  assert.ok(read('WCP10').commit)
  read('NTW, NTE').commit!()
  assert.ok(run.operations.has('G1'))
  assert.ok(!run.operations.has('G2'))
  read('MAS2').commit!()
  read('MN Red').commit!()
  assert.equal(run.groups.get('G1')?.name, 'Red')
  assert.deepEqual(run.groups.get('G1')?.members, ['S1', 'S2'])
  assert.ok(inChannel({ sender: "G1 'Blue' commander", ack: 'Ready.' }, 'G1'))
  for (const sender of ['G10 commander', 'S1 Bridge', 'G2 commander'])
    assert.ok(!inChannel({ sender, ack: 'Ready.' }, 'G1'))
})
