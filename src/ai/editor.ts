import { directPreview } from '../commands/comm'
import { parse } from '../commands/sandbox'
import { submitAI, type Delivery } from '../commands/submission'
import type { Run } from '../simulation/sandbox'
import { completions } from '../ui/completion'
import { CommandBack } from '../ui/commandBack'

type Cycle = { start: string; values: string[]; index: number }
export type Editor = { draft: string; channel: string; cycle?: Cycle }

// One edit per simulation deadline. No key events or DOM state are involved.
export function editAI(run: Run, key: string, hooks: Delivery = {}) {
  const s = run.crew.commander
  if (run.paused || run.player.control !== 'ai' || !s) return false
  if (key === 'Tab' || key === 'Shift+Tab') {
    const direction = key === 'Tab' ? 1 : -1
    if (!s.cycle) {
      const preview = s.channel ? directPreview(run, s.channel, s.draft) : parse(run, s.draft)
      const { address, options } = completions(run, s.draft, s.channel, preview)
      if (address) {
        s.draft = address
        return true
      }
      if (!options.length) return false
      s.cycle = { start: s.draft, values: options.map((o) => o.value), index: direction === 1 ? -1 : 0 }
    }
    const cycle = s.cycle
    cycle.index = (cycle.index + direction + cycle.values.length) % cycle.values.length
    s.draft = cycle.values[cycle.index]
    if (cycle.values.length === 1) s.cycle = undefined
    return true
  }
  const cycle = s.cycle
  s.cycle = undefined
  if (key === 'Enter' || key === 'Shift+Enter') {
    if (!submitAI(run, s.draft, hooks, key === 'Shift+Enter')) return false
    s.draft = ''
  } else if (key === 'Escape') s.draft = cycle?.start ?? new CommandBack().back(s.draft, run, s.channel)
  else if (key === 'Shift+Escape') s.draft = ''
  else if (key === 'Backspace' || key === '\b') s.draft = s.draft.slice(0, -1)
  else if (key === 'Space' || key === ' ') {
    if (!cycle) s.draft += ' '
  } else if (key.length === 1) s.draft += key
  else return false
  return true
}
