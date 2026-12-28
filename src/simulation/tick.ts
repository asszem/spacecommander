import { learn } from '../ai/learn'
import { apply, type State, type Order } from './state'
import { decide } from '../ai/decide'
import { navigation, directions } from './navigation'
import { resolve, type Plan } from '../combat/resolve'
export function advance(prev: State, orders: Order[] = []) {
  if (prev.result) throw Error('Battle complete')
  const state: State = {
    ...prev,
    tick: prev.tick + 1,
    quiet: prev.quiet + 1,
    stats: { ...prev.stats },
    changes: [...prev.changes],
    adjustments: { ...prev.adjustments },
    fleets: structuredClone(prev.fleets),
    ships: prev.ships.map((u) => ({
      ...u,
      policy: { ...u.policy },
      weights: { ...u.weights },
      status: undefined,
    })),
  }
  const messages = orders
    .slice()
    .sort((a, b) => a.seq - b.seq)
    .map((o) => apply(state, o))
  for (const team of Object.values(state.fleets)) {
    const focus = team.policy.focus
    if (focus && focus.length > 1 && !state.ships.some((u) => u.id === focus)) delete team.policy.focus
  }
  const plans: Plan[] = []
  if (!state.settling) {
    const opposed = new Set(state.ships.map((u) => u.id[0])).size > 1
    if (opposed) {
      for (const plan of decide(state)) {
        const ids =
          'members' in plan ? plan.members : plan.beams.flatMap((b) => [b.source, ...Object.keys(b.pay)])
        if (!state.ships.some((u) => ids.includes(u.id) && (u.direct || u.nav || u.work))) plans.push(plan)
      }
    }
    for (const u of state.ships) {
      if (!opposed) u.choice = undefined
      if (u.work || u.direct || u.nav) {
        u.choice = undefined
        u.options = undefined
        u.groupReason = undefined
      }
      if (u.work) continue
      if (u.direct) {
        u.status ??= u.direct.field + ' ' + u.direct.value
        if (u.direct.field === 'fire') {
          const [dir, n] = u.direct.value.split(' ')
          plans.push({
            beams: [{ source: u.id, d: directions.indexOf(dir), power: +n, pay: { [u.id]: +n } }],
          })
        }
      } else if (u.nav) {
        const move = navigation(state, u)
        if (move) plans.push(move)
      }
    }
  }
  const committed = structuredClone(state.fleets)
  const decisions = state.ships
  const { ships, result, events, active, settling } = resolve(
    decisions,
    plans,
    state.setup,
    state.tick,
    state.active,
    state.practice,
    state.settling,
    state.fleets,
  )
  Object.assign(state, { ships, result, active, settling })
  const { stats } = state
  for (const e of events) {
    if (e.kind === 'launch' && Object.keys(e.shot!.pay).some((id) => id !== e.id)) stats.pooled++
    if (e.kind === 'damage') {
      const source = e.source!
      if (source[0] === e.id[0]) stats.friendly += e.amount
      else {
        stats.damage += e.amount
        stats.first ||= state.tick
        state.quiet = 0
      }
    }
    if (e.kind === 'heal' && e.after - e.amount <= 3) stats.transfers += e.amount
  }
  learn(state, events)
  stats.casualties += decisions.length - ships.length
  return { orders, committed, initial: prev.active, state, events, decisions, messages }
}
export type Frame = ReturnType<typeof advance>
