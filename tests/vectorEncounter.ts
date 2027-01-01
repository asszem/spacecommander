import { fresh, Run } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { match } from '../src/config'

// Three different turn rates and parallel routes. The middle captain
// starts with empty capacitors while the others already have some power.
export function vectorEncounter() {
  const run = new Run({ ...fresh(), ships: [], seed: 'VECTOR-014', ms: 60000 })
  run.paused = true
  run.editPlayer('Anna', '#ff5055')
  const types = match.scenario.types
  for (const [i, t] of [
    [56, 0],
    [87, 1],
    [120, 3],
  ])
    run.addShip(i, 1, types[t])
  run.addShip(90, 2, types[2])
  run.switchTo(2)
  parse(run, 'S1NTE2').commit!()
  run.switchTo(1)
  for (const [i, u] of run.fleet.entries()) {
    u.charge = [1, 0, 2][i]
    u.facing = 300
  }
  for (const order of ['S1NTE3', 'S2NTE3', 'S3NTE3', 'G1MAA', 'G1WC5,G1WFC1']) {
    const cmd = parse(run, order)
    if (!cmd.commit) throw Error(order + ': ' + cmd.text)
    cmd.commit()
  }
  return run
}
