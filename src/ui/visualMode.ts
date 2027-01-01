import { cells, step, type Cell } from '../board'
import { match } from '../config'
import type { Run } from '../simulation/sandbox'

// The four corners of the keypad follow the diagonal edges of a hex.
const diagonals = new Map([['9', 1], ['7', 2], ['1', 4], ['3', 5]])
const cardinal = new Map([['4', 'h'], ['2', 'j'], ['8', 'k'], ['6', 'l']])

export function moveCursor(p: Cell, key: string) {
  const direction = diagonals.get(key)
  if (direction !== undefined) return step(p, direction) ?? p
  key = cardinal.get(key) ?? key
  const col = p.i % match.columns
  if (key === 'h' && col) return cells[p.i - 1]
  if (key === 'l' && col < match.columns - 1) return cells[p.i + 1]
  if (key === 'j') return cells[p.i + match.columns] ?? p
  if (key === 'k') return cells[p.i - match.columns] ?? p
  return p
}

export class VisualMode {
  cursor: Cell
  constructor(run: Run, readonly draft: string) {
    this.cursor = run.fleet[0]?.p ?? cells[Math.floor(cells.length / 2)]
  }

  lookup(run: Run, value: string) {
    const query = value.trim().toLowerCase().replace(/\s+/g, ' ')
    const rocks = run.rocks
    const entries = [
      ...run.ships.map(ship => {
        const id = run.label(ship)
        const name = ship.name?.toLowerCase()
        const names = [id.toLowerCase(), id.replace('S', 'Ship').replace('C', 'Contact').toLowerCase()]
        if (name) names.push(name, id[0].toLowerCase() + name)
        return { id, p: ship.p, names }
      }),
      ...run.objects.map((id, i) => ({ id, p: cells[rocks[i]], names: [id.toLowerCase(), 'object' + id.slice(1)] })),
    ]
    if (!query) return { lock: entries.find(entry => entry.p === this.cursor), matches: [] }
    const prefix = query.replace(/^(ship|contact|object|[sco])\s+/, '$1')
    const matches = /^[sco]$/.test(prefix)
      ? entries.filter(entry => entry.id.startsWith(prefix.toUpperCase()))
      : entries.filter(entry => entry.names.some(name => name.startsWith(prefix) || name.startsWith(query)))
    const exact = matches.filter(entry => entry.names.includes(prefix) || entry.names.includes(query))
    const lock = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : undefined
    return { lock, matches }
  }
}
