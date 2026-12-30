import { describe, type Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export function queueCommand(run: Run, input: string): Preview | undefined {
  const urgent = input.startsWith('!')
  const match = /^s(?:hip)?\s*(\d+)\s*q(?:ueue)?\s*(?:(n(?:ext)?)|(\d+)\s*(e(?:xecute)?|d(?:elete)?)?)?$/i.exec(input.replace(/^!/, '').trim())
  if (!match) return
  const id = 'S' + match[1]
  const u = run.fleet.find((ship) => ship.id === id)
  if (!u) return { text: id + ' is unavailable.' }
  // The group controller owns the active leg. Ship queue edits only affect personal orders.
  if (u.personal) {
    const queue = u.personal.queue
    const index = Number(match[3]) - 1
    const order = queue[index]
    const address = id + ' queue'
    if (match[2]) return { u, text: 'Use Now, then rejoin to interrupt group orders.' }
    if (!match[3]) {
      const text = queue.map((item, i) => 'NQ' + (i + 1) + ' · ' + describe(item)).join('\n') ||
        id + ' has no individual orders.'
      return { u, text, commit: () => text, commandOptions: { address, options: queue.map((_, i) => String(i + 1)) } }
    }
    if (!order) return { u, text: id + ' has no individual order at NQ' + match[3] + '.' }
    const text = id + ' · Individual NQ' + match[3] + ' · ' + describe(order)
    if (!/^d/i.test(match[4])) return { u, queueIndex: index, text, commandOptions: { address: address + ' ' + match[3], options: ['Delete'] } }
    return { u, text, commit: () => {
      if (u.personal?.queue !== queue || queue[index] !== order) return 'Our queue has changed.'
      queue.splice(index, 1)
      return 'I have deleted individual order NQ' + match[3] + '.'
    } }
  }
  // During a committed step, replacements appear before the ordinary backlog.
  const entries = () => [u.queue[0], ...(u.interrupt ?? []), ...u.queue.slice(1)]
  const next = u.held && !u.interrupt ? 0 : 1
  const canExecute = (i: number) => i > 0 || next === 0
  if (!match[2] && !match[3]) {
    const queueChoices = entries().flatMap((order, i) => {
      const label = id + 'NQ' + (i + 1)
      return order ? [{ label, value: label + ' ' }] : []
    })
    if (entries()[next]) queueChoices.push({ label: 'next', value: id + 'NQN ' })
    const text=entries().map((o,i)=>o?'NQ'+(i+1)+' · '+describe(o):'').filter(Boolean).join('\n')||id+' has no orders.'
    return {u,queueChoices,text,commit:()=>text}
  }
  const remove = /^d/i.test(match[4])
  const index = match[2] ? next : Number(match[3]) - 1
  const label = 'NQ' + (index + 1)
  const order = entries()[index]
  if (!order) return { text: id + ' has no order at ' + label + '.' }
  const selected = { u, queueIndex: index }
  if (!index && u.interrupt) return { ...selected, text: id + ' must finish this step. · ' + describe(order) }
  const queueChoices = []
  if (match[3] && !match[4]) {
    const prefix = id + 'NQ' + (index + 1)
    if (canExecute(index)) queueChoices.push({ label: 'execute', value: prefix + 'E ' })
    queueChoices.push({ label: 'delete', value: prefix + 'D ' })
  }
  if (!remove && !canExecute(index))
    return { ...selected, queueChoices, text: id + ' is already executing NQ1. · ' + describe(order) }
  const text = id + ' · ' + (remove ? 'Delete ' : 'Execute ') + label + ' · ' + describe(order)
  return {
    ...selected,
    text,
    recognized: text,
    queueChoices,
    commit: () => {
      if (entries()[index] !== order || (!index && u.interrupt))
        return id + ' · Our queue has changed. Please check our status.'
      if (urgent && !remove) return run.issue(u, [order], 'replaceAll')
      if (!index && !remove) {
        u.held = false
        run.schedule()
        return id + ' · We will resume NQ1.'
      }
      if (index) {
        const pending = u.interrupt?.length ?? 0
        if (index <= pending) u.interrupt!.splice(index - 1, 1)
        else u.queue.splice(index - pending, 1)
      }
      if (remove) {
        const resume = !index && u.queue.length > 1
        if (!index) run.issue(u, [], 'replace')
        return id + ' · We have deleted ' + label + ' (“' + describe(order) + '”).' +
          (resume ? ' We will start the next order.' : '')
      }
      // Preserve other pending orders when replacing the committed step again.
      return run.issue(u, [order, ...(u.interrupt ?? [])], 'replace')
    },
  }
}
