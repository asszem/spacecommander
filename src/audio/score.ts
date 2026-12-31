import { Intensity } from './intensity'

// D minor. Each row is an eight-bar section, one chord per bar.
const chords = [
  [38, 53, 57, 60], [34, 50, 53, 57], [41, 48, 57, 60],
  [36, 52, 55, 62], [31, 50, 53, 58], [33, 49, 52, 55],
]
const sections = [
  [0, 0, 1, 3, 0, 2, 4, 5],
  [1, 3, 0, 0, 1, 2, 3, 5],
  [0, 4, 1, 2, 4, 0, 1, 5],
]
const riffs = [
  [0, 2, 1, 3, 2, 1, 2, 3],
  [3, 1, 2, 0, 1, 3, 2, 1],
  [0, 1, 3, 2, 0, 2, 1, 2],
]

export function score(ctx: AudioContext, destination: AudioNode, intensity: Intensity) {
  const gate = ctx.createGain()
  gate.gain.value = 0
  const duck = ctx.createGain()
  gate.connect(duck).connect(destination)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 800
  filter.connect(gate)
  const rhythm = ctx.createGain()
  const lead = ctx.createGain()
  rhythm.gain.value = lead.gain.value = 0
  rhythm.connect(gate)
  lead.connect(filter)
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.2), ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  const voices = new Set<AudioScheduledSourceNode>()
  function note(bus: AudioNode, at: number, length: number, volume: number,
                wave: OscillatorType | 'hat' | 'snare', pitch = 0, attack = 0.004) {
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + attack)
    gain.gain.setValueAtTime(volume, at + Math.max(attack, length - 0.18))
    gain.gain.linearRampToValueAtTime(0, at + length)
    gain.connect(bus)
    let source: AudioScheduledSourceNode
    if (wave === 'hat' || wave === 'snare') {
      const hiss = ctx.createBufferSource()
      hiss.buffer = noise
      const band = ctx.createBiquadFilter()
      band.type = wave === 'hat' ? 'highpass' : 'bandpass'
      band.frequency.value = wave === 'hat' ? 7000 : 1950
      hiss.connect(band).connect(gain)
      source = hiss
    } else {
      const osc = ctx.createOscillator()
      osc.type = wave
      osc.frequency.setValueAtTime(440 * 2 ** ((pitch - 69) / 12), at)
      if (bus === rhythm && wave === 'sine') osc.frequency.exponentialRampToValueAtTime(48, at + 0.065)
      osc.connect(gain)
      source = osc
    }
    voices.add(source)
    source.onended = () => voices.delete(source)
    source.start(at)
    source.stop(at + length)
  }

  let tier = 0
  function arrange(step: number, at: number, tick: number, energy: number) {
    const bar = Math.floor(step / 16)
    const section = Math.floor(bar / 8) % sections.length
    const chord = chords[sections[section][bar % 8]]
    const beat = step % 16
    const fill = bar % 4 === 3
    if (!beat) {
      tier = energy >= 0.7 ? 2 : energy >= 0.32 ? 1 : 0
      rhythm.gain.setTargetAtTime(tier ? 1 : 0, at, 0.022)
      lead.gain.setTargetAtTime(tier === 2 ? 1 : 0, at, 0.035)
      filter.frequency.setTargetAtTime(800 + energy * 4200, at, 0.12)
      for (const pitch of chord.slice(1)) {
        note(filter, at, tick * 16.4, 0.026, 'sawtooth', pitch, 0.14)
        note(filter, at, tick * 16.4, 0.018, 'triangle', pitch + 0.08, 0.14)
      }
    }
    if (beat % 2 === 0 || (fill && beat === 15)) {
      const octave = beat === 6 || beat === 14 || (section === 1 && beat === 2)
      const bass = chord[0] + (octave ? 12 : 0)
      note(filter, at, tick * 1.8, 0.095, 'triangle', bass)
      if (tier) note(rhythm, at, tick * 1.3, 0.037, 'sawtooth', bass)
    }
    if (!tier) return
    if (beat % 4 === 0 || (fill && beat === 14)) note(rhythm, at, 0.18, 0.155, 'sine', 50)
    if (beat % 8 === 4 || (fill && beat >= 14)) note(rhythm, at, 0.15, 0.14, 'snare')
    if (beat % 2 === 0 || tier === 2)
      note(rhythm, at, beat % 4 === 2 ? 0.09 : 0.037, beat % 2 ? 0.023 : 0.05, 'hat')
    const riff = riffs[section]
    if (beat % 2 || fill) {
      const tone = riff[(Math.floor(beat / 2) + (bar % 2) * 2) % 8]
      note(rhythm, at, tick * 1.45, 0.034, 'triangle', chord[tone] + (tone ? 12 : 24))
    }
    if (tier === 2 && [0, 3, 6, 10, 12].includes(beat)) {
      const degree = 1 + riff[(bar + beat) % 8] % 3
      const pitch = chord[degree] + 12 + (fill && beat === 12 ? 12 : 0)
      note(lead, at, tick * 2.85, 0.046, 'sawtooth', pitch)
      note(lead, at, tick * 2.7, 0.024, 'square', pitch + 0.09)
    }
  }

  let timer: ReturnType<typeof setInterval> | undefined
  let next = 0, step = 0, last = 0, remaining = 0
  let pending: {at: number; tier: number}[] = []
  let manual: number | undefined
  function schedule() {
    const now = ctx.currentTime
    const energy = intensity.advance(now, now - last, manual)
    last = now
    pending = pending.filter(event => event.at > now)
    const tick = 15 / intensity.bpm
    while (next < now + 0.2) {
      if (next >= now) {
        pending.push({at: next, tier})
        arrange(step, next, tick, energy)
      }
      step++
      next += tick
    }
  }
  return {
    setTarget(value: number) { manual = value },
    duck(at: number) {
      duck.gain.cancelScheduledValues(at)
      duck.gain.setTargetAtTime(0.28, at, 0.012)
      duck.gain.setTargetAtTime(1, at + 0.24, 0.19)
    },
    run(on: boolean) {
      if (on === (timer !== undefined)) return
      const now = ctx.currentTime
      gate.gain.setTargetAtTime(on ? 0.66 : 0, now, 0.009)
      if (on) {
        last = now
        next = now + Math.max(0.015, remaining)
        schedule()
        timer = setInterval(schedule, 25)
      } else {
        clearInterval(timer)
        timer = undefined
        // Resume at the first unsounded sixteenth, including its fractional delay.
        const future = pending.filter(event => event.at > now)
        step -= future.length
        tier = future[0]?.tier ?? tier
        remaining = (future[0]?.at ?? next) - now
        pending = []
        for (const voice of voices) voice.stop(now + 0.03)
        for (const param of [rhythm.gain, lead.gain, filter.frequency]) param.cancelScheduledValues(now)
      }
    },
  }
}
