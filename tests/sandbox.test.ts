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
test('immediate turns clear earlier queued orders', () => {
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
    assert.deepEqual(u.queue.map((order) => order.d), [3])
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
  assert.equal(parse(run, '3 M s1 N').text, 'Ship S1 · Move 3 hexes north')
  assert.equal(parse(run, 'E').execute, true)
  assert.match(parse(run, 'S100 2 left!').text, /Immediately!.*Fatal step 2/)
  for (const s of [
    'S1 up north',
    'S1 0 E',
    'S1 S101 N',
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
  send(r, 'S1 E 4')
  r.advance(375)
  r.paused = true
  send(r, 'S2 E 2')
  send(r, 'S1 up')
  send(r, 'S1 W!')
  assert.equal(a.queue.length, 1)
  send(r, 'S1 SE')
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
    send(run, 'S1 E 3')
    run.advance(elapsed)
    send(run, 'S1 stop')
    send(run, 'S1 patrol H90 H94')
    assert.ok(!ship.held)
    if (elapsed) next(run)
    next(run)
    assert.equal(ship.p.i, elapsed ? 89 : 88)
    assert.ok(ship.queue[0].patrol)
  }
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
    const stale = parse(r, 'A1 cancel')
    send(r, 'A1 recharge')
    r.advance(11000)
    assert.equal(u.e, 12)
    r.advance(30000)
    if (cmd.includes('f')) {
      assert.equal(u.p.i, 93)
      assert.ok(u.e > 12)
      assert.match(send(r, 'S1 W'), /behind/)
      send(r, 'S1 W!')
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
test('entity moves snapshot the original hex and offer explicit retargeting', () => {
  for (const reply of ['follow', 'move', 'stop']) {
    const layout = fresh()
    layout.ships.push({ id: 'S2', i: 91, e: 100 })
    const run = new Run(layout),
      u = run.ships[0]
    send(run, 'S1 E')
    assert.match(send(run, 'S1 move S2'), /move to H92/)
    send(run, 'S2 E 3')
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
  send(r, 'S1 m O1')
  r.advance(4000)
  assert.equal(u.p.i, 90)
  assert.equal(u.queue.length, 0)
  send(r, 'S1 p H12-h14 h5')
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
    ['s3mh12', 'S3 m H12'],
    ['s1m23', 'S1 m H23'],
    ['S1 move 23!', 'S1 move H23!'],
    ['s1 m ne 3', 'S1 NE 3'],
    ['s1 m 3 ne', 'S1 NE 3'],
    ['s1p12-14 5', 'S1 p H12 H14 H5'],
    ['s1ph12h13', 'S1 p H12 H13'],
    ['Ship 12 m ne 2', 'S12 move NE 2'],
    ['Ship s12 m ne 2', 'S12 move NE 2'],
    ['ShipS12mne2', 'S12 move NE 2'],
    ['S12PatrolH12-H14h5', 'S12 patrol H12 H14 H5'],
    ['s1fs3', 'S1 f S3'],
    ['s3moveo1', 'S3 move O1'],
    ['s1mne2!', 'S1 m NE 2!'],
    ['s1east12', 'S1 east 12'],
    ['h12s3', 'H12 S3'],
  ]) {
    const p = parse(run, compact)
    assert.ok(p.commit, compact)
    assert.equal(p.text, parse(run, spaced).text)
    assert.deepEqual(p.route, parse(run, spaced).route)
  }
  assert.equal(parse(run, 's1mh12h13').commit, undefined)
  send(run, 's1ph12h13')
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
  for (const line of ['S1 E,', 'S1 E,,S2 E', 'S1 E, S2 junk', 'S1 E, E, S2 E']) {
    assert.equal(parse(run, line).commit, undefined, line)
  }
  assert.equal(run.ships[0].queue.length, 0)
  const line = 'S1 E 2, NE 1, s2w2, S1 p 12-14'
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
  send(r, 'S1 E 3')
  send(r, 'S1 W')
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
  send(r, 'S1 E')
  send(r, 'S1 W')
  r.advance(4000)
  assert.match(send(r, 'help S1'), /A1.*Wait, Find way, Cancel order/)
  send(r, 'A1 stop')
  assert.match(send(r, 's1help'), /S1 Resume/)
  assert.equal(r.ships[0].queue.length, 1)
  assert.equal(parse(r, 'S2 help').commit, undefined)
})

test('XO help filters sections and commands, including compact topics', () => {
  const run = new Run(fresh())
  const groups = send(run, 'XO help group')
  assert.equal(send(run, 'xohg'), groups)
  assert.equal(send(run, 'xo-help-group'), groups)
  assert.match(groups, /Groups.*G1 Add.*G1 Name.*G1 Disband/s)
  assert.doesNotMatch(groups, /Ship orders|Bridge|Alert replies|Typing orders/)
  assert.match(send(run, 'xohelpfollow'), /S1 Follow S2/)
  assert.doesNotMatch(send(run, 'xo help move'), /Patrol|Disband/)
  assert.equal(parse(run, 'xo help unknown').commit, undefined)
  assert.equal(parse(run, 'xo help s').commit, undefined)
})

test('leading H leaves commands, help and destination IDs intact', () => {
  const run = new Run(fresh())
  assert.equal(parse(run, 'hs1m92').text, parse(run, 'S1 move H92').text)
  assert.equal(send(run, 'H help S1'), send(run, 'help S1'))
  send(run, 'h g1as1, g1 e')
  assert.equal(run.ships[0].queue.length, 1)
})

test('blocked moves resume when another ship clears the route, without losing the queue', () => {
  for (const command of ['S1 E', 'S1 m H89', 'S1 p H89']) {
    const layout = fresh()
    layout.ships.push({ id: 'S2', i: 88, e: 400 })
    const run = new Run(layout)
    const ship = run.ships[0]
    send(run, command)
    send(run, 'S1 W')
    run.advance(900)
    assert.equal(ship.action?.kind, 'retry')
    assert.match(send(run, 'S1 status'), /waiting for the route/)
    send(run, 'S2 E')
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
  send(run, 'S1 E')
  send(run, 'S1 W')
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
  send(run, 'S1 E 2')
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
  send(run, 'S1 E')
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
    send(run, 'S1 p H94')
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
  send(run, 'S5 E')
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
  send(run, 's1e2,s1w3,s1ne4,s1nw5')
  const lengths = () => ship.queue.map((order) => order.left)
  assert.match(send(run, 's1s'), /Q1.*\nQ2 .*\nQ3 .*\nQ4 /s)
  for (const invalid of ['s1q0d', 's1q5e', 's1q1e']) assert.equal(parse(run, invalid).commit, undefined)
  send(run, 's1q3e')
  assert.deepEqual(lengths(), [4, 3, 5])
  send(run, 's1q3d')
  assert.deepEqual(lengths(), [4, 3])
  send(run, 's1qn')
  assert.deepEqual(lengths(), [3])
  assert.equal(parse(run, 's1qn').commit, undefined)
  send(run, 'S1 queue 1 delete')
  assert.deepEqual(lengths(), [])
})

test('queue edits during a committed move keep pending orders in display order', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  send(run, 's1e2,s1w3,s1ne4,s1nw5')
  run.advance(300)
  send(run, 's1q3e')
  assert.equal(ship.interrupt?.[0].left, 4)
  assert.equal(parse(run, 's1q1d').commit, undefined)
  send(run, 's1q3d')
  send(run, 's1qn')
  assert.deepEqual(ship.interrupt?.map((order) => order.left), [4])
  assert.equal(ship.queue[1].left, 5)
})

test('a bare queue number executes the same order as the explicit suffix', () => {
  const run = new Run(fresh())
  assert.equal(parse(run, 's1q').commit, undefined)
  send(run, 's1e2,s1w3,s1ne4')
  assert.equal(parse(run, 's1q3').text, parse(run, 's1q3e').text)
  assert.equal(parse(run, 's1q1').commit, undefined)
  send(run, 's1q3')
  assert.deepEqual(run.ships[0].queue.map((order) => order.left), [4, 3])
})

test('S1! finishes only the committed step and discards pending replacements', () => {
  const run = new Run(fresh())
  const ship = run.ships[0]
  send(run, 's1e3,s1w3')
  run.advance(300)
  const destination = ship.action!.to!.i
  send(run, 's1q2e')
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
  send(run, 's1e2,s1w3,s1ne4,s1nw5')
  send(run, 's1 stop')
  assert.ok(ship.held)
  send(run, 's1q3d')
  assert.ok(ship.held)
  assert.match(send(run, 's1q1d'), /start the next order/)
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
