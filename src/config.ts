import differentiated from '../configuration/balance/differentiated.json'
import uniform from '../configuration/balance/uniform.json'
import shipRules from '../configuration/ships.json'
export { shipRules as ships }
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
export const playerNameLength = { min: 3, max: 12 } as const
export const ids = 'ABCDEF'
export const policies = ['hold', 'safe', 'adaptive', 'last'] as const
export type Policy = (typeof policies)[number]
export type Setup = {
  rules: typeof combat.rules
  fire: Policy
  doctrineFire: Partial<Record<Doctrine, Policy>>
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
    ['energy', s.energy, 1, 500],
    ['limit', s.limit, 1, 5000],
    ['rotation', s.rotation, 0, 5],
  ] as const)
    check('match', key, Number.isInteger(n) && n >= min && n <= max)
  check('match', 'seed', typeof s.seed === 'string' && /^[\w-]{1,32}$/.test(s.seed))
  check('match', 'version', s.version === 16)
  check('ai', 'fire', policies.includes(s.fire))
  for (const [key, value] of Object.entries(s.doctrineFire))
    check('ai', 'doctrineFire', doctrines.includes(key as Doctrine) && policies.includes(value))
  for (const key of [
    'tick',
    'charge',
    'floor',
    'launch',
    'rotation', 'asteroid',
    'interval',
    'travel',
    'accelerate',
    'decelerate',
    'turn',
    'brake',
    'xpScale',
    'xpBonus',
    'waitCap',
    'alert',
    'critical',
  ] as const) {
    const n = s.rules[key]
    check('combat', key, Number.isInteger(n) && n > 0 && n <= 10000)
  }
  const r = s.rules
  check(
    'combat',
    'durations',
    r.floor <= r.charge &&
      r.travel + Math.max(r.turn, r.accelerate) + r.decelerate < r.tick &&
      r.brake < r.tick,
  )
  check('match', 'capacity', s.players * s.ships <= match.columns * match.rows)
  check('combat', 'surplus', ['pierce', 'refund'].includes(s.surplus))
  check('ai', 'adaptive', typeof s.adaptive === 'boolean')
  for (const [f, d] of Object.entries(s.presets))
    check('ai', 'presets.' + f, ids.includes(f) && doctrines.includes(d))
  return s
}
export const excludedKeys = '][{}<>;*'
export function validateCommander(profile: typeof ai.commander) {
  check('ai', 'commander', profile && typeof profile === 'object')
  for (const key of ['think', 'key', 'pause'] as const) {
    const range = profile[key]
    check('ai', 'commander.' + key, Array.isArray(range) && range.length === 2 &&
      range.every(n => Number.isSafeInteger(n) && n > 0 && n <= 60000) && range[0] <= range[1])
  }
  for (const key of ['moveChance', 'pauseChance', 'typoChance', 'compact', 'mixed'] as const)
    check('ai', 'commander.' + key, Number.isFinite(profile[key]) && profile[key] >= 0 && profile[key] <= 1)
  check('ai', 'commander.travelLength', Number.isSafeInteger(profile.travelLength) && profile.travelLength > 0)
  check('ai', 'commander spelling', profile.compact + profile.mixed <= 1)
}

export type Mobility = typeof uniform
export type Balance = Record<string, Mobility>
export function uniformBalance(): Balance {
  return Object.fromEntries(
    ['default', ...match.scenario.types.map((t) => t.name)].map((name) => [name, { ...uniform }]),
  )
}
export function validBalance(rows: Balance) {
  const keys = ['default', ...match.scenario.types.map((t) => t.name)]
  return (
    !!rows &&
    Object.keys(rows).length === keys.length &&
    keys.every((name) => {
      const row = rows[name]
      return (
        !!row &&
        (['range', 'travel', 'turn', 'diameter'] as const).every(
          (k) =>
            Number.isSafeInteger(row[k]) &&
            row[k] > 0 &&
            row[k] <= (k === 'turn' || k === 'travel' ? 400 : 100),
        )
      )
    })
  )
}
export function selectedBalance(): Balance {
  return match.balance === 'uniform'
    ? uniformBalance()
    : structuredClone({ default: uniform, ...differentiated })
}

type ScenarioDefaults = typeof match.scenario
export type ShipType = Omit<ScenarioDefaults['types'][number], 'count'> & { count: number | number[] }
export type ScenarioSettings = Omit<ScenarioDefaults, 'types'> & { types: ShipType[] }
export const clustering = ['scattered', 'mixed', 'clustered']
export const scenarioLimits = { ships: 15, rocks: 60, energy: 160, charge: 40, hp: 10000 }

export function shipCount(type: ShipType, slot: number) {
  return Array.isArray(type.count) ? type.count[slot] : type.count
}

export function validShipTypes(types: ShipType[]) {
  if (!Array.isArray(types) || !types.every(t =>
    t && typeof t.name === 'string' && t.name.trim() &&
    (!Array.isArray(t.count) || t.count.length === view.playerNames.length) &&
    Number.isInteger(t.energy) && t.energy >= 0 && t.energy <= scenarioLimits.energy &&
    Number.isInteger(t.hull) && t.hull >= 1 && t.hull <= scenarioLimits.hp &&
    Number.isInteger(t.shield) && t.shield >= 0 && t.shield <= scenarioLimits.hp &&
    Number.isInteger(t.maxCharge) && t.maxCharge >= 1 && t.maxCharge <= scenarioLimits.charge
  )) return false
  if (new Set(types.map(t => t.name)).size !== types.length) return false
  let hasShip = false
  const valid = view.playerNames.every((_, slot) => {
    const counts = types.map(t => shipCount(t, slot))
    const total = counts.reduce((sum, n) => sum + n, 0)
    hasShip ||= total > 0
    return counts.every(n => Number.isInteger(n) && n >= 0) && total <= scenarioLimits.ships
  })
  return valid && hasShip
}

export function validScenario(s: ScenarioSettings) {
  return s && [s.minRocks, s.maxRocks].every(Number.isInteger) &&
    s.minRocks >= 0 && s.minRocks <= s.maxRocks && s.maxRocks <= scenarioLimits.rocks &&
    validShipTypes(s.types) && clustering.includes(s.clustering)
}

export function validateConfig(m = match, a = ai, c = controls, v = view) {
  check('match', 'scenario', validScenario(m.scenario))
  check('match', 'balance', ['uniform', 'differentiated'].includes(m.balance))
  check('balance', 'settings', validBalance({ default: uniform, ...differentiated }))
  validateCommander(a.commander)
  for (const key of ['developmentPlayback', 'enemySchedule'] as const)
    check('presentation', key, typeof v[key] === 'boolean')
  check(
    'presentation',
    'historyTicks',
    Number.isInteger(v.historyTicks) && v.historyTicks >= 0 && v.historyTicks <= 50,
  )
  check(
    'presentation',
    'commandHistoryLimit',
    Number.isSafeInteger(v.commandHistoryLimit) && v.commandHistoryLimit > 0,
  )
  for (const key of ['watch', 'command'] as const) check('presentation', key, v[key] >= 0.25 && v[key] <= 4)
  check('match', 'obstacleWaitTicks', Number.isSafeInteger(m.obstacleWaitTicks) && m.obstacleWaitTicks >= 0)
  check('match', 'groupWaitTicks', Number.isSafeInteger(m.groupWaitTicks) && m.groupWaitTicks >= m.obstacleWaitTicks)
  check('match', 'reportCooldown', Number.isSafeInteger(m.reportCooldown) && m.reportCooldown > 0)
  for (const k of ['columns', 'rows', 'tickMs'] as const)
    check('match', k, Number.isInteger(m[k]) && m[k] >= (k === 'tickMs' ? 200 : 10))
  check('match', 'columns × rows', m.columns * m.rows >= 150 && m.columns * m.rows <= 200)
  for (const k of ['burst', 'volley', 'dwell', 'stall', 'range', 'preferenceBonus'] as const)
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
        keys.every((x) => !excludedKeys.includes(x) && /^[^0-9A-Z+]$/.test(x)),
    )
  }
  for (const [k, id] of Object.entries(c.aliases))
    check(
      'controls',
      'aliases.' + k,
      [...doctrines, ...tactics].some((x) => x === id),
    )
  for (const key of ['prefixMs', 'doubleEscapeMs'] as const)
    check('controls', key, Number.isInteger(c[key]) && c[key] > 0)
  check('presentation', 'chatScrollMs', Number.isSafeInteger(v.chatScrollMs) && v.chatScrollMs >= 0)
  check('presentation', 'mouseFlightMs', Number.isSafeInteger(v.mouseFlightMs) && v.mouseFlightMs > 0)
  check('presentation', 'mouseCooldownMs', Number.isSafeInteger(v.mouseCooldownMs) && v.mouseCooldownMs >= 0)
  check('presentation', 'mouseMessages', Array.isArray(v.mouseMessages) && v.mouseMessages.length > 0 &&
    v.mouseMessages.every(line => typeof line === 'string' && line.trim()))
  const delay = v.shipReplyDelayMs
  check('presentation', 'shipReplyDelayMs', delay && Number.isInteger(delay.min) &&
    Number.isInteger(delay.max) && delay.min > 0 && delay.min < delay.max && delay.max <= 2_147_483_647)
  for (const key of ['line', 'move', 'fire', 'destroy'] as const) {
    const color = v.grid?.[key]
    check('presentation', 'grid.' + key, typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color))
  }
  for (const key of ['fontSize', 'matchFontSize'] as const) {
    const size = v.hexNumbers?.[key]
    check('presentation', 'hexNumbers.' + key, Number.isInteger(size) && size >= 8 && size <= 32)
  }
  for (const key of ['color', 'matchColor', 'occupiedColor', 'occupiedMatchColor', 'glowColor'] as const) {
    const color = v.hexNumbers?.[key]
    check('presentation', 'hexNumbers.' + key, typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color))
  }
  check('presentation', 'title', v.title?.trim())
  check('presentation', 'taglines', Array.isArray(v.taglines) && v.taglines.length >= 2 &&
    v.taglines.every(line => typeof line === 'string' && line.trim()) &&
    new Set(v.taglines).size === v.taglines.length)
  check('presentation', 'favoriteTaglineCount', Number.isInteger(v.favoriteTaglineCount) &&
    v.favoriteTaglineCount > 0 && v.favoriteTaglineCount < v.taglines.length)
  check('presentation', 'favoriteTaglineChance', Number.isFinite(v.favoriteTaglineChance) &&
    v.favoriteTaglineChance >= 0 && v.favoriteTaglineChance <= 1)
  check('presentation', 'gameSpeeds', Array.isArray(v.gameSpeeds) && v.gameSpeeds.length === 4 &&
    v.gameSpeeds.includes(1) && v.gameSpeeds.every((rate, index, rates) => {
      const ms = Math.round(m.tickMs / rate)
      return Number.isFinite(rate) && ms > 0 && ms <= 60000 && (!index || ms < Math.round(m.tickMs / rates[index - 1]))
    }))
  check('presentation', 'playerNames', Array.isArray(v.playerNames) && v.playerNames.length === 4 &&
    v.playerNames.every(name => typeof name === 'string' && name.length >= playerNameLength.min &&
      name.length <= playerNameLength.max && /^[\p{L}\d_]+$/u.test(name) && !/^rename$/i.test(name)) &&
    new Set(v.playerNames.map(name => name.normalize('NFC').toLowerCase())).size === 4)
  check('presentation', 'colors', Array.isArray(v.colors) && v.colors.length === 10 &&
    v.colors.every(x => typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x)) &&
    new Set(v.colors.map(color => color.toLowerCase())).size === v.colors.length)
  check('presentation', 'groupColors', Array.isArray(v.groupColors) && v.groupColors.length > 0 &&
    v.groupColors.every((x) => /^#[a-f0-9]{6}$/i.test(x)))
  check('presentation', 'names', v.names.length === 6 && v.names.every((x) => /^[\p{L}\d_]+$/u.test(x)))
  check('presentation', 'particles', Number.isInteger(v.particles) && v.particles >= 0 && v.particles <= 80)
  check('presentation', 'volume', typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1)
}
validateConfig()
const { players, ships, version, energy, seed, limit } = match
export const defaults = validate({
  rules: combat.rules,
  doctrineFire: ai.doctrineFire,
  fire: ai.fire as Policy,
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

export function validateShips(s: typeof shipRules) {
  for (const key of [
    'battery', 'shield', 'hull', 'laser', 'movement', 'production', 'charging', 'recovery',
    'focusedHullPercent', 'focusedDamage', 'incidentalPercent', 'minimumSpeedPercent',
  ] as const) {
    const n = s[key]
    check('ships', key, Number.isInteger(n) && n >= (key === 'shield' ? 0 : 1) &&
      n <= (key.endsWith('Percent') ? 100 : 10000))
  }
  check('ships', 'movement', s.movement <= s.battery)
}
validateShips(shipRules)
