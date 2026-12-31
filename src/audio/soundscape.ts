import { view } from '../config'
import { sampleRate, samples } from './samples'

export function soundscape(context: AudioContext) {
  const master = context.createGain()
  master.gain.value = view.volume
  master.connect(context.destination)

  const pcm = samples()
  function buffer(data: Float32Array) {
    const clip = context.createBuffer(1, data.length, sampleRate)
    clip.getChannelData(0).set(data)
    return clip
  }
  function variants(data: Float32Array[]) {
    const clips = data.map(buffer)
    let last = -1
    return () => {
      // Draw from every slot except the last one played.
      const pick = Math.floor(Math.random() * (clips.length - 1))
      last = last < 0 || pick < last ? pick : pick + 1
      return clips[last]
    }
  }
  const laser = variants(pcm.lasers)
  const squeak = variants(pcm.squeaks)
  const chat = buffer(pcm.chat)
  const voices = new Set<AudioBufferSourceNode>()
  let nextChat = 0

  function play(clip: AudioBuffer, delay = 0) {
    const source = context.createBufferSource()
    source.buffer = clip
    source.connect(master)
    source.onended = () => voices.delete(source)
    voices.add(source)
    source.start(context.currentTime + delay)
  }

  function layer(data: Float32Array) {
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = 0
    source.buffer = buffer(data)
    source.loop = true
    source.connect(gain).connect(master)
    source.start()
    let active = false
    return (enabled: boolean) => {
      if (enabled === active) return
      active = enabled
      gain.gain.setTargetAtTime(enabled ? 1 : 0, context.currentTime, 0.075)
    }
  }
  const pads = layer(pcm.pads)
  const bells = layer(pcm.bells)
  const engine = layer(pcm.engine)
  return {
    mix(running: boolean, moving: boolean) {
      pads(true)
      bells(running)
      engine(running && moving)
    },
    fire(count: number, pigs: boolean) {
      // Stagger a volley slightly without queuing a backlog during fast playback.
      for (let i = 0; i < Math.min(count, 4) && voices.size < 6; i++)
        play(pigs ? squeak() : laser(), i * 0.018)
    },
    message() {
      if (context.currentTime < nextChat || voices.size >= 6) return
      nextChat = context.currentTime + 0.12
      play(chat)
    },
    silence() {
      for (const voice of voices) voice.stop()
      voices.clear()
      nextChat = 0
      pads(false)
      bells(false)
      engine(false)
    },
  }
}
