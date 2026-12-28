import { cells } from '../board'
import { fresh, type Layout } from '../simulation/sandbox'
const key = 'hex-fleet.navigation.v1'
export function load(warn: (s: string) => void) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fresh()
    const v: Layout = JSON.parse(raw)
    const indices = [...v.rocks, ...v.ships.map((s) => s.i)]
    if (
      !Array.isArray(v.rocks) ||
      !v.ships.length ||
      !v.ships.every((s, j) => s.id === 'S' + (j + 1) && Number.isSafeInteger(s.e) && s.e > 0) ||
      indices.some((i) => !Number.isInteger(i) || !cells[i]) ||
      new Set(indices).size !== indices.length ||
      typeof v.seed !== 'string' ||
      !v.seed ||
      (v.objectIds !== undefined &&
        (!Array.isArray(v.objectIds) ||
          v.objectIds.length !== v.rocks.length ||
          v.objectIds.some((id, j) => id !== 'O' + (j + 1)))) ||
      !Number.isInteger(v.ms) ||
      v.ms <= 0 ||
      v.ms > 60000
    )
      throw Error()
    delete v.seconds
    return v
  } catch {
    warn('Saved layout unavailable or invalid. Using a fresh board.')
    return fresh()
  }
}
export function save(layout: Layout | null, warn: (s: string) => void) {
  try {
    if (layout) localStorage.setItem(key, JSON.stringify(layout))
    else localStorage.removeItem(key)
  } catch {
    warn('Storage unavailable. Changes apply only to this page.')
  }
}
