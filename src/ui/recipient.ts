import { commandAddress } from '../commands/hierarchy'
import { groupAddress } from '../commands/groupAddress'
import { shipAddress, shipNames } from '../commands/shipAddress'
import { splitOrders, type Preview } from '../commands/sandbox'
import type { Run } from '../simulation/sandbox'

// Preserve the original argument text, including names, priority and earlier orders.
export function recipientPicker(run: Run, value: string, direct: string) {
  if (direct) return new RecipientPicker(value, [direct], () => value)
  const tail = splitOrders(value, run.groups).at(-1)!.trimStart()
  const prefix = value.slice(0, value.length - tail.length)
  const address = commandAddress.exec(tail) ??
    commandAddress.exec(shipAddress(groupAddress(tail, run.groups).command, shipNames(run)).command)
  if (!address) return
  const [, urgent, raw, middle, body] = address
  const original = tail.trimEnd()
  const suffix = body.trimEnd()
  const separator = original.slice(0, original.length - suffix.length).match(/[ -]+$/)?.[0] ?? ''
  // A group following a list of ships is the destination of the legacy Add syntax.
  const destination = /^s/i.test(raw) ? raw.match(/g\d+/i)?.[0] : undefined
  const rest = (destination ? ' ' + destination : '') + middle + separator + suffix
  const current = Array.from(raw.matchAll(/([sg])(?:hip|roup)?[ -]*s?(\d+)/gi),
    ([, kind, number]) => kind.toUpperCase() + number,
  ).filter((id) => !destination || id.startsWith('S'))
  return new RecipientPicker(value, current, (id) => prefix + urgent + id + rest + tail.slice(original.length))
}

export class RecipientPicker {
  private cycle: string[] = []
  private index = 0

  constructor(
    readonly draft: string,
    private readonly current: string[],
    readonly replace: (id: string) => string,
  ) {}

  private matches(run: Run, query: string) {
    const choices = [
      ...run.fleet.map(({ id, name }) => ({ id, name })),
      ...Array.from(run.groups, ([id, group]) => ({ id, name: group.name })),
    ].filter(({ id }) => !this.current.includes(id))
    const key = query.trim().toUpperCase()
    if (/^[SG]\d+$/.test(key)) return choices.filter(({ id }) => id === key)
    const exactName = choices.filter(({ name }) => key && name?.toUpperCase() === key)
    if (exactName.length) return exactName
    return choices.filter(({ id, name }) => {
      const label = name?.toUpperCase()
      return id.startsWith(key) || label?.includes(key) ||
        (key.startsWith(id[0]) && label?.includes(key.slice(1)))
    })
  }

  tab(run: Run, query: string, reverse: boolean) {
    if (this.cycle[this.index] !== query) {
      this.cycle = this.matches(run, query).map(({ id }) => id)
      this.index = reverse ? this.cycle.length - 1 : 0
    } else this.index = (this.index + (reverse ? -1 : 1) + this.cycle.length) % this.cycle.length
    return this.cycle[this.index] ?? query
  }

  selection(run: Run, query: string) {
    const matches = this.matches(run, query)
    return query.trim() && matches.length === 1 ? matches[0].id : undefined
  }

  preview(run: Run, query: string): Preview {
    const matches = this.matches(run, query)
    const options = matches.map(({ id, name }) => name ? id + " '" + name + "'" : id)
    const text = !options.length ? 'No matching ship or group. Escape cancels.'
      : query.trim() && matches.length === 1 ? 'Enter to switch. Escape cancels.'
      : 'Choose a ship or group. Tab cycles matches. Escape cancels.'
    return { text, commandOptions: { address: 'Switch recipient', options } }
  }
}
