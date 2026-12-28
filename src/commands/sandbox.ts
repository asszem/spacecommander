import { location, projected } from './location'
import {
  persistent,
  describe,
  headings,
  trace,
  type Run,
  type Order,
  type Pilot,
  type Report,
} from '../simulation/sandbox'
import type { Cell } from '../board'
export const short = ['e', 'ne', 'nw', 'w', 'sw', 'se', 'n', 's']
const aliases = new Map([...short, ...headings.slice(0, 8)].map((s, i) => [s, i % 8]))
aliases.set('right', 0).set('left', 3).set('up', 6).set('down', 7)
export type Preview = {
  approach?: number
  overlay?: boolean
  follow?: boolean
  match?: string
  text: string
  recognized?: string
  missing?: string
  note?: string
  completion?: string
  u?: Pilot
  route?: Cell[]
  danger?: number
  canTarget?: boolean
  cursor?: Cell
  invalidTarget?: string
  commit?: () => string
  report?: Report
  execute?: boolean
}
export function parse(run: Run, input: string): Preview {
  const result = interpret(run, input)
  result.overlay = /\b(m|move|p|patrol|h\d*)\b/i.test(input)
  result.follow = /\b(f|follow)\b/i.test(input)
  result.match = input.toUpperCase().match(/\b[HSO]\d*(?=!?$)/)?.[0]
  return result
}
function interpret(run: Run, input: string): Preview {
  const raw = input.trim().toLowerCase()
  if (raw === 'e' || raw === 'execute')
    return {
      text: run.paused ? 'Resume simulation' : 'Already running',
      note: run.paused ? 'Resume simulation' : 'Already running',
      recognized: 'execute',
      completion: raw === 'e' ? 'execute ' : undefined,
      execute: true,
    }
  if (raw.indexOf('!') !== raw.lastIndexOf('!')) return { text: 'Use a single ! before or after the order.' }
  const urgent = raw.startsWith('!') || raw.endsWith('!')
  if (/\b(f|follow|p|patrol|[oh]\d*)\b/.test(raw)) return location(run, raw, urgent)
  let u: Pilot | undefined,
    ref: Report | undefined,
    d: number | undefined,
    n: number | undefined,
    verb = ''
  const reply = () => ['wait', 'stop', 'navigate', 'recharge', 'remain', 'cancel', 'resume'].includes(verb)
  const recognized = () =>
    [
      ref?.ref,
      u?.id,
      verb === 'm' ? 'move' : verb,
      d === undefined ? '' : headings[d],
      n ? n + ' ' + (n === 1 ? 'hex' : 'hexes') : '',
      urgent ? 'Immediately!' : '',
    ]
      .filter(Boolean)
      .join(' ')
  const error = (text: string) => ({
    text,
    u,
    recognized: recognized(),
    note: text,
  })
  let last = ''

  const [first, ...legs] = raw.replace(/^!|!$/, '').split(',')
  const extra: Order[] = []
  for (const leg of legs) {
    const match = /^\s*([a-z]+)\s+(\d+)\s*$/.exec(leg)
    if (!match || !aliases.has(match[1]) || !Number.isSafeInteger(+match[2]) || +match[2] < 1)
      return error('Use a direction and distance after each comma.')
    extra.push({ d: aliases.get(match[1])!, left: +match[2] })
  }
  for (const token of first.trim().split(/\s+/).filter(Boolean)) {
    const previous = last
    last = token
    if (/^s(?:hip)?\d+$/.test(token)) {
      if (u) return error('Use one ship ID.')
      u = run.ships.find((v) => v.id === token.replace(/^ship/, 's').toUpperCase())
      if (!u)
        return error(
          'Choose a live ship · ' +
            run.ships
              .slice(0, 6)
              .map((v) => v.id)
              .join(' '),
        )
    } else if (/^n\d+$/.test(token)) {
      if (ref) return error('Use one report.')
      ref = run.reports.find((v) => v.ref === token.toUpperCase() && !v.answered)
      if (!ref) return error('No active report with that number.')
    } else if (aliases.has(token)) {
      if (d !== undefined) return error('Choose one direction.')
      d = aliases.get(token)
    } else if (/^\d+$/.test(token)) {
      if (n !== undefined || !Number.isSafeInteger(+token) || +token < 1)
        return error('Use one positive whole distance.')
      n = +token
    } else if ((token === 'hex' || token === 'hexes') && /^\d+$/.test(previous)) {
      if (token !== (n === 1 ? 'hex' : 'hexes')) return error('Use 1 hex or multiple hexes.')
    } else if (
      ['move', 'm', 'wait', 'stop', 'navigate', 'recharge', 'remain', 'cancel', 'resume'].includes(token) &&
      !verb
    )
      verb = token
    else
      return error(
        'Check “' +
          token +
          '” · ' +
          [
            ...aliases.keys(),
            'move',
            'wait',
            'stop',
            'navigate',
            'resume',
            ...run.ships.map((v) => v.id.toLowerCase()),
          ]
            .filter((k) => k.startsWith(token))
            .slice(0, 6)
            .join(' ') +
          ' · Try S1 NE 2',
      )
  }
  if (extra.length && (!u || d === undefined || !n))
    return error('Start with a ship, direction and distance.')
  if (ref && u && ref.ship !== u) return error('Report belongs to ' + ref.ship.id)
  u ??= ref?.ship
  const ship = u
  const action =
    d === undefined
      ? 'Move' + (n ? ' ' + n : '') + ' · Choose direction · E NE NW W SW SE N S'
      : 'Move ' + describe({ d, left: n ?? 1 })
  if ((ref || reply()) && (d !== undefined || n || urgent || verb === 'move' || verb === 'm'))
    return error('Use a reply alone with the ship or report ID.')
  const expanded =
    last === 'm'
      ? 'move'
      : /^s\d+$/.test(last)
        ? 'Ship' + last.slice(1)
        : aliases.has(last)
          ? headings[aliases.get(last)!]
          : undefined
  const draft = input.trim().replace(/!$/, '').trimEnd()
  const finish = (value: string) => value + (raw.endsWith('!') ? '!' : '') + ' '
  const completion =
    expanded && expanded !== last ? finish(draft.slice(0, -last.length) + expanded) : undefined
  const missing = [
    !ship ? 'Ship ID' : '',
    !reply() && !ref && !verb && d === undefined ? 'move' : '',
    !reply() && !ref && d === undefined ? 'direction' : '',
    !reply() && !ref && !n ? '1 hex' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  if (!ship) {
    const choices =
      run.ships
        .slice(0, 6)
        .map((v) => v.id)
        .join(' ') || 'Right-click to place one'
    return {
      text: 'Choose ship · ' + choices,
      recognized: recognized(),
      missing,
      completion,
      note: choices,
    }
  }
  if (ref || reply()) {
    if (verb === 'resume' && !ref && ship.held)
      return {
        u,
        recognized: recognized(),
        completion,
        text: ship.id + ' · Resume queue',
        commit: () => {
          ship.held = false
          run.schedule()
          return ship.id + ' resumed.'
        },
      }
    const r = ship.report
    if (!ref && verb === 'stop' && ship.queue.length)
      return {
        u,
        text: 'Stop ' + ship.id,
        commit: () => run.issue(ship, [], true, true),
      }
    if (!r || verb === 'resume') return error('No matching request from ' + ship.id)
    const title = r.ref + ' · ' + ship.id + ' · Helm — ' + r.text
    if (!verb)
      return {
        u,
        report: r,
        recognized: recognized(),
        missing: r.choices.join(' · '),
        note: title,
        completion: /^n\d+$/.test(raw) ? r.ref + ' ' + ship.id + ' ' : undefined,
        text: title + ' ' + r.choices.join(' · '),
      }
    if (!r.choices.some((c) => c.toLowerCase() === verb)) return error('Choose ' + r.choices.join(' / '))
    const path = verb === 'navigate' ? run.detour(ship) : undefined
    if (verb === 'navigate' && !path?.length)
      return error('No open route to the original destination. Wait or stop.')
    return {
      u,
      report: r,
      recognized: recognized(),
      note: verb === 'recharge' ? r.text : undefined,
      completion,
      text:
        ship.id +
        ' · ' +
        verb +
        (path
          ? ' ' +
            path.length +
            ' hexes · ' +
            (path.length - r.order.left) +
            ' extra energy · reserve ' +
            (ship.e - path.length) +
            (ship.e <= path.length
              ? persistent(r.order)
                ? ' · Safety stop'
                : ' · Fatal step ' + ship.e
              : '')
          : ''),
      route: path,
      danger: ship.e,
      commit: () => run.answer(r, verb, path),
    }
  }
  const title =
    'Ship ' +
    ship.id +
    ' · ' +
    action +
    (urgent ? ' · Immediately!' + (ship.queue.length ? ' Replaces ' + describe(ship.queue[0]) : '') : '')
  const ahead = projected(run, ship, urgent)
  if (d === undefined)
    return {
      u,
      text: title,
      canTarget: n === undefined,
      route: n === undefined && ahead.length ? trace(ship, ahead).route : undefined,
      recognized: recognized(),
      missing,
      completion,
      note: ship.report ? ship.report.choices.join(' / ') : ship.held ? 'Resume' : 'E NE NW W SW SE N S',
    }
  const order: Order = { d, left: n ?? 1 }
  const orders = [order, ...extra]
  const suffix = extra.map((o) => ' → ' + describe(o)).join('')
  const { route, edge } = trace(ship, [...ahead, ...orders])
  const block = route.find((p) => run.obstacle(p, ship))
  const warning =
    (!urgent && ship.queue.some(persistent) ? ' · Queued behind continuous order · use ! to replace' : '') +
    (block ? ' · ' + run.obstacle(block, ship) + ' ahead' : '') +
    (edge ? ' · Board edge' : '') +
    (route.length >= ship.e ? ' · Fatal step ' + ship.e : '')
  return {
    u,
    recognized: recognized() + suffix,
    invalidTarget: edge
      ? 'Board edge'
      : block
        ? run.obstacle(block, ship) + ' in the way'
        : route.length >= ship.e
          ? 'Insufficient energy'
          : route.at(-1) === ship.p
            ? 'Already on this hex'
            : undefined,
    missing,
    completion: n ? completion : finish(draft + ' 1 hex'),
    note: (urgent && ship.queue.length ? 'Replaces ' + describe(ship.queue[0]) : '') + warning,
    text: title + suffix + warning,
    route,
    danger: ship.e,
    commit: () => run.issue(ship, orders, urgent),
  }
}
