import { tintIds } from './tint'

export function showHistory(entries: string[], scope?: string) {
  const dialog = document.querySelector<HTMLDialogElement>('#history-dialog')!
  const list = dialog.querySelector('ol')!
  dialog.querySelector('span')!.textContent = scope ? 'History · ' + scope : 'Command history'
  list.replaceChildren(...entries.reverse().map(command => {
    const row = document.createElement('li')
    row.textContent = command
    tintIds(row, true)
    return row
  }))
  dialog.querySelector('p')!.hidden = !!entries.length
  dialog.querySelector('button')!.onclick = () => dialog.close()
  dialog.onkeydown = event => {
    if (event.key.toLowerCase() === 'x') {
      event.preventDefault()
      dialog.close()
    }
  }
  dialog.showModal()
  list.scrollTop = 0
  list.focus()
}
