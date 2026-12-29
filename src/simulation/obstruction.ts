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

export function reportWait(ships: Pilot[], events: Run['events'], checkClearance = false) {
  const groups = new Map<string, BridgeMessage>()
  for (const ship of ships) {
    const { action } = ship
    const sender = ship.queue[0]?.groupSender
    function notify(clear: boolean, index = 0) {
      if (!sender) {
        events.push({
          sender: ship.id + ' Bridge',
          ack: clear ? "Captain, the route is clear. I'm resuming my original order."
            : "Captain, my route is still blocked. I'll keep waiting and check back in " +
              intervalLabel(action!.reportEveryMs!) + '.',
        })
        return
      }
      const key = [sender, clear, action?.reportEveryMs, index].join('|')
      const previous = groups.get(key)
      if (previous) {
        previous.ack += ', ' + ship.id
        return
      }
      const ack = clear ? 'These ships have a clear route and will resume our order.'
        : 'These ships are still blocked. I will check back in ' + intervalLabel(action!.reportEveryMs!) + '.'
      const message = { sender, ack: ack + '\n' + ship.id }
      groups.set(key, message)
      events.push(message)
    }
    if (checkClearance && action?.reportEveryMs === undefined && !ship.report) notify(true)
    if (!action?.reportEveryMs || action.reportEveryMs < 1000 || action.elapsedMs === undefined) continue
    let index = 0
    while (action.elapsedMs >= action.reportEveryMs) {
      action.elapsedMs -= action.reportEveryMs
      notify(false, index++)
    }
  }
}
