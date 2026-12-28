import { view } from '../config'
import type { Event } from '../combat/resolve'
let audio: AudioContext | undefined
let enabled = true,
  volume = view.volume
const voices = new Set<OscillatorNode>()
export function unlock() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => {})
  } catch {
    enabled = false
  }
}
export function silence() {
  for (const o of voices) o.stop()
  voices.clear()
}
export function sound(on: boolean, gain: number) {
  enabled = on
  volume = gain
  silence()
}
export function play(e: Event) {
  if (!audio || audio.state !== 'running' || !enabled || voices.size >= 10) return
  const boom = e.delta < 0 && !e.after,
    heal = e.shot?.heal || e.kind === 'refund'
  if (!boom && !e.shot && !heal) return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    now = audio.currentTime,
    end = now + (boom ? 0.31 : heal ? 0.18 : 0.13)
  o.type = boom ? 'sawtooth' : heal ? 'sine' : 'triangle'
  o.frequency.setValueAtTime(boom ? 155 : heal ? 390 : 980, now)
  o.frequency.exponentialRampToValueAtTime(boom ? 26 : heal ? 780 : 115, end)
  g.gain.setValueAtTime(0.0001, now)
  g.gain.linearRampToValueAtTime(volume * 0.075, now + 0.009)
  g.gain.exponentialRampToValueAtTime(0.0001, end)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(end)
  voices.add(o)
  o.onended = () => voices.delete(o)
}
