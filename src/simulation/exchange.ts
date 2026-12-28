import { fixture } from './practice'
// Carry-in timers are absolute. The first charge point is already partway through its period.
export function exchange() {
  const state = fixture([
    ['A1', 85, 55],
    ['A2', 81, 160],
    ['A3', 17, 3],
    ['A4', 18, 120],
    ['A5', 19, 120],
    ['A6', 20, 120],
    ['A7', 21, 120],
    ['A8', 132, 123],
    ['A9', 133, 100],
    ['A10', 149, 100],
    ['B1', 93, 150],
    ['B2', 29, 160],
    ['B3', 141, 200],
    ['B4', 138, 120],
  ])
  for (const a of state.ships) a.direct = { field: 'recharge', value: '' }
  function shot(source: string, first: string, d: number, power: number, next: number, charge = 0) {
    const a = state.ships.find((a) => a.id === source)!
    a.direct = undefined
    a.charge = charge
    a.work = {
      key: '0-' + source + '/' + source,
      first,
      goal: power,
      next,
      stage: 'charge',
      policy: 'safe',
      beam: { source, d, power, pay: { [source]: power } },
    }
  }
  shot('B1', 'A1', 3, 20, 6, 11)
  shot('A2', 'A1', 0, 43, 4)
  shot('B2', 'A7', 3, 43, 4)
  shot('B3', 'B4', 3, 99, 6)
  const get = (id: string) => state.ships.find((a) => a.id === id)!
  get('A1').heading = 0
  get('A1').direct = { field: 'fire', value: 'E 50' }
  get('A3').charge = get('A8').charge = 120
  for (const id of ['A5', 'B4']) {
    const a = get(id)
    a.direct = undefined
    a.nav = { mode: 'move', target: 'SE', left: 1 }
  }
  return state
}
