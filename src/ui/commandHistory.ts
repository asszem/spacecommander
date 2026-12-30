import { shipAddress, shipNames } from '../commands/shipAddress'
import { groupAddress } from '../commands/groupAddress'
import type { Run } from '../simulation/sandbox'
import { commandAddress } from '../commands/hierarchy'
import { splitOrders } from '../commands/sandbox'
import { view } from '../config'

const key = 'space-commander.commands.v1'
const limit = view.commandHistoryLimit

// Keep batches with other recipients out of a scoped recall.
export function historySelector(value: string, bare = false, run?: Run) {
  if (run && !commandAddress.test(value)) {
    const raw = value.trim().replace(/^!\s*/, '')
    value = groupAddress(shipAddress(raw, shipNames(run)).command, run.groups).command
  }
  const match = commandAddress.exec(value
    .replace(/^(\s*!?\s*)(s)h(?:ip?)?\s*(?=\d)/i, '$1$2')
    .replace(/^(\s*!?\s*)(g)r(?:o(?:up?)?)?\s*(?=\d)/i, '$1$2'))
  if (!match || (bare && (match[3] || match[4].trim()))) return
  const ids = match[2].match(/\d+/g)
  if (ids?.length === 1) return match[2][0].toUpperCase() + ids[0]
}

export class CommandHistory {
  private entries: string[] = []
  private legacy = 0
  private index = -1
  private draft = ''
  private scope?: string
  private warned = false

  private key: string

  constructor(
    private warn: (message: string) => void,
    owner = 1,
  ) {
    this.key = owner === 1 ? key : key + '.' + owner
    try {
      const data: unknown = JSON.parse(localStorage.getItem(this.key) ?? '[]')
      if (!Array.isArray(data) || !data.every((item) => typeof item === 'string' && item.trim())) {
        warn('Invalid command history. Starting with an empty history.')
        return
      }
      this.entries = data.slice(-limit)
      this.legacy = Number(localStorage.getItem(this.key + '.legacy') ?? this.entries.length)
    } catch {
      warn('Could not load command history. Starting with an empty history.')
    }
  }

  private persist() {
    try {
      if (this.entries.length) localStorage.setItem(this.key + '.legacy', String(this.legacy))
      else localStorage.removeItem(this.key + '.legacy')
      if (this.entries.length) localStorage.setItem(this.key, JSON.stringify(this.entries))
      else localStorage.removeItem(this.key)
    } catch {
      if (!this.warned || !this.entries.length)
        this.warn(
          this.entries.length
            ? 'Command history is only available on this page.'
            : 'Could not clear saved command history.',
        )
      this.warned = true
    }
  }

  record(command: string) {
    this.finish()
    this.entries.push(command)
    if (this.entries.length > limit) {
      this.entries.shift()
      this.legacy = Math.max(0, this.legacy - 1)
    }
    this.persist()
  }

  clear() {
    this.finish()
    this.legacy = 0
    this.entries = []
    this.persist()
  }

  get recalledLegacy() {
    return this.index >= 0 && this.index < this.legacy
  }
  get browsing() {
    return this.index !== -1
  }

  finish() {
    this.index = -1
    const draft = this.draft
    this.draft = ''
    return draft
  }

  recall(value: string, direction: -1 | 1, scope?: string, run?: Run) {
    const count = this.entries.length
    if (!count) return
    if (!this.browsing) {
      this.scope = scope
      this.draft = value
      this.index = direction === -1 ? count - 1 : 0
    } else this.index = (this.index + direction + count) % count
    for (let i = 0; i < count; i++) {
      const entry = this.entries[this.index]
      if (!this.scope || splitOrders(entry).every(part => historySelector(part, false, run) === this.scope)) return entry
      this.index = (this.index + direction + count) % count
    }
    this.finish()
  }
}
