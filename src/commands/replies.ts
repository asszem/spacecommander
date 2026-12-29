const labels = new Map([
  ['recharge', 'Recharge and resume'],
  ['remain', 'Remain at position'],
  ['cancel', 'Cancel order'],
  ['navigate', 'Find way'],
])

export function replyLabel(command: string) {
  return labels.get(command.toLowerCase()) ?? command
}

export function replyCommand(input: string) {
  return input.replace(/^((?:a\d+(?:\s+s\d+)?|s\d+)\s+)(.+)$/, (_, address, phrase) => {
    for (const [command, label] of labels)
      if (label.toLowerCase() === phrase) return address + command
    return input
  })
}
