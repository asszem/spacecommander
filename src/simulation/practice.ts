import { cells } from '../board'
import { defaults } from '../config'
import { init } from './state'
export type Placement = [string, number, number]
export function fixture(layout: Placement[]) {
  const s = init({
    ...defaults,
    players: 2,
    seed: 'TRAIN',
    ships: 10,
    energy: 8,
    presets: { A: 'phalanx', B: 'preserve' },
  })
  const all = s.ships
  s.ships = layout.map(([id, i, e]) => {
    const u = all.find((a) => a.id === id)
    if (
      !u ||
      !cells[i] ||
      !Number.isInteger(e) ||
      e < 1 ||
      e > 500 ||
      layout.filter((a) => a[1] === i || a[0] === id).length > 1
    )
      throw Error('Use a vacant cell 0–175, unique ID A1–B10 and energy 1–500.')
    return { ...u, p: cells[i], e }
  })
  s.practice = true
  return s
}
