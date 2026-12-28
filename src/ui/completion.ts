import { cells } from '../board'
import { headings, hex, type Run } from '../simulation/sandbox'
import type { Preview } from '../commands/sandbox'

const actions = ['move', 'patrol', 'follow', 'status', 'help']
const directions = headings.slice(0, 8)
const matches = (word: string, prefix: string) => word.toLowerCase().startsWith(prefix.toLowerCase())

export function choices(run: Run, input: string, preview: Preview): string[] {
  const prefix = input.match(/[a-z0-9]+$/i)?.[0] ?? ''
  const base = input.slice(0, input.length - prefix.length)
  const words = base.toLowerCase().replace(/!/g, '').trim().split(/\s+/)
  const ship = run.ships.find(
    (u) => words.includes(u.id.toLowerCase()) || words.includes('ship' + u.id.slice(1)),
  )
  const report = run.reports.find((r) => words.includes(r.ref.toLowerCase()))
  const follow = words.some((w) => /^(f|follow)$/.test(w))
  const patrol = words.some((w) => /^(p|patrol)$/.test(w))
  const move = words.some((w) => /^(m|move)$/.test(w))
  const complete = (options: string[]) => options.filter((t) => matches(t, prefix)).map((t) => base + t + ' ')
  if (preview.completion && prefix && !follow && (!report || /^n\d+$/i.test(prefix)))
    return [preview.completion]
  if (words.includes('status') || words.includes('help'))
    return complete([...run.ships.map((u) => u.id), 'XO', 'FO'])
  if (words.includes('xo') || words.includes('fo')) return complete(['status', 'help'])
  if (report) return complete(report.choices.map((c) => c.toLowerCase()))
  if (!ship) {
    const ids = run.ships.map((u) => u.id)
    if (!prefix) return complete(ids)
    return complete([...ids, ...actions, 'XO', 'FO', 'execute', ...run.reports.map((r) => r.ref)])
  }
  if (
    follow &&
    (words.some((w) => /^o\d+$/.test(w)) || words.filter((w) => /^s(?:hip)?\d+$/.test(w)).length > 1)
  )
    return []
  if (follow)
    return complete([...run.ships.filter((u) => u !== ship).map((u) => u.id), ...run.layout.objectIds!])
  if (patrol || move || /^h/i.test(prefix)) {
    if (move && words.some((w) => /^h\d+$/.test(w))) return []
    if (move && words.some((w) => directions.includes(w) || /^(ne?|nw|s|se|sw|w|e)$/.test(w)))
      return preview.commit && preview.completion ? [preview.completion] : []
    const locations = cells.filter((p) => !run.layout.rocks.includes(p.i)).map(hex)
    return complete(
      move
        ? [
            ...directions,
            ...run.ships.filter((u) => u !== ship).map((u) => u.id),
            ...run.layout.objectIds!,
            ...locations,
          ]
        : locations,
    )
  }
  if (words.some((w) => directions.includes(w) || /^(ne?|nw|s|se|sw|w|e)$/.test(w)))
    return preview.commit && preview.completion ? [preview.completion] : []
  const replies = ship.report?.choices.map((c) => c.toLowerCase()) ?? (ship.queue.length ? ['stop'] : [])
  if (ship.held) replies.push('resume')
  if (!prefix && preview.commit && preview.completion) return [preview.completion]
  return complete([...actions, ...replies, ...(prefix ? directions : [])])
}
