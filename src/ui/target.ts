import { replyLabel } from '../commands/replies'
import { parse, short, type Preview } from '../commands/sandbox'
import { cells } from '../board'
import { projected } from '../commands/location'
import { hex, trace } from '../simulation/sandbox'
import type { Run } from '../simulation/sandbox'

// Physical keypad codes keep diagonal controls available with Num Lock off.
const directions = new Map(
  Object.entries({
    ArrowRight: 0,
    ArrowUp: 6,
    ArrowLeft: 3,
    ArrowDown: 7,
    Numpad6: 0,
    Numpad9: 1,
    Numpad7: 2,
    Numpad4: 3,
    Numpad1: 4,
    Numpad3: 5,
    Numpad8: 6,
    Numpad2: 7,
  }),
)
const opposite = [3, 4, 5, 0, 1, 2, 7, 6]
// Only extend a resolved heading while the draft is still at the Direction level.
export function directionPlot(p: Preview) {
  if (!p.plot?.endsWith(' Travel Direction') || p.policy) return
  const draft = p.memberPreviews?.[0] ?? p
  if (p.canTarget) return []
  if ((p.commit || p.needsTravelPolicy) && !draft.invalidTarget && draft.route &&
      draft.issuedOrders?.every(order => order.d < 8 && order.left <= draft.route!.length))
    return draft.issuedOrders
}

// Replace only the hex argument, preserving a batch prefix and any power setting.
export function setFireHex(input: HTMLInputElement, index: number) {
  input.value = input.value.replace(/(h(?:ex?)?)(?:[ -]*h?\d+)?((?:[ -]*p[^,]*)?\s*!?\s*)$/i,
    (_, mode, power) => mode + (mode.length === 1 ? '' : ' ') + (index + 1) + power)
  input.setSelectionRange(input.value.length, input.value.length)
}

function nextFireHex(p: Preview, d: number) {
  const origin = p.aim ? cells[Number(p.aim.target.slice(1)) - 1] : p.u?.p
  if (!origin || !p.fireHexes) return
  const angle = d < 6 ? -d * Math.PI / 3 : d === 6 ? -Math.PI / 2 : Math.PI / 2
  let best = Infinity
  let selected: number | undefined
  for (const index of p.fireHexes) {
    const dx = cells[index].x - origin.x, dy = cells[index].y - origin.y
    const forward = dx * Math.cos(angle) + dy * Math.sin(angle)
    const sideways = Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle))
    if (forward <= 0 || sideways > forward + 1e-6) continue
    const score = forward + 2 * sideways
    if (score < best) {
      best = score
      selected = index
    }
  }
  return selected
}

export class Target {
  private plotting = false
  private base = ''
  private steps: number[] = []
  clear() {
    this.plotting = false
    this.steps = []
    this.base = ''
  }
  private command(steps: number[]) {
    if (!steps.length) return this.base
    const legs: string[] = []
    for (let i = 0; i < steps.length;) {
      const d = steps[i],
        start = i++
      while (steps[i] === d) i++
      legs.push(short[d].toUpperCase() + ' ' + (i - start))
    }
    const prefix = this.base.trim().replace(/!$/, '').trimEnd()
    return prefix + ' ' + legs.join(', ') + (this.base.trim().endsWith('!') ? '!' : '')
  }
  decorate(p: Preview, value: string, run: Run) {
    if (p.memberPreviews && /\b(p|patrol)\b/i.test(value)) {
      for (const member of p.memberPreviews) this.decorate(member, value, run)
      const first = p.memberPreviews[0]
      p.cursor = first.cursor
      p.waypoints = first.waypoints
      p.note = first.note
      return
    }
    if (!p.u && p.memberPreviews?.length && directionPlot(p)) {
      const first = p.memberPreviews[0]
      p.cursor = first.route?.at(-1) ?? first.u?.p
      return
    }
    if (!p.u || p.aim || p.follow && !p.route) return
    if (/\b(p|patrol)\b/i.test(value)) {
      const points = Array.from(value.matchAll(/\bh(\d+)\b/gi), (m) => cells[+m[1] - 1]).filter(Boolean)
      p.waypoints = points
      // Keep completed legs visible while the next waypoint is incomplete or unreachable.
      if (!p.route?.length || (points.length && p.route.at(-1) !== points.at(-1))) {
        const route = trace(p.u, projected(run, p.u, value.includes('!'))).route
        p.patrolStart = route.length
        for (const [i, point] of points.entries()) {
          const leg = run.search(p.u, route.at(-1) ?? p.u.p, point)
          if (!leg) break
          route.push(...leg)
          if (i === 0 && points.length > 1) p.approach = route.length
        }
        p.route = route
      }
      p.cursor = points.at(-1) ?? p.route.at(-1) ?? p.u.p
      p.note = [p.note, 'Space pins · Enter submits'].filter(Boolean).join(' · ')
      return
    }
    if (p.canTarget) {
      p.cursor = p.route?.at(-1) ?? p.u.p
      p.note = p.u.report
        ? p.u.report.choices.map(replyLabel).join(' / ')
        : p.u.held
          ? 'Resume'
          : p.route
            ? 'From queue end · ! to replace'
            : ''
    } else if (this.steps.length && p.route) {
      if (p.invalidTarget) {
        p.commit = undefined
        p.note = p.invalidTarget + ' · Backspace to retrace'
        return
      }
      const cell = p.route.at(-1)!
      p.cursor = cell
      p.note = hex(cell) + ' · Enter to queue' + (p.note ? ' · ' + p.note : '')
      p.completion = undefined
    }
  }
  move(e: KeyboardEvent, input: HTMLInputElement, p: Preview, run: Run) {
    const ship = p.u ?? p.memberPreviews?.[0]?.u
    const d = directions.get(e.code || e.key)
    if (p.fireHexes && d !== undefined && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.shiftKey && !e.isComposing && input.selectionStart === input.value.length) {
      e.preventDefault()
      const index = nextFireHex(p, d)
      if (index !== undefined) setFireHex(input, index)
      return ''
    }
    const heading = directionPlot(p)
    if (
      !ship ||
      (!p.waypoints && !p.canTarget && !this.steps.length && !heading) ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.shiftKey ||
      e.isComposing
    )
      return
    if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return
    if (p.waypoints && p.cursor) {
      if (e.key === ' ') {
        this.plotting = false
        return
      }
      if (d === undefined) return
      e.preventDefault()
      if (!this.plotting) this.base = input.value
      const next = trace({ ...ship, p: p.cursor, vertical: undefined }, [{ d, left: 1 }]).route[0]
      if (!next) return 'Board edge'
      const prefix = this.base.trimEnd().replace(/!$/, '').trimEnd()
      input.value = prefix + ' ' + hex(next) + (this.base.trimEnd().endsWith('!') ? '!' : '')
      this.plotting = true
      return ''
    }
    const undo = e.key === 'Backspace' && this.steps.length
    if (d === undefined && !undo) return
    e.preventDefault()
    if (!this.steps.length) {
      this.base = p.plot ?? input.value
      // A typed or Tab-selected leg should behave like the same arrow sequence.
      if (heading) this.steps = heading.flatMap(order => Array<number>(order.left).fill(order.d))
    }
    const back = undo || opposite[this.steps.at(-1)!] === d
    const steps = back ? this.steps.slice(0, -1) : [...this.steps, d!]
    const value = this.command(steps)
    const next = parse(run, value)
    const blocked = next.invalidTarget ?? next.memberPreviews?.find(member => member.invalidTarget)?.invalidTarget
    if (!back && ((!next.commit && !next.needsTravelPolicy) || blocked)) return blocked ?? next.text
    this.steps = steps
    input.value = value
    input.setSelectionRange(value.length, value.length)
    return ''
  }
}
