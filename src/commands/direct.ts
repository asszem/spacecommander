import { ids, view, policies, type Policy } from '../config'
import { directions } from '../simulation/navigation'
import type { Context } from './registry'
import type { Order } from '../simulation/state'

export const labels: Record<Policy, string> = {
  hold: 'Hold Fire',
  safe: 'Safe Fire',
  adaptive: 'Adaptive Fire',
  last: 'Last Stand',
}
const full = ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast']
const counts = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const verbs = ['approach', 'follow', 'align', 'avoid', 'avoid los']
type Request = Pick<Order, 'field' | 'targets' | 'value'> & { hint: string }
const own = (c: Context) => c.ships.filter((u) => u.id[0] === c.owner)
const hostile = (c: Context) => c.ships.filter((u) => u.id[0] !== c.owner)
function normalize(input: string) {
  return input
    .toLowerCase()
    .replace(/[,!?]|\.$/g, ' ')
    .replace(/(north|south)[ -](east|west)/g, '$1$2')
    .replace(/[a-z]+/g, (w) =>
      full.includes(w)
        ? directions[full.indexOf(w)].toLowerCase()
        : counts.includes(w) && w !== 'one'
          ? String(counts.indexOf(w))
          : w,
    )
    .replace(/\bone hex(es)?\b/g, '1')
    .replace(/\bhex(es)?\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^cancel charging on ([a-f]\d+)$/, '$1 cancel charging')
    .replace(/^([a-f]\d+ )?move (\d+) ([nesw]+)$/, '$1move $3 $2')
    .replace(/charge (?:weapons? )?(?:to )?(\d+)/, 'charge $1')
    .replace(/^concentrate fire on$/, 'focus')
    .replace(/^(?:fire all (?:our )?power at|concentrate fire (?:on|at)) /, 'focus ')
}
export function direct(c: Context, input: string): Request | string | undefined {
  let text = normalize(input)
  if (/\bshields?\b/.test(text)) return 'Shields unavailable · choose Preserve or Recharge Energy'
  const name = view.names.findIndex((n) => text.startsWith(n.toLowerCase() + ' '))
  if (name >= 0) {
    if (ids[name] !== c.owner) return 'Take command of that fleet first'
    text = normalize(text.slice(view.names[name].length + 1))
  }
  const id = text.match(/^([a-f]\d+) /)?.[1]?.toUpperCase()
  if (id) text = text.slice(id.length + 1)
  const targets = id ? [id] : [...c.selected]
  const request = (field: Order['field'], value: string, hint = '', fleet = false): Request => ({
    field,
    value,
    hint,
    targets: fleet ? [] : targets,
  })
  if (id && !own(c).some((u) => u.id === id)) return 'Choose a living ship in your fleet'
  if (text.startsWith('focus ')) {
    const value = text.slice(6).toUpperCase()
    const target = value === 'THAT ONE' ? (c.selected.length === 1 ? c.selected[0] : '') : value
    if (!hostile(c).some((u) => u.id === target))
      return (
        'Choose a living enemy · ' +
        hostile(c)
          .map((u) => u.id)
          .join(' ')
      )
    return request('focus', target, 'fleet · coordinate fire and align', true)
  }
  const policy = text
    .replace(/^use /, '')
    .replace(/ for (?:the )?whole fleet$/, '')
    .replace(/^policy /, '')
  const key = policies.find((k) => k === policy || labels[k].toLowerCase() === policy)
  if (key || policy === 'inherit') {
    const fleet = text.endsWith('fleet') || !targets.length
    return request('execution', key ?? 'inherit', fleet ? 'ship overrides remain' : 'ship override', fleet)
  }
  if (
    !/^(force |move |approach |avoid |align |follow |cancel |charge |fire |discharge |recharge\b)/.test(text)
  )
    return
  const ships = own(c).filter((u) => targets.includes(u.id))
  if (!ships.length || ships.length !== targets.length) return 'Select living ships in your fleet first'
  if (/\b(n|s|north|south)\b/.test(text)) return 'Use NE or NW for north · SE or SW for south'
  if (text === 'recharge' || text === 'recharge energy')
    return request('recharge', '', '+1 available at tick end')
  if (text === 'cancel charging' || text === 'cancel movement')
    return request('cancel', text.slice(7), 'stored power retained')
  const match = text.match(/^(force )?move (e|ne|nw|w|sw|se)(?: ([1-9]\d{0,3}))?$/)
  if (match)
    return request(
      'navigation',
      [match[1] ? 'force' : 'move', match[2].toUpperCase(), match[3] ?? 1].join(' '),
      'replaces course · −1 per hex',
    )
  for (const v of [...verbs].reverse())
    if (text.startsWith(v + ' ')) {
      const target = text.slice(v.length + 1).toUpperCase()
      if (
        !(target === 'ANY' && v === 'avoid los') &&
        !ships.every((u) => c.ships.some((a) => a !== u && (a.id === target || a.id[0] === target)))
      )
        return 'Choose an eligible ship or fleet other than self'
      return request('navigation', v.replace(' ', '-') + ' ' + target, 'replaces course')
    }
  const charge = text.match(/^charge ([1-9]\d{0,3})$/)
  const shot = text.match(/^(fire|discharge) (e|ne|nw|w|sw|se)(?: ([1-9]\d{0,3}))?$/)
  if (!charge && !shot) return
  const power = Number(charge?.[1] ?? shot?.[3] ?? ships[0].charge)
  const d = shot?.[2].toUpperCase()
  if (!charge && !shot?.[3] && ships.length !== 1) return 'Select one emitter to discharge'
  const excess = ships.find((u) => u.charge > power)
  if (excess)
    return (
      excess.id +
      ' already stores ' +
      excess.charge +
      (d
        ? ' · all will fire · try ' + excess.id + ' fire ' + d + ' ' + excess.charge
        : ' · cannot reduce charge')
    )
  if (!power) return 'No stored charge · specify power'
  return request(
    d ? 'fire' : 'charge',
    d ? d + ' ' + power : String(power),
    ships
      .map(
        (u) =>
          u.id +
          ' → ' +
          Math.max(1, u.e - power + u.charge) +
          ' available' +
          (power - u.charge >= u.e ? ' · shortfall / sacrifice risk' : ''),
      )
      .join(' '),
  )
}
export function suggestions(c: Context, input: string) {
  if (!c.owner || c.p.replay) return []
  const prefix = normalize(input),
    id = prefix.match(/^([a-f]\d+)\b/)?.[1]?.toUpperCase()
  const items: string[] = []
  for (const key of [...Object.values(labels), 'inherit']) items.push(key + ' for the whole fleet')
  for (const u of hostile(c)) items.push('focus ' + u.id)
  const targets = id ? [id] : c.selected
  if (targets.length && targets.every((t) => own(c).some((u) => u.id === t))) {
    const options = [
      ...Object.values(labels),
      'inherit',
      'charge 120',
      'recharge energy',
      'cancel charging',
      'cancel movement',
      'avoid LOS any',
    ]
    for (const d of directions)
      options.push('move ' + d + ' 1', 'force move ' + d + ' 1', 'discharge ' + d, 'fire ' + d + ' 4')
    for (const v of verbs)
      for (const t of new Set(c.ships.flatMap((a) => [a.id[0], a.id]))) options.push(v + ' ' + t)
    for (const o of options) items.push((id ? id + ' ' : '') + o)
  }
  if (prefix) items.unshift(input.trim())
  return [...new Set(items)].flatMap((value) => {
    if (!normalize(value).startsWith(prefix)) return []
    const a = direct(c, value)
    if (!a || typeof a === 'string') return []
    const scope = a.targets.join(' ') || 'Fleet ' + c.owner
    const warning =
      a.field === 'execution' && a.value === 'last'
        ? ' · lethal'
        : a.field === 'navigation' && a.targets.some((t) => own(c).find((u) => u.id === t)?.e === 1)
          ? ' · lethal at 1'
          : ''
    return [
      {
        value: a.field === 'focus' ? 'focus ' + a.value : value,
        label: scope + ' · ' + a.value + ' ' + a.hint + warning,
      },
    ]
  })
}
