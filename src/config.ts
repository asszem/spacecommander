import match from '../configuration/match.json'
import combat from '../configuration/combat.json'
import ai from '../configuration/ai.json'
import controls from '../configuration/controls.json'
import view from '../configuration/presentation.json'
export { match, ai, controls, view }
export const doctrines = ['focus', 'phalanx', 'skirmish', 'preserve'] as const
export const tactics = ['hunter', 'battery', 'finisher', 'withdraw', 'lifeline', 'recharge'] as const
export type Doctrine = (typeof doctrines)[number]
export type Tactic = (typeof tactics)[number]
export const ids = 'ABCDEF'
export type Setup = {
  version: number
  players: number
  ships: number
  energy: number
  seed: string
  limit: number
  surplus: 'pierce' | 'refund'
  adaptive: boolean
  presets: Record<string, Doctrine>
  rotation: number
}
export function check(file: string, key: string, ok: unknown) {
  if (!ok) throw Error(file + '.json — invalid ' + key)
}
export function validate(s: Setup) {
  for (const [key, n, min, max] of [
    ['players', s.players, 2, 6],
    ['ships', s.ships, 1, 10],
    ['energy', s.energy, 1, 100],
    ['limit', s.limit, 1, 5000],
    ['rotation', s.rotation, 0, 5],
  ] as const)
    check('match', key, Number.isInteger(n) && n >= min && n <= max)
  check('match', 'seed', typeof s.seed === 'string' && /^[\w-]{1,32}$/.test(s.seed))
  check('match', 'version', s.version === 1)
  check('match', 'capacity', s.players * s.ships <= match.columns * match.rows)
  check('combat', 'surplus', ['pierce', 'refund'].includes(s.surplus))
  check('ai', 'adaptive', typeof s.adaptive === 'boolean')
  for (const [f, d] of Object.entries(s.presets))
    check('ai', 'presets.' + f, ids.includes(f) && doctrines.includes(d))
  return s
}
export function validateConfig(m = match, a = ai, c = controls, v = view) {
  for (const k of ['columns', 'rows', 'tickMs'] as const)
    check('match', k, Number.isInteger(m[k]) && m[k] >= (k === 'tickMs' ? 200 : 10))
  check('match', 'columns × rows', m.columns * m.rows >= 150 && m.columns * m.rows <= 200)
  for (const k of ['dwell', 'stall', 'range', 'preferenceBonus'] as const)
    check('ai', k, Number.isInteger(a[k]) && a[k] > 0)
  for (const k of ['variation', 'increment'] as const)
    check('ai', k, typeof a[k] === 'number' && a[k] >= 0 && a[k] <= 0.5)
  for (const [key, list] of [
    ['doctrines', doctrines],
    ['tactics', tactics],
  ] as const) {
    for (const id of list) {
      const pair = (a[key] as Record<string, string[]>)[id]
      check('ai', key + '.' + id, pair?.length === 2 && pair.every((t) => typeof t === 'string' && t.trim()))
    }
    const scope = key === 'doctrines' ? 'fleet' : 'ship'
    const keys = [...c[scope], ...Object.values(c.keys)]
    check(
      'controls',
      scope,
      c[scope].length === list.length &&
        keys.length === new Set(keys).size &&
        keys.every((x) => /^[^0-9A-Z+]$/.test(x)),
    )
  }
  for (const [k, id] of Object.entries(c.aliases))
    check(
      'controls',
      'aliases.' + k,
      [...doctrines, ...tactics].some((x) => x === id),
    )
  check('controls', 'prefixMs', Number.isInteger(c.prefixMs) && c.prefixMs > 0)
  check('presentation', 'title', v.title?.trim())
  check('presentation', 'colors', v.colors.length === 6 && v.colors.every((x) => /^#[a-f0-9]{6}$/i.test(x)))
  check('presentation', 'names', v.names.length === 6 && v.names.every((x) => /^\w+$/.test(x)))
  check('presentation', 'particles', Number.isInteger(v.particles) && v.particles >= 0 && v.particles <= 80)
  check('presentation', 'volume', typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1)
  check(
    'presentation',
    'moveStart',
    typeof v.moveStart === 'number' && v.moveStart >= 0.45 && v.moveStart <= 0.7,
  )
}
validateConfig()
const { players, ships, version, energy, seed, limit } = match
export const defaults = validate({
  players,
  ships,
  version,
  energy,
  seed,
  limit,
  surplus: combat.surplus as Setup['surplus'],
  adaptive: ai.adaptive,
  presets: {},
  rotation: 0,
})
