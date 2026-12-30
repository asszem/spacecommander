import type { Run } from '../simulation/sandbox'
import { commander } from './groups'
import { isPrefix } from './prefix'
import type { Preview } from './sandbox'

export function unusedGroup(groups: Run['groups']) {
  let n = 1
  while (groups.has('G' + n)) n++
  return 'G' + n
}

export function membershipOrder(
  run: Run, groups: Run['groups'], ids: string[], address: string, actions: string[], tail: string,
): Preview | undefined {
  // Split off the ID first so the G in AddToG1 starts the argument.
  const match = /^(.*?)(?:g(?:roup)?[ -]*(\d*))?$/i.exec(tail.trim())
  if (!match) return
  const word = match[1].replace(/[ -]/g, '')
  const action = actions.find((label) => isPrefix(word, label))
  if (!action) return
  const create = action === 'Create group'
  const transfer = action === 'Transfer to group'
  const target = match[2] && 'G' + match[2]
  const path = address + ' Management ' + action
  const base = { path, groupMembers: ids, u: ids.length === 1 ? run.fleet.find((u) => u.id === ids[0]) : undefined }
  const options = create ? [unusedGroup(groups)] : [...groups.keys()]
  if (!target || (!transfer && groups.has(target) === create)) {
    const text = target
      ? target + (create ? ' already exists. Choose an unused group ID.' : ' does not exist. Choose an existing group ID.')
      : transfer ? 'Choose an existing group or enter a new group ID.'
      : create ? 'Enter an unused group ID.' : options.length ? 'Choose an existing group ID.' : 'Create a group first.'
    return { ...base, text, note: text, commandOptions: { address: path, options } }
  }

  const destination = groups.get(target)
  const updates: Run['groups'] = new Map()
  const previous: string[] = []
  for (const [key, record] of groups) {
    if (key === target) continue
    const members = record.members.filter((id) => !ids.includes(id))
    if (members.length === record.members.length) continue
    previous.push(key)
    updates.set(key, { ...record, members })
  }
  const members = [...new Set([...(destination?.members ?? []), ...ids])]
  updates.set(target, { name: '', ...destination, members })
  for (const [key, record] of updates) groups.set(key, record)
  const leaving = previous.length ? 'leave ' + previous.join(', ') + ' and ' : ''
  const released = previous.length ? ' I removed ' + ids.join(', ') + ' from ' + previous.join(', ') + '.' : ''
  return {
    ...base,
    sender: base.u ? undefined : commander(target, destination?.name),
    path: path + ' ' + target,
    commandOptions: { address: '', options: [] },
    text: (destination ? '' : target + ' will be created. ') + ids.join(', ') + ' will ' + leaving + 'join ' + target + '.',
    commit: () => {
      for (const [key, record] of updates) run.groups.set(key, record)
      run.schedule()
      return (!destination ? 'I formed ' + target + '. ' : '') +
        ids.join(', ') + (ids.length === 1 ? ' is' : ' are') + ' now in ' + target + '.' + released
    },
  }
}
