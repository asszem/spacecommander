import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cells } from '../src/board'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'
import { RouteWaves } from '../src/rendering/routeWave'

test('the twist follows bends, loops while displayed and stays aligned as the ship advances', () => {
  const waves = new RouteWaves()
  const path = { start: cells[87], route: [cells[88], cells[89], cells[73], cells[56]] }
  const points = () => [...waves.strands()][0].points
  waves.show([path])
  waves.advance(1000)
  const first = points()
  for (const cell of [path.start, ...path.route])
    assert.ok(first.some(p => p.x === cell.x && p.y === cell.y))
  assert.equal(Math.hypot(first.at(-1)!.dx, first.at(-1)!.dy), 0)
  assert.ok(first.some(p => p.near && Math.abs(p.dy) > .1))
  assert.ok(first.some(p => !p.near && Math.abs(p.dy) > .1))
  waves.show([{ ...path, route: [...path.route] }])
  assert.deepEqual(points(), first)
  waves.advance(1650)
  assert.deepEqual(points(), first)
  assert.equal(waves.advance(300), true)
  const later = points()
  assert.notDeepEqual(later, first)
  waves.show([{ start: cells[88], route: path.route.slice(1) }])
  assert.equal(points()[0].x, cells[88].x)
  assert.deepEqual(points().at(-10), later.at(-10))
})

test('replacing a path freezes the partial twist and fades it without reaching the old target', () => {
  const waves = new RouteWaves()
  waves.show([{ start: cells[87], route: cells.slice(88, 95) }])
  waves.advance(500)
  const east = () => [...waves.strands()].find(({ points }) => points.at(-1)!.x > cells[87].x)
  const before = east()!
  assert.ok(before.points.at(-1)!.x < cells[94].x)
  waves.show([{ start: cells[87], route: [cells[86], cells[85]] }])
  assert.deepEqual(east(), before)
  waves.advance(130)
  assert.deepEqual(east(), { ...before, opacity: .5 })
  waves.advance(130)
  assert.equal(east(), undefined)
  assert.ok([...waves.strands()][0].points.at(-1)!.x < cells[87].x)
  waves.show([])
  assert.equal(waves.advance(260), true)
  assert.equal(waves.advance(16), false)
  assert.deepEqual([...waves.strands()], [])
})

test('hex selection keeps typed digits for navigation and both fire power forms', () => {
  const run = new Run(fresh())
  for (const command of ['S1NT9', 'S1NTH9 ', 'S1WF10H9', 'S1WFH9P10', 'S1 Weapons Fire 10 Hex 9'])
    assert.equal(parse(run, command).match, 'H9', command)
})

test('the twist keeps traveling toward the target after several loops', () => {
  const waves = new RouteWaves()
  waves.show([{ start: cells[87], route: cells.slice(88, 91) }])
  waves.advance(10000)
  const before = [...waves.strands()][0].points
  waves.advance(275) // One sixth of a turn moves the wave 0.4 hexes forward.
  const after = [...waves.strands()][0].points
  const crest = (points: typeof before) =>
    points.reduce((best, p) => p.dy > best.dy ? p : best)
  assert.ok(crest(after).x > crest(before).x)
})
