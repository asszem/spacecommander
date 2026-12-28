import './ui/style.css'
import './ui/responsive.css'
import { controls, match, view, type Setup } from './config'
import { init } from './simulation/state'
import { draw, position } from './rendering/effects'
import { at, canvas } from './rendering/arena'
import { describe } from './rendering/timeline'
import { sound, silence, unlock } from './audio/effects'
import { Player } from './ui/player'
import { bind, el } from './ui/input'
import { field, settings, setupFields, fresh, inspect, results, manual, legend } from './ui/panels'
import type { Context } from './commands/registry'
const p = new Player(),
  dialog = el('manual') as HTMLDialogElement
const c: Context = { p, owner: '', fleet: 'A', selected: [], ships: p.ships, help: () => dialog.showModal() }
let mode = 'setup',
  guide = false,
  muted = false,
  last = performance.now(),
  stamp = '',
  dirty = true
let history: string[] = [],
  lastEvents: import('./combat/resolve').Event[] = []
const input = bind(
  c,
  () => render(true),
  () => mode === 'play',
)
const transport = el('transport'),
  footer = document.querySelector('footer')!
function layout() {
  document.body.classList.toggle('playing', mode === 'play')
  el('panel').classList.remove('open')
  el('setup').hidden = mode !== 'setup'
  el('results').hidden = mode !== 'results'
  el('intel').hidden = transport.hidden = footer.hidden = mode !== 'play'
  el('legend').hidden = mode === 'play'
  el('panel').scrollTop = 0
  dirty = true
}
function preview() {
  try {
    const s = settings()
    p.state = init(s)
    legend(s)
    el('error').textContent = ''
    render(true)
  } catch (e) {
    el('error').textContent = String(e)
  }
}
function start(s: Setup, replay = false, owner = '') {
  unlock()
  input.reset()
  mode = 'play'
  p.start(s, replay)
  p.speed = 1
  c.owner = owner
  c.fleet = owner || 'A'
  c.selected = []
  history = []
  lastEvents = []
  stamp = ''
  legend(s)
  layout()
  ;(document.activeElement as HTMLElement)?.blur()
  last = performance.now()
  // Leave a full interval for opening orders.
  opening = 1
  render(true)
}
let opening = 0
function render(force = false) {
  c.ships = p.ships
  if (p.completed && p.completed.events !== lastEvents) {
    opening = 0
    lastEvents = p.completed.events
    history = [
      ...lastEvents
        .filter((e) => ['damage', 'heal', 'launch', 'refund', 'lost'].includes(e.kind))
        .map(describe)
        .reverse(),
      ...history,
    ].slice(0, 7)
  }
  const visible = p.frame?.events.filter((_, i) => p.times[i] <= p.t) ?? lastEvents
  const key = [p.state.tick, !!p.frame, visible.length, mode].join()
  if (mode === 'play' && (key !== stamp || force)) {
    input.prune()
    const recent =
      visible === lastEvents
        ? []
        : visible
            .filter((e) => ['damage', 'heal', 'launch', 'refund', 'lost'].includes(e.kind))
            .map(describe)
            .reverse()
    inspect(c, visible, [...recent, ...history].slice(0, 7))
    el('tick').textContent = 'T ' + (p.state.tick + Number(!!p.frame))
    el('pause').textContent =
      (p.paused ? '▶ Resume' : 'Ⅱ Pause') +
      ' · ' +
      (controls.keys.pause === ' ' ? 'Space' : controls.keys.pause.toUpperCase())
    el('pause').dataset.cmd = p.paused ? 'resume' : 'pause'
    field('step').disabled = !p.paused
    field('speed').value = String(p.speed)
    el('rate').textContent = p.speed + '×'
    el('echo').textContent = p.notice || '1–6 inspect · [ ] cycle ships · / console'
  }
  stamp = key
  if (force || dirty || el('status').dataset.paused !== String(p.paused)) {
    el('status').dataset.paused = String(p.paused)
    el('status').textContent =
      mode === 'setup'
        ? 'Preflight'
        : mode === 'results'
          ? 'Complete'
          : p.paused
            ? 'Paused'
            : p.replay
              ? 'Replay'
              : 'Live'
  }
  draw(c.ships, c.selected, guide, p.frame, p.t, p.times, p.speed)
  if (mode === 'play' && p.state.result) {
    mode = 'results'
    results(c)
    layout()
    el('new').focus()
    render(true)
  }
  dirty = false
}
function update(ms: number) {
  if (mode === 'play' && !p.paused && !document.hidden) {
    if (opening) {
      const part = Math.min(ms, (opening * match.tickMs) / p.speed)
      opening = Math.max(0, opening - (part * p.speed) / match.tickMs)
      ms -= part
    }
    if (ms > 0) p.update(ms)
    render()
  } else if (dirty) render(true)
}
function loop(now: number) {
  update(Math.max(0, Math.min(90, now - last)))
  last = now
  requestAnimationFrame(loop)
}
document.addEventListener('visibilitychange', () => {
  last = performance.now()
  silence()
})
window.onresize = () => render(true)
document.title = el('title').textContent = view.title
setupFields()
manual()
layout()
preview()
el('setup').oninput = preview
el('setup').onsubmit = (e) => {
  e.preventDefault()
  try {
    start(settings(), false, field('commander').value)
  } catch (err) {
    el('error').textContent = String(err)
  }
}
el('shuffle').onclick = () => {
  field('seed').value = fresh()
  preview()
}
el('help').querySelector('kbd')!.textContent = controls.keys.help
el('step').textContent = 'Step · ' + controls.keys.step
field('command').placeholder = 'Type a command  ' + controls.keys.console
el('help').onclick = c.help
el('close').onclick = () => dialog.close()
el('full').hidden = !document.fullscreenEnabled
el('full').onclick = () => {
  void (
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  ).catch(() => {
    el('full').hidden = true
  })
}
el('drawer').onclick = () => el('panel').classList.toggle('open')
el('guide').onclick = () => {
  guide = !guide
  el('guide').setAttribute('aria-pressed', String(guide))
  el('compass').hidden = !guide
  dirty = true
}
field('volume').value = String(view.volume)
function volume() {
  sound(!muted, +field('volume').value)
  el('sound').textContent = muted ? 'Muted' : 'Sound on'
}
el('sound').onclick = () => {
  unlock()
  muted = !muted
  volume()
}
field('volume').oninput = volume
field('speed').oninput = () => input.run('speed ' + field('speed').value)
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  if (b.dataset.cmd) {
    const cmd = b.dataset.cmd
    if (/^select [A-F]\d+$/.test(cmd)) input.toggle(cmd.slice(7), e.shiftKey)
    else input.run(cmd)
    if (e.detail) b.blur()
  }
  if (mode === 'results') {
    if (b.id === 'edit') {
      mode = 'setup'
      p.frame = undefined
      p.completed = undefined
      c.selected = []
      layout()
      preview()
      el('start').focus()
    }
    if (b.id === 'new') {
      field('seed').value = fresh()
      start({ ...p.state.setup, seed: field('seed').value })
    }
    if (b.id === 'same' || b.id === 'exact') start(p.state.setup, b.id === 'exact')
  }
})
canvas.onclick = (e) => {
  if (mode !== 'play') return
  const id = c.ships.find((a) => position(a, p.frame, p.t).i === at(e)?.i)?.id
  if (id) input.toggle(id, e.shiftKey)
}
document.addEventListener('keydown', (e) => {
  if (
    mode === 'setup' &&
    e.key === controls.keys.help &&
    !dialog.open &&
    !(e.target instanceof HTMLInputElement)
  )
    c.help()
})
Object.assign(window, {
  advanceTime(ms: number) {
    while (ms > 0) {
      update(Math.min(16, ms))
      ms -= 16
    }
  },
  render_game_to_text: () =>
    JSON.stringify({
      mode,
      tick: p.state.tick,
      t: p.t,
      paused: p.paused,
      speed: p.speed,
      replay: p.replay,
      owner: c.owner,
      selected: c.selected,
      notice: p.notice,
      result: p.state.result,
      coordinates: 'axial q east, r southeast, top left origin',
      ships: c.ships.map((u) => ({
        id: u.id,
        e: u.e,
        p: position(u, p.frame, p.t),
        policy: u.policy,
        tactic: u.choice?.tactic,
      })),
      fleets: (p.frame?.state ?? p.state).fleets,
    }),
})
requestAnimationFrame(loop)
