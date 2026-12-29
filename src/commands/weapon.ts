import { cells } from '../board'
import { enqueueGroup } from '../simulation/groupOperations'
import { aim, axes, lane } from '../simulation/lasers'
import {
  answerWeapon,
  enqueueShot,
  cancelWeapons,
  chargeTotal,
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
    (s, i) =>
      'WQ' +
      (i + 1) +
      ' · ' +
      (s.target ? 'Fire ' + s.target : 'Charge') +
      (s.power === 'stored' ? ' · stored charge' : ' P' + s.power) +
      (s.group ? ' · ' + s.group : ''),
  )
  const summary = ships
    .map((u) => u.id + ' · ' + u.e + ' free · ' + weaponStatus(u))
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

export function weaponCommand(
  run: Run,
  input: string,
  groups: Run['groups'],
  pendingCharge: Map<Pilot, number>,
  immediateCharge: Map<Pilot, number>,
): Preview | undefined {
  if (/P(?:ower)?\s*-\s*\d/i.test(input) && /fi|ff|charge/i.test(input))
    return { text: 'Power must be positive.' }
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
  if (!/^(?:CHARGE|FI|FF|FOLLOWANDFIRE|Q(?:UEUE)?W|DI$|DISC|F(?:OLLOW)?[CSO]\d+P)/.test(body)) return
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
  if (body.startsWith('DISCHARGE')) {
    const value = body.slice('DISCHARGE'.length)
    const all = 'ALL'.startsWith(value)
    const prefix = address + ' Discharge'
    const options = { address: prefix, options: ['All', '50%', '30'] }
    if (!all && !/^(?:[1-9]\d*|(?:[1-9]\d?|100)%)$/.test(value))
      return { ...base, text: 'Choose All, a percentage or a positive whole amount.' }
    const amount = (stored: number) => all ? stored : powerFor(stored, value, 0)
    const changes = ships.map((u) => {
      const stored = immediateCharge.get(u) ?? u.charge
      const returned = amount(stored)
      return { u, returned, remaining: stored - returned }
    })
    const invalid = changes.find(({ returned, remaining }) => remaining < 0 || (!all && !returned))
    if (invalid) return { ...base, text: invalid.u.id + ' does not have enough stored energy for that amount.' }
    for (const { u, remaining } of changes) {
      immediateCharge.set(u, remaining)
      pendingCharge.set(u, remaining)
    }
    const note = changes.map(({ u, returned, remaining }) =>
      `${u.id} will return ${returned} energy, and ${remaining} will remain stored.`,
    ).join('\n')
    return {
      ...base,
      text: note,
      recognized: prefix + (all ? ' All' : ' ' + value),
      commandOptions: value ? undefined : options,
      note,
      commit: () => {
        if (ships.some((u) => amount(u.charge) > u.charge)) return 'The stored charge has changed.'
        const replies = ships.map((u) => {
          const returned = amount(u.charge)
          if (u.weapons.length && !u.weaponHeld) removeShot(run, u, u.weapons[0], false)
          u.e += returned
          u.charge -= returned
          u.weaponHeld = !!u.weapons.length
          return `${u.id} returned ${returned} energy, and ${u.charge} remains stored.` +
            (u.weaponHeld ? ' Remaining weapon orders are on hold.' : '')
        })
        run.schedule()
        return replies.join('\n')
      },
    }
  }
  const action = /^(CHARGE|FOLLOWANDFIRE|FF|FIRE|FIR|FI)(.*)$/.exec(body)
  if (!action) return { text: 'Use WF to fire or FF to follow and fire. Follow takes no power.' }
  const follow = action[1].startsWith('FF') || action[1].startsWith('FOLLOW')
  const charging = action[1] === 'CHARGE'
  base.follow = !charging
  const verb = (urgent ? '!' : '') + address + (follow ? ' Follow and Fire' : charging ? ' Charge' : ' Fire')
  const targets = charging
    ? []
    : [
        ...run.fleet.filter((u) => !ships.includes(u)).map((u) => u.id),
        ...run.contacts,
        ...run.objects,
        ...(follow ? [] : [...axes, ...cells.map((p) => 'H' + (p.i + 1))]),
      ]
  const argument = charging ? action[2].replace(/^TO/, '') : action[2]
  const parameters = charging && !argument.startsWith('P') ? 'P' + argument : argument
  const [target, power, ...extra] = parameters.split(/P(?:O(?:W(?:ER?)?)?)?/)
  if (!charging && !targets.includes(target)) {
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
  if (!charging) base.aim = spec
  base.overlay = target.startsWith('H')
  const prefix = charging ? verb : verb + ' ' + target
  const stored =
    !charging &&
    !follow &&
    power === undefined &&
    ships.every((u) => {
      if (pendingCharge.has(u)) return !urgent && !!pendingCharge.get(u)
      const last = u.weapons.at(-1)
      return last ? !urgent && !last.target : !!u.charge
    })
  if (!charging && power === undefined) {
    base.commandOptions = { address: prefix, options: ['Power'] }
    if (!stored) return { ...base, text: 'Select Power to set the energy for this shot.' }
  }
  if (!stored && !power && !extra.length)
    return {
      ...base,
      text: 'Choose Maximum, a percentage or an exact energy amount.',
      commandOptions: { address: prefix + (charging ? ' to' : ' Power'), options: ['Maximum', '50%', '30'] },
    }
  const value = stored ? 'stored' : power && 'MAXIMUM'.startsWith(power) ? 'M' : power
  const freeEnergy = (u: Pilot) => u.e + u.charge
  const estimate = (u: Pilot) => {
    if (!urgent && pendingCharge.has(u)) return pendingCharge.get(u)!
    if (urgent) return u.weapons.length ? 0 : (immediateCharge.get(u) ?? u.charge)
    if (group && u.weapons.length && !u.weapons[0].group) return 0
    let stored = u.charge
    for (const shot of u.weapons) {
      if (group && !shot.group) break
      stored = shot.target ? 0 : (shot.amount ??
        chargeTotal(freeEnergy(u), stored, shot.power, run.laser.reserve, shot.legacyTotal))
    }
    return stored
  }
  const cost = (u: Pilot) => {
    if (stored) return estimate(u)
    if (charging) return chargeTotal(freeEnergy(u), estimate(u), value, run.laser.reserve)
    return powerFor(freeEnergy(u), value, run.laser.reserve)
  }
  if (
    extra.length ||
    (!stored && !/^(M|[1-9]\d*%?)$/.test(value)) ||
    !Number.isSafeInteger(cost(ships[0])) ||
    (value.endsWith('%') && parseInt(value) > 100)
  )
    return { text: charging ? 'Use Maximum, 1% through 99%, or a positive whole amount.' : 'Use PM, P1% through P100%, or positive whole energy.' }
  if (charging && ships.some((u) => cost(u) <= estimate(u)))
    return { ...base, text: 'There is no energy to add at that amount.' }
  if (ships.some((u) => cost(u) < estimate(u)))
    return { ...base, text: 'That total is below the stored charge. Discharge first.' }
  if (charging && ships.some((u) => cost(u) >= freeEnergy(u)))
    return {
      ...base,
      text: 'Charge must leave one free point. For a sacrificial shot use Weapons Fire with P100% and confirm.',
    }
  const notes = ships.map((u) => {
    const free = freeEnergy(u),
      n = cost(u)
    const { d } = aim(run, u, spec)
    const contact = d >= 0 ? lane(run, u, d) : undefined
    const blocked =
      contact?.id &&
      contact.id !== target &&
      (!target.startsWith('H') || contact.p.i !== Number(target.slice(1)) - 1)
    const used = n - estimate(u)
    const energy = used === n ? 'energy' : 'additional energy'
    const detail =
      n > 0 && n <= free
        ? `${u.id} will use ${used} ${energy}, and ${free - n} will remain.`
        : `${u.id} does not have enough energy.`
    return (
      detail +
      (n === free && n > 0 ? ' This shot will destroy the firing ship. Confirmation is required.' : '') +
      (charging ? '' : d < 0 ? ' There is no firing angle.' : blocked ? ` The shot will hit ${contact.id} first.` : '') +
      ((u.weapons.length || pendingCharge.has(u)) && !urgent ? ' This is an estimate for a queued order.' : '') +
      (follow && u.queue.length && !urgent ? ' Follow will queue behind navigation.' : '')
    )
  })
  if (stored) notes.push('Press Enter to fire with stored charge or select Power to set a new total.')
  const note = notes.join('\n')
  const recognized = prefix + (stored ? ' Stored charge' : (charging ? ' to ' : ' Power ') + (value === 'M' ? 'Maximum' : value))
  if (ships.some((u) => (urgent || !u.weapons.length) && (cost(u) <= 0 || cost(u) > freeEnergy(u))))
    return { ...base, text: note, recognized }
  for (const u of ships) {
    if (urgent && u.weapons.length) immediateCharge.set(u, 0)
    pendingCharge.set(u, charging ? cost(u) : 0)
  }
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
        if (urgent)
          cancelWeapons(
            run,
            ships.filter((u) => u.weapons.length),
          )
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
      if (charging)
        return (
          'I will increase the laser charge on ' +
          ships.map((u) => u.id).join(', ') +
          (value === 'M' ? ' to maximum' : ' by ' + value + (value.endsWith('%') ? ' of free energy' : ' energy')) +
          ' and hold the energy.'
        )
      return (
        'I have ordered ' +
        ships.map((u) => u.id).join(', ') +
        (follow ? ' to follow and fire once at ' : ' to fire once at ') +
        target +
        ' with ' +
        (value === 'M' ? 'maximum firepower' : stored ? 'stored energy' : value + ' energy') +
        '.'
      )
    },
  }
}
