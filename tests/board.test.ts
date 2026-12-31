import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, match, validateConfig, validate, ai, controls, view } from '../src/config'
import { deploy, cells, pick, rays, distance, groups } from '../src/board'
test('geometry, components, capacity and settings', () => {
  validateConfig()
  for (const doubleEscapeMs of [0, -1, 0.5])
    assert.throws(() => validateConfig(match, ai, { ...controls, doubleEscapeMs }), /controls.json.*doubleEscapeMs/)
  for (const obstacleWaitTicks of [-1, 1.5]) assert.throws(() => validateConfig({ ...match, obstacleWaitTicks }))
  for (const groupWaitTicks of [-1, 1.5]) assert.throws(() => validateConfig({ ...match, groupWaitTicks }))
  assert.throws(() => validateConfig({ ...match, reportCooldown: 0 }))
  assert.throws(() => validateConfig({ ...match, rows: 0 }), /match.json.*rows/)
  for (const p of cells) {
    assert.equal(pick(p.x, p.y), p)
    for (const path of rays[p.i]) path.forEach((v, i) => assert.equal(distance(p, v), i + 1))
  }
  for (let players = 2; players <= 6; players++) {
    const s = { ...defaults, players, ships: 10 }
    const u = deploy(s)
    assert.deepEqual(u, deploy(s))
    assert.equal(groups(u).length, players)
    assert.equal(new Set(u.map((a) => a.p.i)).size, players * 10)
  }
})
test('reports invalid config paths and binding conflicts', () => {
  assert.throws(() => validateConfig(match, { ...ai, variation: 1 }), /ai.json.*variation/)
  assert.throws(
    () =>
      validateConfig(match, ai, {
        ...controls,
        ship: ['a', 'a', 's', 'h', 'd', 'l'],
      }),
    /controls.json.*ship/,
  )
  assert.throws(
    () => validateConfig(match, ai, controls, { ...view, volume: -1 }),
    /presentation.json.*volume/,
  )
  assert.throws(() => validate({ ...defaults, surplus: 'bounce' as 'refund' }), /combat.json.*surplus/)
})
test('execution configuration rejects unknown policies, impossible timings and old replays', () => {
  assert.throws(() => validate({ ...defaults, fire: 'reckless' as 'safe' }))
  assert.throws(() => validate({ ...defaults, doctrineFire: { focus: 'other' as 'last' } }))
  for (const rules of [
    { launch: 0 },
    { floor: 10 },
    { travel: 900 },
    { xpScale: 0 },
    { waitCap: 0 },
    { alert: -1 },
  ]) {
    assert.throws(() => validate({ ...defaults, rules: { ...defaults.rules, ...rules } }))
  }
})
test('hex number sizes and colors are validated independently', () => {
  const validateHex = (settings: Partial<typeof view.hexNumbers>) =>
    validateConfig(match, ai, controls, { ...view, hexNumbers: { ...view.hexNumbers, ...settings } })
  validateHex({ fontSize: 8, matchFontSize: 32, color: '#AAbb00' })
  for (const settings of [{ fontSize: 7 }, { fontSize: 12.5 }, { matchFontSize: 33 },
    { color: 'blue' }, { matchColor: '#123' }, { glowColor: '#12345z' },
    { occupiedColor: 'cyan' }, { occupiedMatchColor: '#12345678' }])
    assert.throws(() => validateHex(settings), /presentation.json.*hexNumbers/)
})
test('bounded inspection settings', () => {
  for (const groupColors of [[], ['blue'], ['#12345']])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, groupColors }), /presentation.json.*groupColors/)
  for (const commandHistoryLimit of [0, -1, 1.5])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, commandHistoryLimit }))
  validateConfig(match, ai, controls, { ...view, chatScrollMs: 0 })
  for (const mouseFlightMs of [0, -1, 0.5, Infinity])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, mouseFlightMs }), /mouseFlightMs/)
  for (const mouseCooldownMs of [-1, 0.5, Infinity])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, mouseCooldownMs }), /mouseCooldownMs/)
  for (const mouseMessages of [[], [" "]])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, mouseMessages }), /mouseMessages/)
  for (const taglines of [[], ['only'], ['one', ' '], ['one', 'one']])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, taglines }), /taglines/)
  for (const favoriteTaglineCount of [0, 1.5, view.taglines.length])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, favoriteTaglineCount }), /favoriteTaglineCount/)
  for (const favoriteTaglineChance of [-1, 1.1, NaN])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, favoriteTaglineChance }), /favoriteTaglineChance/)
  for (const chatScrollMs of [-1, 0.1, Infinity])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, chatScrollMs }), /chatScrollMs/)
  for (const [min, max] of [[0, 100], [100, 100], [200, 100], [1, 1.5], [1, 2 ** 31]])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, shipReplyDelayMs: { min, max } }))
  for (const historyTicks of [-1, 51, 2.1])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, historyTicks }))
  for (const k of ['developmentPlayback', 'enemySchedule'])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, [k]: 1 }))
})

test('setup requires four distinct player names and thirteen distinct colors', () => {
  for (const playerNames of [[], ['A', 'a', 'B', 'C'], ['A', 'B', '', 'C']])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, playerNames }), /playerNames/)
  for (const colors of [view.colors.slice(1), [...view.colors.slice(1), view.colors[1].toUpperCase()]])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, colors }), /colors/)
})

test('speed options include normal play and distinct increasing rates', () => {
  for (const gameSpeeds of [[], [0, 1, 2, 3], [0.5, 1, 1, 3], [0.5, 1, 3, 2], [0.5, 2, 3, 4]])
    assert.throws(() => validateConfig(match, ai, controls, { ...view, gameSpeeds }), /gameSpeeds/)
})

test('grid and event lights require six-digit colors', () => {
  for (const key of Object.keys(view.grid)) {
    const grid = { ...view.grid, [key]: '#fff' }
    assert.throws(() => validateConfig(match, ai, controls, { ...view, grid }), /presentation.json.*grid/)
  }
})
