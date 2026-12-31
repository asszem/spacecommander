import { silhouettes } from '../rendering/arena'
import { shipPaths } from '../rendering/shipPaths'

export function shipTypeIcon(type?: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '-56 -56 112 112')
  svg.setAttribute('aria-hidden', 'true')
  const hull = document.createElementNS(svg.namespaceURI, 'path')
  hull.setAttribute('d', shipPaths[type ?? ''] ?? silhouettes[0])
  svg.append(hull)
  return svg
}
