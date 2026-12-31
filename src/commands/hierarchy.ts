import { components } from '../simulation/components'
import { cancelWeapons } from '../simulation/weaponOrders'
import { firePower, fireSummary, focusSuffix } from './firePower'
import { directionPolicy } from './individual'
import { membershipOrder } from './membership'
import { isPrefix, prefixLength, queueArgument } from './prefix'
import { headings, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'
import { aim, axes, lane, visibleFireHexes } from '../simulation/lasers'
import { availableActions } from './spacing'

export const levels: Record<string, Record<string, string>> = {
  root: { S: 'Status', N: 'Navigation', W: 'Weapons', M: 'Management', FF: 'Follow and Fire', H: 'Help' },
  Navigation: {
    T: 'Travel',
    F: 'Follow',
    P: 'Patrol',
    S: 'Stop',
    R: 'Resume',
    Q: 'Queue',
    Rc: 'Recalculate route',
  },
  Weapons: { F: 'Fire', C: 'Charge', D: 'Discharge', Q: 'Queue' },
  Management: { A: 'Add', R: 'Remove', C: 'Combine', D: 'Disband', N: 'Name', L: 'Leave group' },
}
export function shortcut(label: string) {
  for (const level of Object.values(levels))
    for (const [key, name] of Object.entries(level))
      if (name.toLowerCase() === label.toLowerCase()) return key
}
const strip = (s: string) => s.replace(/^[\s-]+/, '')
// Consume one level at a time. Leave the parameter text intact for names and IDs.
// MA is the complete Management Add path, even though it also prefixes Management.
export function readLevel(level: string, input: string) {
  if (level === 'root' && /^f(?=\s*[sco]\s*\d)/i.test(input))
    return { name: 'Follow and Fire', rest: input.slice(1) }
  const entries = Object.entries(levels[level])
  // Prefer the longest match (Recal... over Re...), but keep MA for Management Add.
  let best = 1
  let matched = ''
  for (const [, name] of entries) {
    const length = prefixLength(input, name)
    if (length <= best) continue
    if (name === 'Management' && length === 2) continue
    // A compact name beginning with A belongs to the N shortcut (MNAnna).
    if (name === 'Name' && length < name.length && /\S/.test(input[length] ?? '')) continue
    if (name === 'Travel' && /^tright/i.test(input)) continue
    best = length
    matched = name
  }
  if (matched) return { name: matched, rest: input.slice(best) }
  for (const [key, name] of entries.sort(([a], [b]) => b.length - a.length))
    if (input.toLowerCase().startsWith(key.toLowerCase())) return { name, rest: input.slice(key.length) }
}

export const commandAddress = /^\s*(!?)\s*((?:(?:s(?:hip)?[ -]*(?:s)?\d+[\s,-]*)+(?:g\d+[\s-]*)?|(?:g(?:roup)?[ -]*\d+[\s-]*)+))(!?)[\s-]*(.*)$/i

export function hierarchy(
  run: Run,
  groups: Run['groups'],
  input: string,
  dispatch: (command: string) => Preview,
): Preview {
  input = input.replace(/^(g\d+)!\s*(?=g\d)/i, '!$1 ')
  const match = commandAddress.exec(input)
  if (!match) {
    if (/s(?:hip)?\s*\d/i.test(input) && !/^\s*(?:help|status|a\d)/i.test(input))
      return { text: 'Use S1 Navigation Travel followed by a direction.' }
    return dispatch(input)
  }
  const [, before, raw, middle, rawBody] = match
  // Resolve priority before parsing nested arguments such as fire power and headings.
  const management = readLevel('root', rawBody)
  const child = management?.name === 'Management' && readLevel('Management', strip(management.rest))
  // A name can end in punctuation. Combine has its own retain/clear grammar.
  const combine = child && child.name === 'Combine'
  const named = child && (child.name === 'Name' || (child.name === 'Add' && /n/i.test(child.rest)))
  const trailing = /!\s*$/.test(rawBody) && !combine && !named
  const body = trailing ? rawBody.replace(/!\s*$/, '').trimEnd() : rawBody
  const ids = [
    ...new Set(
      Array.from(raw.matchAll(/([sg])(?:hip|roup)?[ -]*s?(\d+)/gi), (m) => m[1].toUpperCase() + m[2]),
    ),
  ]
  const id = ids.at(-1)!
  const group = id.startsWith('G'),
    selected = group && ids[0].startsWith('S'),
    joint = group && !selected && ids.length > 1
  const address = ids.join(' ')
  const urgent = before || trailing || (middle && (body || joint)) ? '!' : ''
  const prefix = urgent + address
  const members = group ? ids.flatMap((g) => groups.get(g)?.members ?? []) : ids
  const ships = run.fleet.filter((u) => members.includes(u.id))
  const fresh = group && !groups.has(id)
  const canComm = (!group || ids.length === 1) && !fresh
  const affiliations = [...groups].flatMap(([key, record]) => {
    const selectedMembers = record.members.filter((member) => members.includes(member))
    return selectedMembers.length ? [{ key, name: record.name, selectedMembers }] : []
  })
  const affiliated = affiliations.length > 0
  const membershipNote = !group && affiliated ? affiliations.map(({ key, name, selectedMembers }) =>
    selectedMembers.join(', ') + (selectedMembers.length === 1 ? ' belongs to ' : ' belong to ') +
    key + (name ? " '" + name + "'" : '') + '.',
  ).join(' ') : undefined
  const base: Pick<Preview, 'u' | 'groupMembers' | 'fireSummary'> = { u: group ? undefined : ships[0], groupMembers: members }
  const invalid = (
    text = 'Use ' +
      id +
      'NT for Travel, ' +
      id +
      'WF for Fire, ' +
      id +
      'WQ for weapons or ' +
      id +
      'NQ for navigation.',
  ) => ({ ...base, text, commandOptions: { address, options: [] } })
  if ((before && middle) || (trailing && (before || middle))) return invalid()
  if (!body && middle && !before && !joint) return dispatch(address + '!')
  // Immediate commands have no queue of their own. Validate first, then cancel
  // the addressed orders only when the complete command is submitted.
  if (urgent && /^[shcm]/i.test(body) && !combine) {
    const cancel = dispatch(address + '!')
    const result = hierarchy(run, groups, address + ' ' + body, dispatch)
    if (result.commandOptions?.address) result.commandOptions.address = '!' + result.commandOptions.address
    if (result.path) result.path = '!' + result.path
    if ((!result.commit && !result.comm) || !cancel.commit) return result
    const clear = cancel.commit
    const execute = result.commit
    return {
      ...result,
      batch: undefined,
      note: 'Clear all orders for ' + address + ' first.',
      commit: () => run.batch(() => {
        clear()
        return 'I cleared the orders for ' + address + '.\n' + (execute?.() ?? result.text)
      }),
    }
  }
  if (/^a$/i.test(body)) return { text: 'Choose an alert.', resolvedCommand: address + ' A' }
  if (/^a\d/i.test(body)) return dispatch(prefix + ' ' + body)
  if (!group && ships.length !== ids.length) return invalid(id + ' is unavailable.')
  if (!group && /^g(?:roup)?$/i.test(body))
    return { ...base, text: 'Select a group.', resolvedCommand: address + ' G' }
  const targets = run.fleet.some((u) => !members.includes(u.id)) || run.contacts.length || run.objects.length
  const allowed = availableActions(ships, group)
  const membershipActions = [affiliated ? 'Transfer to group' : 'Add to group']
  if (ids.length > 1) membershipActions.push('Create group')
  function menu(level: string, partial = ''): Preview {
    const options = Object.values(levels[level]).filter((name) => {
      if (!name.toLowerCase().startsWith(partial.toLowerCase())) return false
      if (fresh || selected) return ['Management', 'Add'].includes(name)
      if (joint) return ['Navigation', 'Management', 'Travel', 'Combine'].includes(name)
      if (name.startsWith('Follow') && !targets) return false
      if (name === 'Leave group')
        return !group && ids.length === 1 && affiliated
      if (name === 'Combine' && groups.size < 2) return false
      if (name === 'Resume' && group) return !!run.operations.get(id)?.held
      if (name === 'Stop' && group) return !!run.operations.get(id) && !run.operations.get(id)?.held
      if (name === 'Queue' && ids.length > 1) return false
      return name === 'Follow and Fire' || !!levels[name] || name === 'Travel' || name === 'Charge' || allowed.includes(name.toLowerCase())
    })
    if (level === 'root' && canComm && !partial) options.push('Comm')
    if (level === 'Management' && (!group || joint) && !fresh) {
      if (!group && ids.length > 1) options.length = 0
      options.push(...membershipActions)
      if (!group && ids.length > 1 && affiliated) options.push('Leave group')
    }
    const path = prefix + (level === 'root' ? '' : ' ' + level)
    const draft =
      level === 'root' && !partial && !selected && !urgent ? dispatch(address) : { ...base, text: path }
    return {
      ...draft,
      membershipNote: level === 'Management' || (level === 'root' && !body) ? membershipNote : undefined,
      canTarget: !group && ids.length === 1 && !partial && ['root', 'Navigation'].includes(level),
      commandOptions: { address: path, options },
      ambiguous: !!partial && options.length > 1,
      path,
      plot: prefix + ' Navigation Travel',
    }
  }
  if (!body) return menu('root')
  if (canComm && isPrefix(body.trim(), 'Comm'))
    return { ...base, comm: address, text: 'Open direct communication with ' + address, commandOptions: { address, options: ['Comm'] } }
  if (/^n[esw]\d+$/i.test(body))
    return invalid(
      'For Travel use ' + id + 'NT' + (body.toUpperCase().startsWith('NS') ? body.slice(1) : body) + '.',
    )
  if (/^m(?:ove)?(?:[nesw]+|h|o|c)?\d+/i.test(body) && !/^mn/i.test(body))
    return invalid('Use ' + id + 'NT for Travel. Use Ship3 for a ship destination.')
  const addingNamedGroup = selected && /^man/i.test(body) && !/^management/i.test(body)
  const root = readLevel('root', addingNamedGroup ? 'm ' + body.slice(1) : body)
  if (/^f$/i.test(body)) return menu('root','F')
  if (root?.name === 'Follow and Fire' && !joint && !fresh && !selected) {
    const args = strip(root.rest).replace(/^(?:sh(?:ip?)?|s)\s*(?=\d)/i,'S').replace(/^c\s+(?=\d)/i,'C')
    const path = prefix + ' Follow and Fire'
    const power = firePower(args)
    const targetInput = (power?.rest ?? args).replace(/^t(?:a(?:r(?:g(?:et?)?)?)?)?\s*/i,'')
    const target = /^[sco]\d+/i.exec(targetInput)?.[0]
    if (!target) {
      const options = [...run.fleet.map(u=>u.id), ...run.contacts, ...run.objects]
        .filter(t=> !members.includes(t) && t.startsWith(targetInput.toUpperCase()))
      return {...base,path,text:'Choose a target to follow and fire at once.',follow:true,
        commandOptions:{address:power?.value ? path+' '+power.value+' Target' : path,options}}
    }
    const nav = hierarchy(run,groups,prefix+' Navigation Follow '+target,dispatch)
    if (!nav.commit) return nav
    const fire = hierarchy(run,groups,prefix+' Weapons Fire '+args,dispatch)
    if (fire.commandOptions) fire.commandOptions.address = fire.commandOptions.address.replace('Weapons Fire','Follow and Fire')
    const follow = nav.commit, shoot = fire.commit
    return {...fire,path:fire.path?.replace('Weapons Fire','Follow and Fire') ?? path, resolvedCommand:path+' '+args, text:nav.text+' · '+fire.text,
      commit:shoot ? mode=>run.batch(()=> follow(mode)+'\n'+shoot(mode)) : undefined}
  }
  if (!root && !/^(?:di|q|[ewnpfragd]|move)/i.test(body))
    return { ...invalid('Command is not recognized.'), note: 'Command is not recognized.' }
  if (!root || /^fi/i.test(body))
    return invalid(
      /^di/i.test(body) ? 'Use ' + id + 'WD to discharge or ' + id + 'MD to disband.' : undefined,
    )
  const system = levels[root.name] ? root.name : ''
  let tail = strip(root.rest)
  // Preserve Ma Name as an intermediate Management prefix.
  if (!group && system === 'Management' && /^ma(?:n|\s+n)/i.test(body) && /^a/i.test(tail))
    tail = strip(tail.slice(1))
  // A compact child shortcut may also be the next letter in its parent (NavigaTE).
  if (system && tail && !readLevel(system, tail) && body.length - root.rest.length < system.length) {
    const previous = body.slice(body.length - root.rest.length - 1)
    if (readLevel(system, previous)) tail = previous
  }
  if (system && !tail) return menu(system)
  if (system === 'Navigation' && group && /^re$/i.test(tail.trim())) return menu(system, 'Re')
  if (system === 'Management' && (!group || joint) && !fresh && !(joint && /^c(?:$|r$|[^r])/i.test(tail.trim()))) {
    if (joint && ids.some((key) => !groups.has(key))) return invalid('Choose existing groups.')
    const order = membershipOrder(run, groups, ships.map((ship) => ship.id), prefix, membershipActions, tail)
    if (order) return ships.length ? { ...order, membershipNote } : invalid('No live ships selected.')
    if (!group && ids.length > 1) {
      if (!affiliated || !isPrefix(tail.trim(), 'Leave group')) return invalid()
      // Reuse each captain's Leave order, skipping ships with no memberships.
      const grouped = new Set(affiliations.flatMap(({ selectedMembers }) => selectedMembers))
      const leaving = ids.filter((ship) => grouped.has(ship))
      return {
        ...dispatch(leaving.join(' ') + ' Leave group'),
        path: prefix + ' Management Leave group',
        membershipNote,
        groupMembers: ids,
        text: leaving.join(', ') + ' will leave all groups and resume individual orders.',
        commandOptions: { address: '', options: [] },
      }
    }
  }
  const action = system ? readLevel(system, tail) : root
  if (!action) return invalid()
  const { name, rest } = action
  if (['Charge', 'Discharge'].includes(name) && /-\s*\d/.test(rest)) return invalid('Use a positive amount.')
  let args = strip(rest)
  // In DischAll the A also matches the next letter of Discharge.
  if (name === 'Discharge' && /^dischal{1,2}$/i.test(tail.trim())) args = 'All'
  if (name === 'Name' && /^(?:[ew]|orth(?:east|west)?)?\d/i.test(rest) && !/^name/i.test(tail))
    return invalid('Use ' + id + 'NTN' + args + ' for north or ' + id + 'MN ' + args + ' for a numeric name.')
  if (
    ['Stop', 'Resume', 'Status', 'Help', 'Disband', 'Leave group', 'Recalculate route'].includes(
      name,
    ) &&
    args
  )
    return invalid()
  if ((selected && name !== 'Add') || (joint && !['Travel', 'Combine'].includes(name))) return invalid()
  if (
    (!group && ['Add', 'Remove', 'Combine', 'Disband', 'Recalculate route'].includes(name)) ||
    (group && name === 'Leave group')
  )
    return invalid()
  if (name === 'Travel' && /^(?:wait|stop|resume|cancel|navigate|help|status|follow|patrol|a\d)/i.test(args))
    return invalid()
  let fireMode = ''
  let power: string | undefined
  let focusPath = ''
  let focusOptions: string[] | undefined
  let focusAddress = ''
  if (name === 'Fire') {
    // Match Focus only after a ship/contact, never inside Full or a direction.
    const focus = focusSuffix(args)
    if (focus) {
      focusAddress = prefix+' Weapons Fire '+focus.before+' Focus'
      const label = strip(focus.suffix.slice(prefixLength(focus.suffix,'Focus')))
      focusOptions = components.filter(k=> !label || isPrefix(label,k))
      if (!label || focusOptions.length !== 1) return {
        ...base,path:prefix+' Weapons Fire Focus',aim:{target:focus.target, key:run.targetKey(focus.target)},text:'Choose Engines, Weapons, Shield generator or Reactor.',
        commandOptions:{address:focusAddress,options:focusOptions}
      }
      args = focus.before
      focusPath = focusOptions[0]
    }

    let fire = prefix + ' Weapons Fire'
    const selection = firePower(args)
    power = selection?.value
    base.fireSummary = fireSummary(ships, power)
    if (!args || selection) {
      if (/^\s*(?:p(?:o(?:w(?:e(?:r)?)?)?)?\s*)?-\s*\d/i.test(rest))
        return invalid('Power must be positive.')
      const options = ['Full', '50%', '10']
      if (!power) return {
        ...base, path: fire, firePower: power,
        text: 'Full uses all stored charge. Choose a percentage or an exact amount to fire less.',
        commandOptions: { address: fire + (selection ? ' Power' : ''), options },
      }
      if (/^\d/.test(power) && (!/^[1-9]\d*%?$/.test(power) || !Number.isSafeInteger(parseInt(power)) ||
          (power.endsWith('%') && parseInt(power) > 100))) return invalid('Choose a positive amount or 1–100%.')
      if (/^\d+$/.test(power) && Number(power) > Math.min(...ships.map(u => u.maxCharge)))
        return invalid('Laser capacity is ' + Math.min(...ships.map(u => u.maxCharge)) + ' energy.')
      fire += (power === 'Full' ? ' ' : ' Power ') + power
      args = selection!.rest
      if (!args) return {
        ...base, path: prefix + ' Weapons Fire', firePower: power,
        text: 'Choose Target for a clear shot or Hex for a fixed position. Press Enter after aiming to fire.',
        commandOptions: { address: fire, options: ['Target', 'Hex'] },
      }
    }
    if (/^t/i.test(args)) {
      fireMode = 'Target'
      args = strip(args.slice(prefixLength(args, fireMode))).replace(/^sh(?:ip?)?\s*/i, 'S').toUpperCase()
      const path = prefix + ' Weapons Fire Target'
      const visible = ships.map((ship) => new Set(axes.map((_, d) => lane(run, ship, d).id)))
      const targets = [...run.fleet.map((u) => u.id), ...run.contacts, ...run.objects].filter(
        (id) => !members.includes(id) && visible.length && visible.every((hits) => hits.has(id)),
      )
      const target = args.match(/^[SCO]\d+/)?.[0]
      // A moving contact can leave the firing axis between volleys. Keep the
      // visible menu, but let a personal shot request the usual angle decision.
      const offAxisContact = target?.startsWith('C') && !group && ships.length === 1 &&
        run.contacts.includes(target) && run.entity(target) &&
        aim(run, ships[0], { target, key: run.targetKey(target) }).d < 0
      if (!target || (!targets.includes(target) && !offAxisContact))
        return {
          ...base,
          path,
          firePower: power,
          follow: true,
          text: !targets.length
            ? 'No targets are in line of sight.'
            : args && !targets.some((id) => id.startsWith(args))
              ? 'Choose a target in line of sight.'
              : 'Choose a target.',
          commandOptions: { address: fire + ' Target', options: targets.filter((id) => id.startsWith(args)) },
        }
    } else if (/^h/i.test(args)) {
      fireMode = 'Hex'
      const number = strip(args.slice(prefixLength(args, fireMode))).replace(/^h(?=\d)/i, '')
      const path = prefix + ' Weapons Fire Hex'
      if (!/^\d/.test(number))
        return {
          ...base,
          path,
          overlay: true,
          firePower: power,
          fireHexes: visibleFireHexes(run, ships),
          text: 'Use the arrow keys or keypad, click a highlighted hex or enter its number. Only clear firing lines are available.',
          missing: 'Hex number',
          commandOptions: { address: path, options: [] },
        }
      args = 'H' + number
    }
    if (power) args += ' P' + (power === 'Stored charge' ? 'Full' : power)
  }
  const targeting = name === 'Travel' && /^t/i.test(args)
  if (targeting) {
    args = strip(args.slice(prefixLength(args, 'Target'))).replace(/^sh(?:ip?)?\s*/i, 'S').trimEnd().toUpperCase()
    const address = prefix + ' Navigation Travel Target'
    const options = [
      ...run.fleet.map((ship) => ship.id).filter((ship) => !members.includes(ship)),
      ...run.contacts,
      ...run.objects,
    ]
    const matches = options.filter((id) => id.startsWith(args))
    // The individual order handler validates any group priority suffix after the ID.
    const id = args.match(/^[SCO]\d+/)?.[0]
    if (!id || !options.includes(id)) {
      return {
        ...base,
        path: address,
        text: !options.length
          ? 'No targets are available.'
          : matches.length
            ? 'Choose a target.'
            : 'Choose a valid ship, contact or object.',
        commandOptions: { address, options: matches },
      }
    }
  }
  const directional = name === 'Travel' && /^d(?!own)/i.test(args)
  const policy = (value: string) => !group && affiliated ? directionPolicy(value) : undefined
  if (directional) {
    const length = prefixLength(args, 'Direction')
    let heading = strip(args.slice(length))
    const valid = (value: string) => {
      const token = value.match(/^[a-z]+/i)?.[0] ?? ''
      return !!policy(value) || /^(ne|nw|se|sw)$/i.test(token) || headings.slice(0, 8).some((word) => isPrefix(token, word))
    }
    // In DirEast the E starts East. A complete Direction always takes priority.
    if (heading && !valid(heading) && length > 1 && length < 'Direction'.length && !/^\d/.test(heading))
      heading = args.slice(length - 1)
    if (heading && !valid(heading)) return invalid('Choose a direction such as N or NW.')
    args = heading
  }
  if (name === 'Travel' && /^h/i.test(args)) {
    const target = args.slice(prefixLength(args, 'Hex')).trimStart()
    if (!target) {
      const path = prefix + ' Navigation Travel Hex'
      return {
        ...base,
        path,
        overlay: true,
        text: 'Enter a destination number, for example 42.',
        missing: 'Hex number',
        commandOptions: { address: path, options: [] },
      }
    }
    if (!/^\d/.test(target)) return invalid('Enter a destination number after Hex.')
    args = 'H' + target
  }
  if (name === 'Travel' && !targeting) {
    const suffix = policy(args)
    if (suffix) args = args.slice(0, -suffix.length).trimEnd() + ' ' + suffix
    args = args.replace(/^s(?=\d)/i, 'south ').replace(/^sh(?:ip?)?\s*(\d+)/i, 'S$1')
  }

  if (name === 'Queue') {
    const argument = queueArgument(args.trim(), system === 'Navigation')
    if (argument === undefined) return invalid()
    args = argument
  }
  if (name === 'Add' && isPrefix(args.trim(), 'All')) args = 'All'
  // Existing order handlers use the simulation's internal verbs. Only translate
  // after resolving a full path, so a system can never issue an order on its own.
  const verb = name === 'Travel' ? 'move' : name === 'Queue' && system === 'Weapons' ? 'QW' : name
  const command = prefix + ' ' + verb + (args ? ' ' + args : '') + (focusPath ? ':' + focusPath : '')
  const result = dispatch(command)
  if (urgent && name === 'Queue') {
    if (result.queueChoices)
      result.queueChoices = result.queueChoices.map(choice => ({ ...choice, value: '!' + choice.value }))
    // Inspect and Delete leave no order to start. Validate the position before clearing.
    if (result.commit && (!args || args.endsWith('Delete'))) {
      const text = 'Clear the ' + system.toLowerCase() + ' queue for ' + address
      return {
        ...result, text, note: text, path: prefix + ' ' + system + ' Queue',
        commit: () => run.batch(() => {
          if (system === 'Weapons') cancelWeapons(run, ships, group ? id : undefined, true)
          else if (group) run.operations.delete(id)
          else for (const ship of ships) {
            if (ship.personal) ship.personal.queue.length = 0
            else run.issue(ship, [], 'replaceAll')
          }
          return 'I cleared the ' + system.toLowerCase() + ' queue for ' + address + '.'
        }),
      }
    }
  }
  if (name === 'Travel' && !result.issuedOrders && !result.memberPreviews && result.commit && !result.batch)
    return invalid()
  const path = [prefix, system, name, directional ? 'Direction' : targeting ? 'Target' : fireMode].filter(Boolean).join(' ')
  result.path = path
  if (name === 'Fire') result.fireSummary ??= base.fireSummary
  if (power) {
    result.firePower = power
    result.commandOptions = { address: path, options: [] }
  }
  if (system === 'Management') result.membershipNote = membershipNote
  if (name === 'Status' && body.toLowerCase() !== 'status')
    result.commandOptions = { address: prefix, options: ['Status'] }
  if (name === 'Recalculate route')
    result.commandOptions = { address: prefix + ' Navigation', options: [name] }
  if (name === 'Fire' && result.commit && result.aim?.target.match(/^[SC]\d+$/)) {
    if (focusPath) {
      result.commandOptions = {address:focusAddress,options:focusOptions!}
      result.path = path + ' Focus ' + focusPath
    } else result.commandOptions = {address:prefix+' Weapons Fire '+strip(rest),options:[...(power || /p/i.test(rest) ? [] : ['Power']),'Focus']}
    result.resolvedCommand = prefix+' Weapons Fire '+strip(rest)
  }
  result.resolvedCommand ??= command
  if (name === 'Travel') {
    if (!targeting) result.plot = path
    if (directional && !args && result.memberPreviews?.some(item => item.canTarget)) result.canTarget = true
    if (!args && !directional) result.text = path + (targets ? ' · Choose Direction, Hex or Target.' : ' · Choose Direction or Hex.')
  }
  if (result.commandOptions) {
    const options = result.commandOptions
    if (name === 'Combine') options.address = options.address.replace(/ combine$/i, ' Management Combine')
    else
      options.address = options.address.replace(
        /^(\S+(?:\s+[SG]\d+)*)\s+(?:queue weapon|queue|move|patrol|follow|fire|charge|discharge|combine)\b/i,
        path,
      )
  }
  if (name === 'Travel' && result.commandOptions)
    result.commandOptions.address = result.commandOptions.address.replace(/(Travel )S(\d+)/i, '$1Ship$2')
  if (result.completion)
    result.completion = result.completion
      .replace(/\bmove\b/i, targeting ? 'Navigation Travel Target' : directional ? 'Navigation Travel Direction' : 'Navigation Travel')
      .replace(/(Travel )S(\d+)/i, '$1Ship$2')
  return result
}
