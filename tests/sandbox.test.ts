import { movingShips } from '../src/simulation/arrivals'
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
      const expected = parse(a, 'S1 NT 4 ' + dir).route!
      assert.equal(expected.length, 4)
      assert.equal(expected[0].x > a.ships[0].p.x, offset <= 0)
      send(a, 'S1 NT ' + dir + ' 4')
      for (const p of expected) {
        send(b, 'S1 NT ' + dir)
        next(a)
        next(b)
        assert.equal(a.ships[0].p, p)
        assert.equal(b.ships[0].p, p)
      }
    }
})
test('immediate turns clear earlier queued orders', () => {
  for (const marker of ['', '!']) {
    const run = new Run(fresh()),
      u = run.ships[0]
    send(run, 'S1 NTE 4')
    next(run)
    const p = u.p
    send(run, 's1 NTnw 2' + marker)
    assert.equal(u.p, p)
    next(run)
    assert.equal(u.p, step(p, marker ? 2 : 0))
    send(run, 'S1 NTdown')
    send(run, '! S1 NTleft')
    assert.deepEqual(u.queue.map((order) => order.d), [3])
  }
})
test('obstructions preserve diagonal, cost and endpoint', () => {
  const layout = fresh(),
    run = new Run(layout),
    u = run.ships[0]
  send(run, 'S1 NTup 3')
  const route = trace(u, u.queue).route
  layout.rocks.push(route[1].i)
  next(run)
  next(run)
  run.advance(3000)
  const report = u.report
  assert.ok(report)
  assert.deepEqual(trace(u, u.queue).route, route.slice(1))
  run.events.length = 0
  run.advance(1000)
  assert.equal(run.events.length, 0)
  assert.equal(u.e, 399)
  layout.rocks.push(route[2].i)
  assert.ok(parse(run, 'A1 navigate').commit)
  assert.equal(u.report, report)
  layout.rocks.pop()
  for (const phrase of ['Find way', 'Find_way', 'Find   Way']) {
    const reply = parse(run, 'A1 ' + phrase)
    assert.ok(reply.commit)
    assert.match(reply.recognized!, /Find Way/)
    assert.equal(reply.text, parse(run, 'A1 navigate').text)
  }
  send(run, 'A1 Find way')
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
  assert.equal(parse(run, 's1 NT 3 N').text, 'Ship S1 · Travel 3 hexes north')
  assert.equal(parse(run, 'E').execute, true)
  assert.match(parse(run, 'S100 NT2 left!').text, /Immediately!.*Fatal step 2/)
  for (const s of [
    'S1 NTup north',
    'S1 NT0 E',
    'S1 S101 NTN',
    'S1 NTE 2 3',
    'S1 NTE ! 3',
    '!S1 NTE!',
    'S1 NTNE junk',
    'S1 NT',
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
    for (const u of run.ships) send(run, u.id + ' NT ' + (u.id === 'S1' ? 'E' : dir))
    const origins = new Map(run.ships.map((u) => [u.id, u.p]))
    const before = JSON.stringify(run.ships)
    const moving = movingShips(run.ships, run.layout)
    assert.equal(moving.size, dir === 'W' ? 1 : 2)
    assert.equal(JSON.stringify(run.ships), before)
    next(run)
    for (const u of run.ships) assert.equal(moving.has(u.id), u.p !== origins.get(u.id))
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
  send(r, 'S1 NTE 4')
  r.advance(375)
  r.paused = true
  send(r, 'S2 NTE 2')
  send(r, 'S1 NTup')
  send(r, 'S1 NTW!')
  assert.equal(a.queue.length, 1)
  send(r, 'S1 NTSE')
  assert.equal(b.action?.at, 1125)
  r.advance(5000)
  assert.equal(r.now, 375)
  r.paused = false
  r.advance(375)
  assert.equal(a.p.i, 88)
  assert.equal(a.action?.kind, 'brake')
  assert.deepEqual(a.queue.map((order) => order.d), [3, 5])
  r.advance(1300)
  assert.equal(a.p.i, 87)
  assert.equal(a.e, 398)
  assert.equal(b.p.i, 22)
})
test('a patrol starts without resume when stop left no other orders', () => {
  for (const elapsed of [0, 300]) {
    const run = new Run(fresh())
    const ship = run.ships[0]
    send(run, 'S1 NTE 3')
    run.advance(elapsed)
    send(run, 'S1 Nstop')
    send(run, 'S1 Npatrol H90 H94')
    assert.ok(!ship.held)
    if (elapsed) next(run)
    next(run)
    assert.equal(ship.p.i, elapsed ? 89 : 88)
    assert.ok(ship.queue[0].patrol)
  }
})
test('queued patrol, explicit origin and mirrored intermediate cells', () => {
  for (const cmd of ['S1 Np H93', 'S1 Npatrol H90 H94 H89', 'S1 Np H90 H123 H126']) {
    const r = new Run(fresh()),
      u = r.ships[0]
    send(r, 'S1 NTE')
    send(r, cmd)
    next(r)
    const o = u.queue[0]
    while (o.approach) next(r)
    const route = [u.p, ...o.path!]
    assert.equal(route[0].i, cmd === 'S1 Np H93' ? 88 : 89)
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
  send(r, 'S1 Np H92')
  for (let i = 0; i < 4; i++) next(r)
  r.layout.rocks.push(89)
  next(r)
  r.advance(3000)
  assert.ok(u.report)
  assert.equal(u.e, 395)
  send(r, 'A1 navigate')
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
  send(r, 'S1NTH91')
  l.rocks.push(88)
  r.schedule()
  while (u.queue.length) {
    assert.ok(!u.report)
    next(r)
  }
  assert.equal(u.p.i, 90)
  send(r, 'S1 Nf S2')
  next(r)
  const e = u.e
  r.advance(1000)
  assert.equal(u.e, e + 1)
  send(r, 'S2 NTE')
  r.advance(1800)
  assert.equal(u.p.i, 92)
  r.ships[1].e = 1
  send(r, 'S2 NTE')
  r.advance(3000)
  assert.match(u.report!.text, /lost/)
  assert.equal(r.events.length, 2)
})
test('persistent safety, recovery, cancellation and expired references', () => {
  for (const cmd of ['S1 Nf O1', 'S1 Np H94']) {
    const l = fresh()
    l.rocks.push(94)
    l.ships[0].e = 2
    const r = new Run(l),
      u = r.ships[0]
    send(r, cmd)
    r.advance(5000)
    assert.equal(u.e, 1)
    const stale = parse(r, 'A1 cancel')
    send(r, 'A1 recharge')
    r.advance(11000)
    assert.equal(u.e, 12)
    r.advance(30000)
    if (cmd.includes('f')) {
      assert.equal(u.p.i, 93)
      assert.ok(u.e > 12)
      assert.match(send(r, 'S1 NTW'), /behind/)
      send(r, 'S1 NTW!')
      r.advance(1800)
      assert.equal(u.p.i, 92)
      assert.equal(u.queue.length, 0)
    } else {
      assert.equal(u.report?.ref, 'A1')
      assert.match(stale.commit!(), /expired/)
      assert.ok(u.report)
      send(r, 'A1 cancel')
      assert.equal(u.queue.length, 0)
    }
  }
})
test('reject malformed locations and self follow', () => {
  const r = new Run(fresh())
  for (const cmd of [
    'S1 Nf S1',
    'S1 Nf H12',
    'S1 Nf O1',
    'S1 Np H88',
    'S1 NT H0',
    'S1 NTH177',
    'S1 NTH12 H13',
    'S1 NTH12 NE',
    'S1 Np H12 H12',
  ])
    assert.equal(parse(r, cmd).commit, undefined, cmd)
})
test('entity moves snapshot the original hex and offer explicit retargeting', () => {
  for (const reply of ['follow', 'move', 'stop']) {
    const layout = fresh()
    layout.ships.push({ id: 'S2', i: 91, e: 100 })
    const run = new Run(layout),
      u = run.ships[0]
    send(run, 'S1 NTE')
    assert.match(send(run, 'S1 NTShip2'), /NQ2 +Travel to H92 \(S2\)/)
    send(run, 'S2 NTE 3')
    run.advance(6000)
    assert.equal(u.p.i, 91)
    assert.match(u.report!.text, /moved away/)
    assert.deepEqual(u.report!.choices, ['Follow', 'Move', 'Stop'])
    send(run, 'A1 S1 ' + reply)
    run.advance(3000)
    assert.equal(u.p.i, reply === 'stop' ? 91 : 93)
    assert.equal(u.queue.length, reply === 'follow' ? 1 : 0)
  }
})
test('asteroid move ends adjacent and patrol accepts mixed separators', () => {
  const l = fresh()
  l.rocks.push(91)
  const r = new Run(l),
    u = r.ships[0]
  send(r, 'S1 NT O1')
  r.advance(4000)
  assert.equal(u.p.i, 90)
  assert.equal(u.queue.length, 0)
  send(r, 'S1 Np H12-h14 h5')
  assert.deepEqual(
    u.queue[0].patrol?.map((p) => p.i),
    [11, 13, 4],
  )
})

test('compact orders preserve full IDs, distances and waypoint order', () => {
  const l = fresh()
  l.ships.push({ id: 'S3', i: 50, e: 100 }, { id: 'S12', i: 70, e: 100 })
  l.rocks.push(20)
  const run = new Run(l)
  for (const [compact, spaced] of [
    ['s3NTh12', 'S3 NT H12'],
    ['s1NT23', 'S1 NT H23'],
    ['S1 NT 23!', 'S1 NT H23!'],
    ['s1 NT ne 3', 'S1 NTNE 3'],
    ['s1 NT 3 ne', 'S1 NTNE 3'],
    ['s1Np12-14 5', 'S1 Np H12 H14 H5'],
    ['s1Nph12h13', 'S1 Np H12 H13'],
    ['Ship 12 NT ne 2', 'S12 NT NE 2'],
    ['Ship s12 NT ne 2', 'S12 NT NE 2'],
    ['ShipS12NTne2', 'S12 NT NE 2'],
    ['S12NPatrolH12-H14h5', 'S12 Npatrol H12 H14 H5'],
    ['s1Nfs3', 'S1 Nf S3'],
    ['s3NTo1', 'S3 NT O1'],
    ['s1NTne2!', 'S1 NT NE 2!'],
    ['s1NTeast12', 'S1 NTeast 12'],
    ['s3NT12', 'S3 Navigation Travel H12'],
  ]) {
    const p = parse(run, compact)
    assert.ok(p.commit, compact)
    assert.equal(p.text, parse(run, spaced).text)
    assert.deepEqual(p.route, parse(run, spaced).route)
  }
  assert.equal(parse(run, 's1NTh12h13').commit, undefined)
  send(run, 's1Nph12h13')
  assert.deepEqual(
    run.ships[0].queue[0].patrol?.map((p) => p.i),
    [11, 12],
  )
})
test('comma orders share one clock instant, preserve legs and validate before submission', () => {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 20, e: 100 })
  const run = new Run(layout)
  run.advance(321)
  for (const line of ['S1 NTE,', 'S1 NTE,,S2 NTE', 'S1 NTE, S2 junk', 'S1 NTE, E, S2 NTE']) {
    assert.equal(parse(run, line).commit, undefined, line)
  }
  assert.equal(run.ships[0].queue.length, 0)
  const line = 'S1 NTE 2, NE 1, s2NTw2, S1 Np 12-14'
  assert.equal(parse(run, line).u?.id, 'S1')
  send(run, line)
  const [a, b] = run.ships
  assert.equal(a.action!.start, 471)
  assert.equal(a.action!.at, b.action!.at)
  assert.equal(a.queue.length, 3)
  assert.equal(b.queue.length, 1)
  run.advance(750)
  assert.equal(a.p.i, 88)
  assert.equal(b.p.i, 19)
})
test('status reports live positions and pending instructions without advancing orders', () => {
  const l = fresh()
  l.rocks.push(89)
  const r = new Run(l)
  send(r, 'S1 NTE 3')
  send(r, 'S1 NTW')
  r.advance(5000)
  const snapshot = JSON.stringify([r.now, r.ships[0].queue, r.ships[0].e])
  assert.match(send(r, 's1status'), /H89.*399 energy.*A1.*queued.*west/s)
  assert.equal(send(r, 'status xo'), send(r, 'XO status'))
  assert.equal(JSON.stringify([r.now, r.ships[0].queue, r.ships[0].e]), snapshot)
  for (const invalid of ['FO', 'FO status', 'fo help', 'foh', 'status fo', 'S5 status', 'S1 status E', 'status', 'S1 status status'])
    assert.equal(parse(r, invalid).commit, undefined)
})
test('help reflects available replies and held queues without changing orders', () => {
  const l = fresh()
  l.rocks.push(88)
  const r = new Run(l)
  assert.equal(send(r, 'xoh'), send(r, 'xo help'))
  assert.doesNotMatch(send(r, 'S1 help'), /S1 stop/)
  send(r, 'S1 NTE')
  send(r, 'S1 NTW')
  r.advance(4000)
  assert.match(send(r, 'help S1'), /A1.*Wait, Find way, Cancel order/)
  send(r, 'A1 stop')
  assert.match(send(r, 's1help'), /S1 Navigation Resume/)
  assert.equal(r.ships[0].queue.length, 1)
  assert.equal(parse(r, 'S2 help').commit, undefined)
})

test('XO help filters sections and commands, including compact topics', () => {
  const run = new Run(fresh())
  const groups = send(run, 'XO help group')
  assert.equal(send(run, 'xohg'), groups)
  assert.equal(send(run, 'xo-help-group'), groups)
  assert.match(groups, /Groups.*G1 Management Add.*G1 Management Name.*G1 Management Disband/s)
  assert.doesNotMatch(groups, /Ship orders|Bridge|Alert replies|Typing orders/)
  assert.match(send(run, 'xohelpfollow'), /S1 Navigation Follow S2/)
  assert.doesNotMatch(send(run, 'xo help travel'), /Patrol|Disband/)
  assert.equal(parse(run, 'xo help unknown').commit, undefined)
  assert.equal(parse(run, 'xo help s').commit, undefined)
})

test('leading H leaves commands, help and destination IDs intact', () => {
  const run = new Run(fresh())
  assert.equal(parse(run, 'hs1NT92').text, parse(run, 'S1 NT H92').text)
  assert.equal(send(run, 'H help S1'), send(run, 'help S1'))
  send(run, 'h g1Mas1, g1 NTe')
  assert.equal(run.ships[0].queue.length, 1)
})

test('blocked moves resume when another ship clears the route, without losing the queue', () => {
  for (const command of ['S1 NTE', 'S1 NT H89', 'S1 Np H89']) {
    const layout = fresh()
    layout.ships.push({ id: 'S2', i: 88, e: 400 })
    const run = new Run(layout)
    const ship = run.ships[0]
    send(run, command)
    send(run, 'S1 NTW')
    run.advance(900)
    assert.equal(ship.action?.kind, 'retry')
    assert.match(send(run, 'S1 status'), /waiting for the route/)
    send(run, 'S2 NTE')
    run.advance(2000)
    assert.equal(ship.p.i, 88)
    assert.equal(ship.e, 399)
    assert.equal(ship.queue.at(-1)?.d, 3)
    assert.equal(run.events.length, 0)
  }
})

test('cancel order releases the next queued command after a blockage', () => {
  const layout = fresh()
  layout.rocks.push(88)
  const run = new Run(layout)
  send(run, 'S1 NTE')
  send(run, 'S1 NTW')
  run.advance(4000)
  send(run, 'A1 Cancel order')
  next(run)
  assert.equal(run.ships[0].p.i, 86)
  assert.equal(run.ships[0].queue.length, 0)
})

test('Find way retries detours and reports a persistent blockage once', () => {
  const layout = fresh()
  layout.rocks.push(88, 89)
  const run = new Run(layout)
  send(run, 'S1 NTE 2')
  run.advance(4000)
  const first = run.reports[0]
  assert.match(send(run, 'A1 Find way'), /Yes, Captain.*look for an open route/)
  assert.equal(first.answered, 'Find way')
  run.advance(2999)
  assert.equal(run.reports.length, 0)
  run.advance(1)
  assert.notEqual(run.reports[0], first)
  assert.match(run.reports[0].text, /waiting for.*still blocked/)
  assert.equal(run.ships[0].e, 400)
  run.advance(5000)
  assert.equal(run.events.length, 2)
  send(run, run.reports[0].ref + ' Find way')
  layout.rocks.pop()
  run.advance(6000)
  assert.equal(run.ships[0].p.i, 89)
  assert.equal(run.reports.length, 0)
})

test('ship-first alert addresses resolve only for the reporting ship', () => {
  const layout = fresh()
  layout.rocks.push(88)
  layout.ships.push({ id: 'S2', i: 20, e: 100 })
  const run = new Run(layout)
  send(run, 'S1 NTE')
  run.advance(4000)
  for (const address of ['s1a1', 'Ship1 A1', 'S1 A1']) {
    assert.equal(parse(run, address).report, run.reports[0])
    for (const suffix of ['w', 'w5sec', 'n', ' Find way', 'c']) {
      const reply = parse(run, address + suffix)
      assert.ok(reply.commit)
      assert.equal(reply.text, parse(run, 'A1' + suffix).text)
    }
  }
  assert.equal(parse(run, 'S2A1c').commit, undefined)
  assert.equal(parse(run, 'S1A2w').commit, undefined)
  send(run, 'S1A1w5sec')
  assert.equal(run.ships[0].action?.reportEveryMs, 5000)
  assert.equal(parse(run, 'S1A1c').commit, undefined)
})

test('energy alerts accept Stay at position and the S shortcut without cancelling the queue', () => {
  for (const reply of ['A1s', 'A1 stay', 'A1 Stay at position', 'S1A1s', 'A1 remain at position']) {
    const layout = fresh()
    layout.ships[0].e = 2
    const run = new Run(layout)
    send(run, 'S1 Np H94')
    run.advance(5000)
    const ship = run.ships[0]
    const order = ship.queue[0]
    assert.match(send(run, reply), /stay at our current position/)
    assert.equal(ship.held, true)
    assert.equal(ship.report, undefined)
    assert.equal(ship.queue[0], order)
  }
})

test('every displayed alert reply accepts all prefixes without Tab in its own context', () => {
  const layout = fresh()
  layout.ships[0].id = 'S5'
  layout.rocks.push(88)
  const run = new Run(layout)
  send(run, 'S5 NTE')
  run.advance(4000)
  const report = run.reports[0]
  for (const [choices, labels] of [
    [['Wait', 'Navigate', 'Cancel'], ['Wait', 'Find way', 'Cancel order']],
    [['Recharge', 'Always', 'Remain', 'Cancel'], ['Recharge and resume', 'Always recharge', 'Stay at position', 'Cancel order']],
    [['Follow', 'Move', 'Stop'], ['Follow', 'Move', 'Stop']],
  ]) {
    report.choices = choices
    for (const label of labels) {
      const expected = parse(run, 'A1 ' + label)
      assert.ok(expected.commit, label)
      for (let n = 1; n <= label.length; n++) {
        for (const address of ['A1', 'S5A1', 'A1 S5 ']) {
          const input = address + label.slice(0, n)
          const reply = parse(run, input)
          assert.ok(reply.commit, input)
          assert.equal(reply.text, expected.text, input)
        }
      }
    }
  }
})

test('numbered queue operations preserve other orders and renumber status', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  send(run, 's1NTe2,s1NTw3,s1NTne4,s1NTnw5')
  const lengths = () => ship.queue.map((order) => order.left)
  assert.match(send(run, 's1s'), /Q1.*\nNQ2 .*\nNQ3 .*\nNQ4 /s)
  for (const invalid of ['s1Nq0d', 's1Nq5e', 's1Nq1e']) assert.equal(parse(run, invalid).commit, undefined)
  send(run, 's1Nq3e')
  assert.deepEqual(lengths(), [4, 3, 5])
  send(run, 's1Nq3d')
  assert.deepEqual(lengths(), [4, 3])
  send(run, 's1Nqn')
  assert.deepEqual(lengths(), [3])
  assert.equal(parse(run, 's1Nqn').commit, undefined)
  send(run, 'S1 Nqueue 1 delete')
  assert.deepEqual(lengths(), [])
})

test('queue edits during a committed move keep pending orders in display order', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  send(run, 's1NTe2,s1NTw3,s1NTne4,s1NTnw5')
  run.advance(300)
  send(run, 's1Nq3e')
  assert.equal(ship.interrupt?.[0].left, 4)
  assert.match(send(run, 's1Nq'), /NQ1 +Travel 4 hexes northeast\nNQ2 +Travel 3 hexes west/)
  send(run, 's1Nq2d')
  send(run, 's1Nqn')
  assert.deepEqual(ship.interrupt?.map((order) => order.left), [5])
  assert.equal(ship.queue.length, 1)
  run.advance(ship.action!.at - run.now)
  assert.deepEqual(ship.queue.map(order => order.left), [5])
})

test('a bare queue number executes the same order as the explicit suffix', () => {
  const run = new Run(fresh())
  assert.match(send(run,'s1Nq'),/no orders/)
  send(run, 's1NTe2,s1NTw3,s1NTne4')
  assert.equal(parse(run, 's1Nq3').text, parse(run, 's1Nq3e').text)
  assert.equal(parse(run, 's1Nq1').commit, undefined)
  send(run, 's1Nq3')
  assert.deepEqual(run.ships[0].queue.map((order) => order.left), [4, 3])
})

test('S1! WFnishes only the committed step and discards pending replacements', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  send(run, 's1NTe3,s1NTw3')
  run.advance(300)
  const destination = ship.action!.to!.i
  send(run, 's1Nq2e')
  send(run, 's1!')
  assert.deepEqual(ship.interrupt, [])
  next(run)
  assert.equal(ship.p.i, destination)
  assert.equal(ship.queue.length, 0)
  assert.equal(ship.interrupt, undefined)
})

test('deleting Q1 resumes the next held order without skipping it', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  send(run, 's1NTe2,s1NTw3,s1NTne4,s1NTnw5')
  send(run, 's1 Nstop')
  assert.ok(ship.held)
  send(run, 's1Nq3d')
  assert.ok(ship.held)
  assert.match(send(run, 's1Nq1d'), /start the next order/)
  assert.equal(ship.held, false)
  assert.deepEqual(ship.queue.map((order) => order.left), [4])
  next(run)
  assert.equal(ship.queue[0].left, 3)
})

test('unknown commands show a concise message without token suggestions', () => {
  const run = new Run(fresh())
  for (const input of ['xyz', 'S1 xyz']) {
    const draft = parse(run, input)
    assert.equal(draft.text, 'Command is not recognized.')
    assert.equal(draft.note, draft.text)
    assert.equal(draft.commit, undefined)
  }
})

test('urgent alert replies discard the backlog before resolving the active order', () => {
  for (const reply of ['!A1 Cancel order', 'A1C!', 'S1!A1C']) {
    const layout = fresh()
    layout.rocks.push(88)
    const run = new Run(layout)
    send(run, 'S1 NTE')
    send(run, 'S1 NTW')
    run.advance(4000)
    send(run, reply)
    assert.equal(run.ships[0].queue.length, 0)
  }
})
