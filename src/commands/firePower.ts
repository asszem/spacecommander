import { prefixLength } from './prefix'

// Escape and command parsing use the same boundaries. S alone still means Ship or South.
export function firePower(input: string) {
  const marker = prefixLength(input, 'Power')
  const tail = input.slice(marker).trimStart()
  const label = /^st/i.test(tail) ? 'Stored charge' : 'Maximum'
  const length = prefixLength(tail, label)
  const amount = /^\d+%?/.exec(tail)?.[0] ?? ''
  if (!marker && !length && !amount) return
  const rest = tail.slice(length || amount.length).replace(/^[\s-]+/, '')
  return { marker, tail, value: length ? label : amount, rest }
}
