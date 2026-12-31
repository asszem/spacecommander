import { view } from '../config'

let frame = 0

export function stopChatScroll() {
  cancelAnimationFrame(frame)
  frame = 0
}

export function revealMessages(chat: HTMLElement, previousCount: number) {
  stopChatScroll()
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : view.chatScrollMs
  const report = chat.querySelector('.guide:last-child, article:last-child:has(dl)')
  const bottom = chat.scrollHeight - chat.clientHeight
  const start = chat.scrollTop
  const target = report
    ? Math.min(bottom, start + report.getBoundingClientRect().top - chat.getBoundingClientRect().top)
    : bottom
  if (!duration) {
    chat.scrollTop = target
    return
  }
  if (!bottom) {
    for (const card of Array.from(chat.children).slice(previousCount)) {
      card.animate([{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration, easing: 'ease-out' })
    }
    return
  }
  const began = performance.now()
  let expected = start
  function step(now: number) {
    // Let the reader interrupt the animation by scrolling manually.
    if (chat.scrollTop !== expected) return
    const progress = Math.max(0, Math.min(1, (now - began) / duration))
    chat.scrollTop = start + (target - start) * (1 - (1 - progress) ** 3)
    expected = chat.scrollTop
    if (progress < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
