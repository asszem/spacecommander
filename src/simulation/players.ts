import type { Commander } from '../ai/commander'
import { playerNameLength, view } from '../config'
import type { Operation } from './groupOperations'
import type { BridgeMessage } from './obstruction'
import type { Layout, Pilot, Report } from './sandbox'

export type Player = { control?: 'human' | 'ai'; id: number; name: string; color: string; contacts: string[]; lastShip?: number }
export type DisabledSlot = { index: number; name: string; color: string }
export type Roster = { namedSlots?: boolean; disabled?: DisabledSlot[]; active: number; next: number; players: Player[] }
export type Message =
  | string
  | Report
  | { command: string; recognized?: string[]; recipient?: string; switchId?: number }
  | (BridgeMessage & { guide?: { heading: string; rows: string[] }[]; playerName?: string })
export class Crew {
  commander?: Commander
  human?: { draft: string; channel: string; alerts: [string, number][] }
  // A null entry selects built-in targeting. A missing entry stays deleted.
  aliases = new Map<string, string | null>([['H', null], ['F', null]])
  groups = new Map<string, { name: string; members: string[] }>()
  operations = new Map<string, Operation>()
  released = new Map<string, number>()
  weaponAlerts: Report[] = []
  events: (Report | string | BridgeMessage)[] = []
  history: Message[] = []
  unread = new Set<Report>()
}

export function identity(ship: { id: string; owner?: number }) {
  // Preserve pre-007 arrival keys and seeded results for the original fleet.
  return (ship.owner ?? 1) === 1 ? ship.id : ship.id + '@' + ship.owner
}

export const foldName = (name: string) => name.trim().normalize('NFC').toLowerCase()

export function playerError(players: Player[], name: string, color: string, id?: number) {
  const { min, max } = playerNameLength
  if (typeof name === 'string' && (name.trim().length < min || name.trim().length > max))
    return `Player names must be ${min}–${max} characters long.`
  return storedPlayerError(players, name, color, id)
}

// Existing saves can contain names chosen before the length limit.
function storedPlayerError(players: Player[], name: string, color: string, id?: number) {
  if (typeof name !== 'string' || !name.trim()) return 'Enter a player name.'
  if (/[,!\r\n]|(?:^|\s)rename$/i.test(name.trim())) return 'Avoid commas, ! and a final word of rename.'
  if (players.some((p) => p.id !== id && foldName(p.name) === foldName(name)))
    return 'That player name is already in use.'
  if (typeof color !== 'string' || !/^#[a-f0-9]{6}$/i.test(color)) return 'Choose a color.'
  if (players.some((p) => p.id !== id && p.color.toLowerCase() === color.toLowerCase()))
    return 'Another player already uses that color.'
}

export function suggestColor(players: Pick<Player, 'color'>[]) {
  const used = new Set(players.map((p) => p.color.toLowerCase()))
  for (const color of view.colors) if (!used.has(color.toLowerCase())) return color
  throw Error('No unused setup color.')
}

export function initialRoster(): Roster {
  return { namedSlots: true, active: 1, next: 2, players: [{ id: 1, name: view.playerNames[0], color: view.colors[0], contacts: [] }] }
}

export function identityOwner(key: string) {
  return Number(key.split('@')[1] ?? 1)
}

export function validateRoster(layout: Layout) {
  const roster = layout.roster ?? initialRoster()
  const { players, next, active } = roster
  const invalid = () => {
    throw Error('Invalid player roster or ship registry.')
  }
  if (!Number.isSafeInteger(next) || !Array.isArray(players)) invalid()
  if (roster.namedSlots !== undefined && typeof roster.namedSlots !== 'boolean') invalid()
  if (roster.disabled !== undefined) {
    const slots = roster.disabled
    if (!Array.isArray(slots) || new Set(slots.map(s => s.index)).size !== slots.length) invalid()
    for (const slot of slots)
      if (!Number.isInteger(slot.index) || slot.index < 0 || slot.index >= 4 ||
        storedPlayerError([], slot.name, slot.color)) invalid()
  }
  const owners = new Set(players.map((p) => p.id))
  if (
    !owners.has(active) ||
    owners.size !== players.length ||
    layout.ships.some((s) => !owners.has(s.owner ?? 1))
  )
    invalid()
  for (const p of players) {
    if (
      (p.control !== undefined && p.control !== 'human' && p.control !== 'ai') ||
      !Number.isSafeInteger(p.id) ||
      p.id < 1 ||
      p.id >= next ||
      p.name !== p.name.trim() ||
      storedPlayerError(players, p.name, p.color, p.id) ||
      !Array.isArray(p.contacts) ||
      new Set(p.contacts).size !== p.contacts.length
    )
      invalid()
    let number = 0
    const expected: string[] = []
    for (const ship of layout.ships) {
      if ((ship.owner ?? 1) !== p.id) expected.push(identity(ship))
      else {
        const n = Number(ship.id.slice(1))
        if (!Number.isSafeInteger(n) || ship.id !== 'S' + n || n <= number ||
          (p.lastShip === undefined && n !== number + 1)) invalid()
        number = n
      }
    }
    if (p.lastShip !== undefined && (!Number.isSafeInteger(p.lastShip) || p.lastShip < number)) invalid()
    // A removed fleet leaves reserved contact numbers. Never accept a key that
    // could refer to a future player or change the order of surviving contacts.
    let index = 0
    for (const uid of p.contacts) {
      const owner = identityOwner(uid)
      if (!/^S[1-9]\d*(?:@[1-9]\d*)?$/.test(uid) || owner >= next) invalid()
      if (!owners.has(owner)) continue
      if (expected[index] === uid) index++
      else {
        const source = players.find(player => player.id === owner)!
        if (owner === p.id || !source.lastShip || parseInt(uid.slice(1)) > source.lastShip ||
          expected.includes(uid)) invalid()
      }
    }
    if (index !== expected.length) invalid()
  }
  return roster
}

export class Players {
  readonly crews = new Map<number, Crew>()
  readonly roster: Roster
  ships: Pilot[] = []
  constructor(public layout: Layout) {
    this.roster = layout.roster ??= initialRoster()
    for (const p of this.players) this.crews.set(p.id, new Crew())
  }
  get players() {
    return this.roster.players
  }
  get active() {
    return this.roster.active
  }
  get player() {
    return this.players.find((p) => p.id === this.active)!
  }
  get crew() {
    return this.crews.get(this.active)!
  }
  get groups() {
    return this.crew.groups
  }
  get operations() {
    return this.crew.operations
  }
  get released() {
    return this.crew.released
  }
  get events() {
    return this.crew.events
  }
  get fleet() {
    return this.ships.filter((u) => u.owner === this.active)
  }
  get contacts() {
    return this.ships.filter((u) => u.owner !== this.active).map((u) => this.label(u))
  }
  get reports() {
    return this.alerts(this.active)
  }
  alerts(owner: number) {
    return [...this.crews.get(owner)!.weaponAlerts, ...new Set(this.ships.flatMap((u) => (u.owner === owner && u.report ? [u.report] : [])))]
  }
  label(ship: Pilot, observer = this.active) {
    if (ship.owner === observer) return ship.id
    return 'C' + (this.players.find((p) => p.id === observer)!.contacts.indexOf(identity(ship)) + 1)
  }
  targetKey(id: string, owner = this.active) {
    if (/^C[1-9]\d*$/.test(id))
      return this.players.find((p) => p.id === owner)!.contacts[Number(id.slice(1)) - 1]
    if (/^S\d+$/.test(id)) return identity({ id, owner })
    if (/^O\d+$/.test(id)) return id
  }
  switchTo(id: number) {
    if (!this.crews.has(id)) throw Error('Unknown player.')
    this.roster.active = id
    this.crew.unread.clear()
  }
  editPlayer(name: string, color: string, id?: number) {
    const error = playerError(this.players, name, color, id)
    if (error) throw Error(error)
    name = name.trim()
    if (id !== undefined) {
      const player = this.players.find((p) => p.id === id)
      if (!player) throw Error('Unknown player.')
      return Object.assign(player, { name, color })
    }
    const player = { id: this.roster.next++, name, color, contacts: this.layout.ships.map(identity) }
    this.players.push(player)
    this.crews.set(player.id, new Crew())
    return player
  }
}
