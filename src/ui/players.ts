import { view } from '../config'
import { playerError } from '../simulation/players'
import { setupSlots, toggleSlot, editHex, moveObject } from '../simulation/setup'
import { setupBoard } from './setupBoard'
import type { Run } from '../simulation/sandbox'
import { backdrop } from '../rendering/arena'
import { tint } from './tint'
import './players.css'
import './setup.css'
const chat = document.querySelector<HTMLElement>('#chat')!
const selector = document.querySelector<HTMLSelectElement>('#crew')!
export const placementOwner = document.querySelector<HTMLSelectElement>('#placement-owner')!

export function showRoster(run: Run) {
  function options(list: HTMLSelectElement, alerts: boolean) {
    list.replaceChildren(
      ...run.players.map((player) => {
        const unread = alerts && run.crews.get(player.id)!.unread.size
        const option = new Option(player.name + (unread ? ' · ' + unread + ' unread' : ''), String(player.id))
        tint(option, player.color)
        return option
      }),
    )
    list.value = String(run.active)
    tint(list, run.player.color)
  }
  chat.style.setProperty('--crew-color', run.player.color)
  options(selector, true)
  if (placementOwner.parentElement!.hidden) options(placementOwner, false)
  placementOwner.hidden = run.players.length === 1
  placementOwner.onchange = () =>
    tint(placementOwner, run.players.find((p) => p.id === +placementOwner.value)!.color)
}

export function playerControls(
  current: () => Run,
  change: (id: number) => void,
  pause: () => void,
  edited: (removed?: number) => void,
  closed: () => void,
  paint: () => void,
) {
  const button = document.querySelector<HTMLButtonElement>('#players')!
  const panel = document.getElementById('setup')!
  const list = panel.querySelector('#roster')!
  const error = panel.querySelector<HTMLElement>('[role=alert]')!
  const rock = panel.querySelector<HTMLButtonElement>('#asteroids')!
  const board = setupBoard(current, paint, place)
  const header = document.querySelector('header')!
  let owner: number | null
  selector.onchange = () => change(+selector.value)

  function update() {
    const run = current()
    rock.setAttribute('aria-pressed', String(owner === null))
    rock.querySelector('span')!.textContent = String(run.rocks.length)
    for (const card of list.querySelectorAll<HTMLElement>('.setup-card')) {
      const id = Number(card.dataset.owner)
      const tool = card.querySelector('button')!
      tool.setAttribute('aria-pressed', String(owner === id))
      const count = run.ships.filter((u) => u.owner === id).length
      tool.querySelector('span')!.textContent = count + (count === 1 ? ' ship' : ' ships')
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
    setupSlots(run).forEach((slot, index) => {
      const id = 'id' in slot ? slot.id : undefined
      const title = 'Player ' + (index + 1)
      const card = document.createElement('div')
      card.className = 'setup-card'
      card.innerHTML = `
        <button type="button">${title}${id === run.active ? ' · Active' : ''}<span></span></button>
        <label><input type="checkbox" role="switch" aria-label="Enable ${title}" /> Enabled</label>
        <input type="text" aria-label="${title} name" autocomplete="off" />
        <div class="palette" role="radiogroup" aria-label="${title} color"></div>`
      const tool = card.querySelector('button')!
      const [enabled, name] = card.querySelectorAll('input')
      enabled.checked = !!id
      enabled.disabled = !!id && run.players.length === 1
      if (enabled.disabled) {
        enabled.parentElement!.title = 'At least one player must remain enabled.'
        enabled.setAttribute('aria-description', enabled.parentElement!.title)
      }
      tool.disabled = !id
      if (id) {
        card.dataset.owner = String(id)
        card.onclick = (e) => {
          if (!(e.target as Element).closest('input,label,.palette')) select(id)
        }
      }
      const palette = card.querySelector('.palette')!
      name.style.borderLeftColor = slot.color
      for (const swatch of view.colors) {
        const radio = document.createElement('input')
        radio.type = 'radio'
        radio.name = 'color-' + index
        radio.value = swatch
        radio.title = swatch
        radio.setAttribute('aria-label', swatch)
        radio.checked = swatch.toLowerCase() === slot.color.toLowerCase()
        radio.style.backgroundColor = swatch
        radio.style.color = backdrop(swatch)
        radio.onchange = () => {
          if (playerError(run.players, slot.name, swatch, id)) {
            error.textContent = 'Another player already uses that color.'
            for (const option of palette.querySelectorAll('input'))
              option.checked = option.value.toLowerCase() === slot.color.toLowerCase()
            return
          }
          slot.color = swatch
          name.style.borderLeftColor = swatch
          error.textContent = ''
          edited()
          if (card.classList.contains('invalid')) commit()
        }
        palette.append(radio)
      }
      name.value = slot.name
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
      enabled.onchange = () => {
        enabled.checked = !!id
        if (!commit() || list.querySelector('.invalid')) return
        if (id) {
          const live = run.ships.filter((s) => s.owner === id).length
          const starts = run.layout.ships.filter((s) => (s.owner ?? 1) === id).length
          const crew = run.crews.get(id)!
          if (
            (starts || crew.groups.size || crew.history.length > 1 || crew.aliases.size !== 2) &&
            !confirm(
              `Disable ${slot.name}? This permanently removes ${live} live ships, ${starts} starting ships, ${crew.groups.size} groups, orders and private history.`,
            )
          )
            return
        }
        toggleSlot(run, index)
        if (owner === id) owner = run.active
        edited(id)
        render()
        list.querySelectorAll<HTMLInputElement>('[role=switch]')[index]?.focus()
      }
      list.append(card)
    })
    update()
  }

  function place(i: number, remove: boolean, from?: number) {
    const problem = from === undefined ? editHex(current(), i, owner, remove) : moveObject(current(), from, i)
    error.textContent = problem ?? ''
    if (!problem) {
      edited()
      update()
    }
  }

  rock.onclick = () => select(null)
  function open() {
    pause()
    panel.hidden = false
    document.body.classList.add('editing-map')
    header.inert = true
    button.setAttribute('aria-expanded', 'true')
    owner = current().active
    board.setActive(true)
    error.textContent = ''
    render()
    edited()
    panel.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus()
  }
  function close() {
    if (panel.hidden) return
    const invalid = list.querySelector<HTMLInputElement>('.invalid input[type=text]')
    if (invalid) {
      invalid.focus()
      invalid.dispatchEvent(new Event('change'))
      return
    }
    board.setActive(false)
    panel.hidden = true
    header.inert = false
    button.setAttribute('aria-expanded', 'false')
    document.body.classList.remove('editing-map')
    closed()
  }
  button.onclick = open
  panel.querySelector<HTMLButtonElement>('#close-setup')!.onclick = close
  window.addEventListener('keydown', (e) => {
    if (!panel.hidden && e.key === 'Escape' && !e.isComposing) {
      e.preventDefault()
      if (e.target instanceof HTMLInputElement) e.target.blur()
      close()
    }
  })
  return {
    open,
    remove: board.remove,
    get preview() { return board.preview(owner) },
    get active() {
      return !panel.hidden
    },
  }
}
