import { direct, suggestions, labels } from './direct'
import { controls, ai, tactics, doctrines } from '../config'
import type { Order, Ship } from '../simulation/state'
import { groups } from '../board'
import type { Player } from '../ui/player'
export type Context = {
  p: Player
  fleet: string
  kind?: 'fleet' | 'formation' | 'individual' | 'multi' | 'none'
  selected: string[]
  owner: string
  ships: Ship[]
  help: () => void
}
type Arg = 'fleet' | 'rival' | 'unit' | 'units' | 'doctrine' | 'tactic' | 'percent' | 'speed'
type Verb =
  | 'control'
  | 'select'
  | 'fleet'
  | 'ship'
  | 'selected'
  | 'spectate'
  | 'pause'
  | 'resume'
  | 'batch'
  | 'step'
  | 'speed'
  | 'help'
type Token = Verb | Order['field'] | 'group' | `:${Arg}`
type Spec = {
  example: string
  label: string
  args: Token[]
  run: (c: Context, args: string[]) => string
}
export const living = (c: Context) => [...new Set(c.ships.map((u) => u.id[0]))]
const words = (s: string) => s.trim().toLowerCase().split(/\s+/)
export function select(c: Context, f: string, ids: string[] = [], formation = false) {
  c.kind =
    ids.length > 1 ? (formation ? 'formation' : 'multi') : ids.length ? 'individual' : f ? 'fleet' : 'none'
  c.fleet = f
  c.selected = ids
  return 'Inspecting ' + (ids.join(' ') || f)
}
function policy(c: Context, a: string[]) {
  const [scope, id] = a,
    team = scope === 'fleet',
    selected = scope === 'selected'
  const field = a[selected ? 1 : 2] as Order['field'],
    value = a[selected ? 2 : 3] ?? ''
  const targets = team ? [] : selected ? [...c.selected] : [id]
  return queue(c, targets, field, value, '', team ? id : undefined)
}
function queue(
  c: Context,
  targets: string[],
  field: Order['field'],
  value: string,
  hint = '',
  fleet?: string,
) {
  const team = !!fleet,
    id = fleet ?? targets[0]
  if (c.p.replay) return 'Read-only replay'
  if (!team && !targets.length) return 'Select living ships first'
  if (!c.owner || (team ? id : targets[0][0]) !== c.owner || targets.some((t) => t[0] !== c.owner))
    return 'Take command of that fleet first'
  if (c.p.state.settling || c.p.state.result || c.p.frame?.state.settling)
    return 'Final tick · no more decisions'
  const tick = c.p.next
  const superseded = c.p.log.some(
    (o) =>
      o.tick === tick &&
      o.owner === c.owner &&
      (o.field === field ||
        (['charge', 'fire', 'recharge'].includes(field) &&
          ['charge', 'fire', 'recharge'].includes(o.field))) &&
      (team ? !o.targets.length : o.targets.some((t) => targets.includes(t))),
  )
  if (superseded) hint = 'supersedes prior order · ' + hint
  c.p.log.push({ owner: c.owner, targets, tick, seq: (c.p.log.at(-1)?.seq ?? -1) + 1, field, value })
  const title =
    field === 'strategy'
      ? ({ ...ai.tactics, ...ai.doctrines } as Record<string, string[]>)[value][0]
      : field === 'execution'
        ? (labels[value as keyof typeof labels] ?? 'Inherit')
        : field + ' ' + value
  return (
    'Pending · ' +
    (targets.join(' ') || 'Fleet ' + id) +
    ' · ' +
    title +
    ' accepted · effective tick ' +
    tick +
    (hint ? ' · ' + hint : '')
  )
}
function spec(s: Verb | `${Verb} ${string}`, label: string, example = s, run: Spec['run'] = policy): Spec {
  return { args: s.split(' ') as Token[], label, example, run }
}
export const registry = [
  spec('control :fleet', 'Take command', 'control A', (c, [, f]) => {
    if (c.p.replay) return 'Read-only replay'
    c.owner = f
    select(c, f)
    return 'Commanding ' + f
  }),
  spec('select :fleet', 'Inspect fleet', 'select B', (c, [, f]) => select(c, f)),
  spec('select :units', 'Inspect ships', 'select A1 A3', (c, [, ...ids]) => select(c, ids[0][0], ids)),
  spec('select group :unit', 'Inspect formation', 'select group A2', (c, [, , id]) =>
    select(
      c,
      id[0],
      groups(c.ships)
        .find((g) => g.some((u) => u.id === id))!
        .map((u) => u.id)
        .sort((a, b) => Number(a === id) - Number(b === id)),
      true,
    ),
  ),
  spec('fleet :fleet strategy :doctrine', 'Set doctrine', 'fleet A strategy phalanx'),
  spec('fleet :fleet focus :rival', 'Favor rival', 'fleet A focus C'),
  spec('fleet :fleet auto', 'Clear commander only', 'fleet A auto'),
  spec('fleet :fleet reset', 'Clear all preferences', 'fleet A reset'),
  spec('ship :unit strategy :tactic', 'Set tactic', 'ship A2 strategy lifeline'),
  spec('selected strategy :tactic', 'Set group tactic', 'selected strategy battery'),
  spec('selected aggression :percent', 'Attack bias 0–100', 'selected aggression 70'),
  spec('selected cohesion :percent', 'Link bias 0–100', 'selected cohesion 85'),
  spec('selected auto', 'Clear ship orders', undefined, policy),
  spec('spectate', 'Leave policies active', undefined, (c) => {
    c.owner = ''
    return 'Spectating'
  }),
  spec('pause', 'Pause battle', undefined, (c) => {
    c.p.pause(true)
    return 'Paused'
  }),
  spec('resume', 'Run battle', undefined, (c) => {
    c.p.pause(false)
    return 'Running'
  }),
  spec('batch', 'Advance timestamp', undefined, (c) => {
    c.p.batch()
    return c.p.frame ? 'Execution Phase · ' + c.p.offset : 'Command Phase · T' + c.p.next
  }),
  spec('step', 'Finish one tick', undefined, (c) => {
    c.p.pause(true)
    const old = c.p.notice
    c.p.step()
    return c.p.notice !== old || old.startsWith('Pending') ? c.p.notice : 'Tick ' + c.p.state.tick
  }),
  spec('speed :speed', 'Playback 0.25–4×', 'speed 0.5', (c, [, n]) => {
    c.p.speed = Number(n)
    return n + '×'
  }),
  spec('help', 'Controls and rules', undefined, (c) => {
    c.help()
    return 'Field manual'
  }),
]
function values(c: Context, key: string, args: string[]): string[] {
  switch (key) {
    case ':fleet':
      return living(c)
    case ':rival':
      return living(c).filter((f) => f !== args[1])
    case ':units':
    case ':unit':
      return c.ships
        .map((s) => s.id)
        .filter((id) => key === ':unit' || (!args.includes(id) && (!args[1] || args[1][0] === id[0])))
    case ':doctrine':
      return [...doctrines]
    case ':tactic':
      return [...tactics]
    case ':speed':
      return Array.from({ length: 16 }, (_, i) => String((i + 1) / 4))
    case ':percent':
      return Array.from({ length: 101 }, (_, i) => String(i))
    default:
      return [key]
  }
}
function parse(c: Context, s: Spec, tokens: string[]) {
  const args: string[] = []
  for (const token of tokens) {
    const k = s.args[args.length] ?? (s.args.at(-1) === ':units' ? ':units' : '')
    const alias =
      k === ':tactic' || k === ':doctrine' ? (controls.aliases as Record<string, string>)[token] : undefined
    const v = values(c, k, args).find((t) => t.toLowerCase() === (alias ?? token))
    if (!v) return
    args.push(v)
  }
  return args
}
export function complete(c: Context, input: string) {
  const tokens = words(input),
    prefix = /\s$/.test(input) ? '' : tokens.pop()!
  const items = new Map<string, string>()
  for (const s of registry) {
    const args = parse(c, s, tokens)
    if (!args) continue
    const key = s.args[args.length] ?? (s.args.at(-1) === ':units' ? ':units' : '')
    if (!key) continue
    const editing = s.run === policy
    if (
      editing &&
      (c.p.replay || !c.owner || (args[0] === 'selected' && (!c.selected.length || c.fleet !== c.owner)))
    )
      continue
    for (const x of values(c, key, args)) {
      if (editing && (key === ':unit' || key === ':fleet') && x[0] !== c.owner) continue
      const title = ({ ...ai.tactics, ...ai.doctrines } as Record<string, string[]>)[x]?.[1]
      const alias = Object.entries(controls.aliases).find(([, v]) => v === x)?.[0]
      if (!x.toLowerCase().startsWith(prefix) && !alias?.startsWith(prefix)) continue
      const text = [...args, x].join(' ')
      if (!items.has(text)) items.set(text, title ?? s.label)
    }
  }
  return [...items].map(([value, label]) => ({ value, label })).concat(suggestions(c, input))
}
export function submit(c: Context, input: string) {
  for (const s of registry) {
    const args = parse(c, s, words(input))
    if (args && args.length >= s.args.length) return { ok: true, text: s.run(c, args) }
  }
  const a = direct(c, input)
  if (typeof a === 'string') return { ok: false, text: a }
  if (a) {
    const text = queue(c, a.targets, a.field, a.value, a.hint, a.targets.length ? undefined : c.owner)
    return { ok: text.startsWith('Pending'), text }
  }
  const hint = complete(c, input + ' ')[0] ?? complete(c, input)[0]
  return {
    ok: false,
    text: hint ? 'Incomplete · try ' + hint.value : 'Invalid command or lost target · ? for help',
  }
}
export function actions(c: Context) {
  const ships = c.selected.length > 0,
    scope = ships ? 'selected' : 'fleet ' + c.fleet
  return (ships ? tactics : doctrines).map((t, i) => ({
    key: (ships ? controls.ship : controls.fleet)[i],
    command: scope + ' strategy ' + t,
    info: { ...ai.doctrines, ...ai.tactics }[t],
  }))
}
