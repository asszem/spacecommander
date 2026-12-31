import { soundscape } from '../audio/soundscape'

const status = document.querySelector('output')!
const buttons = document.querySelector('section')!
try {
  const context = new AudioContext()
  const mixer = soundscape(context)
  const slider = document.querySelector('input')!
  const music = document.querySelector<HTMLButtonElement>('#music')!
  const meter = document.querySelector('#meter')!
  let playing = false
  function resume() {
    void context.resume().catch(() => { status.value = 'Check browser audio permissions.' })
  }
  function toggle(on: boolean) {
    playing = on
    if (on) resume()
    mixer.mix(on, slider.valueAsNumber)
    music.textContent = on ? 'Pause music' : 'Play music'
    status.value = ''
  }
  music.onclick = () => toggle(!playing)
  slider.oninput = () => toggle(true)
  setInterval(() => {
    const value = mixer.intensity.value
    meter.textContent = value.toFixed(2) + ' intensity · ' + Math.round(mixer.intensity.bpm) + ' BPM'
  }, 100)
  for (const preview of mixer.previews) {
    const button = document.createElement('button')
    button.textContent = preview.name
    button.onclick = () => {
      resume()
      mixer.stopEffects()
      preview.play()
      status.value = preview.name
    }
    buttons.append(button)
  }
  function stop() {
    toggle(false)
    mixer.silence()
    status.value = 'Stopped'
  }
  document.querySelector('#stop')!.addEventListener('click', stop)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
} catch {
  status.value = 'Web Audio is unavailable in this browser.'
}
