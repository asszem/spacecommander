import type { Pilot, Run } from '../simulation/sandbox'

export function help(run: Run, ship?: Pilot) {
  const id = ship?.id ?? run.ships[0]?.id ?? 'S1'
  const target = run.ships.find((u) => u.id !== id)?.id ?? run.layout.objectIds?.[0]
  const lines = [
    id + ' move NE 3 · Burn three hexes northeast.',
    id + ' m H12 · Navigate to a hex. Use a ship or asteroid ID for its current location.',
    id + ' patrol H12 H34 · Repeat between waypoints. One waypoint returns to the start.',
    !ship || target ? id + ' follow ' + (target ?? 'S2') + ' · Stay beside a ship or asteroid.' : '',
    id + ' status · Position, energy and orders.',
    id + ' help · Available ship commands.',
    'Use m, p or f for short. Add ! to replace an order.',
    !ship || ship.queue.length ? id + ' stop · End the order and hold the queue.' : '',
    !ship || ship.held ? id + ' resume · Continue a held queue.' : '',
  ]
  if (ship?.report) lines.push(ship.report.ref + ' · Reply with ' + ship.report.choices.join(', ') + '.')
  if (!ship)
    lines.push(
      'XO or FO · Status for all ships. XO help · This guide.',
      'N1 + reply · Wait and retry, Stop or Navigate around a blockage. Recharge, Remain or Cancel at low energy. Follow, Move or Stop if a target leaves.',
      'Comma · Submit orders together. Space · Pause or resume. E or Execute · Resume.',
    )
  return lines.filter(Boolean).join('\n')
}
