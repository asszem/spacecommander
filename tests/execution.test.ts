import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cells, rays } from '../src/board'
import { defaults, validate, policies } from '../src/config'
import { resolve, type Active } from '../src/combat/resolve'
import { fixture } from '../src/simulation/practice'
import { advance } from '../src/simulation/tick'
import type { Ship, Order } from '../src/simulation/state'
const unit = (id = 'A1', e = 123, i = 0): Ship => ({
  id,
  e,
  p: cells[i],
  xp: 0,
  charge: 0,
  policy: {},
  weights: { aggression: 0, cohesion: 0 },
})
const fire = (power: number, source = 'A1', d = 0) => ({
  beams: [{ source, d, power, pay: { [source]: power } }],
})
function incoming(next: number, source = 'B1', heal = false, left = 1): Active {
  return {
    source,
    origin: cells[0],
    path: rays[0][0],
    d: 0,
    first: 'A1',
    heal,
    power: left,
    left,
    next,
    pay: { [source]: left },
    key: source,
  }
}
const move = { members: ['A1'], d: 0 }
const order = (tick: number, field: Order['field'], value: string): Order => ({
  tick,
  field,
  value,
  seq: 0,
  owner: 'A',
  targets: ['A1'],
})
test('absolute deadlines, crew speed, partial progress, cancellation and restored flight', () => {
  assert.throws(() => validate({ ...defaults, version: 1 }))
  assert.throws(() => validate({ ...defaults, rules: { ...defaults.rules, interval: 0 } }))
  const fresh = fixture([['A1', 84, 123]])
  const charge = order(1, 'charge', '120')
  const f = advance(fresh, [charge])
  assert.equal(f.events.at(-1)?.at, 960)
  assert.deepEqual(
    f.state.ships.map((u) => [u.e, u.charge]),
    [[3, 120]],
  )
  fresh.ships[0].xp = 20
  assert.ok(advance(fresh, [charge]).events.at(-1)!.at < 960)
  fresh.ships[0].xp = 0
  fresh.ships[0].heading = 0
  fresh.setup.rules.brake = 300
  fresh.active = [incoming(990, 'B2', false, 8)]
  const mid = advance(fresh, [charge]).state
  assert.equal(mid.ships[0].charge, 87)
  const copy = JSON.parse(JSON.stringify(mid))
  const done = advance(copy)
  assert.deepEqual(JSON.parse(JSON.stringify(done)), JSON.parse(JSON.stringify(advance(mid))))
  assert.equal(done.events.find((e) => e.kind === 'ready')?.at, 1260)
  assert.equal(done.state.ships[0].e, 3)
  const stop = advance(mid, [order(2, 'cancel', 'charging')]).state.ships[0]
  assert.equal(stop.charge, 87)
  assert.equal(stop.work, undefined)
})
test('stored power survives three steps and recharge, releases once', () => {
  let s = fixture([['A1', 80, 10]])
  for (const cmd of [order(1, 'charge', '4'), order(2, 'navigation', 'move E 3')]) s = advance(s, [cmd]).state
  s = advance(advance(s).state).state
  assert.equal(s.ships[0].e, 3)
  const rest = advance(s, [order(5, 'recharge', '')]).state.ships[0]
  assert.deepEqual([rest.e, rest.charge], [4, 4])
  const f = advance(s, [order(5, 'fire', 'E 4')])
  assert.deepEqual([f.state.ships[0].e, f.state.ships[0].charge], [3, 0])
  assert.equal(f.events.filter((e) => e.kind === 'lost').length, 4)
})
test('policy shortage, inheritance and last point timing', () => {
  for (const firePolicy of policies) {
    const u = unit('A1', 3)
    u.charge = 4
    u.policy.fire = firePolicy
    const f = resolve([u, unit('B1', 20, 1)], [fire(8)], defaults, 1)
    const launch = f.events.find((e) => e.kind === 'launch')
    if (firePolicy === 'adaptive') assert.ok(f.events.some((e) => e.note?.startsWith('Adaptive Fire')))
    if (firePolicy === 'hold') {
      assert.equal(f.ships[0].charge, 4)
      assert.ok(!launch)
    } else {
      const last = firePolicy === 'last'
      assert.equal(launch?.amount, last ? 7 : 6)
      assert.equal(launch?.at, last ? 104 : 96)
      assert.equal(f.ships.find((a) => a.id === 'A1')?.e, last ? undefined : 1)
    }
  }
  const s = advance(fixture([['A1', 0, 3]]), [
    { ...order(1, 'execution', 'last'), targets: [] },
    order(1, 'execution', 'safe'),
  ]).state
  assert.equal(s.fleets.A.policy.fire, 'last')
  assert.equal(s.ships[0].policy.fire, 'safe')
  assert.equal(advance(s, [order(2, 'execution', 'inherit')]).state.ships[0].policy.fire, undefined)
})
test('burn acceleration, cruise, stop, denied arrival and emergency brake', () => {
  let s = fixture([['A1', 0, 100]])
  const times = []
  for (let i = 1; i <= 5; i++) {
    const f = advance(s, i === 1 ? [order(1, 'navigation', 'force E 5')] : [])
    times.push(f.events.find((e) => e.kind === 'move')!.at % 1000)
    s = f.state
  }
  assert.deepEqual(times, [750, 600, 600, 600, 750])
  assert.equal(resolve([unit()], [move], defaults, 1).events.at(-1)?.at, 900)
  const u = unit()
  u.heading = 0
  u.nav = { mode: 'force', target: 'E', left: 3 }
  const blocked = resolve([u, unit('A2', 2, 1)], [move], defaults, 1).ships[0]
  assert.deepEqual([blocked.heading, blocked.e, blocked.nav?.left], [undefined, 123, 3])
  const cfg = { ...defaults, rules: { ...defaults.rules, launch: 750 } }
  u.charge = 2
  const a = resolve([u], [fire(2)], cfg, 1)
  assert.equal(a.ships[0].heading, undefined)
  const b = resolve(a.ships, [move], cfg, 2)
  assert.equal(b.events.find((e) => e.kind === 'launch')?.at, 1150)
  assert.equal(b.ships[0].p.i, 0)
})
test('local weighted lottery, friendly swaps and hostile blocks', () => {
  const other = { members: ['B1'], d: 3 }
  const wins = [0, 0, 0]
  for (let i = 0; i < 500; i++) {
    const s = { ...defaults, seed: String(i) }
    const a = unit(),
      b = unit('B1', 10, 2)
    const won = (units: Ship[], plans = [move, other]) =>
      resolve(units, plans, s, 1).ships.find((u) => u.p.i === 1)?.id === 'A1'
    const first = won([a, b])
    assert.equal(
      first,
      won(
        [b, a, unit('A2', 4, 16), unit('B2', 4, 18)],
        [other, move, { members: ['A2'], d: 0 }, { members: ['B2'], d: 3 }],
      ),
    )
    wins[0] += Number(first)
    a.xp = 20
    wins[1] += Number(won([a, b]))
    a.xp = 0
    a.wait = { cell: 1, bonus: 4 }
    wins[2] += Number(won([a, b]))
  }
  assert.ok(wins[0] > 210 && wins[0] < 290 && wins[1] > wins[0] && wins[2] > wins[1] && wins[2] < 500)
  for (const id of ['A2', 'B1'])
    assert.deepEqual(
      resolve([unit(), unit(id, 5, 1)], [move, { members: [id], d: 3 }], defaults, 1).ships.map((u) => u.p.i),
      id === 'A2' ? [1, 0] : [0, 1],
    )
})
test('movement before transfer, simultaneous damage before healing', () => {
  for (const heal of [true, false]) {
    const f = resolve([unit('A1', 5, 1), unit('B2', 3, 2)], [{ ...move, d: 5 }], defaults, 1, [
      incoming(900, 'B1', heal),
    ])
    assert.equal(f.ships[0].e, 4)
    assert.equal(f.ships[1].e, heal ? 4 : 3)
  }
  const beams = Array.from({ length: 10 }, (_, i) => incoming(100, 'C' + i, i > 4))
  for (const n of [5, 6]) {
    const u = unit('A1', n, 1)
    u.direct = { field: 'hold', value: '' }
    assert.equal(resolve([u], [], defaults, 1, beams).ships[0]?.e, n === 5 ? undefined : 6)
  }
})
test('staggered damage cancels future launches only, settlement forbids another volley', () => {
  for (const at of [79, 80]) {
    const u = unit('A1', 5, 1)
    u.charge = 60
    const beams = Array.from({ length: 5 }, (_, i) => incoming(at - i, 'B' + i))
    const f = resolve([u, unit('B1', 1, 2)], [fire(60)], defaults, 1, beams)
    assert.equal(
      f.events.some((e) => e.kind === 'launch'),
      at === 80,
    )
    if (at === 80) {
      assert.equal(f.result, '')
      assert.equal(f.ships.length, 0)
      assert.equal(resolve([], [], defaults, 2, f.active, false, true).result, 'Mutual destruction')
    }
  }
})
test('broken volley retains living stores, rejects reused donors and survives an exact launch tie', () => {
  const group = [unit('A1', 10), unit('A2', 1, 1), unit('A3', 10, 2)]
  const plan = { beams: [{ source: 'A1', power: 6, d: 5, pay: { A1: 3, A3: 3 } }] }
  const broken = resolve(group, [plan], defaults, 1, [incoming(24)])
  assert.ok(!broken.events.some((e) => e.shot))
  assert.deepEqual(
    broken.ships.map((u) => u.charge),
    [3, 3],
  )
  const invalid = resolve(group, [{ beams: [...plan.beams, ...fire(1, 'A3', 5).beams] }], defaults, 1)
  assert.deepEqual(
    invalid.events.filter((e) => e.kind === 'reject').map((e) => e.id),
    ['A1', 'A3'],
  )
  const tied = resolve(group, [plan], defaults, 1, [incoming(104)])
  assert.equal(tied.events.find((e) => e.shot)?.amount, 6)
})
test('practice formation and a single objective detour use only open neighbors', () => {
  const s = fixture([
    ['A1', 0, 10],
    ['A2', 1, 10],
    ['A3', 2, 10],
  ])
  const moved = advance(s, [{ ...order(1, 'navigation', 'force E 2'), targets: ['A3', 'A1', 'A2'] }])
  assert.deepEqual(
    moved.state.ships.map((a) => a.p.i),
    [1, 2, 3],
  )
  const detour = advance(s, [order(1, 'navigation', 'approach A3')])
  assert.equal(detour.state.ships[0].p.i, 16)
  assert.equal(detour.state.ships[0].e, 9)
})
test('mutually lethal shots retain independent schedules through settlement', () => {
  const a = unit('A1', 1, 0),
    b = unit('B1', 1, 1)
  a.charge = b.charge = 50
  const opening = resolve([a, b], [fire(50), fire(50, 'B1', 3)], defaults, 1)
  assert.equal(opening.events.filter((e) => e.kind === 'launch' && e.at === 80).length, 2)
  assert.equal(opening.active.length, 2)
  assert.equal(opening.result, '')
  assert.equal(resolve([], [], defaults, 2, opening.active, false, true).result, 'Mutual destruction')
})
test('wait priority expires on abandonment and held stores survive late damage', () => {
  const u = unit('A1', 5, 1)
  u.wait = { cell: 2, bonus: 3 }
  u.policy.fire = 'hold'
  const f = resolve([u], [fire(4)], defaults, 1, [incoming(12)])
  assert.equal(f.ships[0].charge, 1)
  assert.equal(f.ships[0].wait, undefined)
  assert.equal(f.ships[0].work?.stage, 'held')
  assert.ok(!f.events.some((e) => e.shot))
})
