import { random } from '../board'
import {
  uniformBalance,
  validBalance,
  type Balance,
  match,
  ships,
  shipCount,
  type ScenarioSettings,
} from '../config'

export function encodePower({ types }: ScenarioSettings) {
  return types
    .map((t) => {
      const count = Array.isArray(t.count) ? t.count.join(',') : t.count
      return [count, t.energy, t.maxCharge, t.hull, t.shield].join('.')
    })
    .join('-')
}

export function decodePower(encoded: string, players: number, defenses: boolean) {
  const rows = encoded.split('-')
  if (rows.length !== match.scenario.types.length) return
  const types: ScenarioSettings['types'] = []
  for (const [i, row] of rows.entries()) {
    const fields = row.split('.')
    if (fields.length !== (defenses ? 5 : 3)) return
    const [counts, energy, charge, hull, shield] = fields
    if (!/^\d{1,2}(?:,\d{1,2})*$/.test(counts) || !/^\d{1,3}$/.test(energy) || !/^\d{1,2}$/.test(charge))
      return
    if (defenses && (!/^\d{1,5}$/.test(hull) || !/^\d{1,5}$/.test(shield))) return
    const values = counts.split(',').map(Number)
    if (values.length !== 1 && values.length !== players) return
    types.push({
      name: match.scenario.types[i].name,
      count: values.length === 1 ? values[0] : values,
      energy: Number(energy),
      maxCharge: Number(charge),
      hull: Number(hull ?? ships.hull),
      shield: Number(shield ?? ships.shield),
    })
  }
  return types
}

// VC1 and VC2 replay their original rolls with the universal laser capacity.
export function legacyPower(encoded?: string) {
  const [mode, ...ranges] = (
    encoded ?? `M-1.${ships.battery}.${ships.battery}.${ships.laser}.${ships.laser}`
  ).split('-')
  if ((encoded && ranges.length !== 4) || !['M', 'I'].includes(mode)) return
  if (ranges.some((range) => !/^[01](?:\.\d{1,5}){4}$/.test(range))) return
  const types = ranges.map((range, index) => {
    const [enabled, minEnergy, maxEnergy, minCharge, maxCharge] = range.split('.').map(Number)
    return {
      name: ['Standard', 'Scout', 'Striker', 'Patrol'][index],
      enabled,
      minEnergy,
      maxEnergy,
      minCharge,
      maxCharge,
    }
  })
  if (
    !types.some((t) => t.enabled) ||
    types.some(
      (t) =>
        t.minEnergy > t.maxEnergy ||
        t.maxEnergy > ships.battery ||
        t.minCharge > t.maxCharge ||
        t.maxCharge > ships.laser,
    )
  )
    return
  return { types, distribution: mode === 'M' ? 'matched' : 'independent' }
}

export function shipStats(t: ScenarioSettings['types'][number]) {
  return {
    type: t.name,
    e: t.energy,
    charge: t.maxCharge,
    maxCharge: t.maxCharge,
    maxHull: t.hull,
    maxShield: t.shield,
  }
}

export function fleetPower(
  seed: string,
  settings: ScenarioSettings,
  playerIndex: number,
  legacy?: NonNullable<ReturnType<typeof legacyPower>>,
) {
  if (!legacy) {
    const fleet = settings.types.flatMap((t) =>
      Array.from({ length: shipCount(t, playerIndex) }, () => shipStats(t)),
    )
    return (number: number) => fleet[number - 1]
  }
  const slot = legacy.distribution === 'matched' ? 0 : playerIndex
  const types = legacy.types.filter((t) => t.enabled)
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(random(seed, 'type', slot, i) * (i + 1))
    ;[types[i], types[j]] = [types[j], types[i]]
  }
  return (number: number) => {
    const t = types[(number - 1) % types.length]
    const roll = (key: string, min: number, max: number) =>
      min + Math.floor(random(seed, key, slot, number) * (max - min + 1))
    return {
      type: t.name,
      e: roll('energy', t.minEnergy, t.maxEnergy),
      charge: roll('charge', t.minCharge, t.maxCharge),
    }
  }
}

// VC7 snapshots all rows, including the fallback used for manual placement.
export function encodeBalance(rows: Balance) {
  return Object.keys(uniformBalance())
    .map((name) => {
      const { range, travel, turn, diameter } = rows[name]
      return [range, travel, turn, diameter].join('.')
    })
    .join('-')
}

export function decodeBalance(text: string) {
  const rows = uniformBalance()
  const values = text.split('-')
  if (values.length !== Object.keys(rows).length) return
  for (const [i, name] of Object.keys(rows).entries()) {
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(values[i])) return
    const [range, travel, turn, diameter] = values[i].split('.').map(Number)
    rows[name] = { range, travel, turn, diameter }
  }
  if (validBalance(rows)) return rows
}
