import { el } from './input'
import { canvas, world } from '../rendering/arena'
import { hit, actions } from '../rendering/actions'
import type { Context } from '../commands/registry'
import { silence } from '../audio/effects'
export function help(c: Context, change: (on: boolean) => void) {
  const tip = el('tip'),
    btn = el('explore')
  let on = false
  const hints: Record<string, string> = {
    players: 'Choose 2–6 competing fleets.',
    ships: 'Start each fleet with 1–10 ships.',
    energy: 'Starting life and spending budget, 1–500 per ship.',
    limit: 'After this many ticks the match ends in stalemate.',
    commander: 'Select a fleet for Command speed or spectate at Watch speed.',
    surplus: 'Pierce continues beyond a kill. Refund returns unused power to surviving donors.',
    adaptive: 'Adaptive profiles learn from damage and pooled kills during this match.',
    presets: 'Choose a starting doctrine for each fleet.',
    retry: 'Restore the identical scenario and clear orders.',
    nextLesson: 'Press N to continue after completing the goal.',
    leave: 'Return to setup without keeping practice orders.',
    place: 'Add or remove a ship from the sandbox starting layout.',
    scope: 'Shows which fleet accepts your orders.',
    echo: 'Latest command and its effective tick.',
    tick: 'Current decision number. A paused boundary retains its last action.',
    status: 'Playback state for the current battle.',
    intel: 'Fleet doctrine sets shared priorities. Ship tactics bias individual actions.',
    exit: 'Stop this simulation and return to battle setup.',
    explore: 'Explore safely. Escape exits and restores playback.',
    help: 'Open the Field Manual and practice lessons.',
    speed: 'Adjust only the active playback profile.',
    rate: 'Reset this profile to 1×.',
    batch: 'While paused, advance all events at the next execution timestamp.',
    orders: 'Choose a ship course or prepare its weapon. A new course replaces the previous one.',
    trace: 'Inspect the current or most recently completed Execution Phase.',
    reports: 'Select a reported ship or focus your fleet on it.',
    step: 'Period finishes one tick and pauses. Shift+Space starts execution or finishes it immediately.',
    pause: 'Space toggles playback.',
    sound: 'Toggle battle effects.',
    volume: 'Set audio gain.',
    full: 'Toggle fullscreen.',
    guide: 'Show compass and connected ally links.',
    drawer: 'Show fleet telemetry.',
    roster: 'Energy totals sum all living ships. Select a fleet with 1–6.',
    inspection: 'Inspect a ship and its accepted decision. Shift-click toggles membership.',
    analysis: 'Compare candidate scores, weights and learning adjustments.',
    planning: 'Manual waits for Execute tick. Zero runs unattended.',
    duration: 'Real seconds per complete execution. A change preserves progress.',
    execute: 'Lock decisions once and run this tick.',
    expand: 'Resize the command console.',
    past: 'Inspect recorded decisions without changing the map.',
    command: 'Type / to focus. Tab completes, Enter submits and Escape exits.',
    seed: 'Same seed and settings reproduce the opening.',
    shuffle: 'Generate a different seed.',
    start: 'Start the configured battle.',
    practice: 'Learn using real AI decisions.',
    advanced: 'Change starting reserves, learning, surplus and doctrine.',
    exact: 'Replay recorded orders read-only.',
    same: 'Restart without orders.',
    new: 'Keep settings and roll a new seed.',
    edit: 'Return to setup.',
    lesson: 'Practice independently. Retry restores the initial positions and policies.',
    transport: 'Current decision tick and playback controls.',
    quick: 'Set a preference for the commanded selection.',
    map: 'Select ships to see accepted actions. Solid fleet beams attack. Segmented beams transfer energy.',
  }
  function toggle() {
    on = !on
    change(on)
    silence()
    btn.setAttribute('aria-pressed', String(on))
    document.body.classList.toggle('explore', on)
    tip.hidden = true
    document.querySelector('[aria-describedby=tip]')?.removeAttribute('aria-describedby')
  }
  btn.onclick = toggle
  function show(e: Event) {
    if (!on) return
    const target = e.target as HTMLElement
    const b = target.closest<HTMLElement>('button,input,select,summary,[id]') ?? target
    const id = target === canvas && e instanceof MouseEvent ? hit(world(e)) : b.dataset.ship
    const u = c.ships.find((a) => a.id === id)
    const title =
      b.id === 'roster'
        ? 'Fleet telemetry'
        : u
          ? u.id + ' · ' + u.e + ' available · ' + u.charge + ' weapon charge'
          : b.getAttribute('aria-label') ||
            b.closest('label')?.textContent ||
            b.innerText?.slice(0, 42) ||
            'Tactical map'
    const text = b.matches(':disabled')
      ? 'Unavailable until the lesson goal is met or a living fleet is selected.'
      : u
        ? actions(
            c.p.frame ?? c.p.completed,
            u.id,
            c.p.frame?.events.filter((_, i) => c.p.times[i] <= c.p.t),
          )
            .map((a) => a.label)
            .join(' · ') || 'Awaiting first decision'
        : hints[b.id] ||
          b.dataset.hint ||
          hints[b.closest('[id]:not(button,input,select)')?.id ?? ''] ||
          b.dataset.cmd ||
          'Adjust this setting before starting the battle.'
    tip.replaceChildren()
    const strong = document.createElement('strong')
    strong.textContent = title
    tip.append(strong, document.createElement('br'), text)
    tip.hidden = false
    document.querySelector('[aria-describedby=tip]')?.removeAttribute('aria-describedby')
    b.setAttribute('aria-describedby', 'tip')
    const r = b.getBoundingClientRect(),
      x = e instanceof MouseEvent ? e.clientX : r.left,
      y = e instanceof MouseEvent ? e.clientY : r.bottom
    tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 5, x + 14)) + 'px'
    tip.style.top =
      Math.max(4, y + tip.offsetHeight + 20 > innerHeight ? y - tip.offsetHeight - 16 : y + 16) + 'px'
  }
  document.addEventListener('mousemove', show)
  document.addEventListener('focusin', show)
  for (const type of ['click', 'pointerdown', 'keydown', 'beforeinput', 'submit'])
    window.addEventListener(
      type,
      (e) => {
        if (!on || el('manual').matches('[open]')) return
        if (e instanceof KeyboardEvent && e.key === 'Escape') {
          toggle()
          e.stopImmediatePropagation()
          return
        }
        if (e instanceof KeyboardEvent && ['Tab', 'PageUp', 'PageDown', '?'].includes(e.key)) return
        if (
          (e.target as HTMLElement).closest('#help,#explore') &&
          (!(e instanceof KeyboardEvent) || ['Enter', ' '].includes(e.key))
        )
          return
        e.preventDefault()
        e.stopImmediatePropagation()
      },
      true,
    )
  return () => {
    if (on) toggle()
  }
}
