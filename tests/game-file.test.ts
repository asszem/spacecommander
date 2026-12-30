import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'
import { encodeRun } from '../src/simulation/navigationSave'
import { decodeGame, encodeGame } from '../src/ui/gameFile'

const settings = { preserve: false, hexes: true, model: 2, channel: 'G1', fraction: 0.75 }

function snapshot() {
  const run = new Run(fresh())
  run.paused = true
  run.editPlayer('Anna', '#ffff00')
  run.addShip(91, 2)
  run.addShip(89)
  run.crew.history.push('First crew')
  run.switchTo(2)
  run.crew.history.push('Second crew')
  parse(run, 'G1MAS1').commit!()
  parse(run, 'G1WC10').commit!()
  run.paused = false
  run.advance(5)
  run.paused = true
  const raw = encodeGame(run, settings, owner => ({
    entries: ['S1S', 'G1WC' + owner], legacy: 1,
  }))
  return { run, raw }
}

test('portable games restore both crews, settings, orders and command recall', () => {
  const { run, raw } = snapshot()
  const restored = decodeGame(raw, 4)
  assert.deepEqual(restored.settings, settings)
  assert.deepEqual(restored.histories.map(h => h.entries[1]), ['G1WC1', 'G1WC2'])
  assert.equal(restored.histories[0].legacy, 1)
  assert.deepEqual(JSON.parse(encodeRun(restored.run)), JSON.parse(encodeRun(run)))
  for (const game of [restored.run, run]) {
    game.paused = false
    game.advance(500)
  }
  assert.equal(encodeRun(restored.run), encodeRun(run))
})

test('portable games reject corrupt settings, layouts, histories and live state', () => {
  const { raw } = snapshot()
  assert.throws(() => decodeGame('{', 4))
  for (const [path, value] of [
    ['version', 999], ['settings.model', -1], ['settings.channel', 'G99'],
    ['game.layout.ms', 0], ['game.layout.ships.0.i', 99999],
    ['game.ships.0.e', -5], ['game.crews.0.1.history', null],
    ['histories.1.owner', 1], ['histories.0.entries', [false]],
  ] as const) {
    const data = JSON.parse(raw)
    const keys = path.split('.')
    const last = keys.pop()!
    keys.reduce((obj, key) => obj[key], data)[last] = value
    assert.throws(() => decodeGame(JSON.stringify(data), 4), path)
  }
})
