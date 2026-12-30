import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'

function fleet(indices = [83, 115, 51]) {
  const ships = indices.map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 }))
  return new Run({ ...fresh(), ships })
}
function send(run: Run, command: string) {
  const draft = parse(run, command)
  assert.ok(draft.commit, command + ' · ' + draft.text)
  return draft.commit()
}

test('group priority suspends personal orders, waits for the last arrival and survives reload', () => {
  const run = fleet([86, 80])
  send(run, 'S1 NTE 2, G1Maa, G1NTH88, G1 NTNE, S1 NTW 3A')
  run.advance(1500)
  assert.equal(run.ships[0].p.i, 87)
  assert.equal(run.ships[0].queue.length, 0)
  assert.equal(run.ships[0].duty, 'G1')
  assert.deepEqual(run.ships[0].personal?.queue.map((o) => o.left), [2, 3])
  assert.match(send(run, 'G1Nq'), /Q1.*H88\nNQ2.*northeast/)
  const saved = decodeRun(encodeRun(run), run.layout)
  send(saved, 'S1Nq2d')
  assert.equal(saved.operations.get('G1')?.queue.length, 2)
  saved.advance(20000)
  assert.equal(saved.operations.size, 0)
  assert.equal(saved.ships[0].personal, undefined)
  assert.equal(saved.ships[0].queue.length, 0)
  assert.equal(saved.ships[0].p.i, 74)
})

test('temporary assignment executes alone, lets the group advance and rejoins the current leg', () => {
  const run = fleet()
  send(run, 'G1Mas1s2, S1NTw2A, G1NTe, G1NTe6, S1NTe3n')
  assert.equal(run.ships[0].duty, 'now')
  run.advance(1300)
  assert.equal(run.operations.get('G1')?.queue.length, 1)
  assert.equal(run.ships[0].duty, 'now')
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(1500)
  assert.equal(saved.ships[0].duty, 'G1')
  assert.equal(saved.ships[0].personal?.queue[0].d, 3)
  send(saved, 'G1!')
  saved.advance(5000)
  assert.equal(saved.ships[0].personal, undefined)
  assert.equal(saved.ships[0].queue.length, 0)
})

test('leaving, removal and joining are transactional', () => {
  const run = fleet()
  send(run, 'G1Mas1s2, G1NTe3, G2Mas3, G2NTw')
  assert.ok(parse(run, 'G2Mas1').commit)
  assert.equal(parse(run, 'G1MrS1S3').commit, undefined)
  assert.equal(parse(run, 'S1ML, G9 NTE').commit, undefined)
  assert.deepEqual(run.groups.get('G1')?.members, ['S1', 'S2'])
  send(run, 'S1ML, G2Mas1')
  assert.equal(run.ships[0].duty, 'G2')
  send(run, 'S2NTe2l')
  assert.deepEqual(run.groups.get('G1')?.members, [])
  assert.equal(run.ships[1].queue[0].left, 2)
  send(run, 'G2 Mremove S1 S3')
  assert.deepEqual(run.groups.get('G2')?.members, [])
  assert.equal(run.operations.size, 0)
})

test('group queue editing, holding and skipping do not consume personal orders', () => {
  const run = fleet()
  send(run, 'G1Maa, G1NTw, G1NTe2, G1NTne3, S1NTe4a')
  send(run, 'G1Nsto')
  run.advance(5000)
  assert.equal(run.ships[0].p.i, 83)
  send(run, 'G1Nr')
  send(run, 'G1Nq2d')
  send(run, 'G1Nqn')
  assert.ok(run.ships.every((u) => u.queue[0].left === 3))
  send(run, 'G1Nq1d')
  assert.equal(run.ships[0].queue[0].left, 4)
  assert.equal(run.ships[1].queue.length, 0)
})

test('old saves keep the first membership and all existing ship orders', () => {
  const run = fleet()
  send(run, 'S1NTw2, G1Mas1')
  const data = JSON.parse(encodeRun(run))
  data.rules = 2
  delete data.operations
  data.groups.push(['G2', { members: ['S1', 'S2'], name: '' }])
  const restored = decodeRun(JSON.stringify(data), run.layout)
  assert.deepEqual(restored.groups.get('G2')?.members, ['S2'])
  assert.equal(restored.ships[0].queue[0].left, 2)
})
