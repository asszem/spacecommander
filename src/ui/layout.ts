import { validBalance, ships, scenarioLimits } from '../config'
import { validateRoster } from '../simulation/players'
import { decodeRun, encodeRun } from '../simulation/navigationSave'
import type { Run } from '../simulation/sandbox'
import { cells } from '../board'
import { fresh, type Layout } from '../simulation/sandbox'
const key = 'space-commander.navigation.v1'
const legacyKey = 'hex-fleet.navigation.v1'
export function validateLayout(v: Layout) {
  const indices = [...v.rocks, ...v.ships.map((s) => s.i)]
  if (
    (v.balance !== undefined && !validBalance(v.balance)) ||
    !Array.isArray(v.rocks) ||
    (!v.roster && !v.ships.length) ||
    !v.ships.every(s => Number.isSafeInteger(s.e) && s.e >= 0 && (!s.type || s.e <= scenarioLimits.energy) &&
      (s.maxHull === undefined || (Number.isInteger(s.maxHull) && s.maxHull > 0 && s.maxHull <= scenarioLimits.hp)) &&
      (s.maxShield === undefined || (Number.isInteger(s.maxShield) && s.maxShield >= 0 && s.maxShield <= scenarioLimits.hp)) &&
      (s.maxCharge === undefined || (Number.isInteger(s.maxCharge) && s.maxCharge > 0 && s.maxCharge <= scenarioLimits.charge)) &&
      (s.charge === undefined || (Number.isInteger(s.charge) && s.charge >= 0 && s.charge <= (s.maxCharge ?? ships.laser))) &&
      (s.type === undefined || typeof s.type === 'string')) ||
    indices.some((i) => !Number.isInteger(i) || !cells[i]) ||
    new Set(indices).size !== indices.length ||
    typeof v.seed !== 'string' ||
    !v.seed ||
    (v.lastRock !== undefined && (!Number.isSafeInteger(v.lastRock) || v.lastRock < v.rocks.length)) ||
    (v.objectIds !== undefined &&
      (!Array.isArray(v.objectIds) ||
        v.objectIds.length !== v.rocks.length ||
        v.objectIds.some((id, j, ids) => {
          if (v.lastRock === undefined) return id !== 'O' + (j + 1)
          const n = Number(id.slice(1))
          return !Number.isSafeInteger(n) || id !== 'O' + n || n > v.lastRock ||
            n <= (j ? Number(ids[j - 1].slice(1)) : 0)
        }))) ||
    !Number.isInteger(v.ms) ||
    v.ms <= 0 ||
    v.ms > 60000
  )
    throw Error()
  validateRoster(v)
  delete v.seconds
}

export function load(warn: (s: string) => void) {
  try {
    const current = localStorage.getItem(key)
    const raw = current ?? localStorage.getItem(legacyKey)
    if (!raw) return fresh()
    const v: Layout = JSON.parse(raw)
    validateLayout(v)
    if (current === null) save(v, warn)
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
    localStorage.removeItem(legacyKey)
  } catch {
    warn('Storage unavailable. Changes apply only to this page.')
  }
}

const progressKey = 'space-commander.run.v1'
let lastSnapshot: string | null = null
let savedLayout: string | null = null
let protectedSave = false

function backup(raw: string, warn: (s: string) => void) {
  protectedSave = true
  const base = progressKey + '.pre-components'
  let key = base
  for (let n = 2; localStorage.getItem(key) && localStorage.getItem(key) !== raw; n++) key = base + '.' + n
  localStorage.setItem(key, raw)
  protectedSave = false
  warn('Previous run backed up as ' + key + '. Battery and laser stores are capped at the new limits.')
}

export function loadProgress(layout: Layout, warn: (s: string) => void) {
  try {
    const raw = localStorage.getItem(progressKey)
    if (raw) {
      lastSnapshot = raw
      savedLayout = localStorage.getItem(key)
      let backedUp = false
      try {
        if (JSON.parse(raw).rules < 11) {
          backup(raw, warn)
          backedUp = true
        }
        return decodeRun(raw, layout)
      } catch (error) {
        if (!backedUp && !protectedSave) backup(raw, warn)
        throw error
      }
    }
  } catch {
    warn('Saved progress unavailable or incompatible. Restarting the saved layout. Use the original game version to recover incompatible orders.')
  }
}

export function saveProgress(run: Run | null, warn: (s: string) => void) {
  try {
    if (protectedSave) return warn('Could not back up the original run. Autosave is off. Use Save game.')
    lastSnapshot = run ? encodeRun(run) : null
    savedLayout = localStorage.getItem(key)
    if (lastSnapshot) localStorage.setItem(progressKey, lastSnapshot)
    else localStorage.removeItem(progressKey)
  } catch {
    warn('Could not update saved progress. Reloading may lose changes.')
  }
}

// Retain fractional work on reload without overwriting a different tab's game.
export function checkpointOnExit(run: Run, warn: (s: string) => void) {
  try {
    if (lastSnapshot && localStorage.getItem(progressKey) === lastSnapshot &&
      localStorage.getItem(key) === savedLayout) saveProgress(run, warn)
  } catch {
    warn('Storage unavailable. Progress may be lost.')
  }
}

export const commandOptions = ['preserve-command', 'show-assistant', 'insert-mode', 'allow-mouse'] as const
export type CommandOption = typeof commandOptions[number]

export function commandPreference(option: CommandOption, warn: (s: string) => void, enabled?: boolean) {
  const key = 'space-commander.' + option + '.v1'
  const defaultValue = option !== 'allow-mouse'
  try {
    if (enabled === undefined) {
      const value = localStorage.getItem(key)
      return defaultValue ? value !== 'off' : value === 'on'
    }
    if (enabled === defaultValue) localStorage.removeItem(key)
    else localStorage.setItem(key, enabled ? 'on' : 'off')
  } catch {
    warn('The command preference is only available on this page.')
  }
  return enabled ?? defaultValue
}

export function hexNumbers(warn: (s: string) => void, enabled?: boolean) {
  const key = 'space-commander.hex-numbers.v1'
  try {
    if (enabled === undefined) return localStorage.getItem(key) === 'on'
    if (enabled) localStorage.setItem(key, 'on')
    else localStorage.removeItem(key)
  } catch {
    warn('Hex number preferences are only available on this page.')
  }
  return enabled ?? false
}

export function shipModel(warn: (s: string) => void, index?: number) {
  const key = 'space-commander.ship-model.v1'
  try {
    if (index === undefined) return Number(localStorage.getItem(key))
    if (index === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, String(index))
  } catch {
    warn('Your ship model selection is only available on this page.')
  }
  return index ?? 0
}
