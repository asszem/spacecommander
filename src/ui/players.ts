import { playerError, suggestColor, type Player } from '../simulation/players'
import type { Run } from '../simulation/sandbox'
import { tint } from './tint'
import './players.css'

const dialog = document.querySelector<HTMLDialogElement>('#players-dialog')!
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
  pause: (paused: boolean) => void,
  edited: (removed?: number) => void,
) {
  const button = document.querySelector<HTMLButtonElement>('#players')!
  const list = dialog.querySelector('#roster')!
  const form = dialog.querySelector('form')!
  const name = form.querySelector<HTMLInputElement>('#player-name')!
  const color = form.querySelector<HTMLInputElement>('#player-color')!
  const error = form.querySelector('[role=alert]')!
  const heading = form.querySelector('h3')!
  const cancel = form.querySelector<HTMLButtonElement>('[type=button]')!
  const save = form.querySelector<HTMLButtonElement>('[type=submit]')!
  let editing: Player | undefined
  let paused: boolean

  selector.onchange = () => change(+selector.value)
  function edit(player?: Player) {
    editing = player
    heading.textContent = player ? 'Edit player' : 'Add player'
    save.textContent = player ? 'Save changes' : 'Add player'
    cancel.hidden = !player
    name.value = player?.name ?? ''
    color.value = player?.color ?? suggestColor(current().players)
    error.textContent = ''
    name.select()
    name.focus()
  }
  function render() {
    const run = current()
    list.replaceChildren(
      ...run.players.map((player) => {
        const row = document.createElement('div')
        const title = document.createElement('b')
        title.textContent = player.name
        tint(title, player.color)
        const count = run.ships.filter((u) => u.owner === player.id).length
        const stats = document.createElement('span')
        stats.textContent =
          (run.active === player.id ? 'Active · ' : '') + count + (count === 1 ? ' ship' : ' ships')
        const modify = document.createElement('button')
        modify.textContent = 'Edit'
        modify.onclick = () => edit(player)
        const remove = document.createElement('button')
        remove.textContent = 'Remove'
        remove.disabled = run.players.length === 1
        remove.onclick = () => {
          const groups = run.crews.get(player.id)!.groups.size
          const starts = run.layout.ships.filter((s) => (s.owner ?? 1) === player.id).length
          if (
            !confirm(
              `Remove ${player.name}? This deletes ${count} live ships, ${starts} starting ships, ${groups} groups, all orders and private messages. Restart cannot undo this.`,
            )
          )
            return
          run.removePlayer(player.id)
          edited(player.id)
          render()
        }
        row.append(title, stats, modify, remove)
        return row
      }),
    )
    edit()
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    const run = current()
    const problem = playerError(run.players, name.value, color.value, editing?.id)
    if (problem) {
      error.textContent = problem
      return
    }
    run.editPlayer(name.value, color.value, editing?.id)
    edited()
    render()
  }
  cancel.onclick = () => edit()
  button.onclick = () => {
    paused = current().paused
    pause(true)
    dialog.showModal()
    render()
  }
  dialog.querySelector('button')!.onclick = () => dialog.close()
  dialog.onclose = () => {
    pause(paused)
    button.focus()
  }
}
