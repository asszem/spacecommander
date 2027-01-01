import { components, discharge } from '../simulation/components'
import { fireSummary } from './firePower'
import { scene, solution, axes, visibleFireHexes } from '../simulation/geometry'
import {
  committed,
  lockedMessage,
  answerWeapon,
  enqueueShot,
  cancelWeapons,
  fireAmount,
  powerFor,
  removeShot,
  weaponStatus,
  type Shot,
} from '../simulation/weaponOrders'
import type { Run, Pilot } from '../simulation/sandbox'
import type { Preview } from './sandbox'

function weaponList(ships: Pilot[], group?: string) {
  const entries = new Map<number, Shot>()
  for (const u of ships)
    for (const shot of u.weapons) if (!group || shot.group === group) entries.set(shot.id, shot)
  const list = [...entries.values()]
  if (group) list.sort((a, b) => (a.priority ?? a.id) - (b.priority ?? b.id))
  return list
}

function weaponLine(shot: Shot, index: number) {
  const action = shot.target ? 'Fire ' + shot.target + (shot.focus ? ' Focus ' + shot.focus : '') : 'Charge'
  const power =
    shot.power === 'stored' ? ' using stored charge' : shot.power === 'M' ? ' at maximum' : ' P' + shot.power
  return 'WQ' + (index + 1) + ' ' + action + power + (shot.group ? ' (' + shot.group + ')' : '')
}

function weaponQueue(
  run: Run,
  ships: Pilot[],
  address: string,
  group: string | undefined,
  tail: string,
  urgent: boolean,
): Preview {
  const list = weaponList(ships, group)
  const held = ships.some((u) => u.weaponHeld)
  const lines = list.map(weaponLine)
  const intro = lines.length
    ? 'Aye, Captain, these are our weapon orders.'
    : 'Captain, we have no weapon orders.'
  const summary = [
    intro,
    ...ships.map(
      (u) =>
        u.id +
        ' ' +
        u.e +
        ' free, ' +
        weaponStatus(u).replaceAll(' · ', ', ') +
        (u.weapons.length || !u.chargeTarget ? ', refill ' + (u.chargeTarget ?? 'off') : ''),
    ),
  ]
    .concat(lines)
    .join('\n')
  // The hierarchy supplies the breadcrumb. Use this path only for completions.
  const prefix = address + ' Weapons Queue'
  if (!tail)
    return {
      text: summary,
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
  const conflict = () =>
    ships.some((u) => {
      const active = u.weapons[0]
      return (
        active?.fireAt &&
        u.weapons.some((s) => s.id === shot.id) &&
        (del ? active.id === shot.id : urgent || !group || active.group === group)
      )
    })
  if (conflict() && (next || match?.[2])) return { text: lockedMessage }
  const text = (del ? 'Delete ' : 'Execute ') + lines[index]
  return {
    text,
    note: text,
    commandOptions:
      match && !match[2]
        ? { address: prefix + ' ' + (index + 1), options: ['Execute', 'Delete'] }
        : undefined,
    commit: () => {
      if (conflict()) return lockedMessage
      const priority = group && !del && index > 0 ? (list[0].priority ?? list[0].id) - 1 : undefined
      for (const u of ships) {
        const current = u.weapons.find((s) => s.id === shot.id)
        if (urgent && current && !del) {
          for (const other of u.weapons.slice()) if (other !== current) removeShot(run, u, other)
          u.weaponHeld = false
          continue
        }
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
  if (/P(?:ower)?\s*-\s*\d/i.test(input) && /fi|charge/i.test(input))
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
  if (!/^(?:CHARGE|FI|Q(?:UEUE)?W|DI$|DISC|F(?:OLLOW)?[CSO]\d+P)/.test(body)) return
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
    return {
      ...base,
      ...weaponQueue(run, ships, address, group, body.replace(/^Q(?:UEUE)?W(?:EAPON)?/, ''), urgent),
    }
  if ((urgent || body.startsWith('DISCHARGE')) && committed(ships)) return { ...base, text: lockedMessage }
  const overflow = (u: Pilot, n: number) => Math.max(0, u.e + n - u.battery)
  const refund = (u: Pilot, n: number) => {
    const lost = overflow(u, n)
    return (
      u.id + ' will return ' + (n - lost) + ' energy' + (lost ? ' and vent ' + lost + ' excess energy' : '')
    )
  }
  if (body.startsWith('DISCHARGE')) {
    const value = body.slice('DISCHARGE'.length)
    const all = 'ALL'.startsWith(value)
    const prefix = address + ' Discharge'
    const options = { address: prefix, options: ['All', '50%', '10'] }
    if (!all && !/^(?:[1-9]\d*|(?:[1-9]\d?|100)%)$/.test(value))
      return { ...base, text: 'Choose All, a percentage or a positive whole amount.' }
    const amount = (stored: number) => (all ? stored : powerFor(stored, value))
    const changes = ships.map((u) => {
      const stored = immediateCharge.get(u) ?? u.charge
      const returned = amount(stored)
      return { u, returned, remaining: stored - returned }
    })
    const invalid = changes.find(({ returned, remaining }) => remaining < 0 || (!all && !returned))
    if (invalid)
      return { ...base, text: invalid.u.id + ' does not have enough stored energy for that amount.' }
    for (const { u, remaining } of changes) {
      immediateCharge.set(u, remaining)
      pendingCharge.set(u, remaining)
    }
    const note = changes
      .map(({ u, returned, remaining }) => `${refund(u, returned)}, and ${remaining} will remain stored.`)
      .join('\n')
    return {
      ...base,
      text: note,
      recognized: prefix + (all ? ' All' : ' ' + value),
      commandOptions: value ? undefined : options,
      note,
      commit: () => {
        if (committed(ships)) return lockedMessage
        if (ships.some((u) => amount(u.charge) > u.charge)) return 'The stored charge has changed.'
        if (urgent) cancelWeapons(run, ships, undefined, true)
        const replies = ships.map((u) => {
          const returned = amount(u.charge)
          if (u.weapons.length && !u.weaponHeld) removeShot(run, u, u.weapons[0])
          u.chargeTarget = undefined
          const lost = discharge(u, returned)
          u.weaponHeld = !!u.weapons.length
          return (
            `${u.id} returned ${returned - lost} energy${lost ? ' and vented ' + lost : ''}, and ${u.charge} remains stored. Automatic charging is off.` +
            (u.weaponHeld ? ' Remaining weapon orders are on hold.' : '')
          )
        })
        run.schedule()
        return replies.join('\n')
      },
    }
  }
  const action = /^(CHARGE|FIRE|FIR|FI)(.*)$/.exec(body)
  if (!action) return { text: 'Use WF to fire. Follow takes no power.' }
  const charging = action[1] === 'CHARGE'
  base.follow = !charging
  const verb = (urgent ? '!' : '') + address + (charging ? ' Charge' : ' Fire')
  const targets = charging
    ? []
    : [
        ...run.fleet.filter((u) => !ships.includes(u)).map((u) => u.id),
        ...run.contacts,
        ...run.objects,
        ...axes,
      ]
  // The hierarchy normalizes the optional suffix after both power forms.
  const focusIndex = action[2].indexOf(':')
  const focus =
    focusIndex < 0
      ? undefined
      : components.find((k) => k.toUpperCase().replaceAll(' ', '') === action[2].slice(focusIndex + 1))
  if (focusIndex >= 0) {
    if (!focus || charging) return { text: 'Choose a ship system.' }
    action[2] = action[2].slice(0, focusIndex)
  }
  const argument = charging ? action[2].replace(/^TO/, '') : action[2]
  const parameters = charging && !argument.startsWith('P') ? 'P' + argument : argument
  const [target, power, ...extra] = parameters.split(/P(?:O(?:W(?:ER?)?)?)?/)
  if (target.startsWith('H')) {
    base.overlay = true
    base.match = target
    base.fireHexes = visibleFireHexes(run, ships)
    if (!/^H[1-9]\d*$/.test(target) || !base.fireHexes.has(Number(target.slice(1)) - 1))
      return { ...base, text: 'Choose a highlighted hex in line of sight of every firing ship.' }
  } else if (!charging && !targets.includes(target)) {
    const options = targets.filter((t) => t.startsWith(target))
    return {
      ...base,
      text: options.length ? 'Choose a target.' : 'Choose a valid target other than the shooter.',
      recognized: verb,
      commandOptions: { address: verb, options },
    }
  }
  const key = run.targetKey(target)
  if (focus && !/^[SC]\d+$/.test(target)) return { text: 'Focus requires a ship or contact.' }
  const spec = { target, key, focus }
  if (!charging) base.aim = spec
  const prefix = charging ? verb : verb + ' ' + target
  const stored = !charging && (power === undefined || (!!power && 'FULL'.startsWith(power)))
  if (!charging && power === undefined) base.commandOptions = { address: prefix, options: ['Power'] }
  if (!stored && !power && !extra.length)
    return {
      ...base,
      text: charging
        ? 'Choose Maximum, a percentage or an exact energy amount.'
        : 'Choose Full, a percentage or an amount of stored charge.',
      commandOptions: {
        address: prefix + (charging ? ' to' : ' Power'),
        options: [charging ? 'Maximum' : 'Full', '50%', '10'],
      },
    }
  const value = stored ? 'stored' : charging && power && 'MAXIMUM'.startsWith(power) ? 'M' : power
  const freeEnergy = (u: Pilot) => u.e + u.charge
  const estimate = (u: Pilot) => {
    if (!urgent && pendingCharge.has(u)) return pendingCharge.get(u)!
    if (urgent) return immediateCharge.get(u) ?? u.charge
    let stored = u.charge
    for (const shot of u.weapons) {
      if (group && !shot.group && !shot.fireAt) break
      stored = shot.storedOnly
        ? Math.max(0, stored - (shot.amount ?? fireAmount(stored, shot.power)))
        : shot.target
          ? 0
          : (shot.amount ?? powerFor(u.maxCharge, shot.power))
    }
    return stored
  }
  const cost = (u: Pilot) => {
    if (charging) return powerFor(u.maxCharge, value)
    return fireAmount(estimate(u), value)
  }
  if (
    extra.length ||
    (!charging && value === 'M') ||
    (!stored && !/^(M|[1-9]\d*%?)$/.test(value)) ||
    !Number.isSafeInteger(cost(ships[0])) ||
    (value.endsWith('%') && parseInt(value) > 100)
  )
    return {
      text: charging
        ? 'Use Maximum, 1% through 100%, or a positive whole amount.'
        : 'Use Full, 1% through 100%, or a positive whole amount of stored charge.',
    }
  if (charging && ships.some((u) => cost(u) <= 0))
    return { ...base, text: 'There is no energy to store at that level.' }
  const limited = ships.find((u) => cost(u) > u.maxCharge)
  if (limited) return { ...base, text: 'Laser capacity is ' + limited.maxCharge + ' energy.' }
  if (ships.some((u) => !u.integrity.Weapons && (!charging || cost(u) > estimate(u))))
    return {
      ...base,
      text:
        'Weapons are disabled on ' +
        ships
          .filter((u) => !u.integrity.Weapons && (!charging || cost(u) > estimate(u)))
          .map((u) => u.id)
          .join(', ') +
        '.',
    }
  if (!charging) base.fireSummary = fireSummary(ships, value, estimate)
  const world = scene(run)
  const notes = ships.map((u) => {
    const free = freeEnergy(u),
      n = cost(u)
    const aim = charging ? undefined : solution(world, u, spec)
    const used = n - estimate(u)
    const energy = used === n ? 'energy' : 'additional energy'
    const detail = !charging
      ? n > 0 && n <= estimate(u)
        ? `${u.id} will fire ${n} energy and keep ${estimate(u) - n} stored.`
        : `${u.id} has ${estimate(u)} stored. Charge first with ${u.id}WCMax, then queue Fire, or use an available amount.`
      : used < 0
        ? `${refund(u, -used)}, leaving ${n} stored.`
        : n > free && !u.integrity.Reactor
          ? `${u.id} cannot reach ${n} stored. The reactor is disabled and we lack power.`
          : n > free
            ? `${u.id} will wait for reactor energy to reach ${n} stored.`
            : `${u.id} will use ${used} ${energy}, and ${free - n} will remain before production.`
    return (
      detail +
      (focus ? ' Focus on ' + focus + '.' : '') +
      (aim?.reason
        ? ' ' + aim.reason + '. We will wait for a clear shot.'
        : aim
          ? ' Clear to fire' + (aim.contact.id ? ' at ' + aim.contact.id : '') + '.'
          : '') +
      ((u.weapons.length || pendingCharge.has(u)) && !urgent
        ? ' This is an estimate for a queued order.'
        : '')
    )
  })
  const note = notes.join('\n')
  const recognized =
    prefix +
    (stored ? ' Power Full' : (charging ? ' to ' : ' Power ') + (value === 'M' ? 'Maximum' : value)) +
    (focus ? ' Focus ' + focus : '')
  if (!charging && ships.some((u) => cost(u) <= 0 || cost(u) > estimate(u)))
    return { ...base, text: note, recognized }
  for (const u of ships) {
    const projected = charging ? cost(u) : estimate(u) - cost(u)
    if (charging && (urgent || (!u.weapons.length && !pendingCharge.has(u))))
      immediateCharge.set(u, Math.min(projected, immediateCharge.get(u) ?? u.charge))
    pendingCharge.set(u, projected)
  }
  return {
    ...base,
    text: note,
    note,
    recognized,
    commit: (mode) => {
      if (urgent && committed(ships)) return lockedMessage
      if (
        ships.some(
          (u) => !run.fleet.includes(u) || (group && !run.groups.get(group)?.members.includes(u.id)),
        ) ||
        (key && !run.entity(target, run.active, key)) ||
        (base.fireHexes && !visibleFireHexes(run, ships).has(Number(target.slice(1)) - 1))
      )
        return 'The selection has changed.'
      const id = run.nextShot++
      run.batch(() => {
        if (urgent)
          cancelWeapons(
            run,
            ships.filter((u) => u.weapons.length),
            undefined,
            true,
          )
        for (const u of ships) {
          enqueueShot(
            run,
            u,
            {
              ...spec,
              id,
              power: value,
              storedOnly: charging ? undefined : true,
              group,
              tracking: !!group,
            },
            mode === 'queue',
          )
          if (urgent || u.weapons.length === 1) u.weaponHeld = !urgent && mode === 'queue'
        }
      })
      const queues = group ? [ships] : ships.map((u) => [u])
      const reports = urgent
        ? []
        : queues.flatMap((members) => {
            const list = weaponList(members, group)
            const index = list.findIndex((shot) => shot.id === id)
            if (index < 0 || (!mode && !index)) return []
            const scope = queues.length > 1 ? ' for ' + members[0].id : ''
            return [
              'Captain, we have queued this order' +
                scope +
                ' as WQ' +
                (index + 1) +
                (members.some((u) => u.weaponHeld && u.weapons[0]?.id === id)
                  ? '. To start the held weapon queue, send ' + (group ?? members[0].id) + 'WQ1E.\n'
                  : '.\n') +
                list.map(weaponLine).join('\n'),
            ]
          })
      const report = reports.length ? '\n' + reports.join('\n') : ''
      if (charging)
        return (
          'I will maintain the laser charge on ' +
          ships.map((u) => u.id).join(', ') +
          (value === 'M'
            ? ' at maximum'
            : ' at ' + value + (value.endsWith('%') ? ' of laser capacity' : ' energy')) +
          '. I will recharge automatically after firing.' +
          report
        )
      return (
        base.fireSummary +
        '\nI have ordered ' +
        ships.map((u) => u.id).join(', ') +
        ' to fire once at ' +
        target +
        (focus ? ' focusing on ' + focus : '') +
        ' with ' +
        (stored
          ? 'all stored energy'
          : value.endsWith('%')
            ? value + ' of stored energy'
            : value + ' stored energy') +
        '.' +
        report
      )
    },
  }
}
