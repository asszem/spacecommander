import { score, sampleRate } from './score'
// Short, mono placeholder effects. Render once, independent of the device sample rate.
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

function laser(seconds: number, start: number, end: number, grit: number) {
  let phase = 0
  return sample(seconds, (t, x) => {
    phase += (end + (start - end) * (1 - x) ** 4) / sampleRate
    const pulse = wave(phase + grit * wave(phase * 1.5)) + 0.28 * wave(phase * 2.03)
    return 0.35 * pulse * (1 - x) ** 2 * (0.85 + 0.15 * wave(38 * t))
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
  let exhaust = 0
  const noise = () => Math.random() * 2 - 1
  return {
    lasers: [
      laser(0.14, 2300, 360, 0.04),
      laser(0.32, 890, 65, 0.23),
      laser(0.21, 1660, 180, 0.12),
      laser(0.26, 510, 1550, 0.07),
    ],
    squeaks: [
      squeak(0.23, 770, 1080, 1),
      squeak(0.35, 1080, 610, 2),
      squeak(0.17, 1280, 900, 1),
      squeak(0.43, 620, 740, 3),
    ],
    chat: sample(0.085, (t, x) => 0.074 * wave(630 * t + 95 * t * x) * (1 - x) ** 3),
    ...score(),
    engine: sample(2, (t) => {
      exhaust += 0.09 * (noise() - exhaust)
      return 0.16 * exhaust + 0.03 * wave(112 * t + 1.4 * wave(t / 2)) + 0.009 * wave(337 * t)
    }),
  }
}
