import { selection } from './selection'
import { groups } from '../board'
import { canvas, world } from '../rendering/arena'
import { overlay as o, hit } from '../rendering/actions'
import { select, type Context } from '../commands/registry'
export function gestures(
  c: Context,
  enabled: () => boolean,
  refresh: () => void,
  toggle: (id: string, shift: boolean) => void,
) {
  let start: PointerEvent | undefined
  const touched = new Set<string>()
  function clear() {
    start = undefined
    o.path = []
    o.preview = []
    touched.clear()
    refresh()
  }
  canvas.oncontextmenu = (e) => {
    if (enabled()) e.preventDefault()
  }
  canvas.onpointerdown = (e) => {
    if (!enabled() || ![0, 2].includes(e.button)) return
    start = e
    canvas.setPointerCapture(e.pointerId)
    o.box = !e.button
    o.path = [world(e)]
  }
  canvas.onpointermove = (e) => {
    const b = world(e)
    o.hover = hit(b) ?? ''
    if (start) {
      const a = o.path.at(-1)!,
        first = o.path[0],
        x = b.x - a.x,
        y = b.y - a.y
      if (o.box) touched.clear()
      for (const u of o.poses) {
        const p = u.p,
          k = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)))
        if (
          o.box
            ? (p.x - first.x) * (p.x - b.x) <= 0 && (p.y - first.y) * (p.y - b.y) <= 0
            : Math.hypot(p.x - a.x - k * x, p.y - a.y - k * y) < 0.79
        )
          touched.add(u.id)
      }
      o.path.push(b)
      const live = [...touched].filter((id) => c.ships.some((u) => u.id === id))
      const f = [c.owner, c.fleet, live[0]?.[0]].find((f) => live.some((id) => id[0] === f))
      o.preview = live.filter((id) => id[0] === f)
      if (live.length > o.preview.length) c.p.notice = 'Only fleet ' + f + ' eligible'
    }
    refresh()
  }
  canvas.onpointerup = (e) => {
    if (!start) return
    const id = hit(world(e))
    if (
      o.path.every((a) => Math.hypot(a.x - o.path[0].x, a.y - o.path[0].y) < 0.18) &&
      Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 5
    ) {
      if (!id && !e.button && !e.shiftKey) select(c, '')
      else if (id && !e.button && !e.shiftKey && !(c.kind === 'formation' && c.selected.includes(id))) {
        const g = groups(c.ships).find((g) => g.some((u) => u.id === id))
        if (g)
          select(
            c,
            id[0],
            g.map((u) => u.id),
            true,
          )
      } else if (id && (!e.button || (e.shiftKey && selection(c).includes(id)))) toggle(id, e.shiftKey)
    } else {
      canvas.onpointermove?.(e)
      const f = o.preview[0]?.[0]
      if (f) select(c, f, [...new Set([...(e.shiftKey && f === c.fleet ? selection(c) : []), ...o.preview])])
    }
    clear()
  }
  canvas.onlostpointercapture = () => {
    if (start) clear()
  }
  canvas.onpointercancel = clear
  canvas.onpointerleave = () => {
    o.hover = ''
    refresh()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (start && e.key === 'Escape') {
        e.stopImmediatePropagation()
        clear()
      }
    },
    true,
  )
  for (const type of ['mouseover', 'focusin', 'mouseout', 'focusout'])
    document.addEventListener(type, (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-ship]')?.dataset.ship
      if (id) {
        o.hover = type.endsWith('out') ? '' : id
        refresh()
      }
    })
}
