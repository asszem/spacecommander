import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, fresh } from '../src/simulation/sandbox'
import { recipientPicker } from '../src/ui/recipient'

test('recipient replacement keeps arguments, priority, earlier orders and direct input', () => {
  const run = new Run(fresh())
  run.fleet[0].name = 'Red Falcon'
  for (const [draft, expected] of [
    ['!S1NTW3', '!G2NTW3'],
    ['S1S2 Navigation Travel ', 'G2 Navigation Travel '],
    ['S1NTE, S2 NT H42', 'S1NTE, G2 NT H42'],
    ['SRed Falcon NT', 'G2 NT'],
    ['G1G2NTNE2', 'G2NTNE2'],
    ['S1MNBlue Wing', 'G2MNBlue Wing'],
  ]) assert.equal(recipientPicker(run, draft, '')?.replace('G2'), expected)
  assert.equal(recipientPicker(run, 'NTW3', 'S1')?.replace('G2'), 'NTW3')
  assert.equal(recipientPicker(run, 'XO help', ''), undefined)
})

test('recipient picker waits for unique matches and cycles by ID', () => {
  const run = new Run(fresh())
  run.fleet[0].name = 'Red Falcon'
  run.groups.set('G1', { name: 'Blue Falcon', members: ['S1'] })
  const picker = recipientPicker(run, 'S2NT', '')!
  assert.equal(picker.selection(run, 'Falcon'), undefined)
  assert.equal(picker.selection(run, 'sRed'), 'S1')
  assert.equal(picker.selection(run, 'blue'), 'G1')
  assert.equal(picker.selection(run, 'G9'), undefined)
  assert.equal(picker.tab(run, 'Falcon', false), 'S1')
  assert.equal(picker.tab(run, 'S1', true), 'G1')
})

test('switching excludes the current recipients, including named and direct addresses', () => {
  const run = new Run(fresh())
  run.fleet[0].name = 'Red Falcon'
  run.groups.set('G1', { name: 'Blue Falcon', members: ['S1'] })
  for (const [draft, direct] of [['S1NT', ''], ['SRed Falcon NT', ''], ['NT', 'S1'], ['S1S2NT', '']]) {
    const picker = recipientPicker(run, draft, direct)!
    assert.deepEqual(picker.preview(run, '').commandOptions?.options, ["G1 'Blue Falcon'"])
    assert.equal(picker.selection(run, 'S1'), undefined)
    assert.equal(picker.tab(run, '', false), 'G1')
  }
  assert.equal(recipientPicker(run, 'G1NT', '')!.selection(run, 'G1'), undefined)
})
