import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, validate, view } from '../src/config'
import { init, apply, type Order } from '../src/simulation/state'
import { advance } from '../src/simulation/tick'
import { groups } from '../src/board'
import { decide } from '../src/ai/decide'
import { complete, submit, type Context } from '../src/commands/registry'
import { Player } from '../src/ui/player'
import { timing, shown } from '../src/rendering/timeline'
const order: Order = { tick: 1, seq: 0, owner: 'A', targets: ['A2'], field: 'strategy', value: 'lifeline' }
test('orders validate scope, omission, scores and clearing', () => {
  const s = init(defaults)
  s.tick = 1
  assert.match(apply(s, { ...order, owner: 'B' }), /Skipped/)
  assert.match(apply(s, { ...order, targets: ['A9'] }), /Skipped/)
  assert.match(apply(s, { ...order, targets: ['A9', 'A2'] }), /omitted A9/)
  assert.equal(s.ships[1].policy.strategy, 'lifeline')
  const scores = () => {
    decide(s)
    return s.ships[1].options
  }
  apply(s, { ...order, field: 'auto' })
  const before = scores()
  apply(s, { ...order, value: 'hunter' })
  assert.notDeepEqual(scores(), before)
  apply(s, { ...order, field: 'auto' })
  assert.deepEqual(scores(), before)
})
test('all console forms, aliases, ranges and lost targets', () => {
  const p = new Player(),
    c: Context = { p, owner: '', selected: [], fleet: 'A', ships: p.ships, help: () => {} }
  for (const text of [
    'control A',
    'select A2',
    'select A1 A3 A5',
    'select group A2',
    'fleet A strategy phalanx',
    'fleet A focus C',
    'ship A2 strategy lifeline',
    'selected strategy battery',
    'selected aggression 70',
    'selected cohesion 85',
    'selected auto',
    'fleet A auto',
    'selected strategy bat',
    'spectate',
    'pause',
    'step',
    'speed 0.5',
    'resume',
    'help',
  ]) {
    assert.equal(submit(c, text).ok, true, text)
  }
  assert.equal(p.log.length, 9)
  assert.equal(p.log[8].value, 'battery')
  assert.equal(submit(c, 'select A2 B2').ok, false)
  assert.equal(submit(c, 'selected aggression 101').ok, false)
  assert.equal(submit(c, 'fleet A strategy pha').ok, false)
  submit(c, 'control A')
  assert.equal(complete(c, 'fleet A strategy pha')[0].value, 'fleet A strategy phalanx')
  c.ships = c.ships.filter((u) => u.id !== 'A2')
  assert.equal(complete(c, 'select A2').length, 0)
})
test('profiles reset and adapt reproducibly', () => {
  const s = init({ ...defaults, adaptive: true }),
    copy = init(s.setup, JSON.parse(JSON.stringify(s.profiles)))
  const baseline = JSON.stringify(s)
  let a = s,
    b = copy
  for (let i = 0; i < 5; i++) {
    const one = advance(a),
      two = advance(b)
    assert.deepEqual(one, two)
    a = one.state
    b = two.state
  }
  assert.equal(a.adjustments.A2.tick >= 3, true)
  assert.equal(a.adjustments.A2.cause, 'Hit for 3')
  assert.ok(a.adjustments.A2.to < a.adjustments.A2.from)
  assert.equal(JSON.stringify(s), baseline)
  assert.deepEqual(init(s.setup), s)
  assert.throws(() => validate({ ...defaults, energy: 0.5 }))
})
test('generated matches preserve ledger, occupancy, decisions and death', () => {
  for (let i = 0; i < 24; i++) {
    let s = init({
      ...defaults,
      seed: String(i),
      adaptive: i % 3 === 0,
      surplus: i % 2 ? 'refund' : 'pierce',
      ...(i === 0 ? { players: 2, ships: 1 } : i === 1 ? { players: 6, ships: 10 } : {}),
    })
    while (!s.result) {
      const frame = advance(s),
        { state, events } = frame
      const trace =
        'seed ' + i + ' tick ' + state.tick + ' ' + events.slice(0, 4).map((e) => e.kind + e.id + e.delta)
      const total = (a: typeof s) => a.ships.reduce((n, u) => n + u.e, 0)
      const stock = (a: typeof s) =>
        total(a) + a.ships.reduce((n, u) => n + u.charge, 0) + a.active.reduce((n, b) => n + b.left, 0)
      const flux = events.reduce(
        (n, e) =>
          n +
          (e.kind === 'rest'
            ? 1
            : e.kind === 'damage'
              ? -2
              : ['destroy', 'lost', 'spend'].includes(e.kind)
                ? -e.amount
                : 0),
        0,
      )
      assert.equal(stock(state), stock(s) + flux, trace)
      assert.equal(new Set(events.map((e) => e.uid)).size, events.length)
      assert.ok(state.ships.every((u) => Number.isSafeInteger(u.charge) && u.charge >= 0))
      assert.equal(total(state), total(s) + events.reduce((a, e) => a + e.delta, 0), trace)
      assert.equal(new Set(state.ships.map((u) => u.p.i)).size, state.ships.length, trace)
      assert.equal(groups(state.ships).flat().length, state.ships.length, trace)
      for (const u of s.ships) {
        const acts = new Set(
          events.filter((e) => e.id === u.id && e.kind === 'action').map((e) => e.key.split('/')[0]),
        )
        assert.equal(acts.size, s.settling ? 0 : 1, trace + ' ' + u.id)
      }
      for (const u of state.ships) {
        assert.ok(s.ships.some((v) => v.id === u.id) && Number.isSafeInteger(u.e) && u.e > 0, trace)
        for (const w of Object.values(u.weights)) assert.ok(w >= 0 && w <= 1)
        if (!s.setup.adaptive) assert.deepEqual(u.weights, s.profiles[u.id].weights)
      }
      assert.deepEqual(shown(frame, 1, timing(frame)), state.ships)
      s = state
    }
  }
})
test('identical event stream and decisions at different display rates and speeds', () => {
  function replay(hz: number, speed: number) {
    const p = new Player()
    p.start(defaults)
    p.log = [order]
    p.speed = speed
    p.planning = 0
    p.duration = 1 / speed
    const frames = []
    while (!p.state.result) {
      const old = p.state.tick
      p.update(1000 / hz)
      if (p.state.tick !== old) frames.push(p.completed)
    }
    return frames
  }
  Object.defineProperty(globalThis, 'document', { value: { hidden: false }, configurable: true })
  try {
    assert.deepEqual(replay(30, 0.5), replay(120, 4))
  } finally {
    Reflect.deleteProperty(globalThis, 'document')
  }
})
test('bridge phrases share canonical scope, validate direction, power and attribution', () => {
  const p = new Player(),
    c: Context = { p, owner: 'A', selected: ['B3'], fleet: 'B', ships: p.ships, help: () => {} }
  for (const text of [
    view.names[0] + ', concentrate fire on B3',
    'Fire all our power at that one',
    complete(c, 'focus b3')[0].value,
  ]) {
    assert.ok(submit(c, text).ok)
    assert.deepEqual(p.log.pop(), { field: 'focus', targets: [], owner: 'A', tick: 1, seq: 0, value: 'B3' })
  }
  c.selected = ['A1']
  c.fleet = 'A'
  for (const [text, field, value] of [
    ['A1, move three hexes northeast', 'navigation', 'move NE 3'],
    ['force move W 2', 'navigation', 'force W 2'],
    ['avoid LOS any', 'navigation', 'avoid-los ANY'],
    ['A1, charge weapons to 120', 'charge', '120'],
    ['A2, recharge energy', 'recharge', ''],
    ['Use Safe Fire for the whole fleet', 'execution', 'safe'],
    ['Cancel charging on A1', 'cancel', 'charging'],
  ]) {
    assert.ok(submit(c, text).ok, text)
    const o = p.log.pop()!
    assert.equal(o.field, field)
    assert.equal(o.value, value)
  }
  c.ships[0].charge = 10
  for (const invalid of [
    'move north',
    'fire NE 4',
    'focus all energy on shields',
    'focus that one',
    'follow A1',
    'charge -4',
  ]) {
    assert.equal(submit(c, invalid).ok, false, invalid)
    assert.equal(p.log.length, 0)
  }
  assert.ok(submit(c, 'Discharge northeast').ok)
  assert.equal(p.log[0].value, 'NE 10')
})
test('batch stepping locks decisions and applies the pending tactic once', () => {
  const p = new Player(),
    c: Context = { p, owner: 'A', selected: ['A1'], fleet: 'A', ships: p.ships, help: () => {} }
  submit(c, 'charge 200')
  p.batch()
  assert.match(submit(c, 'selected strategy hunter').text, /Line Hunter accepted · effective tick 2/)
  submit(c, 'cancel charging')
  assert.equal(p.ships[0].policy.strategy, undefined)
  p.batch()
  assert.equal(p.offset, 8)
  assert.equal(p.ships[0].charge, 1)
  p.step()
  p.batch()
  assert.equal(p.ships[0].policy.strategy, 'hunter')
  assert.equal(p.ships[0].charge, 124)
  assert.equal(p.frame!.messages.length, 2)
})
test('checkpoint restores locked playhead, queued command and version', () => {
  const p = new Player()
  p.log = [
    { ...order, field: 'charge', value: '160' },
    { ...order, tick: 2, seq: 1, field: 'cancel', value: 'charging' },
  ]
  p.batch()
  p.batch()
  const restored = new Player()
  restored.restore(JSON.parse(JSON.stringify(p.checkpoint())))
  assert.equal(restored.offset, p.offset)
  for (let i = 0; i < 2; i++) {
    p.step()
    restored.step()
    assert.equal(JSON.stringify(p.state), JSON.stringify(restored.state))
  }
  const old = p.checkpoint()
  old.state.setup.version = 1
  assert.throws(() => restored.restore(old), /version/)
})
