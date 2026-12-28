import { learn } from '../ai/learn'
import { apply, type State, type Order } from './state'
import { decide } from '../ai/decide'
import { resolve } from '../combat/resolve'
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
    ships: prev.ships.map((u) => ({ ...u, policy: { ...u.policy }, weights: { ...u.weights } })),
  }
  const messages = orders
    .slice()
    .sort((a, b) => a.seq - b.seq)
    .map((o) => apply(state, o))
  const plans = decide(state)
  const { ships, result, events } = resolve(state.ships, plans, state.setup, state.tick)
  const decisions = state.ships
  state.ships = ships
  state.result = result
  const { stats } = state
  for (const e of events) {
    if (e.kind === 'move')
      ships.find((u) => u.id === e.id)!.previous = decisions.find((u) => u.id === e.id)!.p.i
    if (e.kind === 'launch' && Object.keys(e.shot!.pay).some((id) => id !== e.id)) stats.pooled++
    if (e.kind === 'damage') {
      const source = events.find((x) => x.key === e.key && x.shot)!.id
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
  return { state, events, decisions, messages }
}
export type Frame = ReturnType<typeof advance>
