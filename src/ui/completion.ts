import { addressed, withoutAddress } from '../commands/comm'
import { splitOrders } from '../commands/sandbox'
import { hexPrefix } from '../commands/spacing'
import { unusedGroup } from '../commands/membership'
import { expandCommand, actionOrder } from '../commands/spacing'
import { replyLabel, replyTitle } from '../commands/replies'
import { headings, type Run } from '../simulation/sandbox'
import type { Preview } from '../commands/sandbox'
import { directions, parameters } from './parameters'

export const aliasLabel = 'Command Aliases'

export type Choice = {
  contactName?: boolean
  color?: string
  label: string
  value: string
  topic?: boolean
  reply?: boolean
}

// Nonliteral hints start an editable parameter instead of inserting its description.
function insert(run: Run, accepted: string, label: string) {
  const base = accepted ? accepted + ' ' : ''
  if (/^G\d+ add$/i.test(accepted) && /^A\d+$/.test(label)) return accepted.split(' ')[0] + ' ' + label + ' '
  if (accepted === 'XO help') return base + label + ' '
  if (!accepted && label === 'Alert') return 'A'
  if (!accepted) return ['Ship', 'Group'].includes(label) ? label : label + ' '
  if (/^(Ship|S|A|H|O)$/i.test(accepted)) return label + ' '
  if (label === 'Ship') return base + 'S'
  if (label === 'Group') return base.replace(/Management $/, '') + 'G'
  if (label === 'Group number') {
    return (/^(G|Group)$/i.test(accepted) ? '' : base) + unusedGroup(run.groups) + ' '
  }
  if (/^(G|Group)$/i.test(accepted) && /^G\d+$/.test(label)) return label + ' '
  if (label === 'Hex' || /^(Next )?H waypoint$/.test(label)) return base + 'H'
  if (label === 'Distance') return base + '1 '
  const direction = directions.indexOf(label)
  if (direction >= 0) return base + headings[direction] + ' '
  return base + label + ' '
}

function suggestions(run: Run, input: string, preview: Preview): { accepted: string; options: Choice[] } {
  if (preview.commandOptions) {
    const { address, options } = preview.commandOptions
    return {
      accepted: address,
      options: options.map((label) => ({ label, value: insert(run, address, label) })),
    }
  }
  if (preview.queueChoices && preview.u) {
    const position = preview.queueIndex === undefined ? '' : ' ' + (preview.queueIndex + 1)
    return { accepted: preview.u.id + ' queue' + position, options: preview.queueChoices }
  }
  if (preview.shipChoices) return { accepted: 'Ship', options: preview.shipChoices }
  if (preview.groupChoices) return { accepted: 'Group', options: preview.groupChoices }
  const hint = parameters(run, input, preview)
  if (hint?.options.length) {
    const urgent = input.trim().startsWith('!') ? '!' : ''
    const suffix = input.trim().endsWith('!') ? '!' : ''
    const options = hint.options.map((label) => {
      const phrase = hint.accepted === 'XO help' ? label : replyLabel(label)
      const value = phrase === label ? insert(run, hint.accepted, label) : hint.accepted + ' ' + phrase + ' '
      return {
        topic: hint.accepted === 'XO help',
        reply: /^A\d+/i.test(hint.accepted),
        label: phrase === label ? label : replyTitle(label),
        value: urgent + (suffix ? value.trimEnd() + suffix + ' ' : value),
      }
    })
    return { accepted: hint.accepted, options }
  }
  return { accepted: '', options: [] }
}

const commandWords = new Set([
  ...actionOrder(true).map((action) => action.split(' ')[0]),
  ...headings,
  'list',
  'all',
  'execute',
  'delete',
  'next',
  'wait',
  'cancel',
  'retain',
  'clear',
  'after',
  'now',
  'leave',
  'ship',
  'group',
  'alert',
  'typing',
  'switch',
])

function capitalize(word: string) {
  return word[0].toUpperCase() + word.slice(1)
}

// Format generated tokens only. Leave units and the rest of each phrase untouched.
export function commandCase(text: string) {
  return text.replace(/[a-zA-Z]+/g, (word) => {
    if (commandWords.has(word)) return capitalize(word)
    if (/^(?:[a-z]|ne|nw|se|sw|hs|qn|m[sho]|m[nsew]{1,2})$/i.test(word)) return word.toUpperCase()
    return word
  })
}

export function choices(run: Run, input: string, preview: Preview) {
  if (preview.quick?.options) return { accepted: aliasLabel, options: preview.quick.options as Choice[] }
  if (preview.asteroidChoices)
    return { accepted: 'Object', options: preview.asteroidChoices.map(label => ({ label, value: label })) as Choice[] }
  if (preview.contactChoices)
    return {
      accepted: preview.contactName ? 'Contact ' + preview.contactName : 'Contact',
      options: preview.contactChoices.map((option) => ({
        ...option,
        contactName: !preview.contactName,
      })) as Choice[],
    }
  if (preview.playerChoices) return { accepted: 'Player', options: preview.playerChoices as Choice[] }
  const { accepted, options } = suggestions(
    run,
    preview.resolvedCommand ? expandCommand(preview.resolvedCommand) : input,
    preview,
  )
  const canonical = (s: string) =>
    preview.path && !preview.commandOptions && !preview.queueChoices
      ? s
          .replace(/^(?:!?[sg]\d+\s+)+(?:move|follow|patrol|add|remove|combine|queue)\b/i, preview.path)
          .replace(/(Travel )S(\d+)/i, '$1Ship$2')
      : s
  return {
    accepted: canonical(accepted),
    options: options.map((option) => ({
      ...option,
      label: capitalize(
        preview.path?.endsWith('Travel') ? option.label.replace(/^S(\d+)/, 'Ship$1') : option.label,
      ),
      value: option.reply || /Management (Add to group|Transfer to group|Create group) /.test(option.value)
        ? option.value
        : commandCase(canonical(option.value)),
    })),
  }
}

export function completions(run: Run, value: string, direct: string, preview: Preview) {
  const tail = direct
    ? withoutAddress(splitOrders(addressed(value, direct)).at(-1)!.trimStart())
    : splitOrders(value, run.groups).at(-1)!.trimStart()
  const prefix = value
    .slice(0, value.length - tail.length)
    .replace(hexPrefix, (match) => match.toUpperCase())
  // Finish the address before cycling actions for a matched name.
  if (!direct && preview.resolvedCommand && /^[GS]\d+\s*$/.test(preview.resolvedCommand)) {
    return {address: prefix + preview.resolvedCommand.trim() + ' ', options: []}
  }
  const expanded = expandCommand(preview.resolvedCommand ?? tail)
  const { options } = choices(run, expanded, preview)
  if (!preview.quick?.options && !options.length && preview.completion && !preview.sender)
    options.push({ label: commandCase(preview.completion), value: commandCase(preview.completion) })
  return { options: options.map((option) => {
    const compactStatus = /^s\d+s$/i.test(tail) && option.label === 'Status'
    const value = direct
      ? withoutAddress(option.value)
      : compactStatus
        ? tail.slice(0, -1).toUpperCase() + 'Status '
        : option.value
    if (preview.quick?.options)
      return { ...option, value: preview.quick.manage ? option.value : direct ? option.value.slice(direct.length + 1) : option.value }
    return { ...option, value: prefix + value }
  }) }
}
