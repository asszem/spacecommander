import { random } from '../board'
import { match, ships, type ScenarioSettings } from '../config'

// Preset slots are in configuration order. Include disabled ranges so editing
// another preset after loading a code also restores its numeric endpoints.
export function encodePower({ types, distribution }: ScenarioSettings) {
  const ranges = types.map(t =>
    [Number(t.enabled), t.minEnergy, t.maxEnergy, t.minCharge, t.maxCharge].join('.'))
  return [distribution === 'matched' ? 'M' : 'I', ...ranges].join('-')
}

export function decodePower(encoded?: string) {
  if (!encoded) {
    // VC1 always starts full, regardless of the current scenario defaults.
    const types = match.scenario.types.map((t, i) => ({ ...t, enabled: i === 0 }))
    Object.assign(types[0], { minEnergy: ships.battery, maxEnergy: ships.battery, minCharge: ships.laser, maxCharge: ships.laser })
    return { types, distribution: 'matched' }
  }
  const [mode, ...ranges] = encoded.split('-')
  if (ranges.length !== match.scenario.types.length || !['M', 'I'].includes(mode)) return
  if (ranges.some(range => !/^[01](?:\.\d{1,5}){4}$/.test(range))) return
  const types = ranges.map((range, index) => {
    const [enabled, minEnergy, maxEnergy, minCharge, maxCharge] = range.split('.').map(Number)
    return { name: match.scenario.types[index].name, enabled: !!enabled, minEnergy, maxEnergy, minCharge, maxCharge }
  })
  return { types, distribution: mode === 'M' ? 'matched' : 'independent' }
}

export function fleetPower(seed: string, settings: ScenarioSettings, playerIndex: number) {
  const slot = settings.distribution === 'matched' ? 0 : playerIndex
  const types = settings.types.filter(t => t.enabled)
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
