import { soundscape } from '../audio/soundscape'

const status = document.querySelector('output')!
const buttons = document.querySelector('section')!
try {
  const context = new AudioContext()
  const mixer = soundscape(context)
  for (const preview of mixer.previews) {
    const button = document.createElement('button')
    button.textContent = preview.name
    button.onclick = () => {
      void context.resume().catch(() => { status.value = 'Check browser audio permissions.' })
      mixer.silence()
      preview.play()
      status.value = preview.name
    }
    buttons.append(button)
  }
  function stop() {
    mixer.silence()
    status.value = 'Stopped'
  }
  document.querySelector('#stop')!.addEventListener('click', stop)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
} catch {
  status.value = 'Web Audio is unavailable in this browser.'
}
