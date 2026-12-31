import { advanceBattle, outcome } from '../src/ai/commander'
import { enablePlayers } from '../src/simulation/setup'
import { fresh, Run } from '../src/simulation/sandbox'
import type { Beam } from '../src/simulation/lasers'

export const scenarios: Record<string, number[][]> = {
  four: [[1], [26], [87], [109]],
  symmetric: [[17], [30], [145], [158]],
  teams: [
    [17, 18],
    [30, 29],
  ],
  duel: [[16], [21]],
}

export function battle(seed: string, positions = scenarios.four, rocks: number[] = []) {
  const run = new Run({ ...fresh(), seed, ships: [], rocks })
  enablePlayers(run)
  run.paused = true
  positions.forEach((fleet, index) => {
    const p = run.players[index]
    p.control = 'ai'
    for (const i of fleet) run.addShip(i, p.id)
  })
  run.paused = false
  return run
}

export function simulate(run: Run, trace = false, limit = 180000) {
  const { seed } = run.layout
  let lastPenetration = 0
  const seen = new Set<Beam>()
  const positions = new Map(run.ships.map((u) => [u, u.p]))
  let moves = 0,
    commands = 0,
    rejected = 0,
    damage = 0,
    friendlyFire = 0,
    last = 0,
    inactivity = 0
  while (!run.paused && run.now < limit) {
    advanceBattle(run, Math.min(250, limit - run.now), {
      submitted(view, text, accepted) {
        if (accepted) commands++
        else rejected++
        if (trace) console.log(view.now, view.active, text, accepted)
      },
    })
    for (const ship of run.ships) {
      if (positions.get(ship) !== ship.p) moves++
      positions.set(ship, ship.p)
    }
    for (const b of run.beams)
      if (!seen.has(b)) {
        seen.add(b)
        damage += b.damage
        if (b.hull) lastPenetration = b.at
        if (b.hit?.startsWith('S')) friendlyFire++
        inactivity = Math.max(inactivity, b.at - last)
        last = b.at
      }
    for (const crew of run.crews.values()) crew.history.push(...crew.events.splice(0))
  }
  inactivity = Math.max(inactivity, run.now - last)
  const result = outcome(run) ?? (run.now - last >= 30000 ? 'stall' : 'timeout')
  const survivors =
    typeof result === 'string' && result !== 'draw'
      ? run.ships.map((u) => ({
          owner: u.owner,
          ship: u.id,
          hex: u.p.i + 1,
          charge: u.charge,
          hull: u.hull,
          shield: u.shield,
          energy: u.e,
          following: u.queue[0]?.follow,
          aiming: u.weapons[0]?.target,
          alert: u.report?.text,
          decision: run.crews.get(u.owner)?.commander?.reason,
        }))
      : undefined
  return {
    seed,
    result,
    duration: run.now,
    commands,
    rejected,
    moves,
    shots: seen.size,
    damage,
    friendlyFire,
    destroyed: run.layout.ships.length - run.ships.length,
    inactivity,
    lastPenetration,
    survivors,
  }
}
