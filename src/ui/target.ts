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
    const ship = p.u ?? p.memberPreviews?.[0].u
    if (
      !ship ||
      (!p.waypoints && !p.canTarget && !this.steps.length) ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.shiftKey ||
      e.isComposing
    )
      return
    if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return
    const d = directions.get(e.code || e.key)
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
    if (!this.steps.length) this.base = p.plot??input.value
    const back = undo || opposite[this.steps.at(-1)!] === d
    const steps = back ? this.steps.slice(0, -1) : [...this.steps, d!]
    const value = this.command(steps)
    const next = parse(run, value)
    if (!back && (!next.commit || next.invalidTarget)) return next.invalidTarget ?? next.text
    this.steps = steps
    input.value = value
    input.setSelectionRange(value.length, value.length)
    return ''
  }
}
