import test from 'node:test'
import assert from 'node:assert/strict'
import { samples, sampleRate } from '../src/audio/samples'
import { soundscape } from '../src/audio/soundscape'

test('sample bank has audible, unclipped signals and varied shot envelopes', () => {
  const bank = samples()
  const shots = [...bank.lasers, ...bank.squeaks]
  assert.equal(new Set(shots.map((clip) => clip.length)).size, shots.length)
  for (const clip of [...shots, bank.chat, ...bank.explosions]) {
    const rms = Math.sqrt(clip.reduce((sum, value) => sum + value ** 2, 0) / clip.length)
    assert.ok(rms > 0.01 && clip.every((value) => Math.abs(value) < 1))
    assert.equal(Math.abs(clip[0]) + Math.abs(clip.at(-1)!), 0)
  }
  assert.deepEqual(bank.explosions.map(clip => Math.round(clip.length / sampleRate * 10)), [4, 8, 15, 25])
  const crossings = (clip: Float32Array) =>
    (clip.reduce((n, value, i) => n + Number(value * clip[i - 1] < 0), 0) * sampleRate) / (2 * clip.length)
  for (const clip of bank.lasers) {
    const third = Math.floor(clip.length / 3)
    assert.ok(crossings(clip.slice(0, third)) > crossings(clip.slice(-third)))
  }
  assert.ok(bank.squeaks.every((clip) => crossings(clip) > 1000))
})

test('bursts cap concurrent effects, recycle voices and stop all playback', () => {
  const playing = new Set<object>()
  const context = {
    currentTime: 0,
    createDynamicsCompressor: () => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {} }),
    createGain: () => ({ gain: { setTargetAtTime() {} }, connect() {} }),
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => ({
      playbackRate: {},
      connect: (node: AudioNode) => node,
      start() {
        playing.add(this)
      },
      stop() {
        playing.delete(this)
      },
    }),
  }
  const mixer = soundscape(context as unknown as AudioContext)
  assert.equal(playing.size, 0)
  const volley = Array(300).fill({type: 'Scout', hit: false})
  mixer.volley(volley, false)
  assert.equal(playing.size, 4)
  mixer.volley(volley, true)
  mixer.message()
  assert.equal(playing.size, 6)
  for (let i = 0; i < 100; i++) mixer.explode('Destroyer')
  assert.equal(playing.size, 8)
  mixer.silence()
  assert.equal(playing.size, 0)
  mixer.message()
  mixer.message()
  assert.equal(playing.size, 1)
})

import { activity, Intensity } from '../src/audio/intensity'

test('battle energy weighs hits and hull size and releases over seven seconds after the window', () => {
  const miss = activity([{type:'Scout', hit:false}])
  const hit = activity([{type:'Scout', hit:true}])
  assert.ok(hit > miss)
  assert.ok(activity([{type:'Destroyer', hit:true, target:'Destroyer'}]) > hit)
  const meter = new Intensity()
  meter.add(0, 3)
  assert.equal(meter.advance(0.5, 0.5), 0.5)
  assert.equal(meter.advance(1, 0.5), 1)
  assert.equal(meter.advance(2.99, 1.99), 1)
  assert.equal(meter.advance(6.49, 3.5), 0.5)
  assert.equal(meter.advance(9.99, 3.5), 0)
})
