import { parse } from '../src/commands/sandbox'
import { encodeRun, decodeRun } from '../src/simulation/navigationSave'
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
  for (const change of [{ minRocks: 25 }, { maxRocks: 61 }, { clustering: 'other' }])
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
      const settings = { ...match.scenario, types: match.scenario.types.map(t => ({ ...t, count: t.name === 'Scout' ? 15 : 0 })), minRocks: n, maxRocks: n, clustering }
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

test('fixed fleets preserve custom capacity through commands, recharge and saves', () => {
  const settings = structuredClone(match.scenario)
  settings.types[0].count = 2
  settings.types[0].maxCharge = 7
  settings.types[1].count = 0
  const layout = generateScenario(run, scenarioCode(417, 4, settings))
  validateLayout(layout)
  const game = new Run(layout)
  for (const player of game.players) {
    assert.deepEqual(game.ships.filter(s => s.owner === player.id).map(s => [s.e, s.charge, s.chargeTarget]),
      [[60,7,7],[60,7,7],[100,25,25],[160,40,40]])
  }
  assert.match(parse(game, 'S1WC8').text, /capacity is 7/)
  game.ships[0].charge = 0
  const saved = decodeRun(encodeRun(game), structuredClone(layout))
  saved.paused = false
  saved.advance(10000)
  assert.equal(saved.ships[0].charge, 7)
  assert.equal(saved.ships[0].maxCharge, 7)
  parse(saved, 'S1WC50%').commit!()
  saved.advance(1000)
  assert.equal(saved.ships[0].chargeTarget, 3)
  parse(saved, 'S1WCMax').commit!()
  saved.advance(10000)
  assert.equal(saved.ships[0].charge, 7)
})

test('fixed fleets reject invalid totals, energy and capacity', () => {
  for (const change of [{ energy: -1 }, { energy: 161 }, { maxCharge: 2.5 }, { maxCharge: 41 },
    { maxCharge: 0 }, { count: 15 }, { count: -1 }]) {
    const config = structuredClone(match)
    Object.assign(config.scenario.types[0], change)
    assert.throws(() => validateConfig(config), /scenario/)
    assert.equal(decodeScenario(scenarioCode(42, 4, config.scenario), 4), undefined)
  }
  const config = structuredClone(match)
  for (const type of config.scenario.types) type.count = 0
  assert.throws(() => validateConfig(config), /scenario/)
})

test('VC2 preserves a partial starting charge with the old full refill limit', () => {
  const code = 'VC2-0000016-I5FPF-M-0.100.100.20.20-1.80.80.3.3-0.40.65.15.20-0.60.80.8.14'
  const game = new Run(generateScenario(run, code))
  assert.equal(game.ships.length, 8)
  assert.ok(game.ships.every(s => s.e === 80 && s.charge === 3 && s.maxCharge === 20))
})

test('all crews share the four classes and a Destroyer can refill and reload at 160/40', () => {
  const layout = generateScenario(run, scenarioCode(128, 4, match.scenario))
  validateLayout(layout)
  const game = new Run(layout)
  for (const player of game.players) {
    assert.deepEqual(game.ships.filter(s => s.owner === player.id).map(s => [s.type, s.hull, s.shield, s.e, s.maxCharge, s.charge]), [
      ['Scout', 40, 30, 60, 10, 10], ['Fighter', 65, 45, 80, 15, 15],
      ['Frigate', 100, 60, 100, 25, 25], ['Destroyer', 180, 110, 160, 40, 40],
    ])
  }
  const destroyer = game.fleet[3]
  destroyer.e = 155
  destroyer.charge = 35
  game.advance(10000)
  assert.deepEqual([destroyer.e, destroyer.charge], [160, 40])
  const restored = decodeRun(encodeRun(game), structuredClone(layout)).fleet[3]
  assert.deepEqual([restored.type, restored.e, restored.maxCharge, restored.charge], ['Destroyer', 160, 40, 40])
})

test('VC3 preserves the old class order', () => {
  const layout = generateScenario(run, 'VC3-0000016-G8CNS-1.100.5-1.80.10-1.60.20-1.90.15')
  assert.deepEqual(layout.ships.slice(0, 4).map(s => s.type), ['Scout', 'Frigate', 'Destroyer', 'Cruiser'])
})

test('mixed fleets replay exact class counts in player order with shared power', () => {
  const settings = { ...match.scenario, types: match.scenario.types.map((t, i) => ({
    ...t, count: i === 0 ? 2 : i === 1 ? [1, 2, 0, 3] : 1,
  })) }
  const code = scenarioCode(42, 4, settings)
  assert.deepEqual(decodeScenario(code.toLowerCase(), 4)?.settings, settings)
  const layout = generateScenario(run, code)
  validateLayout(layout)
  assert.deepEqual(generateScenario(run, code), layout)
  for (const [slot, player] of run.players.entries()) {
    const ships = layout.ships.filter(s => s.owner === player.id)
    assert.equal(ships.length, [5, 6, 4, 7][slot])
    assert.equal(ships.filter(s => s.type === 'Fighter').length, [1, 2, 0, 3][slot])
    assert.ok(ships.filter(s => s.type === 'Fighter').every(s => s.e === 80 && s.charge === 15))
  }
  for (const bad of ['1,2,3', '1,2,3,4,5', '1,2,12,3', '1,2,,3'])
    assert.equal(decodeScenario(code.replace('1,2,0,3', bad), 4), undefined)
  const single = settings.types.map((t, i) => ({ ...t, count: [0, 0, 0, Number(i === 0)] }))
  const solo = generateScenario(run, scenarioCode(42, 4, { ...settings, types: single }))
  validateLayout(solo)
  assert.deepEqual(solo.ships.map(s => s.owner), [run.players[3].id])
  const emptyFleet = settings.types.map(t => ({ ...t, count: 0 }))
  assert.equal(decodeScenario(scenarioCode(42, 4, { ...settings, types: emptyFleet }), 4), undefined)
})

test('custom defenses survive seed replay and saves and cap shield recovery', () => {
  const settings = structuredClone(match.scenario)
  Object.assign(settings.types[0], { hull: 175, shield: 80 })
  Object.assign(settings.types[1], { hull: 55, shield: 0 })
  const code = scenarioCode(417, 4, settings)
  const layout = generateScenario(run, code)
  validateLayout(layout)
  const game = new Run(layout)
  assert.deepEqual(game.fleet.slice(0, 2).map(u => [u.hull, u.shield]), [[175, 80], [55, 0]])
  game.fleet[0].shield = 78
  const restored = decodeRun(encodeRun(game), structuredClone(layout))
  restored.paused = false
  restored.advance(5000)
  assert.deepEqual(restored.fleet.slice(0, 2).map(u => [u.maxHull, u.shield]), [[175, 80], [55, 0]])
  assert.equal(decodeScenario(code.replace('175.80', '0.80'), 4), undefined)
  assert.equal(decodeScenario(code.replace('175.80', '175.10001'), 4), undefined)
  const old = code.replace('VC7', 'VC4').replace(/B[.0-9-]+$/, '').replace(/\.\d+\.\d+(?=-|$)/g, '')
  assert.equal(generateScenario(run, old).ships[0].maxShield, 40)
})
