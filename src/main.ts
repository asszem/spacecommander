import { exchange } from './simulation/exchange'
import { bridge, prepareBridge } from './ui/bridge'
import { help } from './ui/help'
import { lessons } from './ui/lessons'
import './ui/style.css'
import './ui/responsive.css'
import { controls, defaults, match, view, type Setup } from './config'
import { init } from './simulation/state'
import { draw, position } from './rendering/effects'
import { gestures } from './ui/gestures'
import './ui/console.css'
import { consoleUI } from './ui/console'
import { selection } from './ui/selection'
import { sound, silence, unlock } from './audio/effects'
import { Player } from './ui/player'
import { bind, el } from './ui/input'
import { field, settings, setupFields, fresh, inspect, results, manual, legend } from './ui/panels'
import type { Context } from './commands/registry'
let exploring = false
const p = new Player(),
  dialog = el('manual') as HTMLDialogElement
const c: Context = { p, owner: '', fleet: 'A', selected: [], ships: p.ships, help: () => dialog.showModal() }
let mode = 'setup',
  guide = false,
  muted = false,
  last = performance.now(),
  stamp = '',
  dirty = true
const input = bind(
  c,
  () => render(true),
  () => mode === 'play',
)
const tactical = consoleUI(c, input.run, () => render(true))
const transport = el('transport'),
  footer = document.querySelector('footer')!
function layout() {
  document.body.classList.toggle('playing', mode === 'play')
  el('panel').classList.remove('open')
  el('playback').hidden = mode !== 'play'
  el('exit').hidden = mode !== 'play' || p.drill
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
  p.drill = p.single = false
  unlock()
  input.reset()
  mode = 'play'
  p.start(s, replay)
  c.owner = owner
  c.fleet = owner || 'A'
  c.selected = []
  c.kind = 'none'
  tactical.reset()
  stamp = ''
  legend(s)
  layout()
  ;(document.activeElement as HTMLElement)?.blur()
  last = performance.now()
  // Leave a full interval for opening orders.
  opening = p.development ? 0 : 1
  render(true)
}
let opening = 0
function render(force = false) {
  p.profile = c.owner ? 'command' : 'watch'
  c.ships = p.ships
  if (p.drill) legend(p.state.setup)
  if (p.completed) opening = 0
  const visible = p.frame?.events.filter((_, i) => p.times[i] <= p.t) ?? p.completed?.events ?? []
  if (mode === 'play') tactical.clock()
  // The board and panel consume the same atomic prefix.
  const key = [
    p.paused,
    p.state.tick,
    !!p.frame,
    visible.length,
    el('timeline').hidden ? Math.floor(p.t * 12) : p.offset,
    mode,
  ].join()
  if (mode === 'play' && (key !== stamp || force)) {
    input.prune()
    course.update()
    tactical.update(visible)
    bridge(c, visible)
    inspect(c, visible)
    el('tick').textContent = 'T ' + (p.state.tick + 1)
    el('pause').innerHTML = (p.paused ? '▶ Resume' : 'Ⅱ Pause') + ' <kbd>Space</kbd>'
    el('pause').dataset.cmd = p.paused ? 'resume' : 'pause'
    field('step').disabled = false
    field('speed').value = String(p.speed)
    el('rate').textContent = (c.owner ? 'Command' : 'Watch') + ' · ' + p.speed + '×'
    el('echo').textContent = p.notice || '1–6 inspect · J K cycle ships · / console'
  }
  stamp = key
  if (force || dirty || mode === 'play' || el('status').dataset.paused !== String(p.paused)) {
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
              : p.development && !p.frame && p.planning < 0
                ? 'Waiting'
                : 'Live'
  }
  draw(c.ships, selection(c), guide, p.frame, p.t, p.times, p.speed, p.completed)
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
  if (
    mode === 'play' &&
    !exploring &&
    !dialog.open &&
    !p.paused &&
    !document.hidden &&
    !(p.development && !p.frame && p.planning < 0)
  ) {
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
prepareBridge(input.run, () => render(true))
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
el('step').innerHTML = 'Step <kbd>.</kbd>'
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
    if (e.detail && b.dataset.ship) (document.activeElement as HTMLElement)?.blur()
    else if (e.detail) b.blur()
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
gestures(
  c,
  () => mode === 'play' && !exploring,
  () => render(true),
  input.toggle,
)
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
    while (ms > 0 && mode === 'play') {
      update(Math.min(ms > 5000 ? 200 : 16, ms))
      ms -= ms > 5000 ? 200 : 16
    }
  },
  render_game_to_text: () =>
    JSON.stringify({
      mode,
      tick: p.state.tick,
      t: p.t,
      offset: p.offset,
      phase: p.frame ? 'Execution Phase' : 'Command Phase',
      pending: p.log.filter((o) => o.tick >= p.next),
      paused: p.paused,
      speed: p.speed,
      replay: p.replay,
      owner: c.owner,
      kind: c.kind,
      selected: selection(c),
      notice: p.notice,
      result: p.state.result,
      coordinates: 'axial q east, r southeast, top left origin',
      ships: c.ships.map((u) => ({
        id: u.id,
        e: u.e,
        charge: u.charge,
        nav: u.nav,
        status: u.status,
        p: position(u, p.frame, p.t),
        policy: u.policy,
        tactic: u.choice?.tactic,
      })),
      fleets: p.frame?.committed ?? p.state.fleets,
    }),
})
const endHelp = help(c, (on) => {
  exploring = on
  dirty = true
})
const course = lessons(
  c,
  () => {
    start(defaults)
    opening = 0
    dirty = true
  },
  returnToSetup,
  () => input.run('step'),
)
function returnToSetup() {
  input.reset()
  mode = 'setup'
  p.frame = p.completed = undefined
  p.pause(true)
  p.log = []
  p.replay = false
  c.owner = ''
  c.selected = []
  layout()
  preview()
  el('start').focus()
}
el('exit').onclick = returnToSetup
function practice() {
  endHelp()
  dialog.close()
  course.open(0)
}
el('practice').onclick = practice
dialog.insertAdjacentHTML('beforeend', '<button id=learn>Practice lessons</button>')
el('learn').onclick = practice
requestAnimationFrame(loop)
if (view.developmentPlayback && ['?fixture=exchange', '?fixture=interruption'].includes(location.search)) {
  start(defaults, false, 'A')
  p.state = exchange()
  if (location.search.endsWith('interruption')) p.state.ships[0].e = 16
  render(true)
}
