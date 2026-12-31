import { membership } from '../simulation/groupOperations'
import { matchingReplies, replyLabel } from '../commands/replies'
import { helpTopics, rootCommands } from '../commands/help'
import { cells } from '../board'
import { headings, hex, type Run } from '../simulation/sandbox'
import { short, type Preview } from '../commands/sandbox'
import { availableActions, groupSelection, namePrefix, shipNamePrefix, shipSelection } from '../commands/spacing'

export const directions = short.map((d) => d.toUpperCase())

export function parameters(run: Run, input: string, preview: Preview) {
  if (/^(Command \d+ ·|Alert expired)/.test(preview.text)) return
  const clean = input
    .replace(/^\s*!|!\s*$/g, '')
    .trim()
    .replace(/\bship(?=\d)/gi, 'S')
  if (shipNamePrefix.test(clean)) return
  const combined = groupSelection(clean)
  const selection = combined ?? shipSelection(clean)
  const normalized = selection ? selection.ids[0] + ' ' + selection.body.trim() : clean
  const [id, ...args] = normalized
    .trim()
    .toUpperCase()
    .split(/[\s,]+/)
  const [verb, ...values] = args
  const hint = (accepted: string, ...options: string[]) => ({
    accepted,
    options,
  })
  const live = run.fleet.map((u) => u.id)
  const groups = [...run.groups.keys()]
  const root = rootCommands(run.paused, !!run.reports.length, preview.hexPrefix, run.players.length > 1)
    .filter(([label]) => label !== 'Object' || run.objects.length > 0)
    .map(([label]) => label)
  if (!id) return hint('', ...root)
  if (/^(HELP|STATUS)$/.test(id) && verb === 'S') return hint(id, ...live)
  if (id === 'S' || id === 'SHIP') return hint('Ship', ...live)
  if (id === 'A') return hint(id, ...run.reports.map((r) => r.ref))
  if (id === 'O') return hint(id, ...run.objects)
  if (id === 'H') return hint(id, ...cells.filter((p) => !run.rocks.includes(p.i)).map(hex))
  if (!verb && !/^(XO|GROUP|G|HELP|STATUS)$/.test(id) && /^[A-Z]+$/.test(id)) {
    const matches = root.filter((option) => option.toUpperCase().startsWith(id))
    if (matches.length) return hint('', ...matches)
  }
  if (/^(G|GROUP)$/.test(id)) {
    if (!verb) return hint(id, 'Group number', 'List', ...groups)
    if (!values.length && /^L(I|IS)?$/.test(verb)) return hint(id, 'List')
    return
  }
  if (id === 'XO') {
    if (!verb) return hint(id, 'Help', 'Status')
    if (verb === 'HELP') {
      const prefix = values.join(' ')
      const topics = helpTopics(run.paused).filter((topic) => topic.toUpperCase().startsWith(prefix))
      if (!topics.some((topic) => topic.toUpperCase() === prefix)) return hint('XO help', ...topics)
      return
    }
    if (!values.length) return hint(id, ...['Help', 'Status'].filter((v) => v.length > verb.length && v.toUpperCase().startsWith(verb)))
    return
  }
  if (/^(HELP|STATUS)$/.test(id) && !verb) return hint(id, 'Ship', 'XO')
  if (/^A\d+$/.test(id)) {
    const report = run.reports.find((r) => r.ref === id)
    if (report) {
      const attached = !report.members && verb === report.ship.id
      const prefix = args.slice(attached ? 1 : 0).join(' ').replaceAll('_', ' ')
      const matches = matchingReplies(report.choices, prefix)
      if (!matches.some((choice) => replyLabel(choice).toUpperCase() === prefix))
        return hint(attached ? id + ' ' + verb : id, ...matches)
    }
    return
  }
  const group = /^G\d+$/.test(id)
  const groupAlerts = group ? run.reports.filter((r) => r.members && r.ship.duty === id).map((r) => r.ref) : []
  const memberIds = group ? preview.groupMembers : (selection?.ids ?? [id])
  const ships = run.fleet.filter((u) => memberIds?.includes(u.id))
  if (combined) {
    if (!memberIds) return
    const address = combined.ids.join(' ')
    const actions = ['move']
    if (new Set(combined.ids).size === combined.ids.length) actions.push('combine')
    if (!verb) return hint(address, ...actions)
    if (!/^(M|MOVE)$/.test(verb)) {
      if (!values.length) return hint(address, ...actions.filter((v) =>
        v.length > verb.length && v.startsWith(verb.toLowerCase()),
      ))
      return
    }
  } else if (group) {
    if (/^(A|ADD)$/.test(verb)) {
      if (/^(ALL|A)$/.test(values[0])) return values.length === 1 ? hint(id + ' add all', 'Name') : undefined
      const available = live.filter((s) => !values.includes(s) && !run.groups.get(id)?.members.includes(s))
      if (values.every((value) => live.includes(value) || value === 'S'))
        return hint(
          [id, 'add', ...values.filter((v) => v !== 'S')].join(' '),
          ...(available.length && values.at(-1) !== 'S' ? ['Ship'] : []),
          ...available,
          ...(verb === 'A' && !values.length ? groupAlerts : []),
          ...(!values.length ? ['All'] : values.at(-1) === 'S' ? [] : ['Name']),
        )
      return
    }
    if (!memberIds) return hint(id, 'Add')
    if (verb === 'REMOVE') return hint([id, 'remove', ...values].join(' '), ...memberIds.filter((s) => !values.includes(s)))
    if ((verb === 'C' || verb === 'COMBINE') && !values.length)
      return hint(id + ' combine', ...groups.filter((other) => other !== id))
    if (namePrefix.test(clean)) return
  }
  if (!group && !ships.length) return

  const targets = [...live.filter((s) => !memberIds?.includes(s)), ...run.contacts, ...run.objects]
  const options = availableActions(ships, group).filter((action) =>
    action === 'combine' ? groups.length > 1 : !action.startsWith('follow') || targets.length,
  )
  const address = selection && selection.ids.length > 1
    ? selection.ids.join(' ')
    : input.trim().replace(/^!\s*/, '').split(/\s+/)[0].replace(/!$/, '')
  if (selection && !combined && selection.ids.length === 1 && verb === 'A' && !values.length && ships[0].report && !ships[0].report.members)
    return hint('A', ships[0].report.ref)
  if (selection && /^(G|GROUP)$/.test(verb)) return hint(address, 'Group number', ...groups)
  if (selection && /^G\d+$/.test(verb) && !values.length) return hint(address + ' ' + verb, 'Add')
  if (selection && /^G\d+$/.test(verb) && /^(A|ADD)$/.test(values.join(' ')))
    return hint(address + ' ' + verb + ' add', 'Name')
  if (verb === 'S' && !values.length && preview.statusIds) return hint(address, 'status')
  if (!verb)
    return hint(
      address,
      ...new Set([
        ...options,
        ...groupAlerts,
        ...(!group && ships.length > 1 && ships.length === memberIds?.length ? ['Group'] : []),
        ...(!group && ships.length === 1 && membership(run.groups, id) ? ['Leave group'] : []),
        ...(!group && ships.length === 1 && ships[0].report && !ships[0].report.members ? [ships[0].report.ref] : []),
      ]),
    )
  if (/^(M|MOVE)$/.test(verb) && !values.length)
    return preview.path?.endsWith(' Direction')
      ? hint(address + ' move', ...directions)
      : hint(address + ' move', 'Hex', 'Direction', ...(targets.length ? ['Target'] : []))
  if (/^(P|PATROL)$/.test(verb) && (!values.length || preview.commit))
    return hint([address, 'patrol', ...values].join(' '), values.length ? 'Next H waypoint' : 'H waypoint')
  if (/^(F|FOLLOW)$/.test(verb) && !preview.commit && (!values.length || /^[SOC]$/.test(values[0])))
    return hint(address + ' follow', ...targets.filter((t) => t.startsWith(values[0] ?? '')))
  const destination = /\bH\d*$/i.exec(clean)
  if (destination && !input.endsWith(' ')) {
    const prefix = destination[0].toUpperCase()
    return hint(
      clean.slice(0, destination.index).trimEnd(),
      ...cells
        .filter((p) => !run.rocks.includes(p.i))
        .map(hex)
        .filter((t) => t.startsWith(prefix)),
    )
  }
  if (
    group &&
    /^(?:M |MOVE )?(?:E|W|N|S|NE|NW|SE|SW)$/.test(args.join(' ')) &&
    preview.commit &&
    verb !== 'S'
  )
    return hint(clean, 'Distance')
  if (!preview.commit && /^(M|MOVE)$/.test(verb) && values.length === 1) {
    const prefix = values[0]
    const matches = [...headings.slice(0, 8), ...targets].filter((v) => v.toUpperCase().startsWith(prefix))
    if (matches.length) return hint(address + ' move', ...matches)
  }
  if (!preview.commit && !group && ships.length === 1 && ships[0].report && !ships[0].report.members) {
    const prefix = args.join(' ').replaceAll('_', ' ')
    const replies = ships[0].report.choices.filter((choice) => replyLabel(choice).toUpperCase().startsWith(prefix))
    if (replies.length) return hint(address, ...replies)
  }
  if (group && verb === 'R' && !values.length && preview.commit)
    return hint(address, run.operations.get(id)?.held ? 'resume' : 'recalculate route')
  if (!combined && !values.length && (!preview.commit || verb.length > 1)) {
    const matches = options.filter((v) => v.length > verb.length && v.startsWith(verb.toLowerCase()))
    if (matches.length) return hint(address, ...matches)
  }
}
