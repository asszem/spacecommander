import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cells, groups } from '../src/board'
import { defaults } from '../src/config'
import { resolve, type Plan } from '../src/combat/resolve'
const ship = (id: string, e: number, i: number) => ({
  id,
  e,
  p: cells[i],
  charge: 0,
  xp: 0,
  weights: { aggression: 0, cohesion: 0 },
  policy: { fire: 'last' as const },
})
const fire = (power: number, source = 'A1', d = 0, pay = { [source]: power }) => ({
  beams: [{ source, power, d, pay }],
})
const run = (ships: import('../src/simulation/state').Ship[], plans: Plan[], refund = false) =>
  resolve(ships, plans, { ...defaults, surplus: refund ? 'refund' : 'pierce' }, 1)
const move = { members: ['A1'], d: 0 }
test('rest, move, cost death and simultaneous competition', () => {
  const r = run([ship('A1', 5, 0)], [])
  assert.equal(r.ships[0].e, 6)
  const m = run(r.ships, [move])
  assert.equal(m.ships[0].e, 5)
  assert.equal(m.ships[0].p.i, 1)
  assert.equal(run([ship('A1', 1, 0)], [move]).ships.length, 0)
  const u = run([ship('A1', 4, 0), ship('B1', 4, 2)], [move, { members: ['B1'], d: 3 }])
  assert.equal(u.ships.filter((a) => a.p.i === 1).length, 1)
  assert.deepEqual(u.ships.map((a) => a.e).sort(), [3, 4])
})
test('translation through vacated cells is atomic', () => {
  const g = [ship('A1', 3, 0), ship('A2', 3, 1)],
    plan = { members: ['A1', 'A2'], d: 0 }
  assert.deepEqual(
    run(g, [plan]).ships.map((u) => u.p.i),
    [1, 2],
  )
  assert.deepEqual(
    run([...g, ship('B1', 1, 2)], [plan]).ships.map((u) => u.e),
    [3, 3, 2],
  )
})
test('last point commitments and lost healing', () => {
  assert.equal(run([ship('A1', 3, 0), ship('B1', 3, 1)], [fire(3)]).result, 'Mutual destruction')
  const r = run([ship('A1', 1, 0), ship('B1', 1, 1)], [fire(1), fire(1, 'B1', 3)], true)
  assert.equal(r.events.filter((e) => e.kind === 'launch').length, 2)
  assert.equal(r.ships.length, 0)
  const u = [ship('A1', 5, 0), ship('A2', 1, 1), ship('B1', 4, 3)]
  assert.deepEqual(
    run(u, [fire(4)]).ships.map((a) => a.e),
    [1, 6, 5],
  )
  const miss = run(u, [fire(4), { members: ['A2'], d: 0 }])
  assert.equal(miss.events.filter((e) => e.kind === 'heal').length, 4)
  assert.equal(miss.ships.length, 3)
})
const line = [ship('A1', 10, 0), ship('B1', 5, 1), ship('A2', 6, 2)]
test('piercing collateral and refunds', () => {
  assert.deepEqual(
    run(line, [fire(8)])
      .events.filter((e) => e.kind === 'damage')
      .map((e) => e.after),
    [4, 3, 2, 1, 0, 5, 4, 3],
  )
  assert.deepEqual(
    run(line, [fire(8)], true).ships.map((u) => u.e),
    [5, 7],
  )
  assert.equal(
    run([line[0], ship('B1', 2, 1), ship('C1', 3, 2), ship('A2', 3, 3)], [fire(8)]).ships.length,
    1,
  )
  assert.equal(
    run(line, [fire(5)], true).events.some((e) => e.kind === 'refund'),
    false,
  )
  assert.equal(run(line, [fire(5, 'A1', 3)], true).ships[0].e, 5)
  for (const n of [0, -1, 0.5]) assert.equal(run(line, [fire(n)]).events[0].kind, 'reject')
})
test('locked after payment and after competing kills', () => {
  assert.equal(run(line, [fire(5), fire(5, 'B1')]).events.filter((e) => e.kind === 'launch').length, 2)
  const ships = [...line, ship('C1', 6, 17)],
    plans = [fire(5), fire(5, 'C1', 2)]
  for (const mode of [true, false]) {
    const r = run(ships, plans, mode)
    assert.deepEqual(r, run(ships, [...plans].reverse(), mode))
    assert.equal(
      r.events.filter((e) => e.kind === 'refund').reduce((n, e) => n + e.amount, 0),
      mode ? 5 : 0,
    )
  }
})
test('pooled debit and splitting across a destroyed link', () => {
  const g = [ship('A1', 4, 0), ship('A2', 3, 1), ship('A3', 5, 2)]
  const beams = [...fire(5, 'A1', 0, { A1: 3, A2: 2 }).beams, ...fire(3, 'A3', 4).beams]
  assert.deepEqual(
    run(g, [{ beams }])
      .events.filter((e) => e.kind === 'release')
      .map((e) => e.after),
    [1, 1, 2],
  )
  assert.equal(
    run(g, [{ beams }]).events.some((e) => e.kind === 'rest'),
    false,
  )
  const split = run(g, [fire(3, 'A2', 1)]).ships
  assert.equal(groups(split).length, 2)
  assert.equal(run(split, [fire(2, 'A1', 0, { A3: 2 })]).events[0].kind, 'reject')
  assert.equal(run(g, [{ beams: [...beams, ...beams] }]).events[0].kind, 'reject')
})
test('largest remainder and dissipation', () => {
  for (const e of [4, 5]) {
    const r = run(
      [ship('A1', e, 1), ship('A2', 5, 0), ship('B1', 5, 3)],
      [fire(8, 'A1', 0, { A1: 4, A2: 4 })],
      true,
    )
    assert.deepEqual(
      r.events.filter((x) => ['refund', 'lost'].includes(x.kind)).map((x) => [x.kind, x.amount]),
      [
        [e === 4 ? 'lost' : 'refund', 2],
        ['refund', 1],
      ],
    )
  }
})
test('zero-cost relay acts and a nonparticipant can rest', () => {
  const g = [ship('A1', 4, 0), ship('A2', 3, 1), ship('A3', 5, 2)]
  const r = run(g, [fire(2, 'A2', 1, { A1: 2 })])
  assert.deepEqual(
    r.ships.map((u) => u.e),
    [2, 3, 6],
  )
})
