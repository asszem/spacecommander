import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cells, distance, neighbors } from '../src/board'
import { match, validateConfig } from '../src/config'
import { Run, fresh } from '../src/simulation/sandbox'
import { enablePlayers } from '../src/simulation/setup'
import { decodeScenario, generateScenario, scenarioCode } from '../src/simulation/scenario'
import { validateLayout } from '../src/ui/layout'

const run = new Run(fresh())
enablePlayers(run)

test('scenario codes validate settings and restore the board independently of the current layout', () => {
  for (const change of [{ minShips: 0 }, { maxShips: 16 }, { minRocks: 25 }, { maxRocks: 61 }, { clustering: 'other' }])
    assert.throws(() => validateConfig({ ...match, scenario: { ...match.scenario, ...change } }), /scenario/)
  const code = scenarioCode(0xffffffff, 4, match.scenario)
  assert.deepEqual(decodeScenario(code.toLowerCase(), 4)?.settings, match.scenario)
  assert.equal(decodeScenario(code, 3), undefined)
  assert.equal(decodeScenario('VC1-0000000-00000', 4), undefined)
  assert.throws(() => generateScenario(run, 'VC2-unknown'))
  const first = generateScenario(run, code)
  const other = new Run(generateScenario(run, scenarioCode(123, 4, match.scenario)))
  assert.deepEqual(generateScenario(other, code), first)
  for (const a of first.ships)
    for (const b of first.ships)
      if (a.owner !== b.owner) assert.ok(distance(cells[a.i], cells[b.i]) >= 3)
})

test('generated fleets have connected exits and valid registries even at maximum density', () => {
  for (const clustering of ['mixed', 'scattered', 'clustered']) {
    for (const n of [0, 24, 60]) {
      const settings = { minShips: 15, maxShips: 15, minRocks: n, maxRocks: n, clustering, equal: true }
      const layout = generateScenario(run, scenarioCode(42, 4, settings))
      validateLayout(layout)
      assert.equal(layout.ships.length, 60)
      assert.equal(layout.rocks.length, n)
      const free = new Set(cells.filter(p => !layout.rocks.includes(p.i) && !layout.ships.some(u => u.i === p.i)))
      const reached = new Set([free.values().next().value!])
      for (const p of reached) for (const q of neighbors[p.i]) if (free.has(q)) reached.add(q)
      assert.equal(reached.size, free.size)
      for (const u of layout.ships) assert.ok(neighbors[u.i].some(n => reached.has(n)))
    }
  }
})

test('VC1 keeps shared equal-fleet scenarios stable on the 16 × 11 board', () => {
  const layout = generateScenario(run, 'VC1-0000016-I5FPF')
  assert.deepEqual(layout.ships.map(u => u.i), [74, 73, 160, 128, 3, 2, 159, 143])
  assert.deepEqual(layout.rocks, [19, 18, 36])
})
