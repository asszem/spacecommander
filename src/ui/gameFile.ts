import { channelSender } from '../commands/comm'
import { match, view } from '../config'
import { decodeRun, encodeRun } from '../simulation/navigationSave'
import type { Run } from '../simulation/sandbox'
import type { CommandHistory } from './commandHistory'
import { validateLayout } from './layout'

type Settings = {
  preserve: boolean
  allowMouse?: boolean
  insertMode?: boolean
  assistant?: boolean
  hexes: boolean
  model: number
  channel: string
  fraction: number
}
type History = ReturnType<CommandHistory['snapshot']> & { owner: number }

export function encodeGame(run: Run, settings: Settings, history: (owner: number) => ReturnType<CommandHistory['snapshot']>) {
  return JSON.stringify({
    format: 'space-commander',
    version: 1,
    metadata: { savedAt: new Date().toISOString() },
    settings,
    histories: run.players.map(({ id }) => ({ owner: id, ...history(id) })),
    game: JSON.parse(encodeRun(run)),
  }, null, 2)
}

function check(condition: unknown): asserts condition {
  if (!condition) throw Error('Invalid Vim Commander save.')
}

export function decodeGame(raw: string, models: number) {
  const { format, version, settings, histories, game } = JSON.parse(raw)
  check(format === 'space-commander' && version === 1 && [10,11,14,15,match.version].includes(game.rules))
  check(settings.allowMouse === undefined || typeof settings.allowMouse === 'boolean')
  check(settings.insertMode === undefined || typeof settings.insertMode === 'boolean')
  check(settings.assistant === undefined || typeof settings.assistant === 'boolean')
  check(typeof settings.preserve === 'boolean' && typeof settings.hexes === 'boolean')
  check(Number.isInteger(settings.model) && settings.model >= 0 && settings.model <= models)
  check(typeof settings.channel === 'string' && Number.isFinite(settings.fraction) &&
    settings.fraction >= 0 && settings.fraction < 1)
  check(game.layout.roster && Array.isArray(game.layout.objectIds))
  validateLayout(game.layout)
  // The autosave reader also accepts older saves with missing histories.
  const crews = game.crews ?? [[game.layout.roster.active, game]]
  check(Array.isArray(crews) && crews.length === game.layout.roster.players.length)
  for (const [, crew] of crews)
    for (const key of ['history', 'unread', 'weaponAlerts', 'groups', 'operations', 'released'])
      check(Array.isArray(crew[key]))
  const run = decodeRun(JSON.stringify(game), game.layout)
  check(!settings.channel || channelSender(run, settings.channel))
  check(Array.isArray(histories) && histories.length === run.players.length)
  const owners = new Set(run.crews.keys())
  for (const { owner, entries, legacy } of histories) {
    check(owners.delete(owner) && Array.isArray(entries) && entries.length <= view.commandHistoryLimit)
    check(entries.every((entry: unknown) => typeof entry === 'string' && entry.trim()))
    check(Number.isInteger(legacy) && legacy >= 0 && legacy <= entries.length)
  }
  return { run, settings: settings as Settings, histories: histories as History[] }
}

export function gameFiles(models: number, snapshot: () => string, restore: (data: ReturnType<typeof decodeGame>) => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#load-dialog')!
  const input = dialog.querySelector<HTMLInputElement>('#game-file')!
  const confirm = dialog.querySelector<HTMLButtonElement>('#confirm-load')!
  const error = dialog.querySelector('[role=alert]')!
  const save = document.querySelector<HTMLDialogElement>('#save-dialog')!
  const name = save.querySelector('input')!
  const suffix = save.querySelector('#save-suffix')!.textContent!
  document.getElementById('save-game')!.onclick = () => {
    name.value = 'vim-commander-' + new Date().toISOString().slice(0, 10)
    name.setCustomValidity('')
    save.showModal()
    name.select()
  }
  save.querySelector<HTMLButtonElement>('#cancel-save')!.onclick = () => save.close()
  name.oninput = () => name.setCustomValidity('')
  save.querySelector('form')!.onsubmit = event => {
    event.preventDefault()
    const base = name.value.trim().replace(/(?:_sc-save\.json|\.json)+$/i, '').trim()
    if (!base || /[\\/:*?"<>|]/.test(base)) {
      name.setCustomValidity('Enter a file name without path separators or reserved characters.')
      name.reportValidity()
      return
    }
    const link = document.createElement('a')
    link.download = base + suffix
    link.href = URL.createObjectURL(new Blob([snapshot()], { type: 'application/json' }))
    link.click()
    save.close()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    document.getElementById('save-game')!.focus()
  }
  document.getElementById('load-game')!.onclick = () => {
    input.value = ''
    error.textContent = ''
    confirm.disabled = true
    dialog.showModal()
  }
  document.getElementById('cancel-load')!.onclick = () => dialog.close()
  input.onchange = () => {
    error.textContent = ''
    confirm.disabled = !input.files?.length
  }
  confirm.onclick = async () => {
    const file = input.files?.[0]
    if (!file) return
    confirm.disabled = true
    let data
    try {
      data = decodeGame(await file.text(), models)
    } catch {
      error.textContent = 'Could not load this file. Choose a valid, compatible Vim Commander JSON save. For older games, clear pending weapons and energy decisions in the original version and save again.'
      return
    }
    if (!dialog.open || input.files?.[0] !== file) return
    dialog.close()
    restore(data)
  }
  return () => dialog.open || save.open
}
