import { view } from '../config'
import { classes, sampleRate, samples } from './samples'

export function soundscape(context: AudioContext) {
  const master = context.createGain()
  master.gain.value = view.volume
  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -16
  compressor.knee.value = 8
  compressor.ratio.value = 12
  compressor.attack.value = 0.002
  compressor.release.value = 0.22
  compressor.connect(master)
  master.connect(context.destination)

  const pcm = samples()
  function buffer(data: Float32Array) {
    const clip = context.createBuffer(1, data.length, sampleRate)
    clip.getChannelData(0).set(data)
    return clip
  }
  function variants(clips: AudioBuffer[]) {
    let last = -1
    return () => {
      // Draw from every slot except the last one played.
      const pick = Math.floor(Math.random() * (clips.length - 1))
      last = last < 0 || pick < last ? pick : pick + 1
      return clips[last]
    }
  }
  const lasers = pcm.lasers.map(buffer)
  const explosions = pcm.explosions.map(buffer)
  const index = (type?: string) => Math.max(0, classes.indexOf(type ?? ''))
  const squeaks = pcm.squeaks.map(buffer)
  const squeak = variants(squeaks)
  const chat = buffer(pcm.chat)
  const voices = new Set<AudioBufferSourceNode>()
  let nextChat = 0

  function play(clip: AudioBuffer, delay = 0, rate = 1, limit = 6) {
    if (voices.size >= limit) return
    const source = context.createBufferSource()
    source.playbackRate.value = rate
    source.buffer = clip
    source.connect(compressor)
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
    source.connect(gain).connect(compressor)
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
  function fire(type?: string, pigs = false, delay = 0) {
    play(pigs ? squeak() : lasers[index(type)], delay, pigs ? 1 : 0.96 + Math.random() * 0.08)
  }
  function explode(type?: string, delay = 0) {
    // Reserve two extra voices for losses during sustained fire.
    play(explosions[index(type)], delay, 1, 8)
  }
  function silence() {
    for (const voice of voices) voice.stop()
    voices.clear()
    nextChat = 0
    pads(false)
    bells(false)
  }
  return {
    silence,
    previews: [
      ...classes.flatMap(name => [
        { name: name + ' laser', play: () => fire(name) },
        { name: name + ' explosion', play: () => explode(name) },
      ]),
      ...squeaks.map((clip, i) => ({ name: 'Kavics squeak ' + (i + 1), play: () => play(clip) })),
      { name: 'Chat', play: () => play(chat) },
      { name: 'Ambient pads', play: () => pads(true) },
      { name: 'Ambient bells', play: () => bells(true) },
    ],
    mix(running: boolean) {
      pads(true)
      bells(running)
    },
    volley(types: (string | undefined)[], pigs: boolean) {
      types.slice(0, 4).forEach((type, i) => fire(type, pigs, i * 0.018))
    },
    explode,
    message() {
      if (context.currentTime < nextChat || voices.size >= 6) return
      nextChat = context.currentTime + 0.12
      play(chat)
    },
  }
}
