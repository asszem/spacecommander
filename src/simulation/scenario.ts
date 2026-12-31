import { cells, distance, neighbors, random, type Cell } from '../board'
import { encodePower, decodePower, fleetPower } from './startingPower'
import { clustering, validScenario, type ScenarioSettings } from '../config'
import { identity } from './players'
import type { Layout, Run } from './sandbox'

// VC1 uses seven base-36 digits for the random seed and five for 25 bits
// of settings. Player slots are always enabled in roster order.
export function scenarioCode(seed: number, players: number, settings: ScenarioSettings) {
  const { minShips, maxShips, minRocks, maxRocks, equal } = settings
  const flags = ((players - 1) << 23) | (clustering.indexOf(settings.clustering) << 21) |
    (Number(equal) << 20) | (minShips << 16) | (maxShips << 12) | (minRocks << 6) | maxRocks
  return `VC2-${seed.toString(36).padStart(7, '0')}-${flags.toString(36).padStart(5, '0')}-${encodePower(settings)}`.toUpperCase()
}

export function decodeScenario(input: string, players: number) {
  const code = input.trim().toUpperCase()
  const parts = /^VC([12])-([A-Z0-9]{7})-([A-Z0-9]{5})(?:-([MI][.0-9-]+))?$/.exec(code)
  if (!parts || (parts[1] === '2') !== !!parts[4] || parseInt(parts[2], 36) > 0xffffffff) return
  const power = decodePower(parts[4])
  if (!power) return
  const flags = parseInt(parts[3], 36)
  if ((flags >> 23) + 1 !== players) return
  const settings = {
    ...power,
    minShips: (flags >> 16) & 15, maxShips: (flags >> 12) & 15,
    minRocks: (flags >> 6) & 63, maxRocks: flags & 63,
    clustering: clustering[(flags >> 21) & 3], equal: Boolean(flags & (1 << 20)),
  }
  if (validScenario(settings)) return { code, settings }
}

export function generateScenario(run: Run, input: string): Layout {
  const decoded = decodeScenario(input, run.players.length)
  if (!decoded) throw Error('Enter a valid scenario code for this player count.')
  const { code, settings: s } = decoded
  const roster = structuredClone(run.roster)
  const fleet: Layout['ships'] = []
  const rocks: number[] = []
  const free = new Set(cells)
  let draw = 0
  // Keep the board stream independent of the starting power settings.
  const boardSeed = 'VC1' + code.slice(3, 17)
  const roll = () => random(boardSeed, draw++)
  const count = (min: number, max: number) => min + Math.floor(roll() * (max - min + 1))
  const sizes = roster.players.map(() => count(s.minShips, s.maxShips))
  const totalRocks = count(s.minRocks, s.maxRocks)

  const totalShips = sizes.reduce((sum, size) => sum + (s.equal ? sizes[0] : size), 0)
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
      const candidates = Array.from(exits, p => ({
        p, score: roll() + neighbors[p.i].filter(n => free.has(n) && !exits.has(n)).length,
      }))
      reserve(candidates.sort((a, b) => b.score - a.score)[0].p)
    }
    if (exits.size < totalShips) throw Error('Reduce ship or asteroid counts to leave open routes.')
  }

  // Keep one connected region of empty space with an exit for every ship.
  function take(score: (p: Cell) => number, ship: boolean) {
    const ranked = Array.from(dense && ship ? exits : free, p => ({ p, score: score(p) + roll() }))
    ranked.sort((a, b) => b.score - a.score)
    const exit = (i: number) => neighbors[i].some(n => free.has(n))
    for (const { p } of ranked) {
      free.delete(p)
      if (dense) {
        exits.delete(p)
        return p
      }
      if ((!ship || exit(p.i)) && fleet.every(u => exit(u.i))) {
        const reached = new Set([free.values().next().value!])
        for (const cell of reached)
          for (const n of neighbors[cell.i]) if (free.has(n)) reached.add(n)
        if (reached.size === free.size) return p
      }
      free.add(p)
    }
    throw Error('No open route remains. Reduce ship or asteroid counts.')
  }

  for (const [index, player] of roster.players.entries()) {
    delete player.lastShip
    const opponents = fleet.map(u => cells[u.i])
    const separation = (p: Cell) => Math.min(...opponents.map(q => distance(p, q)))
    const power = fleetPower(boardSeed, s, index)
    const size = sizes[s.equal ? 0 : index]
    let anchor: Cell | undefined
    for (let n = 1; n <= size; n++) {
      const p = take(cell => {
        if (!anchor) return opponents.length ? separation(cell) : 0
        return (separation(cell) >= 3 ? cells.length : 0) - distance(cell, anchor) * .45
      }, true)
      anchor ??= p
      fleet.push({ owner: player.id, id: 'S' + n, i: p.i, ...power(n) })
    }
  }
  for (const player of roster.players)
    player.contacts = fleet.filter(u => u.owner !== player.id).map(identity)

  while (rocks.length < totalRocks) {
    const cluster = s.clustering === 'clustered' || (s.clustering === 'mixed' && roll() < .5)
    const rock = take(p => {
      const adjacent = neighbors[p.i].filter(n => rocks.includes(n.i)).length
      return cluster ? Number(adjacent > 0) + adjacent * .18 : -adjacent
    }, false)
    rocks.push(rock.i)
  }

  return { roster, ships: fleet, rocks, ms: run.layout.ms, seed: code }
}
