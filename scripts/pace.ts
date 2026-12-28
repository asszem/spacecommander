import { init } from '../src/simulation/state'
import { advance } from '../src/simulation/tick'
import { defaults, match, view } from '../src/config'
const seconds = match.tickMs / 1000 / Number(process.argv[2] || view.watch)
for (const surplus of ['pierce', 'refund'] as const) {
  const power: Record<number, number> = {}
  let blocked = 0,
    interrupted = 0
  const runs = Array.from({ length: 100 }, (_, i) => {
    let s = init({ ...defaults, surplus, seed: String(i) }),
      loss = 0
    while (!s.result) {
      const frame = advance(s)
      const aborted = new Set<string>()
      for (const e of frame.events) {
        if (e.kind === 'launch') power[e.amount] = (power[e.amount] ?? 0) + 1
        if (e.kind === 'reject' && e.note?.startsWith('Blocked')) blocked++
        if (e.note?.includes('Interrupted') || e.note?.includes('Volley interrupted')) aborted.add(e.key)
      }
      interrupted += aborted.size
      s = frame.state
      if (!loss) {
        const destroyed = frame.events.find((e) => e.kind === 'destroy')
        if (destroyed) loss = (1 + destroyed.at / s.setup.rules.tick) * seconds
      }
    }
    if (s.result === 'Stalemate')
      console.log(
        'limit',
        i,
        s.quiet,
        s.ships.map((u) => [u.id, u.e, u.p.i, u.choice?.tactic]),
      )
    return { duration: (s.tick + 1) * seconds, loss, contact: s.stats.first, result: s.result }
  })
  for (const k of ['duration', 'loss', 'contact'] as const)
    console.log(
      k,
      [9, 49, 89].map((i) => runs.map((a) => a[k]).sort((a, b) => a - b)[i]),
    )
  console.log(
    runs.filter((a) => a.duration >= 120 && a.duration <= 240).length,
    Object.fromEntries(
      ['A', 'B', 'C', 'D', 'Mutual destruction', 'Stalemate'].map((r) => [
        r,
        runs.filter((a) => a.result === r).length,
      ]),
    ),
  )
  console.log({ surplus, power, blocked, interrupted })
}
