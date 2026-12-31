import test from 'node:test'
import assert from 'node:assert/strict'
import { samples, sampleRate } from '../src/audio/samples'
import { soundscape } from '../src/audio/soundscape'

test('sample bank has audible, unclipped signals and varied shot envelopes', () => {
  const bank = samples()
  const shots = [...bank.lasers, ...bank.squeaks]
  assert.equal(new Set(shots.map((clip) => clip.length)).size, shots.length)
  for (const clip of [...shots, bank.chat, bank.pads, bank.bells, ...bank.explosions]) {
    const rms = Math.sqrt(clip.reduce((sum, value) => sum + value ** 2, 0) / clip.length)
    assert.ok(rms > 0.01 && clip.every((value) => Math.abs(value) < 1))
    if (clip === bank.pads || clip === bank.bells) assert.ok(Math.abs(clip[0] - clip.at(-1)!) < 0.01)
    else assert.equal(Math.abs(clip[0]) + Math.abs(clip.at(-1)!), 0)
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

test('bursts cap concurrent effects, recycle voices and leave just two loops', () => {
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
  assert.equal(playing.size, 2)
  const volley = Array(300).fill('Scout')
  mixer.volley(volley, false)
  assert.equal(playing.size, 6)
  mixer.volley(volley, true)
  mixer.message()
  assert.equal(playing.size, 8)
  for (let i = 0; i < 100; i++) mixer.explode('Destroyer')
  assert.equal(playing.size, 10)
  mixer.silence()
  assert.equal(playing.size, 2)
  mixer.message()
  mixer.message()
  assert.equal(playing.size, 3)
})
