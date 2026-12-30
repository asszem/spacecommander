import { fireAmount } from '../simulation/weaponOrders'
import type { Pilot } from '../simulation/sandbox'
import { prefixLength } from './prefix'

// Escape and command parsing use the same boundaries. S alone still means Ship or South.
export function firePower(input: string) {
  const marker = prefixLength(input, 'Power')
  const tail = input.slice(marker).trimStart()
  const label = /^st/i.test(tail) ? 'Stored charge' : 'Full'
  const length = prefixLength(tail, label)
  const amount = /^\d+%?/.exec(tail)?.[0] ?? ''
  if (!marker && !length && !amount) return
  const rest = tail.slice(length || amount.length).replace(/^[\s-]+/, '')
  return { marker, tail, value: length ? label : amount, rest }
}

export function fireSummary(ships: Pilot[], power?: string, estimate = (u: Pilot) => u.charge) {
  const charge = ships.map((u) => u.id + ' has ' + u.charge + ' stored.').join(' ')
  if (ships.length < 2) return charge
  const value = !power || power === 'Full' || power === 'Stored charge' ? 'stored' : power
  let total = 0
  for (const ship of ships) {
    const available = estimate(ship)
    const amount = fireAmount(available, value)
    if (amount <= 0 || amount > available) return charge
    total += amount
  }
  return charge + ' Total potential damage' + (power ? '' : ' at full power') + ' is ' + total + '.'
}

// A suffix can follow a ship ID or its optional power. Full and directions
// remain unambiguous in the power and target positions.
export function focusSuffix(args: string) {
  const match =
    /^(.*((?:s(?:h(?:ip?)?)?|c)\s*\d+)(?:\s*p(?:o(?:w(?:er?)?)?)?\s*(?:\d+%?|f(?:u(?:ll?)?)?))?)\s*(f.*)$/i.exec(
      args,
    )
  if (!match) return
  const [, before, id, suffix] = match
  const target = id
    .toUpperCase()
    .replace(/^SH(?:IP?)?/, 'S')
    .replace(/\s/g, '')
  return { before, target, suffix }
}
