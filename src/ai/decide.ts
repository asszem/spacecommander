import { distance, groups, neighbors, random, rays, step, type Cell } from '../board'
import { ai, type Tactic } from '../config'
import type { Beam, Plan } from '../combat/resolve'
import type { State, Ship, Choice } from '../simulation/state'
const ally = (a: Ship, b: Ship) => a.id[0] === b.id[0]
function command(state: State) {
  for (const [f, team] of Object.entries(state.fleets)) {
    const own = state.ships.filter((u) => u.id[0] === f)
    if (!own.length) continue
    const enemies = state.ships.filter((u) => u.id[0] !== f)
    const priority = (v: Ship) => Math.min(...own.map((u) => distance(u.p, v.p))) + v.e * 0.55 - v.charge
    enemies.sort((a, b) => priority(a) - priority(b))
    team.enemy =
      enemies.find((v) => v.id === team.policy.focus || v.id[0] === team.policy.focus)?.id ?? enemies[0]?.id
    if (!team.policy.strategy && state.tick - team.since < ai.dwell) continue
    const linked = groups(own).length < own.length,
      weak = own.some((u) => u.e < 3)
    const next =
      team.policy.strategy ??
      (weak && state.quiet < 3 ? 'preserve' : enemies[0]?.e <= 4 ? 'focus' : linked ? 'phalanx' : 'skirmish')
    if (next !== team.doctrine) {
      team.since = state.tick
      state.changes.push(state.tick + ' · ' + f + ' → ' + next)
    }
    team.doctrine = next
    team.reason = team.policy.strategy
      ? 'Operator preference'
      : next === 'preserve'
        ? 'Low reserves'
        : next === 'focus'
          ? 'Vulnerable rival'
          : linked
            ? 'Linked allies'
            : 'Dispersed formation'
  }
}
// Shortest open route to a neighboring engagement cell.
function routes(target: Cell, occupied: Map<number, Ship>) {
  const cost = new Map([[target.i, 0]]),
    queue = [target]
  for (const p of queue)
    for (const n of neighbors[p.i])
      if (!cost.has(n.i) && !occupied.has(n.i)) {
        cost.set(n.i, cost.get(p.i)! + 1)
        queue.push(n)
      }
  return cost
}
export function decide(state: State) {
  const { ships, setup, tick, quiet } = state
  command(state)
  const board = new Map(ships.map((u) => [u.p.i, u]))
  const rush = quiet >= ai.stall
  const plans: Plan[] = []
  const lanes = (p: Cell, ignore?: Ship) =>
    rays[p.i].map((path) => path.map((c) => board.get(c.i)).filter((v): v is Ship => !!v && v !== ignore))
  const threat = (p: Cell, u: Ship) =>
    lanes(p, u).reduce((n, [v]) => n + (v && !ally(u, v) ? v.charge + Math.max(0, v.e - 1) : 0), 0)
  const opening = (u: Ship, v: Ship) => !rush && distance(u.p, v.p) > ai.range
  for (const g of groups(ships)) {
    const f = g[0].id[0],
      team = state.fleets[f],
      style = team.doctrine
    const pool: { u: Ship; v: Ship; d: number; score: number }[] = []
    const enemies = ships.filter((u) => u.id[0] !== f)
    let cohesion = 0
    for (const u of g) {
      const profile = state.profiles[u.id],
        pref = u.policy.strategy
      const aggression =
        u.policy.aggression ??
        Math.max(
          0,
          Math.min(1, u.weights.aggression + (style === 'focus' ? 0.23 : style === 'preserve' ? -0.23 : 0)),
        )
      const link =
        u.policy.cohesion ??
        Math.max(
          0,
          Math.min(1, u.weights.cohesion + (style === 'phalanx' ? 0.4 : style === 'skirmish' ? -0.4 : 0)),
        )
      cohesion += link
      const bias = (t: Tactic) => (pref === t ? ai.preferenceBonus : profile.tactic === t ? 1 : 0)
      const priority = (v: Ship) =>
        distance(u.p, v.p) +
        v.e * 0.14 -
        v.charge -
        (team.policy.focus === v.id ? 1000 : 0) -
        (v.id === team.enemy ? (style === 'focus' ? 5 : 1) : 0) -
        (team.policy.focus === v.id[0] ? 6 : 0)
      const target = enemies.slice().sort((a, b) => priority(a) - priority(b))[0]
      const incoming = threat(u.p, u)
      const wait = ships.length <= 5 && u.e === 2 && incoming === 1
      const choices: Choice[] = []
      function add(c: Choice) {
        c.score += bias(c.tactic) + random(setup.seed, tick, u.id, choices.length) * 0.8
        choices.push(c)
      }
      add({
        tactic: 'recharge',
        score: wait
          ? 40
          : u.e <= 1
            ? 50
            : u.e <= 3 && !rush
              ? 6 + (1 - aggression) * 4
              : 1 + Math.min(3, 5 / u.e),
        threat: incoming,
      })
      lanes(u.p).forEach(([v, ...behind], d) => {
        if (!v || (opening(u, v) && team.policy.focus !== v.id)) return
        const shoot = (power: number): Plan => ({
          beams: [{ source: u.id, d, power, pay: { [u.id]: power } }],
        })
        if (u.charge && !ally(u, v)) {
          add({
            tactic: 'hunter',
            score: 40 + (team.policy.focus === v.id ? 100 : 0),
            power: u.charge,
            target: v.id,
            plan: shoot(u.charge),
          })
          return
        }
        if (ally(u, v)) {
          if (!u.charge && v.e <= 3 && u.e >= 5 && !rush) {
            const power = Math.min(3, Math.floor((u.e - v.e) / 2))
            if (power > 0)
              add({
                tactic: 'lifeline',
                score: 4 + power + (style === 'preserve' ? 6 : 0) + Math.min(3, threat(v.p, v)),
                target: v.id,
                power,
                plan: shoot(power),
              })
          }
          return
        }
        const bonus =
          (team.policy.focus === v.id ? 100 : 0) +
          (v.id === team.enemy && style === 'focus' ? 5 : 0) +
          (v.id === team.policy.focus || v.id[0] === team.policy.focus ? 6 : 0)
        const collateral =
          setup.surplus === 'pierce' && behind[0] && ally(u, behind[0]) ? Math.min(v.e - 1, behind[0].e) : 0
        pool.push({ u, v, d, score: 14 + bonus + v.e * 0.5 - collateral })
        const reserve = 1 + Math.round((1 - aggression) * 2)
        for (const power of new Set([
          1,
          Math.min(ai.burst, v.e, u.e - 1),
          Math.min(v.e, u.e - reserve),
          Math.min(v.e, u.e - 1),
          v.e,
        ])) {
          if ((power > ai.burst && !(power === v.e && power <= ai.volley)) || power <= 0 || power > u.e)
            continue
          const lethal = power >= v.e
          const sacrifice = power === u.e
          if (sacrifice && (!lethal || ships.length <= 2 || u.e === 1 || incoming < u.e || aggression < 0.68))
            continue
          if (ships.length <= 4 && incoming >= u.e && !rush && team.policy.focus !== v.id) continue
          if (
            ships.length <= 5 &&
            v.e === u.e &&
            (power > u.e / 3 || random(setup.seed, tick, u.id, 'patience') < 0.45)
          )
            continue
          const risk = Math.max(0, incoming - (u.e - power)) * (1 - aggression)
          add({
            tactic: lethal ? 'finisher' : 'hunter',
            power,
            target: v.id,
            collateral,
            threat: incoming,
            plan: shoot(power),
            score:
              5 +
              bonus +
              power * (0.6 + aggression) +
              (lethal ? 10 : 0) -
              (sacrifice ? 6 : 0) -
              Math.min(6, risk) -
              collateral * (style === 'skirmish' ? 2 : 0.6) +
              (rush ? 15 : 0),
          })
        }
      })
      if (u.e > 1) {
        const costs = routes(target.p, board)
        for (const p of neighbors[u.p.i])
          if (!board.has(p.i)) {
            const progress = distance(u.p, target.p) - (costs.get(p.i) ?? distance(p, target.p) + 1)
            const linked = neighbors[p.i].filter((c) => {
              const a = board.get(c.i)
              return a && a !== u && ally(u, a)
            }).length
            const risk = threat(p, u),
              aligned = lanes(p, u).some(([a]) => a && !ally(u, a))
            const tactic =
              incoming > 0 && risk < incoming && !rush
                ? 'withdraw'
                : linked && link > 0.58
                  ? 'battery'
                  : 'hunter'
            add({
              tactic,
              target: target.id,
              threat: risk,
              score:
                3 +
                progress * (rush ? 12 : 3) +
                (aligned ? aggression * 5 : 0) +
                (lanes(p, u).some(([a]) => a?.id === team.policy.focus && a) ? 50 : 0) +
                Math.min(2, linked) * (link - 0.45) * 4 -
                Math.min(6, risk * (1 - aggression)) +
                (tactic === 'withdraw' ? 3 : 0) -
                (p.i === u.previous ? 7 : 0),
              plan: { members: [u.id], d: rays[u.p.i].findIndex((path) => path[0]?.i === p.i) },
            })
          }
      }
      choices.sort((a, b) => b.score - a.score)
      u.choice = choices[0]
      // In a late standoff, bank a burst instead of repeatedly rebuilding already deep reserves.
      if (
        ships.length <= 4 &&
        incoming >= u.e &&
        u.e > ai.volley + ai.burst &&
        !u.charge &&
        !pref &&
        u.choice.tactic === 'recharge'
      ) {
        u.choice = { tactic: 'hunter', target: target.id, score: u.choice.score, prime: ai.burst }
      }
      u.options = choices.slice(0, 4)
      u.groupReason = undefined
    }
    const link = cohesion / g.length
    if (g.length > 1 && g.every((u) => !u.work && !u.direct && !u.nav && !u.charge)) {
      const funds = new Map(g.map((u) => [u, Math.max(0, u.e - 1)]))
      const beams: Beam[] = [],
        hit = new Set<string>(),
        used = new Set<Ship>()
      for (const { u, v, d, score } of pool.sort((a, b) => b.score - a.score)) {
        if (
          used.has(u) ||
          hit.has(v.id) ||
          v.e > ai.volley ||
          v.e > [...funds.values()].reduce((a, b) => a + b, 0) ||
          (v.e <= funds.get(u)! && link < 0.6)
        )
          continue
        const donors = g.slice().sort((a, b) => funds.get(b)! - funds.get(a)!)
        let left = v.e
        const pay: Record<string, number> = {}
        for (const a of donors) {
          const n = Math.min(left, funds.get(a)!)
          if (n) {
            pay[a.id] = n
            left -= n
          }
        }
        const participants = g.filter((a) => a === u || pay[a.id])
        if (
          participants.some((a) => !used.has(a) && a.choice!.score > score + link * 10 + (a === u ? 2 : -4))
        )
          continue
        hit.add(v.id)
        beams.push({ source: u.id, power: v.e, d, pay })
        for (const a of participants) {
          used.add(a)
          funds.set(a, 0)
          a.choice = {
            score: score + link * 10,
            tactic: a === u ? 'finisher' : 'battery',
            target: a === u ? v.id : u.id,
            power: a === u ? v.e : pay[a.id],
          }
          a.groupReason = 'Volley · ' + (pay[a.id] ?? 0) + ' planned → ' + (a.e - (pay[a.id] ?? 0)) + ' left'
        }
      }
      if (beams.length) plans.push({ beams })
      if (
        !used.size &&
        link > 0.55 &&
        g.every((a) => a.e > 2 && a.choice!.plan && 'members' in a.choice!.plan) &&
        !rush
      ) {
        const target = ships.find((v) => v.id === team.enemy)!
        const moves = rays[0]
          .map((_, d) => {
            const score = g.reduce((n, a) => {
              const p = step(a.p, d)
              return !p || (board.has(p.i) && !g.includes(board.get(p.i)!))
                ? -Infinity
                : n + distance(a.p, target.p) - distance(p, target.p) - (p.i === a.previous ? 2 : 0)
            }, 0)
            return { d, score }
          })
          .sort((a, b) => b.score - a.score)
        if (moves[0].score > 0) {
          plans.push({ members: g.map((a) => a.id), d: moves[0].d })
          for (const a of g) {
            a.choice = { tactic: 'battery', score: moves[0].score, target: target.id }
            a.groupReason = 'Translate toward ' + target.id
          }
          continue
        }
      }
      for (const a of g)
        if (!used.has(a))
          a.groupReason = pool.length
            ? 'Volley too costly or lower utility'
            : 'No pooled lane · move separately or rest'
      if (used.size) {
        for (const a of g) if (!used.has(a) && a.choice!.plan) plans.push(a.choice!.plan)
        continue
      }
    }
    for (const a of g) if (a.choice!.plan) plans.push(a.choice!.plan)
  }
  return plans
}
