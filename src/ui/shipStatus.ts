import { tint, tintIds } from './tint'
import { playerColor } from '../rendering/arena'
import { shipDetails } from '../commands/status'
import type { Pilot } from '../simulation/sandbox'
export function showShip(bar: HTMLElement, u: Pilot | undefined, paused: boolean) {
  if (!u) {
    bar.textContent = 'No ships'
    return
  }
  const name = document.createElement('b')
  name.textContent = u.name ? u.id + " '" + u.name + "'" : 'Ship ' + u.id.slice(1)
  tint(name, playerColor)
  const items = shipDetails(u, paused)
  bar.replaceChildren(
    name,
    ...items.map((text) => {
      const span = document.createElement('span')
      span.textContent = text
      tintIds(span)
      return span
    }),
  )
}
