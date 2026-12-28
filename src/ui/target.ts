import { parse, short, type Preview } from '../commands/sandbox'
import { hex } from '../simulation/sandbox'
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
  private base = ''
  private steps: number[] = []
  clear() {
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
  decorate(p: Preview) {
    if (!p.u) return
    if (p.canTarget) {
      p.cursor = p.route?.at(-1) ?? p.u.p
      const hint = p.u.report
        ? p.u.report.choices.join(' / ')
        : p.u.held
          ? 'Resume'
          : p.route
            ? 'From queue end · ! to replace'
            : ''
      p.note = [hint, 'Arrows or keypad 7 9 1 3 to plot'].filter(Boolean).join(' · ')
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
    if (
      !p.u ||
      (!p.canTarget && !this.steps.length) ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.shiftKey ||
      e.isComposing
    )
      return
    if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return
    const d = directions.get(e.code || e.key)
    const undo = e.key === 'Backspace' && this.steps.length
    if (d === undefined && !undo) return
    e.preventDefault()
    if (!this.steps.length) this.base = input.value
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
