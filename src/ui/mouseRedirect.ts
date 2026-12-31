import { view } from '../config'
import './mouseRedirect.css'

export function mouseRedirect(canvas: HTMLCanvasElement, input: HTMLInputElement, menu: HTMLElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const pointer = document.createElement('div')
  const notice = document.createElement('div')
  pointer.className = 'runaway-pointer'
  notice.className = 'mouse-notice'
  for (const element of [pointer, notice]) element.setAttribute('aria-hidden', 'true')

  let next = 0
  let flight: Animation | undefined
  function restore() {
    flight?.cancel()
    flight = undefined
    pointer.remove()
  }

  canvas.addEventListener('pointerenter', (event) => {
    if (
      event.pointerType !== 'mouse' ||
      document.body.classList.contains('allow-mouse') ||
      document.body.classList.contains('paused') ||
      document.body.classList.contains('editing-map') ||
      event.buttons ||
      reduced.matches ||
      performance.now() < next ||
      !menu.hidden ||
      document.querySelector('dialog[open]') ||
      (document.activeElement !== document.body && document.activeElement !== input)
    )
      return

    const field = input.getBoundingClientRect()
    const y = field.top + field.height / 2
    if (!field.width || y < 0 || y > innerHeight) return
    next = performance.now() + view.mouseCooldownMs

    const style = getComputedStyle(input)
    const pen = document.createElement('canvas').getContext('2d')!
    pen.font = style.font
    const width = pen.measureText(input.value.slice(0, input.selectionStart ?? 0)).width
    const x =
      field.left +
      parseFloat(style.paddingLeft) +
      Math.max(
        0,
        Math.min(
          width - input.scrollLeft,
          input.clientWidth - parseFloat(style.paddingRight) - parseFloat(style.paddingLeft),
        ),
      )

    const board = canvas.getBoundingClientRect()
    notice.style.left = board.left + board.width / 2 + 'px'
    notice.style.top = board.top + 16 + 'px'
    for (const animation of notice.getAnimations()) animation.cancel()
    notice.textContent = view.mouseMessages[Math.floor(Math.random() * view.mouseMessages.length)]
    document.body.append(pointer, notice)
    notice.animate([{ opacity: 1, offset: 0.8 }, { opacity: 0 }], view.mouseFlightMs + 400).onfinish = () => notice.remove()

    flight = pointer.animate(
      [
        { transform: `translate(${event.clientX}px, ${event.clientY}px)` },
        { transform: `translate(${x}px, ${y}px) scale(0.85)`, offset: 0.84 },
        { transform: `translate(${x}px, ${y}px) scale(0)` },
      ],
      { duration: view.mouseFlightMs, easing: 'ease-in-out' },
    )
    flight.onfinish = () => {
      restore()
      if (document.activeElement === document.body && document.hasFocus())
        input.focus({ preventScroll: true })
    }
  })
  function dismiss() {
    restore()
    notice.remove()
  }
  canvas.addEventListener('pointerleave', dismiss)
  canvas.addEventListener('pointerdown', dismiss)
  window.addEventListener('blur', dismiss)
  document.addEventListener('keydown', dismiss)
}
