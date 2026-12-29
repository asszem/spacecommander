import { defaults, match } from '../config'
import type { Pilot } from './sandbox'

const tick = defaults.rules.tick

// Count only running time, at the playback speed in effect for each interval.
export function accountWait(ships: Pilot[], delta: number, msPerTick: number) {
  for (const { action } of ships) {
    if (action?.kind === 'retry') action.elapsedMs = (action.elapsedMs ?? 0) + delta * msPerTick / tick
  }
}

export function retryObstacle(ship: Pilot, now: number, searching = false) {
  const prior = ship.action?.kind === 'retry' ? ship.action : undefined
  const start = prior?.start ?? now
  if (now - start >= match.obstacleWaitTicks * tick) return false
  ship.heading = undefined
  ship.action = { kind: 'retry', searching, start, at: now + tick, elapsedMs: prior?.elapsedMs ?? 0 }
  return true
}

export function duration(ms: number) {
  const seconds = Math.round(ms / 1000)
  if (!seconds) return 'less than a second'
  const minutes = Math.floor(seconds / 60)
  return (minutes ? minutes + ' min ' : '') + seconds % 60 + ' sec'
}
