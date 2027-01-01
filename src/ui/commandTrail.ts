import { shortcut } from '../commands/hierarchy'
import { playerPrefix, renameSuffix } from '../commands/player'
import { replyTitle } from '../commands/replies'
import { namedAddition } from '../commands/spacing'
import type { Preview } from '../commands/sandbox'
import { headings, hex, type Run } from '../simulation/sandbox'
import { tintIds } from './tint'

type Step = { label: string; parameter?: boolean }
const keyword = (label: string): Step => ({ label })
const parameter = (label: string): Step => ({ label, parameter: true })
const title = (word: string) => word[0].toUpperCase() + word.slice(1)

// Use the resolved order for destinations and headings. This keeps shortcuts,
// completed commands and direct channels independent of how the captain typed them.
export function previewTrail(run: Run, preview: Preview, input: string): Step[] | undefined {
  if (preview.report) {
    const steps = [keyword('Alert'), parameter(preview.report.ref.slice(1))]
    const reply = preview.recognized?.replace(/^A\d+\s*(?:S\d+\s*)?/i, '').trim()
    if (reply) {
      const [action, interval] = reply.split(' every ')
      const target = / · (follow|move) ([SCO]\d+)$/i.exec(action)
      if (target) steps.push(keyword(title(target[1])), parameter(target[2]))
      else steps.push(keyword(replyTitle(action)))
      if (interval) steps.push(parameter(interval))
    }
    return steps
  }
  if (preview.guide && preview.recognized?.startsWith('XO help')) {
    const steps = [keyword('XO'), keyword('Help')]
    const topic = preview.recognized.slice('XO help '.length)
    if (topic) steps.push(parameter(topic))
    return steps
  }
  if (preview.playerChoices && preview.commit) {
    const player = run.players.find(p => p.id === preview.switchId)
    return player ? [keyword('Player'), parameter(player.name)] :
      [keyword('Player'), parameter(input.replace(playerPrefix, '').replace(renameSuffix, '').trim()), keyword('Rename')]
  }
  if (preview.asteroidChoices) {
    const steps = [keyword('Object')]
    if (preview.asteroidId) steps.push(parameter(preview.asteroidId))
    return steps
  }
  if (preview.contactName) {
    const steps = [keyword('Contact'), parameter(preview.contactName)]
    const contact = input.trim().match(/ (C\d+)$/i)?.[1].toUpperCase()
    if (contact && preview.contactChoices?.some(choice => choice.label === contact)) steps.push(parameter(contact))
    return steps
  }
  const match = /^(!?[SG]\d+(?: [SG]\d+)*) (Navigation|Management|Weapons|Follow and Fire|Status|Help|Comm)(?: (.*))?$/.exec(preview.path ?? '')
  if (!match) return
  const [, address, system, action = ''] = match
  const ids = address.split(' ')
  const id = ids[0].replace('!', '')
  const name = id.startsWith('G') ? run.groups.get(id)?.name : run.fleet.find(ship => ship.id === id)?.name
  if (name) ids[0] += " '" + name + "'"
  const steps = [parameter(ids.join(', ')), keyword(system)]
  const command = preview.resolvedCommand ?? ''
  const draft = preview.memberPreviews?.[0] ?? preview
  const orders = draft.issuedOrders
  const first = orders?.[0]
  const target = (id: string) => {
    if (id.startsWith('H')) steps.push(keyword('Hex'), parameter(id.slice(1)))
    else steps.push(keyword('Target'), parameter(id))
  }

  if (action.startsWith('Travel')) {
    steps.push(keyword('Travel'))
    if (first?.entityId) target(first.entityId)
    else if (first?.goal) target(hex(first.goal))
    else if (orders?.length && (preview.commit || preview.needsTravelPolicy)) {
      steps.push(keyword('Direction'))
      for (const order of orders) {
        steps.push(parameter(title(headings[order.d])))
        if (order.left !== 1 || orders.length > 1 || /\b1 hex\b/i.test(draft.recognized ?? ''))
          steps.push(parameter(String(order.left)))
      }
    } else if (action !== 'Travel') steps.push(keyword(action.slice(7)))
  } else if (action.startsWith('Fire') || system === 'Follow and Fire') {
    if (system === 'Weapons') steps.push(keyword('Fire'))
    if (preview.firePower !== undefined) {
      if (preview.firePower !== 'Full') steps.push(keyword('Power'))
      if (preview.firePower) steps.push(parameter(preview.firePower))
    }
    if (preview.aim) target(preview.aim.target)
    else if (action.startsWith('Fire ')) steps.push(keyword(action.slice(5)))
    if (preview.firePower === undefined) {
      const power = / Power (\S+)(?: Focus .+)?$/i.exec(preview.recognized ?? '')
      if (power || preview.commandOptions?.address.endsWith(' Power')) steps.push(keyword('Power'))
      if (power) steps.push(parameter(power[1]))
      if (preview.recognized?.endsWith(' Stored charge')) steps.push(parameter('Stored charge'))
    }
    const focus = /\bFocus(?: (.+))?$/.exec(action)
    if (focus) steps.push(keyword('Focus'))
    if (focus?.[1]) steps.push(parameter(focus[1]))
  } else if (action) {
    const membership = /^(.* group) (G\d+)$/.exec(action)
    steps.push(keyword(membership?.[1] ?? (action === 'Charge' ? 'Charge to' : action)))
    if (membership) steps.push(parameter(membership[2]))
    if (action === 'Follow' && first?.follow) steps.push(parameter(first.follow))
    if (action === 'Patrol') {
      for (const point of preview.waypoints ?? first?.patrol ?? []) steps.push(parameter(hex(point)))
    }
    if (action === 'Queue') {
      const queue = / (?:Queue|QW) (Next|\d+)(?: (Execute|Delete|Top|Bottom|Swap)(?: (\d+))?)?$/i.exec(command)
      if (queue) {
        steps.push(queue[1] === 'Next' ? keyword('Next') : parameter(queue[1]))
        if (queue[2]) steps.push(keyword(queue[2]))
        if (queue[3]) steps.push(parameter(queue[3]))
      }
    }
    if (action === 'Charge' || action === 'Discharge') {
      const amount = / (Maximum|All|\d+%?)$/i.exec(preview.recognized ?? '')
      if (amount && !preview.commandOptions) steps.push(parameter(amount[1]))
    }
    if (action === 'Name') {
      const name = command.match(/ Name (.+)$/s)?.[1]
      if (name) steps.push(parameter(name))
    }
    if (action === 'Add' || action === 'Remove') {
      const named = namedAddition(command)
      const members = (named?.addition ?? command).replace(/^.*? (?:Add|Remove) /i, '')
      if (/^(a|all)$/i.test(members)) steps.push(keyword('All'))
      else for (const ship of members.matchAll(/s(?:hip)?(\d+)/gi)) steps.push(parameter('S' + ship[1]))
      if (named) {
        steps.push(keyword('Name'))
        if (named.name) steps.push(parameter(named.name))
      }
    }
    if (action === 'Combine') {
      for (const group of command.split(/ Combine /i)[1]?.matchAll(/g(\d+)/gi) ?? [])
        steps.push(parameter('G' + group[1]))
      if (!preview.commandOptions && preview.commit)
        steps.push(keyword(preview.recognized?.endsWith('clear orders') ? 'Clear orders' : 'Retain orders'))
    }
  }
  if (preview.policy) steps.push(keyword(preview.policy))
  return steps
}

// Keep free-form names and multiword actions together.
export function simpleTrail(text: string): Step[] {
  const root = /^(XO|Help|Status|Player|Contact|Group|Alert\d+|A\d+|!?[SG]\d+(?: '[^']*')?) (.+)$/i.exec(text)
  if (!root) return [/^(?:!?[SG]\d+|Alert\d+|\d+)/i.test(text) ? parameter(text) : keyword(text)]
  const [, label, rest] = root
  if (/^(Contact|Player)$/i.test(label)) return [keyword(label), parameter(rest)]
  return [/\d/.test(label) ? parameter(label) : keyword(label), ...simpleTrail(rest)]
}

// Wrap the letters in place so copying the trail preserves the full command.
function markKeyword(item: HTMLElement, label: string) {
  const key = shortcut(label) ?? (label === 'XO' ? 'XO' :
    /^(Ship|Group|Contact|Object|Alert|Player|Comm|Direction|Target|Hex|Power|Focus|Charge to|Next|Execute|Delete|Top|Bottom|Swap|All|Wait|Create group|Add to group|Remove from group|Transfer to group|Retain orders|Clear orders)$/i.test(label) ? label[0] : '')
  if (!key) return
  const text = label.toLowerCase()
  let offset = 0
  item.replaceChildren()
  for (const letter of key.toLowerCase()) {
    const at = text.indexOf(letter, offset)
    if (at < 0) break
    const box = document.createElement('kbd')
    box.textContent = label[at]
    item.append(label.slice(offset, at), box)
    offset = at + 1
  }
  item.append(label.slice(offset))
}

export function drawTrail(span: HTMLElement, steps: Step[]) {
  span.replaceChildren()
  for (const [index, step] of steps.entries()) {
    const item = document.createElement('span')
    item.className = 'trail-item' + (index ? ' trail-step' : '') + (step.parameter ? ' trail-value' : '')
    item.textContent = step.label
    if (/^!?[SGC]\d+/.test(step.label) && steps[index - 1]?.label !== 'Name') {
      tintIds(item, true)
    } else if (!step.parameter) markKeyword(item, step.label)
    if (index) span.append(' ')
    span.append(item)
  }
}
