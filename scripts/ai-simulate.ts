import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { match } from '../src/config'
import { encodeGame } from '../src/ui/gameFile'
import { battle, scenarios, simulate } from './deathmatch'

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '42' },
    matches: { type: 'string', default: '1' },
    scenario: { type: 'string', default: 'four' },
    trace: { type: 'boolean' },
    save: { type: 'string' },
  },
})
const seed = Number(values.seed)
const matches = Number(values.matches)
if (![seed, matches, seed + matches].every(Number.isSafeInteger) || matches < 1 || seed < 0)
  throw Error('Use a nonnegative seed and a positive match count.')
const scenario = values.scenario
if (!Object.hasOwn(scenarios, scenario))
  throw Error('Choose a scenario from ' + Object.keys(scenarios).join(', '))
const cells = scenarios[scenario]
const counts: Record<string, number> = { draw: 0, stall: 0, timeout: 0 }
console.log({ rules: match.version, scenario, cells, settings: 'configuration/' })
for (let i = 0; i < matches; i++) {
  const run = battle(String(seed + i), cells)
  if (i === 0 && values.save) {
    run.paused = true
    const raw = encodeGame(run, { preserve: true, hexes: true, model: 0, channel: '', fraction: 0 }, () => ({
      entries: [],
      legacy: 0,
    }))
    writeFileSync(values.save, raw, { flag: 'wx' })
    run.paused = false
  }
  const report = simulate(run, values.trace)
  console.log(JSON.stringify(report))
  counts[report.result] = (counts[report.result] ?? 0) + 1
}
console.log({ matches, completed: matches - counts.stall - counts.timeout, counts })
