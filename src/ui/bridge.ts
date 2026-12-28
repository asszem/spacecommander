import { labels } from '../commands/direct'
import type { Context } from '../commands/registry'
import type { Event } from '../combat/resolve'
import { ai, policies } from '../config'
import { directions } from '../simulation/navigation'
import type { Ship } from '../simulation/state'
import { describe } from '../rendering/timeline'
import { overlay } from '../rendering/actions'
import { el } from './input'
import { html, field } from './dom'
import { rays } from '../board'

export function stage(a: Ship, events: Event[], executing: boolean) {
  const own = events.filter((e) => e.id === a.id)
  const last = own.findLast((e) => !['action', 'damage', 'heal', 'refund', 'lost'].includes(e.kind))
  if (last?.kind === 'reject') return 'Blocked'
  if (last?.kind === 'brake') return 'Braking'
  if (last?.kind === 'rest') return 'Recharge Energy · +1'
  if (last?.kind === 'move') return 'Move completed'
  if (last?.kind === 'release') return (last.source === a.id ? 'Firing' : 'Supply') + ' · ' + last.amount
  if (last?.kind === 'idle') return 'Recharge Energy'
  if (a.charge && (!executing || last?.note?.startsWith('Charged') || last?.kind === 'hold'))
    return 'Charged · ' + a.charge
  if (executing && own.some((e) => e.note?.startsWith('Preparing'))) return 'Charging Weapon'
  if (executing && own.some((e) => e.note?.startsWith('Arrival scheduled'))) return 'Moving'
  if (last?.kind === 'hold') return 'Awaiting orders'
  return ''
}
const options = (list: string[]) => list.map((x) => '<option>' + x + '</option>').join('')
export function prepareBridge(run: (s: string) => boolean, refresh: () => void) {
  html('bearing', options(directions))
  html('objective', options(['approach', 'follow', 'align', 'avoid', 'avoid LOS']))
  el('orders').oninput = () => refresh()
  el('orders').ontoggle = () => refresh()
  el('orders').onclick = (e) => {
    const cmd = (e.target as HTMLElement).dataset.order
    if (!cmd) return
    const dir = field('bearing').value,
      n = field('power').value
    const text =
      cmd === 'course'
        ? field('objective').value + ' ' + field('target').value
        : cmd === 'charge'
          ? 'charge ' + n
          : cmd + ' ' + dir + (cmd === 'discharge' ? '' : ' ' + (cmd === 'fire' ? n : field('steps').value))
    run(text)
  }
  el('trace').ontoggle = refresh
  el('command').addEventListener('input', () => {
    overlay.dir = directions.indexOf(
      field('command')
        .value.toUpperCase()
        .match(/\b(NE|NW|SW|SE|E|W)\b/)?.[1] ?? '',
    )
    refresh()
  })
  el('command').addEventListener('blur', () => {
    overlay.dir = -1
    refresh()
  })
}
export function bridge(c: Context, events: Event[]) {
  const { p, ships, selected, owner, fleet } = c
  const state = p.frame?.state ?? p.state,
    r = state.setup.rules
  const units = ships.filter((u) => selected.includes(u.id))
  const u = units[0],
    team = state.fleets[fleet]
  const editable = owner && owner === fleet && !p.replay
  const open = el('orders') as HTMLDetailsElement
  open.hidden = !editable || !u
  overlay.bearing = open.open && !open.hidden ? directions.indexOf(field('bearing').value) : -1
  if (!open.hidden) {
    const objective = field('objective').value
    const choices = [...new Set(ships.flatMap((a) => [a.id[0], a.id]))].filter((t) =>
      units.every((a) => ships.some((v) => a !== v && (t === v.id || t === v.id[0]))),
    )
    if (objective === 'avoid LOS') choices.push('any')
    field('target').disabled = !choices.length
    el('orders').querySelector<HTMLButtonElement>('[data-order=course]')!.disabled = !choices.length
    const saved = field('target').value
    html('target', options(choices))
    if (choices.includes(saved)) field('target').value = saved
    const power = +field('power').value
    el('cost').textContent = units
      .map(
        (a) =>
          a.id +
          ' · ' +
          (power < a.charge
            ? 'minimum ' + a.charge
            : Math.max(1, a.e - power + a.charge) + ' available after safe charge') +
          ' · discharge ' +
          a.charge +
          (a.e === 1 ? ' · lethal move' : '') +
          (power - a.charge >= a.e ? ' · shortfall, Last Stand can kill' : ''),
      )
      .join(' / ')
  }
  el('phase').textContent = p.frame ? 'Execution Phase · ' + p.offset : 'Command Phase · T' + p.next
  field('batch').disabled = !p.paused
  const visible = ships.filter(
    (a) => a.id[0] !== owner && a.charge >= r.alert && (a.e <= r.critical || a.e <= a.charge),
  )
  html(
    'reports',
    visible
      .map((a) => {
        const lane = rays[a.p.i].some(
          (ray) => ray.map((b) => ships.find((v) => v.p.i === b.i)).find(Boolean)?.id[0] === owner,
        )
        return (
          '<button data-cmd="select ' +
          a.id +
          '">' +
          (owner ? 'Enemy ' : '') +
          a.id +
          ' has charged its weapon to ' +
          a.charge +
          '. Only ' +
          a.e +
          ' energy remains.' +
          (lane ? ' Possible exposure.' : '') +
          '</button>' +
          (owner ? '<button data-cmd="focus ' + a.id + '">Focus ' + owner + ' → ' + a.id + '</button>' : '')
        )
      })
      .join(''),
  )
  const pending = p.log.filter((o) => o.tick === p.next && o.owner === owner && !p.replay)
  const controls = policies.map((k) => labels[k]).concat('Inherit')
  html(
    'policies',
    (team
      ? '<div>ϟ Available · ◈ Weapon charge</div><div>' +
        (u ? units : [undefined])
          .map(
            (a) =>
              (a?.id ?? fleet) +
              ' · ' +
              labels[
                a?.policy.fire ??
                  team.policy.fire ??
                  state.setup.doctrineFire[team.doctrine] ??
                  state.setup.fire
              ] +
              ' (' +
              (a?.policy.fire
                ? 'ship'
                : team.policy.fire
                  ? 'fleet'
                  : state.setup.doctrineFire[team.doctrine]
                    ? 'doctrine'
                    : 'default') +
              ')',
          )
          .join(' / ') +
        '</div>'
      : '') +
      units
        .map((a) => {
          const current = stage(a, events, !!p.frame)
          const pendingAction = events.find((e) => e.kind === 'action' && e.id === a.id)?.note
          return (
            '<div>' +
            a.id +
            ' · ϟ ' +
            a.e +
            ' · ◈ ' +
            a.charge +
            ' · ' +
            (current || 'Awaiting orders') +
            (a.policy.strategy ? ' · ' + ai.tactics[a.policy.strategy][0] : '') +
            (a.nav?.left ? ' · ' + a.nav.left + ' steps left' : '') +
            (p.frame &&
            pendingAction &&
            !events.some((e) => e.id === a.id && ['move', 'reject', 'release', 'rest'].includes(e.kind))
              ? ' · ' + pendingAction
              : '') +
            '</div>'
          )
        })
        .join('') +
      (u && owner && fleet !== owner && !visible.includes(u)
        ? '<button data-cmd="focus ' + u.id + '">Focus ' + owner + ' → ' + u.id + '</button>'
        : '') +
      (editable
        ? controls
            .map(
              (k) =>
                '<button data-cmd="' +
                k +
                (u ? '' : ' for the whole fleet') +
                '">' +
                k +
                (k === 'Last Stand' ? ' ⚠ lethal' : '') +
                '</button>',
            )
            .join('')
        : '') +
      (team && !u
        ? ships
            .filter((a) => a.id[0] === fleet && a.policy.fire)
            .map((a) => a.id + ' overrides · ' + labels[a.policy.fire!])
            .join(' ')
        : '') +
      pending
        .map(
          (o) =>
            '<div class="queued">T' +
            o.tick +
            ' · ' +
            (o.targets.join(' ') || o.owner) +
            ' pending · ' +
            ((ai.tactics as Record<string, string[]>)[o.value]?.[0] ?? o.field + ' ' + o.value) +
            '</div>',
        )
        .join(''),
  )
  if ((el('trace') as HTMLDetailsElement).open) {
    html(
      'batches',
      events
        .slice()
        .reverse()
        .map(
          (e) =>
            '<div><b>' +
            (1 + Math.floor(e.at / r.tick)) +
            '.' +
            String(e.at % r.tick).padStart(3, '0') +
            '</b> ' +
            describe(e) +
            (e.kind === 'charge' ? ' → ' + e.charge + ' stored' : '') +
            '</div>',
        )
        .join(''),
    )
  }
}
