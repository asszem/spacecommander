import { el } from './input'
export const field = (id: string) => el(id) as HTMLInputElement
export function html(id: string, value: string) {
  const e = el(id)
  if (e.dataset.content === value) return
  const active = document.activeElement as HTMLElement
  const focus = e.contains(active) ? active.dataset.cmd : undefined
  e.innerHTML = value
  e.dataset.content = value
  if (focus)
    Array.from(e.querySelectorAll('button'))
      .find((b) => b.dataset.cmd === focus)
      ?.focus({ preventScroll: true })
}
