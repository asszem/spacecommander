import {
  ai,
  doctrines,
  tactics,
  validate,
  type Policy,
  policies,
  type Setup,
  type Doctrine,
  type Tactic,
} from '../config'
import { deploy, random, type Unit } from '../board'
import type { Plan, Active, Work } from '../combat/resolve'
export type Weights = { aggression: number; cohesion: number }
export type Profile = {
  version: 1
  seed: string
  weights: Weights
  tactic: Tactic
  doctrine: Doctrine
  adaptive: boolean
}
export type Choice = {
  tactic: Tactic
  score: number
  target?: string
  power?: number
  threat?: number
  collateral?: number
  plan?: Plan
  prime?: number
}
export type Ship = Unit & {
  charge: number
  xp: number
  heading?: number
  wait?: { cell: number; bonus: number }
  nav?: { mode: string; target: string; left: number }
  direct?: { field: string; value: string }
  work?: Work
  status?: string
  policy: Partial<Weights> & { fire?: Policy; strategy?: Tactic }
  previous?: number
  choice?: Choice
  options?: Choice[]
  weights: Weights
  groupReason?: string
}
export type Fleet = {
  policy: { fire?: Policy; strategy?: Doctrine; focus?: string }
  doctrine: Doctrine
  enemy: string
  since: number
  reason: string
}
export type Order = {
  tick: number
  seq: number
  owner: string
  targets: string[]
  field:
    | 'navigation'
    | 'charge'
    | 'fire'
    | 'recharge'
    | 'cancel'
    | 'execution'
    | 'strategy'
    | 'focus'
    | 'aggression'
    | 'cohesion'
    | 'auto'
    | 'reset'
  value: string
}
export function init(input: Setup, supplied?: Record<string, Profile>) {
  const setup = structuredClone(validate(input)),
    profiles: Record<string, Profile> = {},
    fleets: Record<string, Fleet> = {}
  const ships: Ship[] = deploy(setup).map((u) => {
    const f = u.id[0],
      seed = setup.seed
    const w = (key: string) => 0.5 + ai.variation * (2 * random(seed, u.id, key) - 1)
    const p: Profile = supplied
      ? structuredClone(supplied[u.id])
      : {
          version: 1,
          seed,
          adaptive: setup.adaptive,
          weights: { aggression: w('a'), cohesion: w('c') },
          doctrine: setup.presets[f] ?? doctrines[Math.floor(random(seed, f) * 4)],
          tactic: tactics[Math.floor(random(seed, u.id) * 6)],
        }
    if (
      !p ||
      p.version !== 1 ||
      !tactics.includes(p.tactic) ||
      !doctrines.includes(p.doctrine) ||
      typeof p.adaptive !== 'boolean' ||
      typeof p.seed !== 'string' ||
      ![p.weights.aggression, p.weights.cohesion].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
    )
      throw Error('Invalid profile ' + u.id)
    profiles[u.id] = p
    fleets[f] ??= { policy: {}, enemy: '', doctrine: p.doctrine, since: 0, reason: 'Starting profile' }
    return { ...u, charge: 0, xp: 0, policy: {}, weights: { ...p.weights } }
  })
  return {
    setup,
    profiles,
    fleets,
    ships,
    active: [] as Active[],
    practice: false,
    settling: false,
    tick: 0,
    quiet: 0,
    result: '',
    changes: [] as string[],
    adjustments: {} as Record<
      string,
      { cause: string; key: keyof Weights; from: number; to: number; tick: number }
    >,
    stats: { damage: 0, friendly: 0, transfers: 0, casualties: 0, pooled: 0, first: 0 },
  }
}
export type State = ReturnType<typeof init>
export function apply(state: State, o: Order) {
  const { targets, owner, field, value } = o
  const team = state.fleets[owner],
    living = (id: string) => state.ships.some((s) => (id.length === 1 ? s.id[0] === id : s.id === id))
  if (!team || !living(owner) || o.tick !== state.tick || targets.some((id) => id[0] !== owner))
    return 'Skipped · invalid scope or fleet lost'
  if (field === 'execution' && value !== 'inherit' && !policies.includes(value as Policy))
    return 'Skipped · invalid policy'
  if (
    field === 'navigation' &&
    !/^(?:(?:force|move) (?:E|W|NE|NW|SW|SE) [1-9]\d{0,3}|(?:approach|align|follow|avoid|avoid-los) [A-F](?:[1-9]|10)?|avoid-los ANY)$/.test(
      value,
    )
  )
    return 'Skipped · invalid course'
  if (field === 'fire' && !/^(?:E|NE|NW|W|SW|SE) [1-9]\d{0,3}$/.test(value)) return 'Skipped · invalid shot'
  if (field === 'charge' && !/^[1-9]\d{0,3}$/.test(value)) return 'Skipped · invalid charge'
  if (field === 'cancel' && !['movement', 'charging'].includes(value)) return 'Skipped · invalid cancellation'
  const fire = value === 'inherit' ? undefined : (value as Policy)
  if (!targets.length) {
    if (field === 'execution') team.policy.fire = fire
    else if (field === 'auto' || field === 'reset') {
      team.policy = {}
      if (field === 'reset') for (const s of state.ships) if (s.id[0] === owner) s.policy = {}
    } else if (field === 'strategy' && doctrines.includes(value as Doctrine))
      team.policy.strategy = value as Doctrine
    else if (field === 'focus' && value !== owner && value[0] !== owner && living(value))
      team.policy.focus = value
    else return 'Skipped · invalid fleet order'
    team.since = -ai.dwell
  } else {
    const units = state.ships.filter((s) => targets.includes(s.id))
    if (!units.length) return 'Skipped · ships lost'
    if (
      (field === 'charge' || field === 'fire') &&
      units.some((u) => u.charge > Number(value.split(' ').at(-1)))
    )
      return 'Skipped · cannot release partial charge'
    for (const s of units) {
      if (field === 'execution') {
        if (fire) s.policy.fire = fire
        else delete s.policy.fire
      } else if (field === 'navigation') {
        const [mode, target, left] = value.split(' ')
        s.nav = { mode, target, left: Number(left) || 0 }
        s.wait = undefined
        s.direct = s.work = undefined
      } else if (field === 'cancel') {
        if (value === 'movement') {
          s.nav = undefined
          s.wait = undefined
        } else {
          s.direct = { field: 'hold', value: '' }
          s.work = undefined
        }
        s.status = 'Cancelled ' + value
      } else if (['charge', 'fire', 'recharge'].includes(field)) {
        s.direct = { field, value }
        s.wait = undefined
        s.work = undefined
      } else if (field === 'auto') {
        s.policy = {}
        s.nav = s.wait = s.work = s.direct = undefined
      } else if (field === 'strategy' && tactics.includes(value as Tactic))
        s.policy.strategy = value as Tactic
      else if ((field === 'aggression' || field === 'cohesion') && /^([0-9]{1,2}|100)$/.test(value))
        s.policy[field] = Number(value) / 100
      else return 'Skipped · invalid ship order'
    }
    const omitted = targets.filter((id) => !units.some((s) => s.id === id))
    if (omitted.length) return 'Applied · omitted ' + omitted.join(' ')
  }
  return 'Applied'
}
