import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run, trace } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { step } from '../src/board'

function send(run: Run, s: string) {
  const p = parse(run, s)
  assert.ok(p.commit, p.text)
  return p.commit()
}
test('vertical steps agree with preview and repeated orders from either half', () => {
  for (const offset of [-3, 0, 3])
    for (const dir of ['up', 'down']) {
      const layout = fresh()
      layout.ships[0].i += offset
      const a = new Run(layout),
        b = new Run(layout)
      const expected = parse(a, '4 m s1 ' + dir).route!
      assert.equal(expected.length, 4)
      assert.equal(expected[0].x > a.ships[0].p.x, offset <= 0)
      send(a, 'S1 ' + dir + ' 4')
      for (const p of expected) {
        send(b, 'S1 ' + dir)
        next(a)
        next(b)
        assert.equal(a.ships[0].p, p)
        assert.equal(b.ships[0].p, p)
      }
    }
})
test('queued versus immediate turns preserve later orders', () => {
  for (const marker of ['', '!']) {
    const run = new Run(fresh()),
      u = run.ships[0]
    send(run, 'S1 E 4')
    next(run)
    const p = u.p
    send(run, 's1 nw 2' + marker)
    assert.equal(u.p, p)
    next(run)
    assert.equal(u.p, step(p, marker ? 2 : 0))
    send(run, 'S1 down')
    send(run, '! S1 left')
    assert.equal(u.queue.at(-1)?.d, 7)
  }
})
test('obstructions preserve diagonal, cost and endpoint', () => {
  const layout = fresh(),
    run = new Run(layout),
    u = run.ships[0]
  send(run, 'S1 up 3')
  const route = trace(u, u.queue).route
  layout.rocks.push(route[1].i)
  next(run)
  next(run)
  const report = u.report
  assert.ok(report)
  assert.deepEqual(trace(u, u.queue).route, route.slice(1))
  run.events.length = 0
  run.advance(1000)
  assert.equal(run.events.length, 0)
  assert.equal(u.e, 399)
  layout.rocks.push(route[2].i)
  assert.equal(parse(run, 'N1 navigate').commit, undefined)
  assert.equal(u.report, report)
  layout.rocks.pop()
  send(run, 'N1 navigate')
  while (u.queue.length) {
    assert.ok(!u.report)
    next(run)
  }
  assert.equal(u.p, route[2])
})
test('case, token order, IDs, invalid input and priority', () => {
  const layout = fresh()
  layout.ships.push({ id: 'S100', i: 45, e: 2 })
  const run = new Run(layout)
  assert.equal(parse(run, '3 M s1 N').text, 'Ship S1 · Move 3 hexes north')
  assert.equal(parse(run, 'E').execute, true)
  assert.match(parse(run, 'S100 2 left!').text, /Immediately!.*Fatal step 2/)
  for (const s of [
    'S1 up north',
    'S1 0 E',
    'S1 S100 N',
    'S1 E 2 3',
    'S1 E ! 3',
    '!S1 E!',
    'S1 NE junk',
    'S1 move',
  ])
    assert.equal(parse(run, s).commit, undefined, s)
  assert.equal(run.ships[0].queue.length, 0)
})
test('contested arrivals independent of order and compatible translations succeed', () => {
  function race(reverse: boolean, dir: string) {
    const layout = fresh()
    layout.ships.push({
      id: 'S2',
      i: layout.ships[0].i + (dir === 'W' ? 2 : 1),
      e: 400,
    })
    if (reverse) layout.ships.reverse()
    const run = new Run(layout)
    for (const u of run.ships) send(run, u.id + ' ' + (u.id === 'S1' ? 'E' : dir))
    next(run)
    return run.ships.map((u) => [u.id, u.e, u.p.i, u.wait?.bonus]).sort()
  }
  assert.deepEqual(race(false, 'W'), race(true, 'W'))
  assert.ok(race(true, 'E').every((s) => s[1] === 399))
})
function next(run: Run) {
  const ship = run.ships[0]
  if (ship.action?.kind === 'brake') run.advance(ship.action.at - run.now)
  run.advance(ship.action!.at - run.now)
}
test('independent deadlines, pause and committed replacement with braking', () => {
  const l = fresh()
  l.ships.push({ id: 'S2', i: 20, e: 10 })
  const r = new Run(l),
    [a, b] = r.ships
  send(r, 'S1 E 4')
  r.advance(375)
  r.paused = true
  send(r, 'S2 E 2')
  send(r, 'S1 up')
  send(r, 'S1 W!')
  assert.equal(b.action?.at, 1125)
  r.advance(5000)
  assert.equal(r.now, 375)
  r.paused = false
  r.advance(375)
  assert.equal(a.p.i, 88)
  assert.equal(a.action?.kind, 'brake')
  assert.equal(a.queue[1].d, 6)
  r.advance(1300)
  assert.equal(a.p.i, 87)
  assert.equal(a.e, 398)
  assert.equal(b.p.i, 22)
})
test('queued patrol, explicit origin and mirrored intermediate cells', () => {
  for (const cmd of ['S1 p H93', 'S1 patrol H90 H94 H89', 'S1 p H90 H123 H126']) {
    const r = new Run(fresh()),
      u = r.ships[0]
    send(r, 'S1 E')
    send(r, cmd)
    next(r)
    const o = u.queue[0]
    while (o.approach) next(r)
    const route = [u.p, ...o.path!]
    assert.equal(route[0].i, cmd === 'S1 p H93' ? 88 : 89)
    for (let i = 0; i < 3; i++) {
      for (const p of route.slice(1)) {
        next(r)
        assert.equal(u.p, p)
      }
      route.reverse()
    }
  }
})
test('return blockage preserves patrol, authorized detour retraces on next lap', () => {
  const r = new Run(fresh()),
    u = r.ships[0]
  send(r, 'S1 p H92')
  for (let i = 0; i < 4; i++) next(r)
  r.layout.rocks.push(89)
  next(r)
  assert.ok(u.report)
  assert.equal(u.e, 395)
  send(r, 'N1 navigate')
  const path = [u.p, ...u.queue[0].path!]
  for (const p of path.slice(1)) {
    next(r)
    assert.equal(u.p, p)
  }
  for (const p of path.reverse().slice(1)) {
    next(r)
    assert.equal(u.p, p)
  }
})
test('Move replans, Follow holds, recharges, pursues and reports loss', () => {
  const l = fresh()
  l.ships.push({ id: 'S2', i: 92, e: 5 })
  const r = new Run(l),
    u = r.ships[0]
  send(r, 'H91 S1')
  l.rocks.push(88)
  r.schedule()
  while (u.queue.length) {
    assert.ok(!u.report)
    next(r)
  }
  assert.equal(u.p.i, 90)
  send(r, 'S1 f S2')
  next(r)
  const e = u.e
  r.advance(1000)
  assert.equal(u.e, e + 1)
  send(r, 'S2 E')
  r.advance(1800)
  assert.equal(u.p.i, 92)
  r.ships[1].e = 1
  send(r, 'S2 E')
  r.advance(3000)
  assert.match(u.report!.text, /lost/)
  assert.equal(r.events.length, 2)
})
test('persistent safety, recovery, cancellation and expired references', () => {
  for (const cmd of ['S1 f O1', 'S1 p H94']) {
    const l = fresh()
    l.rocks.push(94)
    l.ships[0].e = 2
    const r = new Run(l),
      u = r.ships[0]
    send(r, cmd)
    r.advance(5000)
    assert.equal(u.e, 1)
    const stale = parse(r, 'N1 cancel')
    send(r, 'N1 recharge')
    r.advance(11000)
    assert.equal(u.e, 12)
    r.advance(30000)
    if (cmd.includes('f')) {
      assert.equal(u.p.i, 93)
      assert.ok(u.e > 12)
      assert.match(send(r, 'S1 W'), /behind/)
      send(r, 'S1 W!')
      r.advance(1800)
      assert.equal(u.p.i, 91)
    } else {
      assert.equal(u.report?.ref, 'N1')
      assert.match(stale.commit!(), /expired/)
      assert.ok(u.report)
      send(r, 'N1 cancel')
      assert.equal(u.queue.length, 0)
    }
  }
})
test('reject malformed locations and self follow', () => {
  const r = new Run(fresh())
  for (const cmd of [
    'S1 f S1',
    'S1 f H12',
    'S1 f O1',
    'S1 p H88',
    'S1 m H0',
    'S1 H177',
    'S1 H12 H13',
    'S1 H12 NE',
    'S1 p H12 H12',
  ])
    assert.equal(parse(r, cmd).commit, undefined, cmd)
})
