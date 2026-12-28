import { groups, rays, width, height, type Unit, type Cell } from '../board'
import { ids, view } from '../config'
import type { Frame } from '../simulation/tick'
import type { Event } from '../combat/resolve'
import { ctx, line, color, dot, pixels, canvas } from './arena'
const dirs = ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast']
export const palette = ['#62ecff', '#ffcd60', '#ff865e', '#62ffae', '#cc97ff']
export function actions(frame: Frame | undefined, id: string) {
  const out: { kind: number; label: string; end?: Cell; origin?: Cell }[] = []
  if (!frame) return out
  const origin = frame.decisions.find((u) => u.id === id)?.p
  for (const e of frame.events) {
    const b = e.shot
    if (b && b.source !== id && b.pay[id])
      out.push({ kind: 4, label: '⇢ Supply ' + b.pay[id] + ' → ' + b.source, end: b.origin })
    if (e.id !== id) continue
    if (b)
      out.push({
        kind: b.heal ? 3 : 2,
        label: (b.heal ? '+ Heal ' : '➤ Fire ') + b.power + ' ' + dirs[b.d] + ' → ' + (b.first ?? 'miss'),
        end: frame.decisions.find((u) => u.id === b.first)?.p ?? b.path.at(-1),
        origin: b.origin,
      })
    if (e.kind === 'move' && origin)
      out.push({
        kind: 0,
        origin,
        end: e.p,
        label:
          '➜ Move ' +
          dirs[rays[origin.i].findIndex((r) => r[0]?.i === e.p.i)] +
          ' (' +
          e.p.q +
          ',' +
          e.p.r +
          ') −1',
      })
    if (e.kind === 'idle')
      out.push({
        kind: 1,
        label:
          (frame.events.some((x) => x.id === id && x.kind === 'reject') ? 'Blocked · ' : '') + '◉ Recharge',
      })
  }
  return out
}
export function activity(events: Event[], tick: number) {
  return events.flatMap((e) => {
    const src = e.source
    let msg = ''
    if (e.kind === 'destroy' && e.note?.startsWith('Interrupted'))
      msg = e.id + ' destroyed before launch · ' + e.amount + ' stored lost'
    if (e.kind === 'launch') msg = e.id + ' discharged ' + e.amount + ' ' + dirs[e.shot!.d]
    if (e.kind === 'ready' && e.note?.startsWith('Charged'))
      msg = e.id + ' charged to ' + e.charge + ' · ' + e.after + ' energy remains'
    if (e.kind === 'reject' || e.kind === 'hold') msg = e.id + ' ' + e.note
    if (e.kind === 'damage')
      msg =
        src +
        ' hit ' +
        e.id +
        ' for ' +
        e.amount +
        (src?.[0] === e.id[0] ? ' collateral' : ' damage') +
        (e.after ? ' · ' + e.after + ' energy left' : ' · destroyed')
    if (e.kind === 'heal') msg = src + ' transferred ' + e.amount + ' energy to ' + e.id
    if (e.kind === 'refund') msg = e.id + ' recovered ' + e.amount + ' energy'
    if (e.kind === 'lost') msg = e.id + ' lost ' + e.amount + ' unused power'
    if (e.kind === 'spend' || e.kind === 'release')
      msg =
        e.id +
        (src === e.id
          ? ' released ' + e.amount + ' stored power'
          : src
            ? ' contributed ' + e.amount + ' to ' + src
            : ' spent 1 moving') +
        (!e.after ? ' · sacrifice' : '')
    if (e.kind === 'rest') msg = e.id + ' recharged +1 to ' + e.after
    return msg
      ? [
          'Execution Phase T' +
            tick +
            ' @' +
            e.at +
            ' · ' +
            msg.replace(
              /\b[A-F]\d+\b/g,
              (id) =>
                '<button data-cmd="select ' + id + '" style="color:' + color(id) + '">' + id + '</button>',
            ),
        ]
      : []
  })
}
type Point = { x: number; y: number }
export const overlay = {
  dir: -1,
  bearing: -1,
  hover: '',
  preview: [] as string[],
  path: [] as Point[],
  box: false,
  poses: [] as Unit[],
}
export function hit(p: Point) {
  return overlay.poses.find((u) => Math.hypot(u.p.x - p.x, u.p.y - p.y) < 0.79)?.id
}
export function annotate(units: Unit[], selected: string[], frame?: Frame) {
  overlay.poses = units
  const { hover, path, preview } = overlay
  ctx.save()
  for (const u of units) {
    const p = u.p
    if (hover === u.id || preview.includes(u.id)) {
      dot(p.x, p.y, 0.85, '#ffffff33')
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 0.07
      ctx.stroke()
    }
    if (!selected.includes(u.id) && hover !== u.id) continue
    if (selected.includes(u.id) && 'charge' in u && u.charge) {
      ctx.save()
      ctx.setLineDash([0.14, 0.18])
      for (const path of rays[p.i]) if (path.length) line(p, path.at(-1)!, '#ffb468a0', 0.04)
      ctx.restore()
    }
    const neighbor = rays[p.i][overlay.dir >= 0 ? overlay.dir : overlay.bearing]?.[0]
    if (neighbor) {
      dot(neighbor.x, neighbor.y, 0.75, '#68fff34d')
      line(p, neighbor, '#77ffeb', 0.08)
    }
    for (const a of actions(frame, u.id)) {
      const c = palette[a.kind],
        b = a.end,
        start = a.origin ?? p
      if (!b) {
        dot(p.x, p.y, 0.76, c + '22')
        ctx.strokeStyle = c
        ctx.lineWidth = 0.08
        ctx.stroke()
        continue
      }
      line(start, b, c, hover === u.id ? 0.115 : 0.065)
      const angle = Math.atan2(b.y - start.y, b.x - start.x)
      for (const d of [-0.5, 0.5])
        line(b, { ...b, x: b.x - 0.36 * Math.cos(angle + d), y: b.y - 0.36 * Math.sin(angle + d) }, c, 0.08)
      dot(b.x, b.y, 0.09, c)
    }
  }
  const scale = pixels(),
    top = (height - canvas.clientHeight / scale) / 2
  const used: Point[] = []
  for (const f of ids) {
    const g = groups(units.filter((u) => u.id[0] === f)).sort((a, b) => b.length - a.length)[0]
    if (!g) continue
    const anchor = g.reduce((a, b) => (a.p.y < b.p.y ? a : b)).p
    const r = 30 / scale
    let x = anchor.x,
      y = anchor.y
    search: for (const dy of [-1.4, 1.4, -2, 2, 0, -3, 3])
      for (const dx of [0, 2, -2, 4, -4, 6, -6]) {
        x = Math.max(r, Math.min(width - r, anchor.x + dx))
        y = Math.max(top + 0.45, Math.min(height - top - 0.45, anchor.y + dy))
        if (
          !units.some((u) => Math.abs(u.p.x - x) < r + 0.55 && Math.abs(u.p.y - y) < 1.02) &&
          !used.some((a) => Math.abs(a.x - x) < 2 * r && Math.abs(a.y - y) < 0.85)
        )
          break search
      }
    used.push({ x, y })
    line(anchor, { ...anchor, x, y }, color(f) + '99', 0.03)
    ctx.font = 'bold ' + Math.min(0.52, 12 / scale) + 'px system-ui'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#061121'
    ctx.fillRect(x - r, y - 0.34, 2 * r, 0.68)
    ctx.fillStyle = color(f)
    ctx.fillText(f + ' · ' + view.names[ids.indexOf(f)], x, y + 0.16)
  }
  if (path.length) {
    ctx.strokeStyle = '#67e4ff'
    ctx.lineWidth = 0.07
    ctx.beginPath()
    const a = path[0],
      b = path.at(-1)!
    if (overlay.box) {
      ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y)
      ctx.fillStyle = '#67e4ff22'
      ctx.fill()
    } else for (const p of path) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  ctx.restore()
}
