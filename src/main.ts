import { Target } from './ui/target'
import { showHint } from './ui/commandHint'
import './ui/sandbox.css'
import { load, save } from './ui/layout'
import { match, defaults } from './config'
import { Run, describe, fresh, pilot, type Layout, type Report } from './simulation/sandbox'
import { parse, type Preview } from './commands/sandbox'
import { at, canvas } from './rendering/arena'
import { draw } from './rendering/sandbox'
import { cells, type Cell } from './board'
const target = new Target()
const el = (id: string) => document.getElementById(id)!
const input = el('command') as HTMLInputElement,
  chat = el('chat'),
  menu = el('menu')
const ms = el('ms') as HTMLSelectElement
const execute = el('execute') as HTMLButtonElement
let run: Run, preview: Preview, hover: Cell | undefined, placement: Cell | undefined
let fraction = 0,
  previous = performance.now()
let binding: Report | null | undefined
let cycle: string[] = [],
  index = 0
const history: (string | Report | { command: string })[] = []
function add(message: string | Report) {
  history.push(message)
  renderChat()
}
function renderChat() {
  const bottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 10
  chat.replaceChildren()
  for (const item of history) {
    const card = document.createElement('article'),
      title = document.createElement('b')
    card.append(title)
    if (typeof item === 'string') {
      title.textContent = 'Bridge'
      card.append(item)
    } else if ('command' in item) {
      card.className = 'outgoing'
      title.textContent = 'You'
      card.append(item.command)
    } else {
      title.textContent = item.ref + ' · ' + item.ship.id + ' · Helm'
      card.append(item.text)
      if (item.answered) {
        card.className = 'done'
        card.append('\nAnswered · ' + item.answered)
      } else {
        card.append(document.createElement('br'))
        for (const reply of item.choices) {
          const button = document.createElement('button')
          button.textContent = reply
          button.onclick = () => {
            if (item.ship.report === item) submit(item.ref + ' ' + reply, true)
          }
          card.append(button)
        }
      }
    }
    chat.append(card)
  }
  if (bottom) chat.scrollTop = chat.scrollHeight
}
function paint() {
  draw(run, preview, hover)
}
function interpret() {
  const ref = input.value.match(/\bn\d+\b/i)?.[0].toUpperCase()
  if (!ref) binding = undefined
  else if (binding === undefined || (binding && binding.ref !== ref))
    binding = run.reports.find((r) => r.ref === ref) ?? null
  preview =
    ref && (!binding || binding.answered)
      ? {
          text: 'Report expired. Clear this draft and review the current request.',
        }
      : parse(run, input.value)
  target.decorate(preview)
  if (preview.overlay && !preview.commit && !/\bH\d/i.test(input.value))
    preview.missing = [preview.missing, 'H1–H' + cells.length].filter(Boolean).join(' · ')
  showHint(el('hint'), preview)
  el('orders').textContent = run.ships
    .filter((u) => u.queue.length || u.held)
    .map(
      (u) =>
        u.id +
        (u.held
          ? ' held · ' + u.id + ' resume'
          : u.report
            ? ' blocked'
            : u.recover
              ? ' recharging to ' + match.recoveryReserve
              : u.rest
                ? ' waiting'
                : '') +
        ' › ' +
        (u.interrupt ? [...u.interrupt, ...u.queue.slice(1)] : u.queue).map(describe).join(' → '),
    )
    .join('\n')
  paint()
}
function refresh() {
  history.push(...run.events.splice(0))
  el('phase').textContent = run.paused ? 'Paused' : 'Running'
  execute.textContent = run.paused ? 'Resume   E ↵' : 'Pause   Space'
  renderChat()
  interpret()
}
function restart(layout: Layout) {
  target.clear()
  run = new Run(layout)
  fraction = 0
  previous = performance.now()
  binding = undefined
  cycle = []
  input.value = ''
  menu.hidden = true
  hover = placement = undefined

  if (![...ms.options].some((o) => +o.value === layout.ms))
    ms.add(new Option((match.tickMs / layout.ms).toFixed(2) + '×', String(layout.ms)))
  ms.value = String(layout.ms)
  history.length = 0
  add(
    'Ready, Captain. Try S1 E 4 and press Enter. Space pauses. E resumes. Try S1 m H12 or S1 p H45.\n\nUse ! to replace an order. Energy is shown below each ship.',
  )
  refresh()
  input.focus()
}
function pause(value: boolean) {
  run.paused = value
  previous = performance.now()
  menu.hidden = true
  refresh()
  input.focus()
}
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (e.target !== document.body && (e.target !== input || input.value)) return
  e.preventDefault()
  if (!e.repeat) pause(!run.paused)
})
function submit(value: string, clicked = false) {
  input.focus()
  cycle = []
  const cmd = clicked ? parse(run, value) : preview
  if (cmd.execute || cmd.commit) history.push({ command: value.trim() })
  if (cmd.execute) {
    input.value = ''
    if (!run.paused) add('Simulation already running.')
    pause(false)
    return
  }
  if (!cmd.commit) {
    if (clicked) add(cmd.text)
    else interpret()
    return
  }
  const ack = cmd.commit()
  if (!clicked) {
    target.clear()
    input.value = ''
    binding = undefined
  }
  add(ack)
  refresh()
}
input.oninput = () => {
  target.clear()
  cycle = []
  interpret()
}
input.onkeydown = (e) => {
  if (e.isComposing) return
  if (e.key !== 'Tab') cycle = []
  {
    const result = target.move(e, input, preview, run)
    if (result !== undefined) {
      if (result) showHint(el('hint'), { ...preview, note: result })
      else interpret()
      return
    }
  }
  if (e.key === 'Enter' && e.repeat) e.preventDefault()
  if (e.key === 'Escape' && !e.isComposing && !e.repeat) {
    e.preventDefault()
    if (!input.value) el('restart').focus()
    else {
      input.value = ''
      input.dispatchEvent(new Event('input'))
    }
  }
  if (e.key === 'Tab') {
    e.preventDefault()
    if (e.shiftKey || e.repeat) return
    if (!cycle.length) {
      const prefix = input.value.match(/\b([hso]\d*|f|p|fo\w*|pa\w*)$/i)?.[0]
      if (prefix && (!preview.completion || preview.follow)) {
        const options = [
          'follow',
          'patrol',
          ...cells.map((p) => 'H' + (p.i + 1)),
          ...run.ships.filter((u) => !preview.follow || u !== preview.u).map((u) => u.id),
          ...run.layout.objectIds!,
        ]
        cycle = options
          .filter((t) => t.toLowerCase().startsWith(prefix.toLowerCase()))
          .map((t) => input.value.slice(0, -prefix.length) + t + ' ')
        index = 0
      }
    }
    if (!cycle.length && !preview.completion) return
    target.clear()
    input.value = cycle.length ? cycle[index++ % cycle.length] : preview.completion!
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
  if (confirm('Remove this sandbox and its saved playback settings?')) {
    restart(fresh())
    save(null, add)
  }
}
ms.onchange = () => {
  run.layout.ms = +ms.value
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
  const id = preview.overlay
    ? 'H' + (p.i + 1)
    : (ship?.id ?? (preview.follow && rock >= 0 ? run.layout.objectIds![rock] : undefined))
  if (!id) return
  const pos = input.selectionStart ?? 0
  const before = input.value.slice(0, pos)
  const partial = before.match(preview.overlay ? /\bh\d*$/i : preview.follow ? /\b[so]$/i : /$/)?.[0] ?? ''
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
  run.advance(n)
  if (run.events.length) refresh()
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
let warning = ''
restart(load((message) => (warning = message)))
if (warning) add(warning)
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
      overlay: preview.overlay ? cells.length : 0,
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
      preview: preview.text,
    }),
})
requestAnimationFrame(frame)
