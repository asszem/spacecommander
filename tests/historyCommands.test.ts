import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run } from '../src/simulation/sandbox'
import { historyCommand } from '../src/ui/commandHistory'

test('history commands accept compact, spaced and intermediate prefixes only at valid scopes', () => {
  const run = new Run(fresh())
  for (const verb of ['h', 'HI', 'his', 'hist', 'histo', 'histor', 'history']) {
    assert.equal(historyCommand(run, ':' + verb, '')?.clear, false)
    for (const suffix of ['c', 'cl', 'cle', 'clea', 'clear']) {
      const command = historyCommand(run, 'Group 1 :' + verb + ' ' + suffix, '')
      assert.equal(command?.scope, 'G1')
      assert.equal(command?.clear, true)
      assert.equal(historyCommand(run, 'S1:' + verb + suffix, '')?.scope, 'S1')
    }
  }
  assert.equal(historyCommand(run, ':history clear', 'S1')?.scope, 'S1')
  assert.equal(historyCommand(run, ':history', 'G1')?.scope, 'G1')
  assert.equal(historyCommand(run, ':', '')?.ready, false)
  for (const value of ['S1N:h', 'G1M:history clear', 'S1S2:h', ':clear', ':history close', ':history clear all'])
    assert.equal(historyCommand(run, value, ''), undefined, value)
})
