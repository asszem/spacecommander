import { cells, distance, neighbors, random, type Cell } from '../board'
import {
  encodeBalance,
  decodeBalance,
  encodePower,
  decodePower,
  fleetPower,
  legacyPower,
} from './startingPower'
import {
  selectedBalance,
  uniformBalance,
  match,
  clustering,
  shipCount,
  validScenario,
  type ScenarioSettings,
} from '../config'
import { identity } from './players'
import type { Layout, Run } from './sandbox'

export function scenarioCode(
  seed: number,
  players: number,
  settings: ScenarioSettings,
  balance = selectedBalance(),
) {
  const flags =
    ((players - 1) << 23) |
    (clustering.indexOf(settings.clustering) << 21) |
    (settings.minRocks << 6) |
    settings.maxRocks
  return `VC7-${seed.toString(36).padStart(7, '0')}-${flags.toString(36).padStart(5, '0')}-${encodePower(settings)}B${encodeBalance(balance)}`.toUpperCase()
}

export function decodeScenario(input: string, players: number) {
  const code = input.trim().toUpperCase()
  const parts = /^VC([1234567])-([A-Z0-9]{7})-([A-Z0-9]{5})(?:-([MI.,0-9-]+))?(?:B([.0-9-]+))?$/.exec(code)
  if (!parts || (parts[1] === '1') !== !parts[4] || parseInt(parts[2], 36) > 0xffffffff) return
  if ((parts[1] === '7') !== !!parts[5]) return
  const balance = parts[5] ? decodeBalance(parts[5]) : uniformBalance()
  if (!balance) return
  const flags = parseInt(parts[3], 36)
  if ((flags >> 23) + 1 !== players) return
  const fixed = Number(parts[1]) >= 3
  const types = fixed
    ? decodePower(parts[4], Number(parts[1]) >= 5 ? players : 1, Number(parts[1]) >= 6)
    : match.scenario.types
  if (!types || (fixed && flags & 0x1ff000)) return
  const settings = {
    types,
    minRocks: (flags >> 6) & 63,
    maxRocks: flags & 63,
    clustering: clustering[(flags >> 21) & 3],
  }
  if (!validScenario(settings)) return
  if (fixed) {
    // VC3 stored values by row, before Fighter replaced the old lineup.
    if (parts[1] === '3') {
      const names = ['Scout', 'Frigate', 'Destroyer', 'Cruiser']
      if (types.length !== names.length || types.some((t) => t.energy > 100 || t.maxCharge > 20)) return
      types.forEach((t, i) => {
        t.name = names[i]
      })
    }
    return { code, balance, settings }
  }
  const power = legacyPower(parts[4])
  const min = (flags >> 16) & 15,
    max = (flags >> 12) & 15
  if (power && min && min <= max)
    return { code, balance, settings, legacy: { power, min, max, equal: Boolean(flags & (1 << 20)) } }
}

export function generateScenario(run: Run, input: string): Layout {
  const decoded = decodeScenario(input, run.players.length)
  if (!decoded) throw Error('Enter a valid scenario code for this player count.')
  const { code, settings: s, legacy } = decoded
  const roster = structuredClone(run.roster)
  const fleet: Layout['ships'] = []
  const rocks: number[] = []
  const free = new Set(cells)
  let draw = 0
  // Keep the board stream independent of the starting power settings.
  const boardSeed = 'VC1' + code.slice(3, 17)
  const roll = () => random(boardSeed, draw++)
  const count = (min: number, max: number) => min + Math.floor(roll() * (max - min + 1))
  const sizes = roster.players.map((_, slot) =>
    legacy ? count(legacy.min, legacy.max) : s.types.reduce((sum, t) => sum + shipCount(t, slot), 0),
  )
  const totalRocks = count(s.minRocks, s.maxRocks)

  const totalShips = sizes.reduce((sum, size) => sum + (legacy?.equal ? sizes[0] : size), 0)
  const openCount = cells.length - totalShips - totalRocks
  const dense = openCount < cells.length / 2
  // On crowded boards reserve connected corridors first. Grow toward the
  // largest number of new neighboring hexes so every ship can have an exit.
  const exits = new Set<Cell>()
  if (dense) {
    const reserve = (p: Cell) => {
      free.delete(p)
      exits.delete(p)
      for (const n of neighbors[p.i]) if (free.has(n)) exits.add(n)
    }
    reserve(cells[count(0, cells.length - 1)])
    for (let i = 1; i < openCount; i++) {
      const candidates = Array.from(exits, (p) => ({
        p,
        score: roll() + neighbors[p.i].filter((n) => free.has(n) && !exits.has(n)).length,
      }))
      reserve(candidates.sort((a, b) => b.score - a.score)[0].p)
    }
    if (exits.size < totalShips) throw Error('Reduce ship or asteroid counts to leave open routes.')
  }

  // Keep one connected region of empty space with an exit for every ship.
  function take(score: (p: Cell) => number, ship: boolean) {
    const ranked = Array.from(dense && ship ? exits : free, (p) => ({ p, score: score(p) + roll() }))
    ranked.sort((a, b) => b.score - a.score)
    const exit = (i: number) => neighbors[i].some((n) => free.has(n))
    for (const { p } of ranked) {
      free.delete(p)
      if (dense) {
        exits.delete(p)
        return p
      }
      if ((!ship || exit(p.i)) && fleet.every((u) => exit(u.i))) {
        const reached = new Set([free.values().next().value!])
        for (const cell of reached) for (const n of neighbors[cell.i]) if (free.has(n)) reached.add(n)
        if (reached.size === free.size) return p
      }
      free.add(p)
    }
    throw Error('No open route remains. Reduce ship or asteroid counts.')
  }

  for (const [index, player] of roster.players.entries()) {
    delete player.lastShip
    const opponents = fleet.map((u) => cells[u.i])
    const separation = (p: Cell) => Math.min(...opponents.map((q) => distance(p, q)))
    const power = fleetPower(boardSeed, s, index, legacy?.power)
    const size = sizes[legacy?.equal ? 0 : index]
    let anchor: Cell | undefined
    for (let n = 1; n <= size; n++) {
      const p = take((cell) => {
        if (!anchor) return opponents.length ? separation(cell) : 0
        return (separation(cell) >= 3 ? cells.length : 0) - distance(cell, anchor) * 0.45
      }, true)
      anchor ??= p
      fleet.push({ owner: player.id, id: 'S' + n, i: p.i, ...power(n) })
    }
  }
  for (const player of roster.players)
    player.contacts = fleet.filter((u) => u.owner !== player.id).map(identity)

  while (rocks.length < totalRocks) {
    const cluster = s.clustering === 'clustered' || (s.clustering === 'mixed' && roll() < 0.5)
    const rock = take((p) => {
      const adjacent = neighbors[p.i].filter((n) => rocks.includes(n.i)).length
      return cluster ? Number(adjacent > 0) + adjacent * 0.18 : -adjacent
    }, false)
    rocks.push(rock.i)
  }

  return { balance: decoded.balance, roster, ships: fleet, rocks, ms: run.layout.ms, seed: code }
}
