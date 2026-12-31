import test from 'node:test'
import assert from 'node:assert/strict'
import { samples, sampleRate } from '../src/audio/samples'
import { soundscape } from '../src/audio/soundscape'

test('sample bank has audible, unclipped signals and varied shot envelopes', () => {
  const bank = samples()
  const shots = [...bank.lasers, ...bank.squeaks]
  assert.equal(new Set(shots.map((clip) => clip.length)).size, shots.length)
  for (const clip of [...shots, bank.chat, bank.pads, bank.bells, bank.engine]) {
    const rms = Math.sqrt(clip.reduce((sum, value) => sum + value ** 2, 0) / clip.length)
    assert.ok(rms > 0.01 && clip.every((value) => Math.abs(value) < 1))
    if (clip === bank.pads || clip === bank.bells) assert.ok(Math.abs(clip[0] - clip.at(-1)!) < 0.01)
    else assert.equal(Math.abs(clip[0]) + Math.abs(clip.at(-1)!), 0)
  }
  // Laser sweeps change direction or pitch range, squeaks have separated calls.
  const crossings = (clip: Float32Array) =>
    (clip.reduce((n, value, i) => n + Number(value * clip[i - 1] < 0), 0) * sampleRate) / (2 * clip.length)
  assert.equal(new Set(bank.lasers.map((clip) => Math.round(crossings(clip) / 100))).size, 4)
  assert.ok(bank.squeaks.every((clip) => crossings(clip) > 1000))
})

test('bursts cap concurrent effects, recycle voices and leave just three loops', () => {
  const playing = new Set<object>()
  const context = {
    currentTime: 0,
    createGain: () => ({ gain: { setTargetAtTime() {} }, connect() {} }),
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => ({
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
  assert.equal(playing.size, 3)
  mixer.fire(300, false)
  assert.equal(playing.size, 7)
  mixer.fire(300, true)
  mixer.message()
  assert.equal(playing.size, 9)
  mixer.silence()
  assert.equal(playing.size, 3)
  mixer.message()
  mixer.message()
  assert.equal(playing.size, 4)
})
