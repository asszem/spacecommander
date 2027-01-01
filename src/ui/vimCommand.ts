const commands = [
  { label: ':source', button: 'restart', text: 'Restart this scenario from its starting layout.' },
  { label: ':quit', button: '', text: 'E37: The game is not saved. Use :w to save or :q! to quit without saving.' },
  { label: ':quit!', button: 'new', text: 'Quit without saving and start a new game.' },
  { label: ':write', button: 'save-game', text: 'Open the Save game dialog.' },
  { label: ':edit', button: 'load-game', text: 'Open the Load game dialog to choose a saved game.' },
]

export function vimCommand(value: string) {
  const word = value.toLowerCase().replace(/\s/g, '')
  if (!/^:[qwes][a-z]*!?$/.test(word)) return
  const force = word.endsWith('!')
  const prefix = force ? word.slice(0, -1) : word
  return commands.find(({ label }) => label.endsWith('!') === force && label.startsWith(prefix))
}
