import { choices, type Choice } from './completion'
import { namedAddition, namePrefix, shipSelection, shortcuts } from '../commands/spacing'
import { headings, type Run } from '../simulation/sandbox'
import { short, type Preview } from '../commands/sandbox'

const identifiers: Record<string, string> = {
  s: 'Ship',
  g: 'Group',
  h: 'Hex',
  o: 'Asteroid',
  a: 'Alert',
}

function longForm(text: string) {
  return text
    .replace(/\b(?:Ship )?([sghoa])(\d+)\b/gi, (_, kind, number) => identifiers[kind.toLowerCase()] + number)
    .replace(/\bship(\d+)\b/gi, 'Ship$1')
}

function commandLabel(input: string): string {
  const named = namedAddition(input)
  if (named) return commandLabel(named.addition) + ' name ' + named.name
  const name = namePrefix.exec(input)
  if (name) return longForm(name[1]) + ' name ' + input.slice(name[0].length)
  if (/^(ship|s)$/i.test(input)) return 'Ship'
  if (/^(group|g)$/i.test(input)) return 'Group'
  const selection = shipSelection(input)
  if (selection && (selection.multiple || /^g\d/i.test(selection.body))) {
    const prefix = longForm(selection.ids.join(' '))
    const body = selection.body
    if (!body) return prefix
    if (/^g/i.test(body)) return prefix + ' ' + commandLabel(body)
    const first = selection.ids[0]
    const action = commandLabel(first + ' ' + body)
    return action.replace(longForm(first), prefix)
  }
  const expanded = shortcuts(input.trim().toLowerCase())
  const words = expanded.split(/[,\s]+/)
  if (/^g\d/i.test(input.trim())) {
    if (words[1] === 'a') words[1] = 'add'
    if (words[1] === 'd') words[1] = 'disband'
    if (words[1] === 'add' && words[2] === 'a') words[2] = 'all'
  }
  return longForm(
    words
      .map((word, i) => {
        if (word === 'xo') return 'XO'
        if (word === 'm') return 'move'
        if (word === 'p') return 'patrol'
        if (word === 'f') return 'follow'
        const direction = short.indexOf(word)
        return i && direction >= 0 ? headings[direction] : word
      })
      .join(' '),
  )
}

export function showHint(
  target: HTMLElement,
  run: Run,
  preview: Preview,
  input: string,
  cycle: Choice[] = [],
  index = 0,
) {
  target.replaceChildren()
  function recognizedLabel(value: string) {
    return commandLabel(value).replace(/^Group(\d+)\b/, (label, number) => {
      const name = run.groups.get('G' + number)?.name
      return name ? `${label} '${name}'` : label
    })
  }
  function part(kind: string, text?: string) {
    if (!text) return
    const span = document.createElement('span')
    span.className = kind
    span.textContent = text
    target.append(span)
    if (kind !== 'note' || !preview.statusIds) return
    const members = preview.statusIds
    for (const { ref, ship } of run.reports) {
      if (!members.includes(ship.id)) continue
      const badge = document.createElement('span')
      badge.className = 'active-alert'
      badge.textContent = 'Alert ' + ref + (members.length > 1 ? ' · ' + ship.id : '')
      span.append(' ', badge)
    }
  }
  const waitHint = 'Optional report interval (e.g. 5s or 2m)'
  // Keep Tab cycling through IDs while showing actions for the highlighted order.
  const selectingOrder = cycle.length && preview.queueIndex !== undefined && /^s\d+q\d+$/i.test(cycle[index].label)
  const next = cycle.length && !selectingOrder ? { accepted: '', options: cycle } : choices(run, input, preview)
  if (next.options.length) {
    part('recognized', next.accepted ? recognizedLabel(next.accepted) : '')
    const start =
      cycle.length && next.options.length > 16 ? Math.max(0, Math.min(index - 3, next.options.length - 8)) : 0
    next.options.slice(start, start + (next.options.length > 16 ? 8 : 16)).forEach(({ label }, i) => {
      if (cycle.length && !selectingOrder && i + start === index) {
        const direction = short.indexOf(label.toLowerCase())
        const groupChoice = /^G\d+ '/.test(label)
        const display = groupChoice ? label.replace(/^G/, 'Group') : /^G\d+$/.test(label)
          ? recognizedLabel(label)
          : direction >= 0 ? headings[direction] : longForm(label)
        part('recognized', display)
      } else part('missing', label)
      if (label.toLowerCase() === 'wait') part('suggestion', waitHint)
    })
    if (cycle.length) part('suggestion', 'Tab / ⇧ Tab · Space to accept')
    else if (preview.commit || preview.sender || preview.report || preview.text.includes('unavailable'))
      part('note', preview.text)
    else if (preview.canTarget || preview.waypoints) part('note', preview.note)
    return
  }
  if (!input.trim()) return
  if (preview.sender) {
    part('recognized', preview.recognized ?? recognizedLabel(input))
    part('note', preview.text)
    return
  }
  if (preview.recognized) part('recognized', longForm(preview.recognized))
  else if (preview.commit) part('recognized', preview.recognized ?? recognizedLabel(input))
  part(
    'missing',
    preview.canTarget
      ? preview.overlay
        ? 'Direction or H destination'
        : 'Move · Patrol · Follow · Status · Help'
      : preview.missing,
  )
  if (preview.report?.choices.includes('Wait') && /\b(?:w|wait)\s*$/i.test(input))
    part('suggestion', waitHint)
  if (preview.completion && !input.endsWith(' ')) part('suggestion', 'Tab ↹ ' + preview.completion.trim())
  if (preview.waypoints && !preview.commit) part('note', preview.text + ' · ' + preview.note)
  else if (preview.report || preview.commit || preview.execute || preview.invalidTarget)
    part('note', preview.report ? preview.text : preview.note)
  else if (!preview.canTarget && !cycle.length && (!preview.missing || preview.note === preview.text))
    part('note', preview.text)
}
