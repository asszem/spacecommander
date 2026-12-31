import { soundscape } from '../audio/soundscape'
import type { Run } from '../simulation/sandbox'

export function soundControl(button: HTMLButtonElement, warn: (message: string) => void) {
  const key = 'space-commander.sound.v1'
  let enabled = false
  let context: AudioContext | undefined
  let mixer: ReturnType<typeof soundscape> | undefined
  try {
    enabled = localStorage.getItem(key) === 'on'
  } catch {
    warn('Sound preferences are only available on this page.')
  }
  function show() {
    button.setAttribute('aria-checked', String(enabled))
    button.title = enabled ? 'Turn sound off' : 'Turn sound on'
  }
  function unavailable() {
    enabled = false
    show()
    warn('Sound could not start. Check browser audio permissions and try again.')
  }
  function activate() {
    if (!enabled || document.hidden) return
    try {
      context ??= new AudioContext()
      void context.resume().catch(unavailable)
      mixer ??= soundscape(context)
    } catch {
      unavailable()
    }
  }
  function stop() {
    mixer?.silence()
    void context?.suspend().catch(() => {})
  }
  show()
  button.onclick = () => {
    enabled = !enabled
    show()
    if (enabled) activate()
    else stop()
    try {
      localStorage.setItem(key, enabled ? 'on' : 'off')
    } catch {
      warn('Sound preferences are only available on this page.')
    }
  }
  // A remembered preference still needs a browser user gesture after reload.
  window.addEventListener('pointerdown', activate, { once: true, capture: true })
  window.addEventListener('keydown', activate, { once: true, capture: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    else if (context) activate()
  })

  function active() {
    return enabled && !document.hidden && context?.state === 'running' ? mixer : undefined
  }
  return {
    update(run: Run, dialog: boolean) {
      const running = !run.paused && !dialog
      active()?.mix(running)
    },
    volley(types: NonNullable<Run['emissions']>, pigs: boolean) {
      active()?.volley(types, pigs)
    },
    explode(type?: string) {
      active()?.explode(type, 0.045)
    },
    message() {
      active()?.message()
    },
  }
}
