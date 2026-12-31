import { score, sampleRate } from './score'
import { match } from '../config'
// Mono effects. Render once, independent of the device sample rate.
export { sampleRate } from './score'
const tau = 2 * Math.PI
const wave = (cycles: number) => Math.sin(tau * cycles)

function sample(seconds: number, signal: (t: number, progress: number) => number) {
  const pcm = new Float32Array(Math.round(seconds * sampleRate))
  for (let i = 0; i < pcm.length; i++) {
    const t = i / sampleRate
    const edge = Math.min(1, t * 250, ((pcm.length - i - 1) * 250) / sampleRate)
    pcm[i] = edge * signal(t, t / seconds)
  }
  return pcm
}

export const classes = match.scenario.types.map(type => type.name)

function laser(size: number) {
  let phase = 0
  const start = 2050 - 480 * size
  const end = 255 - 110 * size
  return sample(0.14 + size * 0.15, (_, x) => {
    phase += start * (end / start) ** x / sampleRate
    // Truncated saw keeps the upper harmonics below Nyquist at launch.
    const saw = wave(phase) - 0.5 * wave(2 * phase) + wave(3 * phase) / 3
    const hiss = (Math.random() - 0.5) * 0.32 * (1 - x)
    return 0.17 * (saw + hiss) * (1 - x ** 1.4) ** 2
  })
}

function explosion(size: number) {
  const duration = 0.4 + 2.1 * size ** 1.5
  const blasts = [0, 0.19, 0.39, 0.61].slice(0, 1 + Math.round(size * 3))
    .map((offset, i) => ({
      delay: duration * offset,
      length: i ? duration * 0.38 : duration,
      pitch: (125 - 68 * size) * (1 + i * 0.15),
      level: i ? 0.48 : 1,
      low: 0,
      phase: 0,
    }))
  return sample(duration, t => {
    let mix = 0
    for (const blast of blasts) {
      const age = t - blast.delay
      const x = age / blast.length
      if (x < 0 || x >= 1) continue
      const noise = Math.random() * 2 - 1
      const crack = (noise - blast.low) * Math.exp(-age * 65)
      const cutoff = 65 + (1650 - 850 * size) * Math.exp(-5 * x)
      blast.low += (1 - Math.exp(-tau * cutoff / sampleRate)) * (noise - blast.low)
      blast.phase += blast.pitch * (0.51 + 1.6 * Math.exp(-16 * x)) / sampleRate
      const thump = wave(blast.phase) * Math.exp(-9 * x)
      const envelope = Math.min(1, age * 500) * (1 - x) ** 1.3
      mix += blast.level * envelope * (0.42 * crack + 1.45 * blast.low + 0.55 * thump)
    }
    return 0.82 * Math.tanh(mix)
  })
}

function squeak(seconds: number, base: number, rise: number, calls: number) {
  let phase = 0
  return sample(seconds, (t, x) => {
    const call = (x * calls) % 1
    const pitch = base + rise * Math.sin(2.4 * call) + 52 * wave(29 * t) + 150 * x
    phase += pitch / sampleRate
    const throat = wave(phase) + 0.42 * wave(2 * phase) + 0.18 * wave(3 * phase)
    return 0.21 * throat * Math.sin(Math.PI * call) ** 2
  })
}

export function samples() {
  const sizes = classes.map((_, i) => i / Math.max(1, classes.length - 1))
  return {
    lasers: sizes.map(laser),
    explosions: sizes.map(explosion),
    squeaks: [
      squeak(0.23, 770, 1080, 1),
      squeak(0.35, 1080, 610, 2),
      squeak(0.17, 1280, 900, 1),
      squeak(0.43, 620, 740, 3),
    ],
    chat: sample(0.085, (t, x) => 0.074 * wave(630 * t + 95 * t * x) * (1 - x) ** 3),
    ...score(),
  }
}
