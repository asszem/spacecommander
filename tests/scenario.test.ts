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
      const settings = { ...match.scenario, minShips: 15, maxShips: 15, minRocks: n, maxRocks: n, clustering, equal: true }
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

test('matched fleets repeat a balanced shuffle and identical power without changing the map', () => {
  const settings = { ...structuredClone(match.scenario), minShips: 9, maxShips: 9 }
  for (const t of settings.types) t.enabled = true
  const code = scenarioCode(417, 4, settings)
  const layout = generateScenario(run, code)
  assert.deepEqual(decodeScenario(code.toLowerCase(), 4)?.settings, settings)
  const power = layout.ships.map(({ type, e, charge }) => ({ type, e, charge }))
  const first = power.slice(0, 9)
  assert.equal(new Set(first.slice(0, 4).map(s => s.type)).size, 4)
  for (const [i, ship] of first.entries()) {
    const t = settings.types.find(t => t.name === ship.type)!
    assert.equal(ship.type, first[i % 4].type)
    assert.ok(ship.e >= t.minEnergy && ship.e <= t.maxEnergy)
    assert.ok(ship.charge! >= t.minCharge && ship.charge! <= t.maxCharge)
  }
  for (const offset of [9, 18, 27]) assert.deepEqual(power.slice(offset, offset + 9), first)
  settings.distribution = 'independent'
  const other = generateScenario(run, scenarioCode(417, 4, settings))
  assert.deepEqual(other.ships.map(s => s.i), layout.ships.map(s => s.i))
  assert.deepEqual(other.rocks, layout.rocks)
  assert.notDeepEqual(other.ships, layout.ships)
  assert.deepEqual(generateScenario(run, other.seed), other)
})

test('fixed empty stores survive restart and manual ships still start full', () => {
  const settings = structuredClone(match.scenario)
  Object.assign(settings.types[0], { minEnergy: 0, maxEnergy: 0, minCharge: 0, maxCharge: 0 })
  const layout = generateScenario(run, scenarioCode(1, 4, settings))
  validateLayout(layout)
  const game = new Run(layout)
  assert.ok(game.ships.every(s => s.e === 0 && s.charge === 0 && s.chargeTarget === game.systems.laser))
  game.paused = true
  const free = cells.find(p => !game.rocks.includes(p.i) && game.ships.every(s => s.p !== p))!
  game.addShip(free.i)
  const manual = game.ships.at(-1)!
  assert.equal(manual.e, game.systems.battery)
  assert.equal(manual.charge, game.systems.laser)
  const legacy = new Run(generateScenario(run, 'VC1-0000016-I5FPF'))
  assert.ok(legacy.ships.every(s => s.e === game.systems.battery && s.charge === game.systems.laser))
})

test('starting power rejects invalid bounds, empty selections and malformed codes', () => {
  for (const change of [{ minEnergy: -1 }, { maxEnergy: 101 }, { minCharge: 2.5 }, { maxCharge: 21 },
    { minCharge: 5, maxCharge: 4 }, { maxEnergy: 20 }, { enabled: false }]) {
    const config = structuredClone(match)
    Object.assign(config.scenario.types[0], change)
    assert.throws(() => validateConfig(config), /scenario/)
    assert.equal(decodeScenario(scenarioCode(42, 4, config.scenario), 4), undefined)
  }
  const code = scenarioCode(42, 4, match.scenario)
  for (const invalid of [code.slice(0, 17), code.replace('VC2', 'VC1'), code + '-1', code.replace('-M-', '-Q-')])
    assert.equal(decodeScenario(invalid, 4), undefined)
})
