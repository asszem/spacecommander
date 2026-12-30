import { chatText } from './chatText'
import { explainChoice, explainMenu } from './commandDetails'
import { shortcut } from '../commands/hierarchy'
import { tint, tintIds } from './tint'
import { color } from '../rendering/arena'
import { topicKey } from '../commands/help'
import { commandCase, choices, type Choice } from './completion'
import { namedAddition, namePrefix, shipNamePrefix, shipSelection, shortcuts } from '../commands/spacing'
import { headings, type Run } from '../simulation/sandbox'
import { short, type Preview } from '../commands/sandbox'

const identifiers: Record<string, string> = {
  s: 'Ship',
  c: 'Contact',
  g: 'Group',
  h: 'Hex',
  o: 'Asteroid',
  a: 'Alert',
}

function longForm(text: string) {
  return text
    .replace(/\b(?:Ship )?([scghoa])(\d+)\b/gi, (_, kind, number) => identifiers[kind.toLowerCase()] + number)
    .replace(/\bship(\d+)\b/gi, 'Ship$1')
    .replace(/^!?(Ship|Group)\d+(?: \1\d+)+/i, (ids) => ids.replaceAll(' ', ', '))
}

function commandLabel(input: string): string {
  if (/\b(?:navigation|management|weapons)\b/i.test(input)) return longForm(input)
  const named = namedAddition(input)
  if (named) return commandLabel(named.addition) + ' Name ' + named.name
  const name = namePrefix.exec(input) ?? shipNamePrefix.exec(input)
  if (name) return longForm(name[1]) + ' Name ' + input.slice(name[0].length)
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
  return commandCase(
    longForm(
      words
        .map((word, i) => {
          if (word === 'xo') return 'XO'
          if (word === 'm') return 'management'
          if (word === 'p') return 'patrol'
          if (word === 'f') return 'follow'
          const direction = short.indexOf(word)
          return i && direction >= 0 ? headings[direction] : word
        })
        .join(' '),
    ),
  )
}

function markShortcut(span: HTMLElement, display: string, choice: Choice, paused: boolean) {
  const { label, topic, reply } = choice
  const idKey = /^[SG]\d+\b/i.exec(label)?.[0] ?? /^C(\d+)\b/i.exec(label)?.[1]
  if (!idKey && /^(?:\d|Group number|Distance|[SGOHA]\d+)/i.test(label)) return
  const word = label.toLowerCase()
  let key = label[0]
  if (idKey) key = idKey
  else if (topic) key = topicKey(label, paused)
  else if (label === 'Create group' && /^G\d+ G\d+/.test(choice.value)) key = 'Cre'
  else if (!reply && shortcut(label)) key = shortcut(label)!
  else if (/^Ship\d+$/.test(label)) key = label
  else if (word === 'xo' || short.includes(word)) key = label
  else if (word.startsWith('next h')) key = 'H'
  if (!key) return
  const index = display.toLowerCase().indexOf(key.toLowerCase())
  const box = document.createElement('kbd')
  if (index < 0) {
    // Non-prefix aliases such as rc and NE need a separate key label.
    box.textContent = key
    span.prepend(box, ' ')
  } else {
    box.textContent = display.slice(index, index + key.length)
    span.replaceChildren(display.slice(0, index), box, display.slice(index + key.length))
  }
}

// Compact only the address. Names and arguments must keep their original spelling.
function commandTrail(span: HTMLElement, label: string) {
  const match = /^(!?(?:Ship|Group)\d+)( '[^\n]*?'(?=, | |$))?((?:, (?:Ship|Group)\d+)*)(?: (Navigation|Management|Weapons)\b)?(.*)$/.exec(label)
  if (!match) return
  const [, first, name = '', others, system, rest] = match
  const compact = (ids: string) => ids.replaceAll('Ship', 'S').replaceAll('Group', 'G')
  span.textContent = compact(first) + name + compact(others)
  for (const step of [system, rest.trim()]) {
    if (!step) continue
    const segment = document.createElement('span')
    segment.className = 'trail-step'
    segment.textContent = step
    tintIds(segment, true)
    span.append(' ', segment)
  }
}

function placeSuggestions(target: HTMLElement) {
  const suggestions = target.querySelector<HTMLElement>('.command-suggestions')
  if (!suggestions) return
  target.classList.remove('inline-suggestions')
  if (suggestions.classList.contains('ship-suggestions')) return
  const available = suggestions.clientWidth
  target.classList.add('measuring')
  // Leave room for the input and gap even on narrow panels.
  const fits = suggestions.childElementCount > 0 && suggestions.offsetWidth + 200 <= available
  target.classList.remove('measuring')
  target.classList.toggle('inline-suggestions', fits)
}

export function showHint(
  target: HTMLElement,
  run: Run,
  preview: Preview,
  input: string,
  cycle: Choice[] = [],
  index = 0,
  result = '',
  action?: 'execute' | 'back',
) {
  const panel = document.createElement('div')
  const command = document.createElement('div')
  command.className = 'command-preview'
  const suggestions = document.createElement('div')
  suggestions.className = 'command-suggestions'
  panel.append(command)
  renderHint({ command, suggestions, details: panel }, run, preview, input, cycle, index, result)
  panel.append(suggestions)
  if (!command.hasChildNodes() && !input.trim() && !action) {
    const wave = document.createElement('span')
    wave.className = 'radio-wave'
    wave.setAttribute('aria-hidden', 'true')
    command.append(wave, 'Your orders, Captain?')
  } else if (!command.hasChildNodes() && action === 'execute') {
    command.textContent = input.trim() || 'Hex numbers'
  } else if (preview.statusIds && !cycle.length && /^!?[SG]\d+(?: [SG]\d+)*$/.test(preview.path ?? '')) {
    const status = document.createElement('span')
    status.className = 'trail-step'
    status.textContent = 'Status'
    command.append(' ', status)
  }
  if (action) {
    const hint = document.createElement('span')
    hint.className = action === 'execute' ? 'suggestion ready' : 'suggestion key-hint'
    hint.textContent = action === 'execute' ? 'Enter: Execute' : 'Esc/Enter Back'
    const row = action === 'execute' ? command : suggestions
    const tab = suggestions.querySelector('.key-hint')
    if (action === 'back' && tab) {
      const keys = document.createElement('span')
      keys.className = 'key-hints'
      tab.replaceWith(keys)
      keys.append(tab, hint)
    } else row.append(hint)
  }
  // Simulation refreshes should not reset a scrolled list or repeat live announcements.
  const rows = Array.from(panel.children)
  if (rows.length === target.childElementCount &&
      rows.every((row, i) => row.isEqualNode(target.children[i]))) return
  if (!target.childElementCount) {
    new ResizeObserver(() => placeSuggestions(target)).observe(target.parentElement!)
  }
  target.replaceChildren(...rows)
  placeSuggestions(target)
  if (cycle.length) suggestions.scrollTop = suggestions.scrollHeight
  command.scrollTop = command.scrollHeight
}

function renderHint(
  rows: { command: HTMLElement; suggestions: HTMLElement; details: HTMLElement },
  run: Run, preview: Preview, input: string, cycle: Choice[], index: number, result: string,
) {
  function recognizedLabel(value: string) {
    return commandLabel(value).replace(/^(Group|Ship)(\d+)\b/, (label, kind, number) => {
      const name =
        kind === 'Group'
          ? run.groups.get('G' + number)?.name
          : run.fleet.find((ship) => ship.id === 'S' + number)?.name
      return name ? `${label} '${name}'` : label
    })
  }
  function part(kind: string, text?: string, choice?: Choice) {
    if (!text) return
    const span = document.createElement('span')
    span.className = kind
    if (kind === 'suggestion' && text.startsWith('Tab')) span.classList.add('key-hint')
    // Shared summaries can also come from queue, alert and status reports.
    span.textContent = choice ? text : text.replaceAll(' · ', ' — ')
    if (kind === 'note' && preview.playerChoices && preview.commit) {
      const player = run.players.find((p) => p.id === preview.switchId)
      if (player) {
        const name = document.createElement('span')
        name.textContent = player.name
        tint(name, player.color)
        span.replaceChildren('Switch to ', name)
      } else tint(span, run.player.color)
    } else if (kind === 'note') {
      span.replaceChildren()
      const warning = preview.invalidTarget || preview.path?.startsWith('!') ||
        /confirmation is required|will hit .* first|not enough energy|does not have enough energy/i.test(text)
      if (warning) span.classList.add('warning')
      chatText(span, text.replaceAll(' · ', '\n').trim(), true)
    } else if (choice?.color) tint(span, choice.color)
    else {
      if (kind === 'recognized' && !choice) commandTrail(span, text)
      if (choice) markShortcut(span, text, choice, run.paused)
      if (choice && /^[SGC]\d+/i.test(choice.label)) {
        const key = span.querySelector('kbd') ?? span
        tint(key, color(choice.label.split(' ')[0]))
        if (/^[SG]/i.test(choice.label)) key.classList.add('id-shortcut')
      } else tintIds(span, kind === 'recognized' && !choice)
    }
    if (kind === 'recognized') rows.command.append(span)
    else if (kind === 'note') rows.details.append(span)
    else rows.suggestions.append(span)
    if (kind !== 'note' || !preview.statusIds) return
    const members = preview.statusIds
    for (const { ref, ship, members: affected, weapon, order } of run.reports) {
      if (
        !members.includes(ship.id) &&
        !members.some((id) => weapon?.amounts[id]) &&
        !affected?.some((m) => members.includes(m.ship.id))
      )
        continue
      const badge = document.createElement('span')
      badge.className = 'active-alert'
      badge.textContent =
        'Alert ' +
        ref +
        (order.groupSender
          ? ' for ' + order.groupSender.split(' ')[0]
          : members.length > 1
            ? ' for ' + ship.id
            : '')
      tintIds(badge)
      span.append(' ', badge)
    }
  }
  const waitHint = 'Optional report interval (e.g. 5s or 2m)'
  // Keep Tab cycling through IDs while showing actions for the highlighted order.
  const selectingOrder =
    cycle.length && preview.queueIndex !== undefined && /^s\d+nq\d+$/i.test(cycle[index].label)
  const path = preview.path ?? ''
  const highlighted = cycle[index]?.label
  const trail = highlighted && path.endsWith(' ' + highlighted)
    ? path.slice(0, -highlighted.length).trimEnd()
    : path.split(' ').filter((token) => /^[SG]\d+$/i.test(token)).join(' ')
  const next =
    cycle.length && !selectingOrder
      ? {
          accepted: trail,
          options: cycle,
        }
      : choices(run, input, preview)
  if (preview.u || preview.statusIds?.some(id => id.startsWith('S')) ||
      next.options.some(choice => /^S\d+\b/i.test(choice.label))) {
    rows.suggestions.classList.add('ship-suggestions')
  }
  // Keep the command visible while cycling names or IDs. Preserve the player's spelling.
  if (preview.contactChoices) {
    const owner = cycle[index]?.contactName ? undefined : preview.contactName
    part('recognized', owner ? 'Contact ' + owner : 'Contact')
  } else if (next.accepted && (next.options.length || !preview.path)) part('recognized', recognizedLabel(next.accepted))
  if (next.options.length) {
    const count = next.options.length
    const limit = count > 16 && !next.options[0].topic ? 8 : count
    const start = cycle.length ? Math.max(0, Math.min(index - 3, count - limit)) : 0
    next.options.slice(start, start + limit).forEach((choice, i) => {
      const { label } = choice
      if (cycle.length && !selectingOrder && i + start === index) {
        const direction = short.indexOf(label.toLowerCase())
        const display = choice.color || /^[GS]\d+ '/.test(label)
          ? label
          : /^[GS]\d+$/.test(label)
            ? recognizedLabel(label).replace(/^(?:Group|Ship)\d+/, label)
            : direction >= 0
              ? commandCase(headings[direction])
              : longForm(label)
        part('recognized', display, choice)
      } else part('missing', label, choice)
      if (!preview.report?.weapon && label.toLowerCase() === 'wait') part('suggestion', waitHint)
    })
    if (cycle.length) {
      part('suggestion', 'Tab Cycle, Space Accept')
      part('note', explainChoice(cycle[index].label, preview))
    } else {
      part('note', result || explainMenu(preview, next.accepted, next.options.map((o) => o.label)))
    }
    return
  }
  if (!input.trim()) {
    part('note', result)
    return
  }
  if (preview.playerChoices || preview.contactChoices) {
    part('note', preview.text)
    return
  }
  if (preview.path) {
    if (preview.path.endsWith(' Add')) {
      part('recognized', recognizedLabel(input).replace(' Add', ' Management Add'))
      part('note', preview.text)
      return
    }
    const detail = preview.recognized?.replace(
      /^!?[sg]\d+\s+(?:move|patrol|follow and fire|follow|fire|charge|discharge|queue weapon|queue)\b\s*/i,
      '',
    )
    part(
      'recognized',
      longForm(preview.path) +
        (detail && detail !== preview.recognized ? ' ' + commandCase(longForm(detail)) : ''),
    )
    part('missing', preview.missing)
    part('note', preview.note || preview.text)
    return
  }
  if (preview.sender) {
    part('recognized', preview.recognized ? commandCase(preview.recognized) : recognizedLabel(input))
    part('note', preview.text)
    return
  }
  if (preview.recognized) part('recognized', commandCase(longForm(preview.recognized)))
  else if (preview.commit) part('recognized', recognizedLabel(input))
  part(
    'missing',
    preview.canTarget
      ? preview.overlay
        ? 'Direction or H destination'
        : 'Status, Navigation, Weapons or Management'
      : preview.missing,
  )
  if (preview.report?.choices.includes('Wait') && /\b(?:w|wait)\s*$/i.test(input))
    part('suggestion', waitHint)
  if (preview.completion && !input.endsWith(' '))
    part('suggestion', 'Tab ↹ ' + commandCase(preview.completion.trim()))
  if (preview.waypoints && !preview.commit) part('note', preview.text + ' ' + preview.note)
  else if (preview.report || preview.commit || preview.execute || preview.invalidTarget)
    part('note', preview.report ? preview.text : preview.note)
  else if (!preview.canTarget && !cycle.length && (!preview.missing || preview.note === preview.text))
    part('note', preview.text)
}
