import test from 'node:test'
import assert from 'node:assert/strict'
import { rays } from '../src/board'
import { directPreview } from '../src/commands/comm'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'
import { encodeRun, decodeRun } from '../src/simulation/navigationSave'

function send(run: Run, input: string) {
  const draft = parse(run, input)
  assert.ok(draft.commit, input + ' ' + draft.text)
  return draft.commit()
}

test('space before the alias activates quick travel and fire', () => {
  const run = new Run(fresh())
  const travel = parse(run, 's1 H42')
  assert.ok(travel.commit)
  assert.equal(travel.overlay, true)
  assert.deepEqual(travel.issuedOrders, parse(run, 'S1NTH42').issuedOrders)
  assert.equal(parse(run, 'S1 F').quick?.command, 'S1WFFT')
  assert.equal(parse(run, 'S1 F42').commit, undefined)
  assert.equal(parse(run, 'S1 F42').quick?.canExpand, false)
  const create = parse(run, 's1ntt :alias f')
  assert.equal(create.quick?.creation, 'Create alias F=NTT')
  assert.ok(create.commit)
  for (const input of ['S1H', 'S1F', ' S1F', 'S1 Help', 'S1 Navigation Travel Hex 42'])
    assert.equal(parse(run, input).quick, undefined, input)
  assert.ok(directPreview(run, 'S1', ' h42').commit)
  assert.equal(directPreview(run, 'S1', ' h').quick?.canExpand, true)
  assert.equal(directPreview(run, 'S1', ' f').path, 'S1 Weapons Fire Target')
  send(run, 'G1MAA')
  assert.ok(parse(run, 'S1 H42').needsTravelPolicy)
  assert.ok(parse(run, 'S1 H42 After group orders').commit)
})

test('custom aliases expand once and require valid context and arguments', () => {
  const layout = fresh()
  layout.rocks.push(rays[layout.ships[0].i][0][0].i)
  const run = new Run(layout)
  assert.ok(parse(run, 'S1 F').commandOptions?.options.includes('O1'))
  assert.ok(parse(run, 'S1 FO1').commit)
  send(run, 's1wfft :alias f')
  assert.equal(run.fleet[0].weapons.length, 0)
  assert.match(send(run, ':ali'), /F=WFFT/)
  assert.equal(parse(run, 'S1F').quick, undefined)
  assert.equal(parse(run, 'S1 F').commit, undefined)
  assert.equal(parse(run, 'S1WF F').commit, undefined)
  assert.equal(parse(run, 'S1WF ').quick, undefined)
  assert.ok(directPreview(run, 'S1', ' fo1').commit)
  send(run, 's1 fo1')
  assert.equal(run.fleet[0].weapons[0].target, 'O1')
  send(run, 'S1NT :al go')
  assert.ok(parse(run, 'S1 GOE2').commit)
  send(run, 'S1H :alias x')
  assert.ok(parse(run, 'S1NT ').quick?.options?.some(option => option.value === 'S1NT X'))
  assert.ok(parse(run, 'S1NT x42').commit)
})

test('game saves preserve overrides and deletions, old games get defaults', () => {
  const run = new Run(fresh())
  send(run, 'S1WFFT :alias F')
  send(run, ':alias rem F')
  send(run, 'S1NT :a go')
  const saved = encodeRun(run)
  const restored = decodeRun(saved, run.layout)
  assert.deepEqual(restored.crew.aliases, run.crew.aliases)
  assert.equal(parse(restored, 'S1 F42').commit, undefined)
  assert.ok(parse(restored, 'S1 GOE2').commit)
  const old = JSON.parse(saved)
  old.aliases = [['GO', 'nTh']]
  const legacy = decodeRun(JSON.stringify(old), run.layout)
  assert.match(send(legacy, ':alias'), /GO=NTH/)
  assert.equal(parse(legacy, ':alias remove ').quick?.options?.[0].label, 'GO=NTH')
  assert.equal(parse(legacy, 'S1 ').quick?.options?.[0].label, 'GO=NTH')
  assert.equal(parse(legacy, 'S1 go').quick?.command, 'S1NTH')
  assert.equal(parse(legacy, 'S1 go').quick?.canExpand, true)
  delete old.aliases
  assert.equal(parse(decodeRun(JSON.stringify(old), run.layout), 'S1 F').quick?.command, 'S1WFFT')
  old.aliases = [['F', 'WFH42,S1NTE2']]
  assert.throws(() => decodeRun(JSON.stringify(old), run.layout))
})
