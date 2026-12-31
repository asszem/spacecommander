import { view } from '../config'

export function colorFan(
  root: HTMLElement,
  title: string,
  value: () => string,
  taken: (color: string) => boolean,
  choose: (color: string) => void,
) {
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'swatch'
  const options = document.createElement('div')
  options.className = 'swatches'
  options.setAttribute('role', 'group')
  options.setAttribute('aria-label', title + ' colors')
  root.append(trigger, options)
  options.inert = true
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let motion: Animation | undefined

  function reveal(open: boolean) {
    motion?.cancel()
    options.inert = !open
    if (reducedMotion.matches) {
      options.hidden = !open
      return
    }
    options.hidden = false
    motion = options.animate([
      { opacity: 0, transform: 'translateX(-12px) scale(.85)' },
      { opacity: 1, transform: 'none' },
    ], {
      direction: open ? 'normal' : 'reverse',
      duration: open ? 180 : 130,
      easing: open ? 'ease-out' : 'ease-in',
    })
    motion.onfinish = () => { options.hidden = options.inert }
  }
  options.hidden = true

  function setOpen(open: boolean) {
    trigger.setAttribute('aria-expanded', String(open))
    trigger.setAttribute('aria-label', title + ' color ' + value())
    trigger.title = 'Choose color · ' + value()
    trigger.style.backgroundColor = value()
    if (!open) {
      if (!options.inert) reveal(false)
      return
    }
    const available = view.colors.filter((c) => c.toLowerCase() !== value().toLowerCase() && !taken(c))
    options.replaceChildren(
      ...available.map((color) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.title = color
        button.setAttribute('aria-label', color)
        button.style.backgroundColor = color
        button.onclick = () => {
          choose(color)
          trigger.focus()
          setOpen(false)
        }
        return button
      }),
    )
    reveal(true)
  }
  setOpen(false)
  trigger.onclick = () => setOpen(options.inert)
  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget as Node)) setOpen(false)
  })
  root.onkeydown = (event) => {
    if (event.key === 'Escape' && !options.inert) {
      event.stopPropagation()
      trigger.focus()
      setOpen(false)
    }
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    if (options.inert) setOpen(true)
    const buttons = [trigger, ...options.querySelectorAll('button')]
    const step = event.key === 'ArrowRight' ? 1 : -1
    buttons[
      (buttons.indexOf(document.activeElement as HTMLButtonElement) + step + buttons.length) % buttons.length
    ].focus()
  }
}
