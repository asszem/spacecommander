import { defaults, match } from '../config'
import type { Pilot, Run } from './sandbox'

const tick = defaults.rules.tick

// Count only running time, at the playback speed in effect for each interval.
export function accountWait(ships: Pilot[], delta: number, msPerTick: number) {
  for (const { action } of ships) {
    if (action?.kind === 'retry') action.elapsedMs = (action.elapsedMs ?? 0) + delta * msPerTick / tick
  }
}

export function retryObstacle(ship: Pilot, now: number, searching = false, groupConflict = false) {
  const prior = ship.action?.kind === 'retry' ? ship.action : undefined
  // Explicit Wait stays active until clearance, even after the initial alert timeout.
  if (prior?.reportEveryMs !== undefined) {
    if (prior.at <= now) prior.at = now + tick
    return true
  }
  const start = prior?.start ?? now
  const limit = groupConflict ? match.groupWaitTicks : match.obstacleWaitTicks
  if (now - start >= limit * tick) return false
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

export function intervalLabel(ms: number) {
  const minutes = ms % 60000 === 0
  const count = ms / (minutes ? 60000 : 1000)
  return count + (minutes ? ' minute' : ' second') + (count === 1 ? '' : 's')
}

export type BridgeMessage = { sender: string; ack: string }

export function reportWait(ship: Pilot, events: Run['events']) {
  const action = ship.action
  if (!action?.reportEveryMs || action.reportEveryMs < 1000 || action.elapsedMs === undefined) return
  while (action.elapsedMs >= action.reportEveryMs) {
    action.elapsedMs -= action.reportEveryMs
    events.push({
      sender: ship.id + ' Bridge',
      ack: "Captain, my route is still blocked. I'll keep waiting and check back in " +
        intervalLabel(action.reportEveryMs) + '.',
    })
  }
}
