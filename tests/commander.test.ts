import test from 'node:test'
import assert from 'node:assert/strict'
import { battle, scenarios, simulate } from '../scripts/deathmatch'
import { advanceBattle, outcome, start } from '../src/ai/commander'
import { editAI } from '../src/ai/editor'
import { decide, observe } from '../src/ai/pursuit'
import { forIssuer } from '../src/commands/submission'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { validateCommander, ai } from '../src/config'
import type { Run } from '../src/simulation/sandbox'

function send(view: Run, text: string, queue = false) {
  view.crew.commander ??= start(view.now)
  editAI(view, 'Shift+Escape')
  for (const key of text) assert.equal(editAI(view, key), true)
  return editAI(view, queue ? 'Shift+Enter' : 'Enter')
}

test('AI ships keep moving more often than firing, including in an open firing lane', () => {
  for (const layout of Object.values(scenarios)) {
    const report = simulate(battle('42', layout), false, 60000)
    assert.equal(report.rejected, 0)
    assert.ok(report.shots > 0)
    assert.ok(report.moves > report.shots, JSON.stringify(report))
  }
})

test('live deathmatch reproduces commands, damage and victory across observation, speed, frames and save', () => {
  function replay(frame: number, owner: number, reload = false) {
    let run = battle('42')
    run.switchTo(owner)
    run.layout.ms = owner === 1 ? 300 : 1800
    const events: unknown[] = []
    const hooks = {
      submitted(view: Run, text: string, ok: boolean) {
        assert.ok(ok, text)
        events.push([view.now, view.active, text])
      },
      impact(view: Run) {
        events.push([view.now, view.ships.map((u) => [u.owner, u.hull, u.shield, u.e, u.charge])])
      },
    }
    advanceBattle(run, 755, hooks)
    assert.ok(run.crew.commander?.draft)
    if (reload) run = decodeRun(encodeRun(run), structuredClone(run.layout))
    while (run.now < 150000 && !run.paused) advanceBattle(run, frame, hooks)
    assert.equal(run.active, owner)
    assert.equal(outcome(run), 1)
    assert.equal(run.now, 138940)
    for (const u of run.ships) assert.ok([u.e, u.charge, u.shield, u.hull].every(Number.isInteger))
    return events
  }
  assert.deepEqual(replay(17, 1, true), replay(60000, 2))
})

test('AI command authority, nested orders, direct channels, aliases and private replies', () => {
  const run = battle('orders', [[16], [26, 27]])
  const ai = forIssuer(run, 2)
  for (const value of [
    'Player Bram',
    'P Bram',
    'Player New Name Rename',
    'E',
    'Execute',
    'S1NTE, E',
    'S1NTE,Player Bram',
  ])
    assert.equal(send(ai, value), false, value)
  assert.equal(ai.fleet[0].queue.length, 0)
  assert.equal(ai.player.name, 'Ozzel')
  assert.equal(run.active, 1)
  for (const text of [
    'S1S',
    'S1 Hel',
    'XO Status',
    'XO Help Navigation',
    'S1MN Swift',
    'S1S2MCG1',
    'G1MN Gold',
    'G1NTE2',
    'G1NS',
    'G1NR',
    'G1NQ',
    'G1C',
    'Status',
    'Close',
    'G1MRS2',
    'G1MAS2',
    'G1MD',
    'S1WFFT :alias X',
    'S1 XC1',
    'S1WQ',
    'S1WD',
    'S1WCMax',
    'S1C',
    'Nav Tra W2',
    'Close',
  ])
    assert.ok(send(ai, text), text)
  assert.equal(ai.fleet[0].name, 'Swift')
  assert.equal(ai.groups.size, 0)
  assert.ok(ai.crew.history.length >= 24)
  assert.equal(run.crew.history.length, 0)
  assert.equal(run.fleet[0].queue.length, 0)
  assert.equal(run.fleet[0].weapons.length, 0)
  ai.player.control = 'human'
  assert.equal(editAI(ai, 'S'), false)
})

test('AI edits, queue policies, shorthand, prefixes, focus and batches', () => {
  for (const text of ['S1WFC1FE', 's1 wea fir c1 foc eng', 'S1 Weapons Fire C1 Focus Engines']) {
    const run = battle('fire', [[16], [21]])
    assert.ok(send(run, text))
    assert.equal(run.fleet[0].weapons[0].focus, 'Engines')
  }
  const run = battle('queue', [[16], [26]])
  const s = (run.crew.commander = start(0))
  for (const key of ['S', '1', 'N', 'Tab', 'Space', 'E', 'X', 'Backspace']) editAI(run, key)
  assert.equal(s.draft, 'S1 Navigation Travel E')
  editAI(run, 'Escape')
  assert.ok(!s.draft.endsWith('E'))
  assert.ok(send(run, 'S1NTE2', true))
  assert.ok(send(run, 'S1NTH42', true))
  assert.ok(run.fleet[0].held)
  assert.ok(send(run, 'S1 Nav Que 2 Sw 1'))
  assert.ok(send(run, 'S1NQ2D'))
  assert.equal(run.fleet[0].queue.length, 1)
  assert.ok(send(run, 'S1NQ1E'))
  assert.ok(send(run, 'S1NS,S1WC10'))
  assert.equal(run.fleet[0].chargeTarget, 10)
})

test('typing pauses, corrects errors and abandons stale targets before submission', () => {
  const run = battle('edits', [[16], [21], [45]])
  run.profile.typoChance = 1
  advanceBattle(run, 0)
  const s = run.crew.commander!
  assert.ok(s.keys.includes('\b'))
  while (!s.keys.startsWith('\b')) advanceBattle(run, s.due - run.now)
  const before = s.draft
  run.paused = true
  const snapshot = encodeRun(run)
  advanceBattle(run, 5000)
  assert.equal(editAI(run, 'Enter'), false)
  assert.equal(encodeRun(run), snapshot)
  run.paused = false
  advanceBattle(run, s.due - run.now)
  assert.equal(s.draft, before.slice(0, -1))
  run.ships = run.ships.filter((u) => u.owner !== 2)
  while (s.intent) advanceBattle(run, s.due - run.now)
  assert.equal(run.crew.history.length, 0)
  assert.equal(s.draft, '')
})

test('empty maps, allies, obstructions, disabled guns and multiple ships', () => {
  for (const positions of [[], [[12]]]) {
    const run = battle('peace', positions)
    advanceBattle(run, 3000)
    assert.equal(outcome(run), undefined)
    assert.equal(run.crew.history.length, 0)
  }
  for (const positions of [
    [[16, 17], [20]],
    [
      [16, 17],
      [20, 21],
    ],
  ]) {
    const run = battle('teams', positions)
    assert.ok(!observe(run).fleet[0].clear.length)
    run.fleet[0].integrity.Weapons = 0
    assert.equal(decide(observe(run), 0)?.action, 'follow')
    advanceBattle(run, 10000)
    for (const id of ['S1', 'S2'])
      assert.ok(
        run.crew.history.some((h) => typeof h !== 'string' && 'command' in h && h.command.startsWith(id)),
      )
  }
  const blocked = battle('rocks', [[16], [21]], [18])
  assert.equal(observe(blocked).fleet[0].clear.length, 0)
  advanceBattle(blocked, 15000)
  assert.notEqual(blocked.ships[0].p.i, 16)
})

test('commander profile rejects invalid ranges and probabilities', () => {
  for (const patch of [
    { think: [900, 300] },
    { key: [0, 1] },
    { moveChance: 1.1 },
    { travelLength: 0 },
    { travelLength: 1.5 },
    { typoChance: -1 },
    { mixed: 0.6 },
  ])
    assert.throws(() => validateCommander({ ...ai.commander, ...patch }))
})

test('inherited aiming and route alerts are answered before repeated fire', () => {
  for (const [command, reply] of [
    ['S1WFC1', 'A1 Follow'],
    ['S1NTE6', 'A1F'],
  ]) {
    const run = battle('42', [[16], [53]], [17])
    run.players[1].control = 'human'
    assert.ok(send(run, command))
    const orders: string[] = []
    advanceBattle(run, 45000, {
      submitted(view, text, accepted) {
        assert.ok(accepted)
        assert.equal(view.active, 1)
        orders.push(text)
      },
    })
    assert.equal(orders[0], reply)
    assert.equal(run.reports.length, 0)
    assert.notEqual(run.fleet[0].p.i, 16)
    assert.ok(orders.filter((t) => /WF|Wea Fir/.test(t)).length >= 2)
  }
})

test('simultaneous lethal hits end in mutual destruction, never a timeout victory', () => {
  const run = battle('draw', [[16], [21]])
  for (const ship of run.ships) {
    ship.shield = 0
    ship.hull = 1
    ship.facing = ship.owner === 1 ? 0 : run.laser.rotation * 3
    assert.ok(send(forIssuer(run, ship.owner), 'S1WFC1'))
  }
  advanceBattle(run, 5000)
  assert.equal(outcome(run), 'draw')
  assert.equal(run.paused, true)
  assert.equal(run.ships.length, 0)
})

test('malformed saves cannot introduce administrative orders or an invalid clock', () => {
  const run = battle('42')
  advanceBattle(run, 755)
  const raw = JSON.parse(encodeRun(run))
  const state = raw.crews[0][1].commander
  state.planned = 'Player Ozzel'
  assert.throws(() => decodeRun(JSON.stringify(raw), run.layout))
  state.planned = run.crew.commander!.planned
  state.due = -1
  assert.throws(() => decodeRun(JSON.stringify(raw), run.layout))
})

test('AI navigation, priority policies and group membership use the live queues', () => {
  for (const suffix of ['A', 'N', 'L']) {
    const run = battle('policy', [[16, 17], [24]])
    assert.ok(send(run, 'G1MAA'))
    assert.ok(send(run, 'G1NTH40'))
    assert.ok(send(run, 'G1NRc'))
    assert.ok(send(run, 'S1NTH42' + suffix))
    assert.equal(run.groups.get('G1')!.members.includes('S1'), suffix !== 'L')
    if (suffix !== 'A') assert.equal(run.fleet[0].queue[0].goal?.i, 41)
  }
  for (const suffix of ['R', 'C']) {
    const run = battle('merge', [[16, 17], [24]])
    for (const text of ['G1MAS1', 'G2MAS2', 'G1MCG2' + suffix]) assert.ok(send(run, text), text)
    assert.deepEqual(run.groups.get('G1')!.members, ['S1', 'S2'])
    assert.ok(send(run, 'S1MTG3'))
    assert.deepEqual(run.groups.get('G3')!.members, ['S1'])
    assert.ok(send(run, 'S1ML'))
    assert.deepEqual(run.groups.get('G3')!.members, [])
  }
  const run = battle('patrol', [[16], [24]])
  assert.ok(send(run, 'S1NPH42H43'))
  assert.ok(run.fleet[0].queue[0].patrol)
  assert.ok(send(run, '!S1NTTC1'))
  assert.equal(run.fleet[0].queue[0].goal?.i, 24)
  assert.ok(send(run, 'S1!'))
  assert.equal(run.fleet[0].queue.length, 0)
})

test('AI target selection, power, focus, weapon and navigation queue edits', () => {
  for (const [suffix, focus] of [
    ['E', 'Engines'],
    ['R', 'Reactor'],
    ['W', 'Weapons'],
    ['S', 'Shield generator'],
  ]) {
    const run = battle('focus', [[16], [24]])
    assert.ok(send(run, 'S1WF10TC1F' + suffix))
    assert.equal(run.fleet[0].weapons[0].focus, focus)
    assert.equal(run.fleet[0].weapons[0].amount, 10)
  }
  for (const action of ['2E', '2D', 'N']) {
    const run = battle('weapons', [[16], [24]])
    assert.ok(send(run, 'S1WF50%H20', true))
    assert.ok(send(run, 'S1WFEP5', true))
    assert.ok(send(run, 'S1WQ'))
    assert.ok(send(run, 'S1WQ' + action))
    assert.equal(run.fleet[0].weapons.length, action === 'N' ? 2 : 1)
  }
  const run = battle('navigation', [[16], [24]])
  for (const text of ['S1NTE2', 'S1NTW3', 'S1NTH42']) assert.ok(send(run, text, true))
  assert.ok(send(run, 'S1NQ2B'))
  assert.equal(run.fleet[0].queue.at(-1)?.left, 3)
  assert.ok(send(run, 'S1NQ3T'))
  assert.equal(run.fleet[0].queue[0].left, 3)
  assert.ok(send(run, 'S1NQN'))
  assert.ok(!run.fleet[0].held)
})
