import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cells } from '../src/board'
import { formation } from '../src/ui/selection'
import { exchange } from '../src/simulation/exchange'
import { advance } from '../src/simulation/tick'
import { Player } from '../src/ui/player'
import { shown, timing } from '../src/rendering/timeline'

test('formation tracks atomic growth, connected survivors and complete split', () => {
  const chain = [1, 2, 3, 4, 5].map((i) => ({ id: 'A' + i, p: cells[i], e: 2 }))
  const ids = chain.map((a) => a.id)
  assert.deepEqual(formation(chain, ids.slice(0, 2)), ids)
  assert.deepEqual(formation(chain.slice(1), ids), ids.slice(1))
  assert.deepEqual(formation(chain.slice(4), ids), [])
  chain[2].p = cells[70]
  assert.deepEqual(formation(chain, ids), [])
  assert.deepEqual(
    formation(
      chain.filter((a) => a !== chain[2]),
      ids,
    ),
    [],
  )
})
test('actual offsets, movement misses and interrupted work', () => {
  const initial = exchange(),
    f = advance(initial)
  assert.deepEqual(
    f.events.filter((e) => e.shot).map((e) => e.at),
    [150, 420, 420, 870, 880],
  )
  assert.equal(f.events.find((e) => e.ended?.includes('0-B1/B1'))?.at, 550)
  assert.ok(f.events.some((e) => e.kind === 'lost' && e.id === 'B3' && e.at === 910))
  const at = shown(f, 0.48, timing(f)).find((u) => u.id === 'A1')!
  assert.deepEqual([at.e, at.charge, at.heading], [32, 10, undefined])
  initial.ships[0].e = 16
  const interrupted = advance(initial).events.filter((e) => e.id === 'A1')
  assert.ok(interrupted.some((e) => e.kind === 'destroy' && e.at < 880))
  assert.ok(!interrupted.some((e) => e.kind === 'launch'))
})
test('manual lock, duration rescale and automatic execution resolve identically', () => {
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { hidden: false } })
  try {
    const player = () => {
      const p = new Player()
      p.state = exchange()
      p.log = [{ owner: 'A', targets: ['A3'], field: 'recharge', value: '', tick: 1, seq: 0 }]
      p.pause(false)
      return p
    }
    const p = player(),
      q = player()
    p.update(60000)
    assert.equal(p.frame, undefined)
    p.begin()
    p.update(4800)
    p.pause(true)
    p.duration = 30
    p.update(30000)
    assert.equal(p.offset, 480)
    p.pause(false)
    p.update(15600)
    q.planning = 0
    q.duration = 0.5
    q.update(500)
    assert.equal(p.next, 2)
    assert.deepEqual(p.history, q.history)
    assert.deepEqual(p.state, q.state)
  } finally {
    Reflect.deleteProperty(globalThis, 'document')
  }
})
