import { profile } from './chatProfile'
import { drawTrail, previewTrail, simpleTrail } from './commandTrail'
import { navigationDetails } from './navigationDetails'
import { chatText } from './chatText'
import { explainChoice, explainMenu } from './commandDetails'
import { alertTitle } from '../commands/status'
import { shortcut } from '../commands/hierarchy'
import { tint, tintIds } from './tint'
import { color } from '../rendering/arena'
import { topicKey } from '../commands/help'
import { aliasLabel, commandCase, choices, type Choice } from './completion'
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
  else if (word === 'stored charge') key = 'St'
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

let shiftHeld = false

function updateReadyBadge(ready: boolean) {
  const badge = document.getElementById('command-ready')!
  const label = ready ? (shiftHeld ? 'SHIFT-ENTER: QUEUE' : 'ENTER: EXECUTE') : ''
  if (badge.textContent !== label) badge.textContent = label
  badge.classList.toggle('queue', ready && shiftHeld)
}

export function setHintShift(held: boolean) {
  if (held === shiftHeld) return
  shiftHeld = held
  updateReadyBadge(!!document.getElementById('command-ready')!.textContent)
}

export function showHint(
  target: HTMLElement,
  run: Run,
  preview: Preview,
  input: string,
  cycle: Choice[] = [],
  index = 0,
  result = '',
  action?: 'select' | 'execute' | 'back' | 'escape' | 'expand',
) {
  const panel = document.createElement('div')
  const command = document.createElement('div')
  command.className = 'command-preview'
  const suggestions = document.createElement('div')
  suggestions.className = 'command-suggestions'
  const briefing = document.createElement('div')
  briefing.className = 'assistant-briefing'
  const sender = document.createElement('strong')
  sender.className = 'assistant-sender'
  sender.textContent = 'Command Panel Assistant'

  if (preview.sensorContact) {
    const { id, energy, charge } = preview.sensorContact
    const reading = document.createElement('span')
    reading.className = 'note'
    chatText(reading, `Sensor readings for ${id} show ${energy} energy and ${charge} weapon charge.`)
    briefing.append(reading)
  }
  renderHint({ command, suggestions, details: briefing }, run, preview, input, cycle, index, result)
  if (!briefing.querySelector('.note')) {
    const prompt = document.createElement('span')
    prompt.className = 'note'
    prompt.textContent = 'Your orders, Captain?'
    briefing.append(prompt)
  }
  const previous = target.querySelector('.assistant-briefing')
  const unchanged = previous && Array.from(previous.children).slice(1).map(node => node.textContent).join('') === briefing.textContent
  const time = unchanged && previous?.querySelector('time')?.dateTime
  briefing.prepend(profile(sender, time || new Date().toTimeString().slice(0, 5)))
  if (!target.classList.contains('hide-assistant')) panel.append(briefing)
  panel.append(command, suggestions)
  if (!command.hasChildNodes() && !input.trim() && !action) {
    command.textContent = 'Awaiting input'
  } else if (!command.hasChildNodes() && action === 'execute') {
    command.textContent = input.trim() || 'Hex numbers'
  }
  updateReadyBadge(action === 'execute')
  if (action && action !== 'execute') {
    const hint = document.createElement('span')
    hint.className = 'suggestion key-hint'
    hint.textContent = action === 'expand' ? 'Enter Expand alias · Esc Back'
      : action === 'select' ? 'Enter Select first · Esc Back' : action === 'escape' ? 'Esc Back' : 'Esc/Enter Back'
    const tab = suggestions.querySelector('.key-hint')
    if (tab) {
      const keys = document.createElement('span')
      keys.className = 'key-hints'
      tab.replaceWith(keys)
      keys.append(tab, hint)
    } else suggestions.append(hint)
  }
  // Simulation refreshes should not reset a scrolled list or repeat live announcements.
  const rows = Array.from(panel.children)
  if (rows.length === target.childElementCount &&
      rows.every((row, i) => row.isEqualNode(target.children[i]))) return
  const chat = document.getElementById('chat')!
  const offset = chat.scrollTop
  const following = chat.scrollHeight - chat.clientHeight - offset < 10
  target.replaceChildren(...rows)
  // Keep the last message at its current position until the briefing reaches it.
  chat.style.removeProperty('--chat-space')
  const bottom = chat.scrollHeight - chat.clientHeight
  if (offset > bottom) chat.style.setProperty('--chat-space', (offset - bottom) + 'px')
  const position = following ? Math.max(offset, bottom) : offset
  if (chat.scrollTop !== position) chat.scrollTop = position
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
    if (kind === 'note') {
      const queueable = !result && !preview.path?.startsWith('!') &&
        (!preview.policy || preview.policy === 'After group orders') &&
        (preview.commit || preview.needsTravelPolicy) &&
        (preview.issuedOrders || preview.memberPreviews?.[0]?.issuedOrders || / Weapons (Fire|Charge)\b/.test(preview.path ?? ''))
      text = [preview.fireSummary, navigation ?? text, preview.membershipNote,
        queueable ? 'Shift+Enter to queue this order.' : ''].filter(Boolean).join('\n')
    }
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
      if (warning || preview.report) span.classList.add('warning')
      chatText(span, text.replaceAll(' · ', '\n').trim(), true)
    } else if (choice?.color) tint(span, choice.color)
    else {
      if (kind === 'recognized' && !choice) {
        const label = text.replace(/(^!?|, )(Ship|Group)(?=\d)/g, (_, prefix, kind) => prefix + kind[0])
        drawTrail(span, steps ?? simpleTrail(label), highlighted)
      }
      if (choice) markShortcut(span, text, choice, run.paused)
      if (choice && /^[SGC]\d+/i.test(choice.label)) {
        const key = span.querySelector('kbd') ?? span
        tint(key, color(choice.label.split(' ')[0]))
        if (/^[SG]/i.test(choice.label)) key.classList.add('id-shortcut')
      } else if (choice || kind !== 'recognized') tintIds(span)
    }
    if (kind === 'recognized') rows.command.append(span)
    else if (kind === 'note') rows.details.append(span)
    else rows.suggestions.append(span)
    if (kind !== 'note' || !preview.statusIds) return
    const members = preview.statusIds
    for (const report of run.reports) {
      const { ship, members: affected, weapon } = report
      if (
        !members.includes(ship.id) &&
        !members.some((id) => weapon?.amounts[id]) &&
        !affected?.some((m) => members.includes(m.ship.id))
      )
        continue
      const notice = document.createElement('span')
      notice.className = 'active-alert'
      chatText(notice, alertTitle(report))
      span.append(notice)
    }
  }
  const waitHint = 'Optional report interval (e.g. 5s or 2m)'
  const navigation = result ? undefined : navigationDetails(run, preview)
  const steps = preview.quick?.options ? undefined : previewTrail(run, preview, input)
  const travel = (preview.commit || preview.needsTravelPolicy) && steps?.[2]?.label === 'Travel' && steps[3]?.label === 'Direction'
  // Tab can keep cycling the parent while the hint shows the selected item’s actions.
  const selectingOrder = !!cycle.length && (!!travel ||
    (preview.queueIndex !== undefined && /^(?:(?:s\d+nq)?\d+|next)$/i.test(cycle[index].label)))
  const path = preview.path ?? ''
  const highlighted = cycle[index]?.label
  if (preview.recognized?.startsWith(':') && preview.completion) {
    part('recognized', preview.recognized)
    part('note', preview.text)
    return
  }
  if (preview.quick?.creation) {
    part('recognized', preview.quick.creation)
    part('note', preview.commit ? 'Press Enter to save this alias.' : preview.text)
    return
  }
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
  // Keep the command visible while cycling names or IDs. Preserve the player's spelling.
  if (preview.quick?.options) part('recognized', aliasLabel)
  else if (steps) part('recognized', steps[0].label)
  else if (preview.contactChoices) part('recognized', 'Contact')
  else if (next.accepted && (next.options.length || !preview.path)) part('recognized', recognizedLabel(next.accepted))
  if (next.options.length) {
    const count = next.options.length
    const limit = count > 16 && !next.options[0].topic ? 8 : count
    const start = cycle.length ? Math.max(0, Math.min(index - 3, count - limit)) : 0
    next.options.slice(start, start + limit).forEach((choice, i) => {
      const { label } = choice
      if (label === preview.asteroidId) return
      const selected = cycle.length && !selectingOrder && i + start === index
      if (selected && !steps) {
        const direction = short.indexOf(label.toLowerCase())
        const display = choice.color || /^[GS]\d+ '/.test(label)
          ? label
          : /^[GS]\d+$/.test(label)
            ? recognizedLabel(label).replace(/^(?:Group|Ship)\d+/, label)
            : direction >= 0
              ? commandCase(headings[direction])
              : longForm(label)
        part('recognized', display, choice)
      } else if (!selected) part('missing', label, choice)
      if (!preview.report?.weapon && label.toLowerCase() === 'wait') part('suggestion', waitHint)
    })
    if (cycle.length) {
      part('suggestion', 'Tab Cycle, Space Accept')
      part('note', selectingOrder || preview.asteroidId ? preview.text : explainChoice(cycle[index].label, preview))
    } else {
      part('note', result || (preview.quick || preview.asteroidChoices ? preview.text : undefined) || explainMenu(preview, next.accepted, next.options.map((o) => o.label)))
    }
    return
  }
  if (!input.trim()) {
    part('note', result)
    return
  }
  if (steps && !preview.report) {
    if (!travel) part('missing', preview.missing)
    part('note', travel ? preview.text : preview.note || preview.text)
    return
  }
  if (preview.playerChoices || preview.contactChoices) {
    part('note', preview.text)
    return
  }
  if (preview.path) {
    const detail = preview.recognized?.replace(
      /^!?[sg]\d+\s+(?:move|patrol|follow|fire|charge|discharge|queue weapon|queue)\b\s*/i,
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
    if (!steps) part('recognized', preview.recognized ? commandCase(preview.recognized) : recognizedLabel(input))
    part('note', preview.text)
    return
  }
  if (!steps) {
    if (preview.recognized) part('recognized', commandCase(longForm(preview.recognized)))
    else if (preview.commit) part('recognized', recognizedLabel(input))
  }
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
