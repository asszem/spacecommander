import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, validate } from '../src/config'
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
  assert.equal(a.adjustments.B5.tick, 3)
  assert.equal(a.adjustments.B5.cause, 'Pooled kill C3')
  assert.ok(a.adjustments.B5.to > a.adjustments.B5.from)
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
      assert.equal(total(state), total(s) + events.reduce((a, e) => a + e.delta, 0), trace)
      assert.equal(new Set(state.ships.map((u) => u.p.i)).size, state.ships.length, trace)
      assert.equal(groups(state.ships).flat().length, state.ships.length, trace)
      for (const u of s.ships) {
        const acts = new Set(
          events
            .filter((e) => e.id === u.id && ['launch', 'spend', 'idle'].includes(e.kind))
            .map((e) => e.key.split('/')[0]),
        )
        assert.equal(acts.size, 1, trace + ' ' + u.id)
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
