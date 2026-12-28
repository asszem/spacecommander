import { help } from './help'
import { match } from '../config'
import { describe, hex, type Pilot, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export function shipDetails(u: Pilot, paused: boolean) {
  const [active, ...queue] = u.queue
  const state = u.report
    ? 'Awaiting reply · ' + u.report.ref
    : u.action?.kind === 'brake'
      ? 'Braking'
      : u.held
        ? 'On hold'
        : u.recover
          ? 'Recharging to ' + match.recoveryReserve
          : u.rest
            ? 'Waiting'
            : u.action?.kind === 'rest'
              ? active?.follow
                ? 'Adjacent · Recharging'
                : 'Idle · Recharging'
              : 'In progress'
  const items = [
    u.e + ' energy',
    active ? 'Order · ' + describe(active) : '',
    (paused ? 'Paused · ' : '') + state,
    u.interrupt ? 'Next · ' + (u.interrupt.map(describe).join(' → ') || 'Stop') : '',
    queue.length ? 'Queued · ' + queue.map(describe).join(' → ') : '',
  ]
  return items.filter(Boolean)
}

function summary(u: Pilot, paused: boolean) {
  return [hex(u.p), ...shipDetails(u, paused), u.queue.length <= 1 ? 'Queue empty' : '']
    .filter(Boolean)
    .join(' · ')
}

export function inquiry(run: Run, input: string): Preview {
  const guide = input.includes('help')
  const request =
    /^(?:(xo|fo)(?:\s*(?:help|status))?|((?:ship|s)\d+)\s+(?:help|status)|(?:help|status)\s+(xo|fo|(?:ship|s)\d+))$/.exec(
      input,
    )
  const target = request?.slice(1).find(Boolean)?.replace(/^ship/, 's').toUpperCase()
  if (target === 'XO' || target === 'FO') {
    return {
      text: guide ? 'First Officer · Command guide' : 'First Officer · Fleet status',
      sender: 'First Officer',
      commit: () =>
        guide
          ? help(run)
          : run.ships.map((u) => u.id + ' · ' + summary(u, run.paused)).join('\n\n') || 'No ships remaining.',
    }
  }
  const u = run.ships.find((ship) => ship.id === target)
  if (!u) return { text: 'Request ' + (guide ? 'help' : 'status') + ' from a live ship, XO or FO.' }
  return {
    u,
    text: u.id + (guide ? ' · Ship commands' : ' · Ship status'),
    sender: u.id + ' Bridge',
    commit: () => (guide ? help(run, u) : summary(u, run.paused)),
  }
}
