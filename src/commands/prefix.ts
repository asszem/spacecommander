// Return the consumed characters, leaving IDs, names and other arguments untouched.
// Spaces between words in a command label are optional.
export function prefixLength(input: string, label: string) {
  let index = 0
  for (const letter of label.toLowerCase()) {
    if (letter === ' ') {
      while (/[\s-]/.test(input[index] ?? '')) index++
    } else if (input[index]?.toLowerCase() === letter) index++
    else break
  }
  return index
}

export function isPrefix(input: string, label: string) {
  return !!input && label.toLowerCase().replaceAll(' ', '').startsWith(input.toLowerCase().replace(/\s/g, ''))
}

export function queueArgument(input: string, navigation: boolean) {
  if (!input) return ''
  if (isPrefix(input, 'Next')) return 'Next'
  const match = /^(\d+)(?:[ -]*([a-z]+)(?:\s*(\d+))?)?$/i.exec(input)
  if (!match) return
  const [, position, action, target] = match
  if (!action) return position
  const actions = navigation ? ['Execute', 'Delete', 'Top', 'Bottom', 'Swap'] : ['Execute', 'Delete']
  const name = actions.find((label) => isPrefix(action, label))
  if (target) return name === 'Swap' ? position + ' Swap ' + target : undefined
  if (name) return position + ' ' + name
}
