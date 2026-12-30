import test from 'node:test'
import assert from 'node:assert/strict'
import { cells, neighbors } from '../src/board'
import { movementProgress } from '../src/rendering/movement'
import { movingShips } from '../src/simulation/arrivals'
import { parse } from '../src/commands/sandbox'
import { Run, fresh } from '../src/simulation/sandbox'
import { encodeRun, decodeRun } from '../src/simulation/navigationSave'

function move(indices: number[], rocks: number[] = []) {
  const ships = indices.map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 }))
  const run = new Run({ ...fresh(), ships, rocks })
  parse(run, 'g1Maa, g1NTh88').commit!()
  return run
}

function checkArrival(run: Run) {
  run.advance(30000)
  const positions = run.ships.map((ship) => ship.p)
  assert.equal(new Set(positions).size, run.ships.length)
  assert.ok(positions.includes(cells[87]))
  assert.ok(positions.every((p) => p === cells[87] || neighbors[87].includes(p)))
  assert.ok(run.ships.every((u) => !u.queue.length && !u.report))
}

test('earliest arrival takes the center and others find open neighbors', () => {
  const run = move([83, 86, 90, 92], [71, 72])
  checkArrival(run)
  assert.equal(run.ships[1].p, cells[87])
  checkArrival(move([87, 86, 85]))
  checkArrival(move([80, 86, 88, 72, 71, 103, 104]))
  checkArrival(move([80, 82, 84, 86, 88, 90, 92]))
})

test('only one ship starts the final step and the claim survives reload', () => {
  const run = move([86, 88, 72, 71, 103, 104])
  assert.equal(run.ships.filter((u) => u.action?.to === cells[87]).length, 1)
  const saved = decodeRun(encodeRun(run), run.layout)
  checkArrival(saved)
})

test('later arrivals stay adjacent even after the first ship moves on', () => {
  const run = move([86, 80])
  parse(run, 'S1 NTE 2A').commit!()
  run.advance(2000)
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(20000)
  assert.equal(saved.ships[0].p, cells[89])
  assert.ok(neighbors[87].includes(saved.ships[1].p))
  assert.equal(saved.ships[1].queue.length, 0)
})

test('an unreachable perimeter raises an alert and preserves the order', () => {
  const run = move([87, 80], neighbors[87].map((p) => p.i))
  assert.equal(run.reports.length, 0)
  run.advance(3000)
  assert.match(run.ships[1].report!.text, /free hex next to H88/)
  assert.equal(run.ships[1].queue[0].goal, cells[87])
})

function groupRoute(indices: number[], command: string, rocks: number[] = []) {
  const ships = indices.map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 }))
  const run = new Run({ ...fresh(), ships, rocks })
  parse(run, 'g1Maa, ' + command).commit!()
  return run
}

function checkTraffic(run: Run) {
  const progress = movementProgress(run)
  const visible = new Set()
  const destinations = new Set()
  for (const ship of run.ships) {
    const fraction = progress.get(ship)
    const to = ship.action?.to
    visible.add(to && (fraction ?? 0) >= 0.5 ? to : ship.p)
    if (fraction === undefined || !to) continue
    assert.ok(!destinations.has(to))
    destinations.add(to)
    const leader = run.ships.find((other) => other.p === to)
    if (leader) {
      assert.notEqual(leader.action?.to, ship.p)
      assert.ok(fraction <= (progress.get(leader) ?? 0))
    }
  }
  assert.equal(visible.size, run.ships.length)
}

test('head-on patrols pass through a free side hex and keep their waypoints across reload', () => {
  const run = groupRoute([86, 87], 'g1Nph87h88')
  run.advance(500)
  checkTraffic(run)
  const saved = decodeRun(encodeRun(run), run.layout)
  for (const game of [run, saved]) {
    game.advance(500)
    const side = game.ships[0].p
    assert.ok(neighbors[86].includes(side) && neighbors[87].includes(side))
    assert.equal(game.ships[1].p, cells[86])
    assert.deepEqual(game.ships.map((u) => u.e), [99, 99])
    const visited = game.ships.map(() => new Set<number>())
    for (let i = 0; i < 400; i++) {
      game.advance(100)
      checkTraffic(game)
      for (const [j, u] of game.ships.entries()) visited[j].add(u.p.i)
    }
    assert.equal(game.events.length, 0)
    assert.ok(visited.every((seen) => seen.has(86) && seen.has(87)))
  }
  assert.equal(encodeRun(saved), encodeRun(run))
})

test('patrols use a longer passing lane when both common neighbors are blocked', () => {
  const rocks = neighbors[86].filter((p) => neighbors[87].includes(p)).map((p) => p.i)
  const run = groupRoute([86, 87], 'g1Nph87h88', rocks)
  assert.ok(run.ships[0].queue[0].left > 2)
  const visited = run.ships.map(() => new Set<number>())
  for (let i = 0; i < 400; i++) {
    run.advance(100)
    checkTraffic(run)
    for (const [j, u] of run.ships.entries()) {
      assert.ok(!rocks.includes(u.p.i))
      visited[j].add(u.p.i)
    }
  }
  assert.ok(visited.every((seen) => seen.has(86) && seen.has(87)))
  assert.equal(run.events.length, 0)
})

test('opposing individual moves block followers and remain stationary in a v3 save', () => {
  const run = new Run({ ...fresh(), ships: [85, 86, 87].map((i, j) => ({ id: 'S' + (j + 1), i, e: 100 })) })
  parse(run, 'S1 NTE, S2 NTE, S3 NTW').commit!()
  run.advance(500)
  const data = JSON.parse(encodeRun(run))
  data.rules = 3
  const restored = decodeRun(JSON.stringify(data), run.layout)
  assert.equal(movingShips(restored.ships, restored.layout).size, 0)
  restored.advance(500)
  assert.deepEqual(restored.ships.map((u) => u.p.i), [85, 86, 87])
  assert.ok(restored.ships.every((u) => u.e === 100 && u.action?.kind === 'retry'))
})

test('crowded group patrols keep visiting both waypoints without collisions or lost orders', () => {
  const run = groupRoute([87, 88, 89, 90, 91, 92, 93], 'g1Nph87h89')
  const visited = run.ships.map(() => new Set<number>())
  for (let i = 0; i < 600; i++) {
    run.advance(100)
    checkTraffic(run)
    assert.equal(new Set(run.ships.map((u) => u.p)).size, 7)
    for (const [j, u] of run.ships.entries()) {
      if (i >= 300) visited[j].add(u.p.i)
      const order = u.queue[0]
      assert.equal(order.path?.length, order.marks?.length)
      assert.equal(order.trail?.length, order.past?.length)
    }
  }
  assert.equal(run.events.length, 0)
  assert.ok(visited.every((seen) => seen.has(86) && seen.has(88)))
})

test('a group column advances through a narrow corridor without leaving a ship behind', () => {
  const rocks = cells.filter((p) => p.i < 82 || p.i > 89).map((p) => p.i)
  const run = groupRoute([84, 83, 82], 'g1NTe5', rocks)
  run.advance(10000)
  assert.deepEqual(run.ships.map((u) => u.p.i), [89, 88, 87])
  assert.equal(run.events.length, 0)
})

test('an immovable group member gets a longer retry window than the asteroid blocking it', () => {
  const run = groupRoute([87, 86], 'g1NTe1', [88])
  run.advance(5000)
  assert.ok(run.ships[0].report)
  assert.equal(run.ships[1].report, undefined)
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(24999)
  assert.equal(saved.ships[1].report, undefined)
  saved.advance(1)
  assert.match(saved.ships[1].report!.text, /S1 is blocking H88/)
  assert.equal(saved.ships[1].queue[0].left, 1)
  saved.advance(10000)
  assert.equal(saved.events.length, 0)
  assert.equal(saved.ships[0].report, saved.ships[1].report)
  assert.match(saved.reports[0].text, /S1.*S2/s)
})

test('a full group perimeter gets the longer window and resumes when a member moves away', () => {
  const run = move([87, 86, 88, 72, 71, 103, 104, 80])
  run.advance(4000)
  const saved = decodeRun(encodeRun(run), run.layout)
  saved.advance(5000)
  assert.equal(saved.reports.length, 0)
  parse(saved, 'S2 NTW 2 now, then rejoin').commit!()
  saved.advance(10000)
  assert.equal(saved.ships[7].p, cells[86])
  assert.equal(saved.ships[7].queue.length, 0)
  assert.equal(saved.events.length, 0)
})

test('the front patrol ship leads in either direction regardless of fleet order', () => {
  for (const [command, delta] of [['g1Nph90h92', 1], ['g1Nph81h82', -1]] as const) {
    const run = groupRoute([84, 85, 83], command)
    for (const ship of run.ships) {
      assert.equal(ship.action?.kind, 'move')
      assert.equal(ship.action?.to, cells[ship.p.i + delta])
    }
    run.advance(1000)
    assert.deepEqual(run.ships.map((u) => u.p.i), [84 + delta, 85 + delta, 83 + delta])
  }
})

test('a single-file patrol waits and reports a deadlock when there is no passing space', () => {
  const rocks = cells.filter((p) => p.i < 80 || p.i > 95).map((p) => p.i)
  const indices = [82, 83, 84, 85, 86, 87, 88]
  const run = groupRoute(indices, 'g1Nph87h88', rocks)
  run.advance(500)
  const saved = decodeRun(encodeRun(run), run.layout)
  run.advance(29499)
  assert.equal(run.reports.length, 0)
  assert.ok(run.ships.every((u) => u.action?.kind === 'retry'))
  run.advance(1)
  saved.advance(29500)
  assert.equal(encodeRun(saved), encodeRun(run))
  assert.equal(run.reports.length, 1)
  assert.equal(run.reports[0].members?.length, indices.length)
  assert.deepEqual(run.ships.map((u) => u.p.i), indices)
  assert.ok(run.ships.every((u) => u.e === 100 && u.queue[0].patrol))
})

test('a group patrol detours around an asteroid added to its route', () => {
  const run = groupRoute([83, 84], 'g1Nph90h92')
  run.layout.rocks.push(86)
  const visited = new Set<string>()
  for (let i = 0; i < 150; i++) {
    run.advance(100)
    for (const u of run.ships) {
      assert.notEqual(u.p.i, 86)
      if (u.p.i === 91) visited.add(u.id)
    }
  }
  assert.equal(visited.size, 2)
  assert.equal(run.events.length, 0)
})

test('group recalculation clears a stalled patrol and takes a newly opened detour', () => {
  const run = groupRoute([83, 84], 'g1Nph90h92')
  parse(run, 'g1NTe2').commit!()
  const queued = run.operations.get('G1')!.queue[1]
  assert.equal(queued.left, 2)
  run.layout.rocks.push(...cells.filter((p) => ![83, 84, 89, 91].includes(p.i)).map((p) => p.i))
  run.schedule(true)
  run.advance(35000)
  assert.equal(run.reports.length, 1)
  run.layout.rocks.splice(0, run.layout.rocks.length, 85)
  const draft = parse(run, 'G1 Nrecalculate route')
  assert.equal(run.reports.length, 1)
  assert.match(draft.commit!(), /S1 and S2.*recalculate/)
  assert.equal(run.reports.length, 0)
  const visited = run.ships.map(() => new Set<number>())
  for (let i = 0; i < 250; i++) {
    run.advance(100)
    for (const [j, u] of run.ships.entries()) {
      assert.notEqual(u.p.i, 85)
      assert.equal(run.operations.get('G1')!.queue[1], queued)
      visited[j].add(u.p.i)
    }
  }
  assert.ok(visited.every((seen) => seen.has(89) && seen.has(91)))
})

test('recalculation respects committed steps, saved orders and single-point patrol origins', () => {
  const run = groupRoute([83, 84], 'g1Nph92')
  run.advance(500)
  const actions = run.ships.map((u) => u.action)
  assert.ok(actions.every((a) => a!.start < run.now && a!.at > run.now))
  parse(run, 'G1Nrc').commit!()
  for (const [i, u] of run.ships.entries()) assert.equal(u.action, actions[i])
  const saved = decodeRun(encodeRun(run), run.layout)
  for (const game of [saved, run]) {
    game.advance(1500)
    assert.deepEqual(game.ships.map((u) => u.queue[0].origin!.i), [83, 84])
    assert.ok(game.ships.every((u) => !u.queue[0].recalculate))
  }
  assert.equal(encodeRun(saved), encodeRun(run))
})

test('manual recalculation routes around a teammate without resuming its held order', () => {
  const run = groupRoute([83, 84], 'g1Nph90h92')
  const [rear, front] = run.ships
  assert.equal(rear.action?.to, front.p)
  parse(run, 'S2 Nstop').commit!()
  assert.ok(front.held)
  parse(run, 'G1 Nrecalc').commit!()
  assert.notEqual(rear.action?.to, front.p)
  assert.equal(rear.action?.kind, 'move')
  run.advance(5000)
  assert.ok(front.held)
  assert.equal(front.p, cells[84])
  assert.ok(rear.p.x > front.p.x)
})
