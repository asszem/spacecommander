import { matchAddress, type Address } from './groupAddress'
import { actionOrder, separateTokens, shipNamePrefix } from './spacing'
import type { Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export function shipNames(run: Run) {
  return new Map(run.fleet.map((u) => [u.id, u.name ?? '']))
}

function shipSuffix(body: string) {
  if ('comm'.startsWith(body.toLowerCase())) return true
  if(/^(?:n(?:avigation|[tfpsrq])|w(?:eapons|[fcdq]|$)|m(?:anagement|[arcdnl])|ff)/i.test(body))return true
  const verb = separateTokens(body).trim().split(/\s+/)[0].toLowerCase()
  return /^(?:f|follow|m|move)s/i.test(body) || actionOrder(false).some((action) => action.startsWith(verb)) ||
    /^(?:!|q(?:ueue)?(?:n(?:ext)?|\d+[ed]?)?|a\d+|g\d+|leave|l|name|n|[ns][ew]?|[ew]|north(?:east|west)?|south(?:east|west)?|east|west|wait|navigate|recharge|remain|cancel)!?$/i.test(verb)
}

function resolve(input: string, names: Map<string, string>, target = false): Address {
  const prefix = /^\s*(?:ship(?=\s)|s)[\s-]*/i.exec(input)
  const rest = prefix && input.slice(prefix[0].length).trimEnd()
  if (!rest || /^\d/.test(rest) || /^(?:ship$|status\b|stop\b)/i.test(input.trim())) return { command: input }
  return matchAddress(input, rest, [...names], target ? (tail) => tail === '!' : shipSuffix)
}

export function shipAddress(input: string, names: Map<string, string>): Address {
  const urgent = input.match(/^\s*!\s*/)?.[0] ?? ''
  const address = resolve(input.slice(urgent.length), names)
  const command = urgent + address.command
  if (address.matches) return withPrefix(urgent, address)
  // Keep free-form names intact. Only resolve arguments in ship target positions.
  const target = /^(\s*!?\s*(?:s(?:hip)?\d+|g\d+)\s*(?:follow|move|f|m|add|a)\s*)(s\D.*)$/i.exec(command)
  if (target && !/^south(?:east|west)?(?:\s*\d+)?!?\s*$/i.test(target[2]))
    return withPrefix(target[1], resolve(target[2], names, true))
  return { command }
}

function withPrefix(prefix: string, address: Address): Address {
  return {
    command: prefix + address.command,
    matches: address.matches?.map(({ label, value }) => ({ label, value: prefix + value })),
  }
}

export function renameShip(run: Run, names: Map<string, string>, input: string): Preview | undefined {
  const match = shipNamePrefix.exec(input)
  if (!match) return
  const id = 'S' + match[1].match(/\d+/)![0]
  const u = run.fleet.find((ship) => ship.id === id)
  if (!u) return { text: id + ' is unavailable.' }
  const name = input.slice(match[0].length).trim()
  if (!name || [...name].length > 20) return { u, text: 'Enter a ship name of 1–20 characters.' }
  names.set(id, name)
  return {
    u,
    text: `${id} · Name '${name}'`,
    commit: () => {
      u.name = name
      return `Captain, ${id} is now called '${name}'.`
    },
  }
}
