import { firePower, focusSuffix } from '../commands/firePower'
import { directionPolicy } from '../commands/individual'
import { groupAddress } from '../commands/groupAddress'
import { shipAddress, shipNames } from '../commands/shipAddress'
import { commandAddress, levels, readLevel } from '../commands/hierarchy'
import { prefixLength } from '../commands/prefix'
import { splitOrders } from '../commands/sandbox'
import type { Run } from '../simulation/sandbox'

// Keep offsets in the original draft. Expanded labels lose the player's spelling,
// and a single choice (such as a ship name) can contain several words.
function parents(value: string, run: Run, direct: string) {
  const tail = splitOrders(value, run.groups).at(-1)!.trimStart()
  const prefix = value.slice(0, value.length - tail.length)
  const result = ['']
  if (prefix.trim()) result.push(prefix)
  const input = tail.trimEnd()
  const add = (rest: string) => {
    rest = rest.replace(/^[\s-]+/, '')
    if (rest) result.push(prefix + input.slice(0, -rest.length).trimEnd())
    return rest
  }
  let address = direct ? null : commandAddress.exec(input)
  if (!direct && !address && /^!?[sg]/i.test(input)) {
    const named = groupAddress(input, run.groups).command
    address = commandAddress.exec(shipAddress(named, shipNames(run)).command.trimEnd())
  }
  if (!address && !direct) {
    const root = /^(a\d+|xo|help|status|player|contact|group|g|p)\s*(.*)$/i.exec(input)
    if (root) {
      const body = add(root[2])
      if (/^xo$/i.test(root[1])) add(body.slice(prefixLength(body, 'Help') || body.length))
      if (/^a/i.test(root[1]) && /^w/i.test(body)) add(body.slice(prefixLength(body, 'Wait')))
    }
    return result
  }

  const body = address ? add(address[4]) : input
  const root = readLevel('root', body)
  if (!root) return result
  const combined = root.name === 'Follow and Fire'
  if (!combined && !levels[root.name]) return result
  const tailAction = add(root.rest)
  if (!tailAction) return result
  const group = /^g/i.test(direct || address?.[2] || '')
  if (root.name === 'Management' && (!group || /^g\d+\s*g/i.test(input))) {
    const destination = /g(?:roup)?\s*\d+$/i.exec(tailAction)
    if (destination && /^[atc]/i.test(tailAction)) {
      add(destination[0])
      return result
    }
    if (/^[at]|^cr/i.test(tailAction) || (!group && /^c/i.test(tailAction))) return result
  }
  const action = combined ? {name:'Fire', rest:tailAction} : readLevel(root.name, tailAction)
  if (!action) return result
  let args = combined ? tailAction : add(action.rest)
  if (action.name === 'Fire') {
    const power = firePower(args)
    if (power?.marker) add(power.tail)
    if (power) args = add(power.rest)
  }
  if (!args) return result
  if (action.name === 'Travel' || action.name === 'Fire') {
    const label = /^h/i.test(args) ? 'Hex' : /^t/i.test(args) ? 'Target' : /^d(?!own)/i.test(args) ? 'Direction' : ''
    const value = label ? add(args.slice(prefixLength(args, label))) : args
    if (action.name === 'Travel' && !group && (!label || label === 'Direction')) {
      const suffix = directionPolicy(value)
      if (suffix) add(suffix)
    }
    if (action.name === 'Fire') {
      const power = /(?<=\d)\s*(p(?:o(?:w(?:er?)?)?)?)\s*(.*)$/i.exec(args)
      if (power) {
        add(power[0])
        add(power[2])
      }
      const focus = focusSuffix(args)
      if (focus) {
        add(focus.suffix)
        add(focus.suffix.slice(prefixLength(focus.suffix,'Focus')))
      }
    }
  }
  if (action.name === 'Queue' && /^\d/.test(args)) {
    const edit = add(args.replace(/^\d+/, ''))
    if (/^s/i.test(edit)) add(edit.slice(prefixLength(edit, 'Swap')))
  }
  return result
}

export class CommandBack {
  private saved = new Map<string, string>()

  reset() {
    this.saved.clear()
  }

  // Tab and arrow plotting rewrite ancestors too. Remember their original text.
  remember(before: string, after: string, run: Run, direct: string) {
    const previous = parents(before, run, direct)
    const next = parents(after, run, direct)
    if (before.trim() && next.length > previous.length)
      this.saved.set(after.trimEnd(), before)
  }

  back(value: string, run: Run, direct: string) {
    const trimmed = value.trimEnd()
    if (!trimmed) return ''
    if (trimmed.endsWith(',')) return trimmed.slice(0, -1).trimEnd()
    const saved = this.saved.get(trimmed)
    this.saved.delete(trimmed)
    if (saved !== undefined) return saved
    const parent = parents(value, run, direct).at(-1)!
    return parent.trimEnd() === trimmed ? '' : parent
  }
}
