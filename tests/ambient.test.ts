import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AmbientLights, cluster } from '../src/rendering/ambient'

test('idle light clusters vary their duration, direction and lit edges', () => {
  const samples = Array.from({ length: 32 }, (_, i) => cluster(i))
  assert.ok(new Set(samples.map(light => light.duration)).size > 1)
  assert.ok(new Set(samples.map(light => light.glints[0].direction)).size > 1)
  assert.ok(new Set(samples.flatMap(light => light.glints.map(g => g.edges))).size > 2)
  for (const { duration, brightness, glints } of samples) {
    assert.ok(brightness < .25)
    assert.ok(glints.every(g => g.delay >= 0 && g.delay < duration))
  }
})

test('idle lights finish and clear without spawning more during action', () => {
  const lights = new AmbientLights()
  assert.equal(lights.advance(0, 20, false), false)
  assert.equal(lights.advance(20, 20, true), true)
  assert.equal(lights.advance(2020, 2000, false), true)
  assert.equal(lights.advance(2040, 20, false), false)
  lights.advance(2060, 20, true)
  lights.reset()
  assert.equal(lights.advance(2080, 20, false), false)
})
