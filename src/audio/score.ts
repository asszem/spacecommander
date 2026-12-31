export const sampleRate = 16000

// Both stems share a clock so resuming can bring the bells back mid-phrase.
export function score() {
  const pads = new Float32Array(32 * sampleRate)
  const bells = new Float32Array(pads.length)
  // Reuse a sine table to keep first activation inexpensive.
  const sine = Float32Array.from({ length: 16384 }, (_, i) => Math.sin(2 * Math.PI * i / 16384))
  function note(track: Float32Array, start: number, midi: number, level: number) {
    const bell = track === bells
    const length = (bell ? 6 : 12) * sampleRate
    const step = sine.length * 440 * 2 ** ((midi - 69) / 12) / sampleRate
    const offset = Math.round(start * sampleRate)
    for (let i = 0; i < length; i++) {
      const t = i / length
      const phase = i * step
      const decay = (1 - t) * (1 - t)
      const envelope = bell ? Math.min(1, t * 70) * decay * decay : sine[(8192 * t) | 0] ** 2
      const tone = sine[phase & 16383] + 0.32 * sine[(phase * (bell ? 2.003 : 1.004)) & 16383]
      track[(offset + i) % track.length] += level * envelope * tone
    }
  }
  const chords = [[38, 45, 53, 64], [34, 41, 57, 60], [41, 48, 55, 57], [36, 43, 52, 62]]
  chords.forEach((chord, bar) => {
    chord.forEach((pitch, voice) => note(pads, bar * 8 + voice * 0.28, pitch, 0.024))
  })
  for (const [time, pitch] of [[1, 69], [4, 76], [6.5, 72], [10, 65], [12, 69], [17, 67], [19, 72],
    [20.5, 81], [23, 76], [26, 74], [29, 67]]) {
    note(bells, time, pitch, 0.059)
    note(bells, time + 0.75, pitch, 0.017)
  }
  return { pads, bells }
}
