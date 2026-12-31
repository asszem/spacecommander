import { outcome } from '../ai/commander'
import type { Player } from '../simulation/players'
import type { Run } from '../simulation/sandbox'
import { luminance } from '../rendering/arena'
import './commanders.css'

export function modeButton(player: Player, toggle: (id: number) => void) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'control-mode'
  const ai = player.control === 'ai'
  const icon = ai
    ? '<rect x="4" y="6" width="16" height="14" rx="4"/><path d="M12 6V2M10 2h4M1 11v4m22-4v4M9 11v2m6-2v2m-5 4h4"/>'
    : '<path d="M12 6a3 3 0 0 0-6-1 4 4 0 0 0-3 6 5 5 0 0 0 2 8 4 4 0 0 0 7 0V6a3 3 0 0 1 6-1 4 4 0 0 1 3 6 5 5 0 0 1-2 8 4 4 0 0 1-7 0M6 5q0 3 2 3m10-3q0 3-2 3M5 19q-1-4 3-5m11 5q1-4-3-5M9 11q3 0 3 3 0-3 3-3"/>'
  button.innerHTML =
    '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="' +
    (ai ? '#60efcf' : '#f4bcdc') +
    '" stroke-width="1.8" stroke-linecap="round">' +
    icon +
    '</svg>'
  button.title =
    player.name + (ai ? ' is AI controlled. Switch to Human.' : ' is Human controlled. Switch to AI.')
  button.setAttribute('aria-label', button.title)
  button.onclick = (event) => {
    event.stopPropagation()
    toggle(player.id)
  }
  return button
}

const tabs = document.getElementById('fleets')!
const inspector = document.querySelector<HTMLDetailsElement>('#inspector')!
const result = document.getElementById('outcome')!
let previous = ''
export function showCommanders(run: Run, watch: (id: number) => void, toggle: (id: number) => void, spectator = false) {
  inspector.hidden = spectator
  const owners = new Set(run.ships.map(ship => ship.owner))
  const key = JSON.stringify([
    spectator ? null : run.active,
    run.players.map((p) => [p.id, p.name, p.color, p.control, owners.has(p.id), run.crews.get(p.id)!.unread.size]),
  ])
  if (key !== previous) {
    previous = key
    const focused = [...tabs.querySelectorAll('button')].findIndex((b) => b === document.activeElement)
    tabs.replaceChildren(
      ...run.players.map((player) => {
        const pair = document.createElement('div')
        const name = document.createElement('button')
        const count = spectator ? 0 : run.crews.get(player.id)!.unread.size
        name.title = player.name + (count ? ' · ' + count + ' unread alerts' : '')
        name.disabled = !owners.has(player.id) && !(spectator && owners.size === 0)
        if (name.disabled) name.title += ' · No ships on the field'
        const label = document.createElement('span')
        label.textContent = (count ? '● ' : '') + player.name
        name.append(label)
        name.setAttribute('aria-label', name.title)
        name.setAttribute('aria-pressed', String(!spectator && player.id === run.active))
        name.onclick = () => watch(player.id)
        name.style.color = player.color
        const light = luminance(player.color)
        if (light < 0.175) label.style.backgroundColor = '#fff'
        const mode = modeButton(player, toggle)
        mode.querySelector('svg')!.setAttribute('stroke', player.color)
        mode.style.backgroundColor = label.style.backgroundColor
        pair.append(mode, name)
        return pair
      }),
    )
    tabs.querySelectorAll('button')[focused]?.focus()
    tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const winner = outcome(run)
  result.hidden = winner === undefined
  result.textContent =
    winner === 'draw'
      ? 'Mutual destruction'
      : winner
        ? run.players.find((p) => p.id === winner)!.name + ' wins'
        : ''
  inspector.ontoggle = () => inspect(run)
  inspect(run)
}

export function inspect(run: Run) {
  if (inspector.hidden || !inspector.open) return
  const s = run.crew.commander
  inspector.querySelector('output')!.textContent = [
    run.player.name + (run.player.control === 'ai' ? ' · Phase 0 · Destroy enemy ships' : ' · Human'),
    ...run.fleet.map(
      (u) =>
        u.id +
        ' · ' +
        (u.weapons[0]?.target || u.queue[0]?.follow || 'No target') +
        ' · ' +
        (u.report ? 'alert' : u.weapons.length ? 'aiming' : (u.action?.kind ?? 'idle')),
    ),
    s?.reason,
    s?.planned && (s.draft ? 'Typing ' : 'Planning ') + s.planned,
  ]
    .filter(Boolean)
    .join('\n')
}
