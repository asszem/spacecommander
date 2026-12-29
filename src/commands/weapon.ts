import { cells } from '../board'
import { enqueueGroup } from '../simulation/groupOperations'
import { aim, axes, lane } from '../simulation/lasers'
import {
  answerWeapon,
  enqueueShot,
  cancelWeapons,
  powerFor,
  removeShot,
  weaponStatus,
  type Shot,
} from '../simulation/weaponOrders'
import type { Run, Pilot } from '../simulation/sandbox'
import type { Preview } from './sandbox'

function weaponQueue(
  run: Run,
  ships: Pilot[],
  address: string,
  group: string | undefined,
  tail: string,
): Preview {
  const entries = new Map<number, Shot>()
  for (const u of ships)
    for (const shot of u.weapons) if (!group || shot.group === group) entries.set(shot.id, shot)
  const list = [...entries.values()]
  if (group) list.sort((a, b) => (a.priority ?? a.id) - (b.priority ?? b.id))
  const held = ships.some((u) => u.weaponHeld)
  const lines = list.map(
    (s, i) => 'QW' + (i + 1) + ' · Fire ' + s.target + ' P' + s.power + (s.group ? ' · ' + s.group : ''),
  )
  const summary = ships
    .map((u) => u.id + ' · ' + weaponStatus(u))
    .concat(lines)
    .join('\n')
  const prefix = address + ' Queue Weapon'
  if (!tail)
    return {
      text: summary,
      recognized: prefix,
      note: summary,
      commit: () => summary,
      commandOptions: {
        address: prefix,
        options: [...list.map((_, i) => String(i + 1)), ...(held || list.length > 1 ? ['Next'] : [])],
      },
    }
  const next = /^N(EXT)?$/.test(tail)
  const match = /^(\d+)(D(?:ELETE)?|E(?:XECUTE)?)?$/.exec(tail)
  const index = next ? (held ? 0 : 1) : Number(match?.[1]) - 1
  const shot = list[index]
  if (!shot) return { text: 'There is no such weapon order.' }
  const del = match?.[2]?.startsWith('D')
  const text = (del ? 'Delete ' : 'Execute ') + lines[index]
  return {
    text,
    recognized: prefix + ' ' + (next ? 'Next' : index + 1),
    note: text,
    commandOptions:
      match && !match[2]
        ? { address: prefix + ' ' + (index + 1), options: ['Execute', 'Delete'] }
        : undefined,
    commit: () => {
      const priority = group && !del && index > 0 ? (list[0].priority ?? list[0].id) - 1 : undefined
      for (const u of ships) {
        const current = u.weapons.find((s) => s.id === shot.id)
        if (del) {
          if (current) removeShot(run, u, current)
          continue
        }
        const first = u.weapons.find((s) => !group || s.group === group)
        if (!first || !current) continue
        if (priority !== undefined) current.priority = priority
        const destination = u.weapons.indexOf(first)
        if (first !== current) {
          removeShot(run, u, first)
          u.weapons.splice(u.weapons.indexOf(current), 1)
          u.weapons.splice(destination, 0, current)
        }
        if (!destination) u.weaponHeld = false
      }
      run.schedule()
      return del ? 'I deleted the weapon order.' : 'I selected the weapon order for execution.'
    },
  }
}

function alertReply(run: Run, raw: string): Preview | undefined {
  const m = /^(?:(?:S|G)\d+)?(A\d+)([A-Z]*)$/.exec(raw)
  if (!m) return
  const r = run.crew.weaponAlerts.find((a) => a.ref === m[1])
  if (!r) return
  const owner = r.order.groupSender?.split(' ')[0] ?? r.ship.id
  if (!raw.startsWith('A') && !raw.startsWith(owner + 'A')) return { text: 'Reply with ' + r.ref + '.' }
  const choice = r.choices.find(
    (c) => m[2] && c.toUpperCase().startsWith(m[2] === 'CANCELORDER' ? 'CANCEL' : m[2]),
  )
  return {
    report: r,
    u: r.ship,
    text: r.text,
    recognized: r.ref + ' ' + (choice ?? ''),
    commandOptions: !choice ? { address: r.ref, options: r.choices } : undefined,
    commit: choice ? () => answerWeapon(run, r, choice) : undefined,
  }
}

export function weaponCommand(run: Run, input: string, groups: Run['groups']): Preview | undefined {
  if (/P(?:ower)?\s*-\s*\d/i.test(input) && /fi|ff/i.test(input)) return { text: 'Power must be positive.' }
  const raw = input
    .toUpperCase()
    .replace(/[\s,-]/g, '')
    .replace(/^(!?)SHIP(?=\d)/, '$1S')
    .replace(/^(!?)GROUP(?=\d)/, '$1G')
  const reply = alertReply(run, raw)
  if (reply) return reply
  const match = /^(!?)((?:S\d+)+|G\d+)(!?)(.*?)(!?)$/.exec(raw)
  if (!match) return
  const [, before, address, middle, body, end] = match
  if (raw.match(/^G\d+DIS$/)) return { text: 'Use Di to discharge or D to disband.' }
  if (!/^(?:FI|FF|FOLLOWANDFIRE|Q(?:UEUE)?W|DI$|DISC|F(?:OLLOW)?[CSO]\d+P)/.test(body)) return
  const group = address.startsWith('G') ? address : undefined
  const ids = group ? groups.get(group)?.members : address.match(/S\d+/g)
  const ships = run.fleet.filter((u) => ids?.includes(u.id))
  if (!ships.length || (!group && ships.length !== new Set(ids).size))
    return { text: 'Select live ships in your own fleet.' }
  const base: Preview = {
    u: ships[0],
    text: '',
    groupMembers: ships.map((u) => u.id),
    sender: group && group + ' commander',
  }
  if ((before + middle + end).length > 1) return { text: 'Use a single priority marker.' }
  const urgent = !!(before || middle || end)
  if (!group && ships.length > 1 && body.startsWith('Q'))
    return { text: 'Choose one ship or a group to edit the weapon queue.' }
  if (body.startsWith('Q'))
    return { ...base, ...weaponQueue(run, ships, address, group, body.replace(/^Q(?:UEUE)?W(?:EAPON)?/, '')) }
  if (body === 'DI' || (body.startsWith('DISC') && 'DISCHARGE'.startsWith(body))) {
    return {
      ...base,
      text: 'Discharge',
      recognized: address + ' Discharge',
      note: 'Return the charge and hold remaining weapon orders.',
      commit: () => {
        for (const u of ships) {
          if (u.weapons.length && !u.weaponHeld) removeShot(run, u, u.weapons[0])
          u.weaponHeld = !!u.weapons.length
        }
        run.schedule()
        return 'I have returned the charge and held any remaining weapon orders.'
      },
    }
  }
  const action = /^(FOLLOWANDFIRE|FF|FIRE|FIR|FI)(.*)$/.exec(body)
  if (!action) return { text: 'Use Fi to fire or FF to follow and fire. Follow takes no power.' }
  const follow = action[1].startsWith('FF') || action[1].startsWith('FOLLOW')
  base.follow = true
  const verb = (urgent ? '!' : '') + address + (follow ? ' Follow and Fire' : ' Fire')
  const targets = [
    ...run.fleet.filter((u) => !ships.includes(u)).map((u) => u.id),
    ...run.contacts,
    ...run.objects,
    ...(follow ? [] : [...axes, ...cells.map((p) => 'H' + (p.i + 1))]),
  ]
  const [target, power, ...extra] = action[2].split(/POWER|P/)
  if (!targets.includes(target)) {
    const options = targets.filter((t) => t.startsWith(target))
    return {
      ...base,
      overlay: target.startsWith('H'),
      text: options.length ? 'Choose a target.' : 'Choose a valid target other than the shooter.',
      recognized: verb,
      commandOptions: { address: verb, options },
    }
  }
  const key = run.targetKey(target)
  if (target.startsWith('H') && ships.some((u) => u.p.i === Number(target.slice(1)) - 1))
    return { text: 'Choose a hex other than the firing ship’s own.' }
  const spec = { target, key }
  base.aim = spec
  base.overlay = target.startsWith('H')
  const prefix = verb + ' ' + target
  if (!power && !extra.length)
    return {
      ...base,
      text: 'Choose Maximum, a percentage or an exact energy amount.',
      commandOptions: { address: prefix + ' Power', options: ['Maximum', '50%', '30'] },
    }
  const value = power === 'MAXIMUM' ? 'M' : power
  const freeEnergy = (u: Pilot) => u.e + (urgent || (group && !u.weapons[0]?.group) ? u.charge : 0)
  const cost = (u: Pilot) => powerFor(freeEnergy(u), value, run.laser.reserve)
  if (
    extra.length ||
    !/^(M|[1-9]\d*%?)$/.test(value) ||
    !Number.isSafeInteger(cost(ships[0])) ||
    (value.endsWith('%') && parseInt(value) > 100)
  )
    return { text: 'Use PM, P1% through P100%, or positive whole energy.' }
  const notes = ships.map((u) => {
    const free = freeEnergy(u),
      n = cost(u)
    const { d } = aim(run, u, spec)
    const contact = d >= 0 ? lane(run, u, d) : undefined
    const blocked =
      contact?.id &&
      contact.id !== target &&
      (!target.startsWith('H') || contact.p.i !== Number(target.slice(1)) - 1)
    return (
      u.id +
      ' · ' +
      (n > 0 && n <= free
        ? n + ' energy, ' + (free - n) + ' left.' + (n === free ? ' Lethal shot! Confirmation required.' : '')
        : 'Insufficient energy.') +
      (d < 0 ? ' No firing angle.' : blocked ? ' First hit: ' + contact.id + '.' : '') +
      (u.weapons.length && !urgent ? ' Queued estimate.' : '') +
      (follow && u.queue.length && !urgent ? ' Follow will queue behind navigation.' : '')
    )
  })
  const note = notes.join('\n')
  const recognized = prefix + ' Power ' + (value === 'M' ? 'Maximum' : value)
  if (ships.some((u) => (urgent || !u.weapons.length) && (cost(u) <= 0 || cost(u) > freeEnergy(u))))
    return { ...base, text: note, recognized }
  return {
    ...base,
    text: note,
    note,
    recognized,
    commit: () => {
      if (
        ships.some(
          (u) => !run.fleet.includes(u) || (group && !run.groups.get(group)?.members.includes(u.id)),
        ) ||
        (key && !run.entity(target, run.active, key))
      )
        return 'The selection has changed.'
      run.batch(() => {
        if (urgent) cancelWeapons(run, ships)
        const id = run.nextShot++
        for (const u of ships) {
          enqueueShot(run, u, { ...spec, id, power: value, group, tracking: follow || !!group })
          if (urgent || u.weapons.length === 1) u.weaponHeld = false
        }
        if (follow) {
          const nav = { follow: target, targetKey: key, d: 8, left: 0 }
          if (group) enqueueGroup(run, group, [nav], urgent)
          else for (const u of ships) run.issue(u, [{ ...nav }], urgent ? 'replaceAll' : 'append')
        }
      })
      return (
        'I have ordered ' +
        ships.map((u) => u.id).join(', ') +
        (follow ? ' to follow and fire once at ' : ' to fire once at ') +
        target +
        ' with ' +
        (value === 'M' ? 'maximum firepower' : value + ' energy') +
        '.'
      )
    },
  }
}
