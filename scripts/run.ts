import { createHash } from 'node:crypto'
import { defaults, type Setup } from '../src/config'
import { init, type Order } from '../src/simulation/state'
import { advance } from '../src/simulation/tick'
const [mode, number] = process.argv.slice(2)
function run(s: Setup, experiment = '', orders: Order[] = []) {
  let state = init(s)
  if (experiment) {
    const profiles = state.profiles
    for (const [id, p] of Object.entries(profiles)) p.adaptive = experiment.includes(id[0])
    state = init(s, profiles)
  }
  const spawns = state.ships
    .filter((u) => u.id.endsWith('1') && u.id.length === 2)
    .map((u) => ({ f: u.id[0], corner: (u.p.r < 5 ? 'N' : 'S') + (u.p.x < 14 ? 'W' : 'E') }))
  let firstChange,
    alive = state.ships.length,
    firstLoss = 0,
    multi = 0
  while (!state.result) {
    const frame = advance(
      state,
      orders.filter((o) => o.tick === state.tick + 1),
    )
    state = frame.state
    if (state.stats.casualties && !firstLoss) firstLoss = state.tick
    if (state.tick === 6) alive = state.ships.length
    const emitters = frame.events.filter((e) => e.shot).map((e) => e.id)
    if (emitters.length !== new Set(emitters).size) multi++
    if (!firstChange && Object.keys(state.adjustments).length)
      firstChange = Object.entries(state.adjustments)[0]
  }
  const digest = createHash('sha256').update(JSON.stringify(state)).digest('hex')
  const { result, tick, stats } = state
  return {
    setup: s,
    profiles: state.profiles,
    orders,
    digest,
    tick,
    result,
    spawn: spawns.find((a) => a.f === result)?.corner,
    firstChange,
    alive,
    firstLoss,
    multi,
    ...stats,
  }
}
type Run = ReturnType<typeof run>
function report(runs: Run[]) {
  const q = (values: number[], p = 0.5) => values.sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
  const sum = (f: (r: Run) => number) => runs.reduce((a, r) => a + f(r), 0)
  const wins = runs.filter((r) => r.result.length === 1)
  const counts = (keys: string[], pick: (r: Run) => string | undefined) =>
    Object.fromEntries(keys.map((k) => [k, wins.filter((r) => pick(r) === k).length]))
  const adaptive = wins.filter((r) => r.profiles[r.result + '1'].adaptive).length
  console.log(
    JSON.stringify({
      adaptive,
      fixed: wins.length - adaptive,
      n: runs.length,
      wins: wins.length,
      byFleet: counts(['A', 'B', 'C', 'D'], (r) => r.result),
      bySpawn: counts(['NW', 'NE', 'SW', 'SE'], (r) => r.spawn),
      mutual: runs.filter((r) => r.result === 'Mutual destruction').length,
      stalemate: runs.filter((r) => r.result === 'Stalemate').length,
      median: q(runs.map((r) => r.tick)),
      p95: q(
        runs.map((r) => r.tick),
        0.95,
      ),
      contact: q(runs.map((r) => r.first)),
      loss: q(runs.map((r) => r.firstLoss)),
      livingAt6: q(runs.map((r) => r.alive)),
      pooled: sum((r) => r.pooled),
      withPool: runs.filter((r) => r.pooled).length,
      multiTicks: sum((r) => r.multi),
      casualties: sum((r) => r.casualties),
      friendly: sum((r) => r.friendly),
      example: runs[0],
    }),
  )
}
if (mode === 'compare') {
  const runs: Run[] = []
  for (let i = 0; i < Number(number ?? 25); i++)
    for (let rotation = 0; rotation < 4; rotation++)
      for (const side of ['AC', 'BD']) runs.push(run({ ...defaults, seed: String(i), rotation }, side))
  report(runs)
} else if (mode === 'matrix') {
  for (const surplus of ['pierce', 'refund'] as const)
    report(
      Array.from({ length: Number(number ?? 100) }, (_, i) => run({ ...defaults, seed: String(i), surplus })),
    )
} else {
  const setup = { ...defaults, seed: mode ?? defaults.seed, adaptive: number === 'adaptive' }
  const orders: Order[] =
    number === 'demo'
      ? [
          { owner: 'A', targets: [], field: 'strategy', value: 'phalanx', tick: 1, seq: 0 },
          {
            owner: 'A',
            targets: ['A1', 'A2', 'A3', 'A4', 'A5'],
            field: 'cohesion',
            value: '85',
            tick: 1,
            seq: 1,
          },
          { owner: 'A', targets: ['A2'], field: 'strategy', value: 'lifeline', tick: 1, seq: 2 },
        ]
      : []
  console.log(JSON.stringify(run(setup, '', orders)))
}
