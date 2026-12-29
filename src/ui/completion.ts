import { replyLabel, replyTitle } from '../commands/replies'
import { headings, type Run } from '../simulation/sandbox'
import type { Preview } from '../commands/sandbox'
import { directions, parameters } from './parameters'

export type Choice = { label: string; value: string }

// Nonliteral hints start an editable parameter instead of inserting its description.
function insert(run: Run, accepted: string, label: string) {
  const base = accepted ? accepted + ' ' : ''
  if (accepted === 'XO help') return base + (label === 'XO' ? label : label.toLowerCase()) + ' '
  if (!accepted) return ['Ship', 'Group'].includes(label) ? label : label + ' '
  if (/^(Ship|S|A|H|O)$/i.test(accepted)) return label + ' '
  if (/^G\d+$/i.test(accepted) && ['Ship', 'All'].includes(label))
    return base + 'add ' + (label === 'Ship' ? 'S' : 'all ')
  if (label === 'Ship') return base + 'S'
  if (label === 'Group') return base + 'G'
  if (label === 'Group number') {
    let n = 1
    while (run.groups.has('G' + n)) n++
    return (/^(G|Group)$/i.test(accepted) ? '' : base) + 'G' + n + ' '
  }
  if (/^(G|Group)$/i.test(accepted) && /^G\d+$/.test(label)) return label + ' '
  if (/^(Next )?H (destination|waypoint)$/.test(label)) return base + 'H'
  if (label === 'Distance') return base + '1 '
  const direction = directions.indexOf(label)
  if (direction >= 0) return base + headings[direction] + ' '
  return base + (/^[SGOHA]\d+$|^XO$/.test(label) ? label : label.toLowerCase()) + ' '
}

export function choices(run: Run, input: string, preview: Preview) {
  if (preview.queueChoices && preview.u) {
    const position = preview.queueIndex === undefined ? '' : ' ' + (preview.queueIndex + 1)
    return { accepted: preview.u.id + ' queue' + position, options: preview.queueChoices }
  }
  if (preview.groupChoices) return { accepted: 'Group', options: preview.groupChoices }
  const hint = parameters(run, input, preview)
  if (hint?.options.length) {
    const urgent = input.trim().startsWith('!') ? '!' : ''
    const suffix = input.trim().endsWith('!') ? '!' : ''
    const options = hint.options.map((label) => {
      const phrase = hint.accepted === 'XO help' ? label : replyLabel(label)
      const value = phrase === label ? insert(run, hint.accepted, label) : hint.accepted + ' ' + phrase + ' '
      return {
        label: phrase === label ? label : replyTitle(label),
        value: urgent + (suffix ? value.trimEnd() + suffix + ' ' : value),
      }
    })
    return { accepted: hint.accepted, options }
  }
  return { accepted: '', options: [] }
}
