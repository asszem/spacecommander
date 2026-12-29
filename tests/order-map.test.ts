import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/commands/sandbox'
import { orderMap } from '../src/commands/orderMap'
import { Run, fresh } from '../src/simulation/sandbox'
import { encodeRun } from '../src/simulation/navigationSave'

test('status projects all orders beyond follow and patrol without changing the queue', () => {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 86, e: 200 })
  const run = new Run(layout)
  parse(run, 's1NTe2, s1Nfs2, s1Nph92h93, s1NTh95').commit!()
  const before = encodeRun(run)
  const map = orderMap(run, run.ships[0])
  assert.deepEqual(
    map.map((o) => o.label),
    ['Travel H90', 'Follow S2', 'Patrol', 'Travel H95'],
  )
  assert.deepEqual(
    map[2].targets.map((p) => p.i),
    [91, 92],
  )
  assert.equal(map[1].targets[0], run.ships[1].p)
  assert.match(parse(run, 's1s').commit!(), /2 hexes east to H90/)
  assert.equal(encodeRun(run), before)
})

test('group move shows hex IDs while drafting and filters the destination', () => {
  const run = new Run(fresh())
  parse(run, 'g1Maa').commit!()
  assert.equal(parse(run, 'g1NT').overlay, true)
  assert.equal(parse(run, 'g1NT92').match, 'H92')
  assert.equal(parse(run, 'g1Mn Move').overlay, undefined)
})

test('patrol markers skip prior moves and reverse with the patrol', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  parse(run, 'S1 NTE 2').commit!()
  const draft = parse(run, 'S1 NPatrol H93')
  assert.equal(draft.patrolStart, 2)
  draft.commit!()
  assert.deepEqual(orderMap(run, ship).map(order => order.patrol), [false, true])
  run.advance(run.layout.ms * 4)
  const [back] = orderMap(run, ship)
  assert.ok(back.patrol)
  assert.deepEqual([back.start, ...back.route].map(point => point.i), [92, 91, 90, 89])
})
