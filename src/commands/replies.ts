const labels = new Map([
  ['recharge', 'Recharge and resume'],
  ['remain', 'Stay at position'],
  ['cancel', 'Cancel order'],
  ['navigate', 'Find way'],
])

export function replyLabel(command: string) {
  return labels.get(command.toLowerCase()) ?? command
}

const commands = new Map(
  [...labels].map(([command, label]) => [label.toLowerCase().replaceAll(' ', '_'), command]),
)

export function replyTitle(command: string) {
  return replyLabel(command).replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

// Keep previous command history usable after the label change.
commands.set('remain_at_position', 'remain')
commands.set('stay', 'remain')

// Join only known reply phrases, leaving native input editing and other commands untouched.
export function tokenizeReply(input: string) {
  return input.replace(/^((?:a\d+(?:\s+s\d+)?|s(?:hip)?\d+)\s+)(.+)$/, (_, address, phrase) => {
    const token = phrase.replace(/\s+/g, '_')
    return commands.has(token) ? address + token : input
  })
}

export function replyCommand(token: string) {
  return commands.get(token) ?? token
}
