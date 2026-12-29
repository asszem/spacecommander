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

export function queueArgument(input: string) {
  if (!input) return ''
  if (isPrefix(input, 'Next')) return 'Next'
  const match = /^(\d+)[ -]*([a-z]*)$/i.exec(input)
  if (!match) return
  const [, position, action] = match
  if (!action) return position
  const name = ['Execute', 'Delete'].find((label) => isPrefix(action, label))
  if (name) return position + ' ' + name
}
