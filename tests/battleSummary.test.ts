import test from 'node:test'
import assert from 'node:assert/strict'
import { battle } from '../scripts/deathmatch'
import { parse } from '../src/commands/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { battleStats, battleSummary } from '../src/ui/battleSummary'

function summary(run: ReturnType<typeof battle>, visit = 0) {
  return battleSummary(run, visit)
    .map((part) => (typeof part === 'string' ? part : part.text))
    .join('')
}

test('standings distinguish leaders, ties, losses and the final result', () => {
  const run = battle('42', [[17, 18], [30]])
  assert.match(summary(run), /Bram leads with 2 ships/)
  assert.match(summary(run, 1), /Ozzel trails with 1 ship\./)
  run.ships.shift()
  assert.match(summary(run, 2), /dead even/)
  assert.match(summary(run), /lost 1 ship so far/)
  run.ships.pop()
  assert.match(summary(run), /Bram wins/)
  run.ships.pop()
  assert.match(summary(run), /draw/)
  assert.match(summary(battle('42', [])), /zero ships/)
})

test('commentary counts submitted messages and completed steps across save and reload', () => {
  const run = battle('42', [[17], [30]])
  parse(run, 'S1NTE2').commit!()
  run.crew.history.push({ command: 'S1NTE2' }, { sender: 'Bridge', ack: 'Yes.' })
  run.crews.get(2)!.history.push({ command: 'S1 Status' })
  assert.equal(battleStats(run).distance, 0)
  run.advance(10000)
  const saved = encodeRun(run)
  const resumed = decodeRun(saved, run.layout)
  assert.equal(battleStats(resumed).distance, 2)
  assert.equal(battleStats(resumed).commands, 2)
  assert.match(summary(resumed), /0:09/)
  assert.match(summary(resumed, 1), /2 hexes/)
  assert.match(summary(resumed, 2), /2 commands/)
  const data = JSON.parse(saved)
  delete data.hexesTravelled
  assert.equal(battleStats(decodeRun(JSON.stringify(data), run.layout)).distance, undefined)
  data.hexesTravelled = -1
  assert.throws(() => decodeRun(JSON.stringify(data), run.layout))
})
