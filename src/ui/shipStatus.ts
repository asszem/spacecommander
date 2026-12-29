import { shipDetails } from '../commands/status'
import type { Pilot } from '../simulation/sandbox'
export function showShip(bar: HTMLElement, u: Pilot | undefined, paused: boolean) {
  if (!u) {
    bar.textContent = 'No ships'
    return
  }
  const name = document.createElement('b')
  name.textContent = u.name ? u.id + " '" + u.name + "'" : 'Ship ' + u.id.slice(1)
  const items = shipDetails(u, paused)
  bar.replaceChildren(
    name,
    ...items.map((text) => {
      const span = document.createElement('span')
      span.textContent = text
      return span
    }),
  )
}
