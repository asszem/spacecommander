import { commentator } from './commentary'
import { scenarioControls } from './scenario'
import { modeButton } from './commanders'
import { playerNameLength } from '../config'
import { playerPortrait } from '../rendering/kavics'
import { colorFan } from './colorFan'
import { playerError } from '../simulation/players'
import { editHex, moveObject } from '../simulation/setup'
import { setupBoard } from './setupBoard'
import type { Layout, Run } from '../simulation/sandbox'
import { tint } from './tint'
import './players.css'
import './setup.css'
const chat = document.querySelector<HTMLElement>('#chat')!
const profile = document.querySelector<HTMLElement>('#crew')!
export const placementOwner = document.querySelector<HTMLSelectElement>('#placement-owner')!

export function showRoster(run: Run, spectator = false) {
  const speaker = spectator ? commentator : run.player
  const avatar = spectator ? commentator : playerPortrait(run.roster, run.active)
  const image = document.querySelector<HTMLImageElement>('.crew-avatar img')!
  if (image.src !== avatar.url) image.src = avatar.url
  profile.textContent = speaker.name
  profile.parentElement!.style.setProperty('--profile-color', speaker.color)
  chat.style.setProperty('--crew-color', speaker.color)
  if (placementOwner.parentElement!.hidden) {
    placementOwner.replaceChildren(...run.players.map(player => {
      const option = new Option(player.name, String(player.id))
      tint(option, player.color)
      return option
    }))
    placementOwner.value = String(run.active)
    tint(placementOwner, run.player.color)
  }
  placementOwner.hidden = run.players.length === 1
  placementOwner.onchange = () =>
    tint(placementOwner, run.players.find((p) => p.id === +placementOwner.value)!.color)
}

export function playerControls(
  current: () => Run,
  pause: () => void,
  edited: () => void,
  closed: (resume: boolean) => void,
  paint: () => void,
  toggle: (owner: number) => void,
  replace: (layout: Layout) => void,
) {
  const button = document.querySelector<HTMLButtonElement>('#players')!
  const panel = document.getElementById('setup')!
  const list = panel.querySelector('#roster')!
  const error = panel.querySelector<HTMLElement>('[role=alert]')!
  const rock = panel.querySelector<HTMLButtonElement>('#asteroids')!
  const board = setupBoard(current, paint, place)
  const inactiveControls = document.querySelectorAll<HTMLElement>('header #speed, header .game-actions > :not(#players)')
  let owner: number | null | undefined

  function update() {
    const run = current()
    panel.classList.toggle('needs-ships', run.ships.length === 0)
    rock.setAttribute('aria-pressed', String(owner === null))
    rock.querySelector('span')!.textContent = String(run.rocks.length)
    for (const card of list.querySelectorAll<HTMLElement>('.setup-card')) {
      const id = Number(card.dataset.owner)
      const tool = card.querySelector('button')!
      tool.setAttribute('aria-pressed', String(owner === id))
      const count = run.ships.filter((u) => u.owner === id).length
      card.querySelector('span')!.textContent = count + (count === 1 ? ' ship' : ' ships')
    }
  }

  function select(id: number | null) {
    owner = id
    paint()
    error.textContent = ''
    update()
  }

  function render() {
    const run = current()
    list.replaceChildren()
    run.players.forEach((slot, index) => {
      const id = slot.id
      const title = 'Player ' + (index + 1)
      const card = document.createElement('div')
      card.className = 'setup-card'
      card.innerHTML = `
        <button type="button"><img src="${playerPortrait(run.roster, id).url}" alt="" /></button><span></span>
        <div class="player-details">
          <div class="palette"></div>
          <input type="text" aria-label="${title} name" autocomplete="off" />
        </div>`
      const tool = card.querySelector('button')!
      const name = card.querySelector('input')!
      function mode() {
        const button = modeButton(slot, owner => {
          toggle(owner)
          const next = mode()
          button.replaceWith(next)
          next.focus()
        })
        return button
      }
      name.before(mode())
      name.minLength = playerNameLength.min
      name.maxLength = playerNameLength.max
      name.style.setProperty('--name-width', name.maxLength + 'ch')
      card.style.setProperty('--player-color', slot.color)
      card.dataset.owner = String(id)
      card.onclick = (e) => {
        if (!(e.target as Element).closest('input,.palette')) select(id)
      }
      colorFan(card.querySelector<HTMLElement>('.palette')!, title, () => slot.color,
        color => run.players.some(p => p.id !== id && p.color.toLowerCase() === color.toLowerCase()),
        color => {
          slot.color = color
          scenario.refreshPlayers()
          card.style.setProperty('--player-color', color)
          error.textContent = ''
          edited()
          if (card.classList.contains('invalid')) commit()
        })
      name.value = slot.name
      tool.setAttribute('aria-label', slot.name)
      function commit() {
        const problem = playerError(run.players, name.value, slot.color, id)
        if (problem) {
          error.textContent = problem
          card.classList.add('invalid')
          return false
        }
        card.classList.remove('invalid')
        error.textContent = ''
        name.value = name.value.trim()
        if (name.value !== slot.name) {
          slot.name = name.value
          scenario.refreshPlayers()
          name.previousElementSibling!.replaceWith(mode())
          tool.setAttribute('aria-label', slot.name)
          edited()
        }
        return true
      }
      name.onchange = commit
      name.oninput = () => {
        if (card.classList.contains('invalid')) {
          card.classList.remove('invalid')
          error.textContent = ''
        }
      }
      name.onkeydown = (e) => {
        if (e.key === 'Enter') commit()
      }
      list.append(card)
    })
    update()
  }

  function place(i: number, remove: boolean, from?: number) {
    if (owner === undefined && !remove && from === undefined) {
      error.textContent = 'Select a player or Asteroids before placing an object.'
      return
    }
    if (!remove && from === undefined && owner != null && !scenario.validPlacement()) return
    const problem = from === undefined ? editHex(current(), i, owner ?? null, remove, scenario.selected) : moveObject(current(), from, i)
    error.textContent = problem ?? ''
    if (!problem) {
      edited()
      scenario.modified()
      update()
    }
  }

  const scenario = scenarioControls(current, layout => {
    replace(layout)
    render()
    edited()
  }, error)
  rock.onclick = () => select(null)
  function open() {
    pause()
    panel.hidden = false
    document.body.classList.add('editing-map')
    for (const control of inactiveControls) control.inert = true
    button.setAttribute('aria-expanded', 'true')
    owner = undefined
    board.setActive(true)
    error.textContent = ''
    render()
    scenario.open()
    edited()
    panel.focus({ preventScroll: true })
    panel.querySelector('#setup-tools')!.scrollTop = 0
  }
  function close(resume = false) {
    if (panel.hidden) return
    const invalid = list.querySelector<HTMLInputElement>('.invalid input[type=text]')
    if (invalid) {
      invalid.focus()
      invalid.dispatchEvent(new Event('change'))
      return
    }
    dismiss()
    closed(resume)
  }
  function dismiss() {
    board.setActive(false)
    panel.hidden = true
    for (const control of inactiveControls) control.inert = false
    button.setAttribute('aria-expanded', 'false')
    document.body.classList.remove('editing-map')
  }
  button.onclick = () => panel.hidden ? open() : close()
  window.addEventListener('keydown', (e) => {
    if (!panel.hidden && !document.querySelector('dialog[open]') && e.key === 'Escape' && !e.isComposing) {
      e.preventDefault()
      if (e.target instanceof HTMLInputElement) e.target.blur()
      close()
    }
  })
  return {
    open, dismiss, resume: () => close(true),
    get preview() { return { ...board.preview(owner), type: scenario.selected.name } },
    get active() {
      return !panel.hidden
    },
  }
}
