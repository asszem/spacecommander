import { cells, distance, pick, type Cell } from '../board'
import { match } from '../config'
import { canvas, at } from '../rendering/arena'
import { fresh, type Run } from '../simulation/sandbox'
import { destinationError } from '../simulation/setup'

export function setupBoard(
  current: () => Run,
  paint: () => void,
  apply: (i: number, remove: boolean, from?: number) => void,
) {
  let active = false
  let hover: Cell | undefined
  let source: Cell | undefined
  let pointer: number | undefined
  let removing = false
  function brush(p: Cell) {
    if (occupied(p) === removing) apply(p.i, removing)
  }
  function move(p?: Cell) {
    if (p === hover) return
    if (pointer !== undefined && !source && p) {
      // Fill skipped hexes even when pointer events arrive several cells apart.
      if (hover) {
        const steps = distance(hover, p)
        for (let n = 1; n < steps; n++) {
          const cell = pick(hover.x + (p.x - hover.x) * n / steps, hover.y + (p.y - hover.y) * n / steps)
          if (cell) brush(cell)
        }
      }
      brush(p)
    }
    show(p)
  }
  const center = cells[fresh().ships[0].i]
  function occupied(p: Cell) {
    return current().ships.some((s) => s.p === p) || current().rocks.includes(p.i)
  }
  function show(p?: Cell) {
    hover = p
    canvas.toggleAttribute('data-grab', !!p && occupied(p))
    canvas.toggleAttribute('data-drag', !!source)
    paint()
  }
  function cancel() {
    if (pointer !== undefined && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    pointer = undefined
    source = undefined
    show()
  }
  canvas.addEventListener('pointermove', (e) => {
    if (!active || (pointer !== undefined && e.pointerId !== pointer)) return
    move(at(e))
  })
  canvas.addEventListener('pointerleave', () => {
    if (active && pointer === undefined) show()
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (!active || ![0, 2].includes(e.button) || pointer !== undefined) return
    const p = at(e)
    if (!p) return
    pointer = e.pointerId
    removing = e.button === 2
    source = !removing && occupied(p) ? p : undefined
    if (!source) brush(p)
    canvas.setPointerCapture(pointer)
    show(p)
  })
  canvas.addEventListener('pointerup', (e) => {
    if (pointer !== e.pointerId) return
    const p = at(e)
    move(p)
    const from = source
    source = undefined
    pointer = undefined
    if (from && p && p !== from) apply(p.i, false, from.i)
    show(p)
  })
  canvas.addEventListener('lostpointercapture', (e) => {
    if (pointer === e.pointerId) cancel()
  })
  canvas.addEventListener('focus', () => {
    if (active && !hover) show(center)
  })
  canvas.addEventListener('blur', () => {
    if (active && pointer === undefined) cancel()
  })
  canvas.addEventListener('keydown', (e) => {
    if (!active || pointer !== undefined || e.altKey || e.ctrlKey || e.metaKey) return
    const p = hover ?? center
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -match.columns,
      ArrowDown: match.columns,
    }
    if (e.key in offsets) {
      const next = cells[p.i + offsets[e.key]]
      if (next && (next.r === p.r || Math.abs(offsets[e.key]) > 1)) show(next)
    } else if (e.key === 'Enter' && !e.repeat) {
      if (!source && occupied(p)) source = p
      else {
        apply(p.i, false, source?.i)
        source = undefined
      }
      show(p)
    } else if (e.key === 'Delete') {
      source = undefined
      apply(p.i, true)
      show(p)
    } else if (e.key === 'Escape' && source) {
      e.stopPropagation()
      source = undefined
      show(p)
    } else return
    e.preventDefault()
  })
  return {
    setActive(value: boolean) {
      active = value
      canvas.tabIndex = value ? 0 : -1
      if (value)
        canvas.setAttribute(
          'aria-description',
          'Arrow keys move. Enter places, picks up or drops. Delete removes.',
        )
      else {
        canvas.removeAttribute('aria-description')
        cancel()
      }
    },
    preview(owner: number | null | undefined) {
      const from = source?.i
      const ship = source && current().ships.find((s) => s.p === source)
      const player = source ? ship?.owner ?? null : owner
      return { hover, from, player, blocked: !!hover && !!destinationError(current(), hover.i, from, player) }
    },
  }
}
