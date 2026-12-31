import type { Cell } from '../board'

const half = Math.sqrt(3) / 2

// Append a subpath so adjacent cells can share one fill or stroke.
export function hexOutline(c: CanvasRenderingContext2D, { x, y }: Cell) {
  c.moveTo(x, y - 1)
  c.lineTo(x + half, y - .5)
  c.lineTo(x + half, y + .5)
  c.lineTo(x, y + 1)
  c.lineTo(x - half, y + .5)
  c.lineTo(x - half, y - .5)
  c.closePath()
}
