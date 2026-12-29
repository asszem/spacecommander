import { groupAddress } from './commands/groupAddress'
import { orderMap, type MappedOrder } from './commands/orderMap'
import { shipAddress, shipNames } from './commands/shipAddress'
import { bridge, firstOfficer } from './commands/status'
import { chatCard, type ChatItem } from './ui/chat'
import { CommandHistory } from './ui/commandHistory'
import { expandCommand, hexPrefix, namedAddition, namePrefix, shipNamePrefix, separateTokens } from './commands/spacing'
import { commandCase, choices, type Choice } from './ui/completion'
import { showShip } from './ui/shipStatus'
import { Target } from './ui/target'
import { showHint } from './ui/commandHint'
import './ui/sandbox.css'
import { load, loadProgress, save, saveProgress, hexNumbers } from './ui/layout'
import { match, defaults } from './config'
import { Run, describe, fresh, pilot, type Layout, type Report } from './simulation/sandbox'
import { parse, splitOrders, type Preview } from './commands/sandbox'
import { at, canvas, updateShipColors } from './rendering/arena'
import { draw } from './rendering/sandbox'
import { cells, type Cell } from './board'
const target = new Target()
const el = (id: string) => document.getElementById(id)!
const input = el('command') as HTMLInputElement,
  chat = el('chat'),
  menu = el('menu')
const ms = el('ms') as HTMLSelectElement
const hexButton = el('hex-ids')
const execute = el('execute') as HTMLButtonElement
let run: Run, preview: Preview, hover: Cell | undefined, placement: Cell | undefined
let fraction = 0,
  previous = performance.now()
const bindings = new Map<string, Report | null>()
let selected = 'S1'
let inspected: string[] = []
let mapped: MappedOrder[] = []
let cycle: Choice[] = [],
  index = 0
const history: ChatItem[] = []
function add(message: string | Report) {
  history.push(message)
  renderChat(true)
}
function renderChat(latest = false) {
  const bottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 10
  chat.replaceChildren()
  for (const item of history) {
    const card = chatCard(item, (ref) => {
      input.value = ref + ' '
      input.dispatchEvent(new Event('input'))
      input.focus()
    }, (reply) => submit(reply, true))
    chat.append(card)
  }
  if (bottom || latest) chat.scrollTop = chat.scrollHeight
}
function hexesVisible() {
  return showHexes || preview.overlay || hexPrefix.test(input.value)
}
function paint() {
  draw(run, hexesVisible() ? { ...preview, overlay: true } : preview, hover, mapped)
}
function interpret() {
  const atBottom = chat.scrollHeight - chat.clientHeight - chat.scrollTop < 10
  const commands = splitOrders(input.value, run.groups).map((value) =>
    expandCommand(groupAddress(value, run.groups).command),
  )
  const refs = new Set(
    commands
      .filter((command) => !shipNamePrefix.test(command) && !namePrefix.test(command) && !namedAddition(command))
      .join(' ')
      .toUpperCase()
      .match(/\bA\d+\b/g),
  )
  for (const id of bindings.keys()) if (!refs.has(id)) bindings.delete(id)
  for (const id of refs)
    if (!bindings.has(id)) bindings.set(id, run.reports.find((r) => r.ref === id) ?? null)
  preview = [...bindings.values()].some((r) => !r || r.answered)
    ? { text: 'Alert expired. Clear this draft and review the current request.' }
    : parse(run, input.value)
  const expanded = preview.resolvedCommand ? expandCommand(preview.resolvedCommand) : commands.at(-1)!
  const alertId = /^\s*(A\d+)\b/i.exec(expanded)?.[1].toUpperCase()
  const alert = alertId && bindings.get(alertId)
  if (alert && !alert.answered && !alert.members) preview.alertSender = alert.ship
  if (input.value) inspected = []
  mapped = preview.u && preview.queueIndex !== undefined
    ? orderMap(run, preview.u).filter((order) => order.index === preview.queueIndex)
    : run.ships.filter((ship) => inspected.includes(ship.id)).flatMap((ship) => orderMap(run, ship))
  target.decorate(preview, expanded, run)
  if (preview.u) selected = preview.u.id
  const ship = run.ships.find((u) => u.id === selected) ?? run.ships[0]
  showShip(el('orders'), ship, run.paused)
  showHint(el('hint'), run, preview, expanded, cycle, index)
  if (atBottom) chat.scrollTop = chat.scrollHeight
  paint()
}
function refresh() {
  updateShipColors(run.groups)
  const latest = run.events.length > 0
  history.push(...run.events.splice(0))
  el('phase').textContent = run.paused ? 'Paused' : 'Running'
  execute.textContent = run.paused ? 'Resume   E ↵' : 'Pause   Space'
  interpret()
  renderChat(latest)
}
function restart(layout: Layout, restored?: Run) {
  commandHistory.finish()
  target.clear()
  inspected = []
  selected = 'S1'
  run = restored ?? new Run(layout)
  fraction = 0
  previous = performance.now()
  bindings.clear()
  cycle = []
  input.value = ''
  menu.hidden = true
  hover = placement = undefined

  if (![...ms.options].some((o) => +o.value === layout.ms))
    ms.add(new Option((match.tickMs / layout.ms).toFixed(2) + '×', String(layout.ms)))
  ms.value = String(layout.ms)
  history.length = 0
  if (!restored) saveProgress(null, add)
  history.push({
    sender: firstOfficer,
    ack: 'Welcome aboard, Captain. All systems are nominal. We’re ready to go. If you need help, type XO Help.',
  })
  history.push(...run.reports)
  refresh()
  input.focus()
}
function pause(value: boolean) {
  cycle = []
  run.paused = value
  saveProgress(run, add)
  previous = performance.now()
  menu.hidden = true
  refresh()
  input.focus()
}
function toggleHexes() {
  showHexes = !showHexes
  hexButton.setAttribute('aria-pressed', String(showHexes))
  hexNumbers(add, showHexes)
  paint()
}
hexButton.onclick = () => {
  toggleHexes()
  input.focus()
}
window.addEventListener('keydown', (event) => {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  if (!['KeyH', 'KeyX'].includes(event.code) && !['h', 'x'].includes(event.key.toLowerCase())) return
  event.preventDefault()
  if (!event.repeat) toggleHexes()
}, { capture: true })

document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (e.target !== document.body && (e.target !== input || input.value)) return
  e.preventDefault()
  if (!e.repeat) pause(!run.paused)
})
function submit(value: string, clicked = false) {
  input.focus()
  cycle = []
  if (value.trim().toLowerCase() === 'h') {
    commandHistory.record(value.trim())
    input.value = ''
    toggleHexes()
    interpret()
    return
  }
  const cmd = clicked ? parse(run, value) : preview
  if (cmd.execute || cmd.commit) {
    const command = value.trim()
    history.push({ command })
    commandHistory.record(command)
  }
  if (cmd.execute && !cmd.batch) {
    input.value = ''
    if (!run.paused) add('Simulation already running.')
    pause(false)
    return
  }
  if (!cmd.commit) {
    if (clicked) add(cmd.text)
    else {
      input.value = value.replace(hexPrefix, '')
      interpret()
    }
    return
  }
  for (const order of cmd.batch ?? [cmd]) {
    const ack = order.commit!()
    if (order.sender) history.push({ sender: order.sender, ack, guide: order.guide })
    else
      history.push(order.u ? { sender: bridge(order.u), ack: ack.replace(/^S\d+ (?:· )?/, '') } : ack)
  }
  if (!clicked) {
    inspected = cmd.statusIds ?? []
    target.clear()
    input.value = ''
    bindings.clear()
  }
  if (cmd.execute) pause(false)
  else {
    saveProgress(run, add)
    refresh()
  }
  const guide = chat.querySelector('.guide:last-child')
  if (guide) guide.scrollIntoView({ block: 'start' })
  else chat.scrollTop = chat.scrollHeight
}
input.oninput = (event) => {
  commandHistory.finish()
  // Select only on entry into rename mode. Deletion and cursor edits stay native.
  const tail = splitOrders(input.value, run.groups).at(-1)!
  const resolved = shipAddress(groupAddress(tail, run.groups).command, shipNames(run)).command
  const prefix = namePrefix.exec(resolved) ?? shipNamePrefix.exec(resolved)
  if (prefix?.[0] === resolved && event instanceof InputEvent && event.inputType === 'insertText') {
    const id = prefix[1].toUpperCase().replace(/^SHIP\s*/, 'S')
    const name = run.groups.get(id)?.name ?? run.ships.find((ship) => ship.id === id)?.name
    if (name && input.selectionStart === input.value.length) {
      if (!input.value.endsWith(' ')) input.value += ' '
      const start = input.value.length
      input.value += name
      input.setSelectionRange(start, input.value.length)
    }
  }
  target.clear()
  cycle = []
  interpret()
}
input.onkeydown = (e) => {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === ' ' && cycle.length) {
    e.preventDefault()
    if (cycle[index].label === 'Ship' && input.value.endsWith('Ship')) input.value += ' '
    cycle = []
    interpret()
    return
  }
  if (e.key !== 'Tab' && e.key !== 'Shift') cycle = []
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown'
  const recall = vertical && !e.shiftKey && !e.code.startsWith('Numpad')
  // Recalled movement commands must not capture the next history keystroke.
  if (!recall || !commandHistory.browsing) {
    const result = target.move(e, input, preview, run)
    if (result !== undefined) {
      commandHistory.finish()
      if (result) showHint(el('hint'), run, { ...preview, note: result }, input.value)
      else interpret()
      return
    }
  }
  if (recall) {
    const command = commandHistory.recall(input.value, e.key === 'ArrowUp' ? -1 : 1)
    if (command !== undefined) {
      e.preventDefault()
      target.clear()
      bindings.clear()
      input.value = command
      input.setSelectionRange(command.length, command.length)
      interpret()
    }
    return
  }
  if (e.key === 'Enter' && e.repeat) e.preventDefault()
  if (e.key === 'Escape' && !e.isComposing && !e.repeat) {
    e.preventDefault()
    if (!input.value && inspected.length) {
      inspected = []
      interpret()
    } else if (!input.value) el('restart').focus()
    else {
      input.value = commandHistory.finish()
      input.dispatchEvent(new Event('input'))
    }
  }
  if (e.key === 'Tab') {
    e.preventDefault()
    if (e.repeat) return
    if (!cycle.length) {
      const tail = splitOrders(input.value, run.groups).at(-1)!.trimStart()
      const prefix = input.value.slice(0, input.value.length - tail.length).replace(hexPrefix, match => match.toUpperCase())
      // Finish the address before cycling actions for a matched name.
      if (preview.resolvedCommand && /^[GS]\d+\s*$/.test(preview.resolvedCommand)) {
        input.value = prefix + preview.resolvedCommand.trim() + ' '
        input.dispatchEvent(new Event('input'))
        return
      }
      const expanded = expandCommand(preview.resolvedCommand ?? tail)
      const { options } = choices(run, expanded, preview)
      if (!options.length && preview.completion && !preview.sender)
        options.push({ label: commandCase(preview.completion), value: commandCase(preview.completion) })
      cycle = options.map((option) => {
        const compactStatus = /^s\d+s$/i.test(tail) && option.label === 'Status'
        return { ...option, value: prefix + (compactStatus ? tail.slice(0, -1).toUpperCase() + 'Status ' : option.value) }
      })
      index = e.shiftKey ? cycle.length - 1 : 0
    } else index = (index + (e.shiftKey ? -1 : 1) + cycle.length) % cycle.length
    if (!cycle.length) return
    target.clear()
    commandHistory.finish()
    input.value = cycle[index].value
    if (cycle.length === 1) cycle = []
    input.setSelectionRange(input.value.length, input.value.length)
    interpret()
  }
}
document.querySelector('form')!.onsubmit = (e) => {
  e.preventDefault()
  submit(input.value)
}
execute.onclick = () => pause(!run.paused)
el('restart').onclick = () => restart(run.layout)
el('new').onclick = () => {
  restart({ ...fresh(), ms: run.layout.ms })
  save(run.layout, add)
}
el('reset').onclick = () => {
  if (confirm('Remove this sandbox, saved playback settings and command history?')) {
    if (showHexes) toggleHexes()
    restart(fresh())
    save(null, add)
    commandHistory.clear()
  }
}
ms.onchange = () => {
  run.layout.ms = +ms.value
  saveProgress(run, add)
  save(run.layout, add)
}
canvas.onmousemove = (e) => {
  const p = at(e)
  if (p !== hover) {
    hover = p
    paint()
  }
}
canvas.onmouseleave = () => {
  hover = undefined
  paint()
}
document.onpointerdown = (e) => {
  if (!menu.contains(e.target as Node)) menu.hidden = true
}
canvas.oncontextmenu = (e) => {
  e.preventDefault()
  menu.hidden = true
  const p = at(e)
  if (!p || run.ships.some((u) => u.p === p) || run.layout.rocks.includes(p.i)) return
  if (run.layout.ships.some((s) => s.i === p.i)) {
    add('Reserved starting cell. Restart scenario to restore the saved ships before editing.')
    return
  }
  pause(true)
  placement = p
  menu.hidden = false
  menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth) + 'px'
  menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight) + 'px'
  el('ship').focus()
}
menu.onkeydown = (e) => {
  if (e.key === 'Escape') {
    menu.hidden = true
    input.focus()
  }
}
function place(rock: boolean) {
  if (!placement || !run.paused || menu.hidden) return
  const i = placement.i,
    layout = run.layout
  if (rock) {
    layout.rocks.push(i)
    layout.objectIds!.push('O' + layout.rocks.length)
  } else {
    const s = { i, id: 'S' + (layout.ships.length + 1), e: match.energy }
    layout.ships.push(s)
    run.ships.push(pilot(s))
  }
  menu.hidden = true
  save(layout, add)
  run.schedule(true)
  saveProgress(run, add)
  refresh()
  input.focus()
}
el('ship').onclick = () => place(false)
el('rock').onclick = () => place(true)
canvas.onclick = (e) => {
  const p = at(e)
  if (!p) return
  const ship = run.ships.find((u) => u.p === p)
  const rock = run.layout.rocks.indexOf(p.i)
  const entity = ship?.id ?? (rock >= 0 ? run.layout.objectIds![rock] : undefined)
  const id =
    entity &&
    preview.u &&
    preview.u !== ship &&
    /\b(m|move)\b/i.test(expandCommand(splitOrders(input.value, run.groups).at(-1)!))
      ? entity
      : preview.overlay
        ? 'H' + (p.i + 1)
        : (ship?.id ?? (preview.follow && rock >= 0 ? run.layout.objectIds![rock] : undefined))
  if (!id) return
  const pos = input.selectionStart ?? 0
  const before = input.value.slice(0, pos)
  const partial =
    separateTokens(before.replace(hexPrefix, '')).match(
      preview.overlay ? /\b(?:h\d*|\d+)$/i : preview.follow ? /\b[so]$/i : /$/,
    )?.[0] ?? ''
  const start = pos - partial.length
  input.setRangeText(
    (start && !/\s/.test(before[start - 1]) ? ' ' : '') + id + ' ',
    start,
    input.selectionEnd ?? pos,
    'end',
  )
  input.dispatchEvent(new Event('input'))
  input.focus()
}
function advance(delta: number) {
  if (run.paused) return
  fraction += (delta * defaults.rules.tick) / run.layout.ms
  const n = Math.floor(fraction)
  fraction -= n
  const due = run.ships.some((u) => u.action && u.action.at <= run.now + n)
  const revision = run.alertRevision
  const completed = run.completedOrders
  run.advance(n)
  const waiting = due && run.ships.some((u) => u.action?.kind === 'retry')
  const alertsChanged = revision !== run.alertRevision
  if (alertsChanged || waiting || run.completedOrders !== completed || run.events.length) saveProgress(run, add)
  if (alertsChanged || run.events.length) refresh()
  else if (due) interpret()
  else if (run.ships.some((u) => u.action?.move)) paint()
}
document.onvisibilitychange = () => {
  previous = performance.now()
}
function frame(now: number) {
  const delta = now - previous
  previous = now
  if (!document.hidden && delta > 0 && delta < 500) advance(delta)
  requestAnimationFrame(frame)
}
const warnings: string[] = []
const commandHistory = new CommandHistory((message) => (run ? add(message) : warnings.push(message)))
let showHexes = hexNumbers((message) => warnings.push(message))
hexButton.setAttribute('aria-pressed', String(showHexes))
const initialLayout = load((message) => warnings.push(message))
restart(initialLayout, loadProgress(initialLayout, (message) => warnings.push(message)))
warnings.forEach(add)
new ResizeObserver(paint).observe(canvas)
Object.assign(window, {
  advanceTime: (ms: number) => {
    advance(ms)
    previous = performance.now()
  },
  render_game_to_text: () =>
    JSON.stringify({
      phase: run.paused ? 'paused' : 'running',
      time: run.now,
      mapped: mapped.map(({ ship, label, targets }) => ({ ship, label, targets: targets.map((p) => p.i) })),
      overlay: hexesVisible() ? cells.length : 0,
      groups: Object.fromEntries(run.groups),
      objects: run.layout.objectIds,
      rocks: run.layout.rocks,
      ships: run.ships.map((u) => ({
        id: u.id,
        i: u.p.i,
        e: u.e,
        queue: (u.interrupt ? [...u.interrupt, ...u.queue.slice(1)] : u.queue).map(describe),
        report: u.report?.ref,
        held: u.held,
      })),
      cursor: preview.cursor?.i,
      groupRoutes: preview.memberPreviews?.map((member) => member.route?.map((cell) => cell.i)),
      patrolRoute: preview.waypoints && preview.route?.map((cell) => cell.i),
      preview: preview.text,
    }),
})
requestAnimationFrame(frame)
