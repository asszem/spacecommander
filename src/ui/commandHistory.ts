import { view } from '../config'

const key = 'space-commander.commands.v1'
const limit = view.commandHistoryLimit

export class CommandHistory {
  private entries: string[] = []
  private index = -1
  private draft = ''
  private warned = false

  private key: string

  constructor(private warn: (message: string) => void, owner = 1) {
    this.key = owner === 1 ? key : key + '.' + owner
    try {
      const data: unknown = JSON.parse(localStorage.getItem(this.key) ?? '[]')
      if (!Array.isArray(data) || !data.every((item) => typeof item === 'string' && item.trim())) {
        warn('Invalid command history. Starting with an empty history.')
        return
      }
      this.entries = data.slice(-limit)
    } catch {
      warn('Could not load command history. Starting with an empty history.')
    }
  }

  private persist() {
    try {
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
    if (this.entries.length > limit) this.entries.shift()
    this.persist()
  }

  clear() {
    this.finish()
    this.entries = []
    this.persist()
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

  recall(value: string, direction: -1 | 1) {
    const count = this.entries.length
    if (!count) return
    if (!this.browsing) {
      this.draft = value
      this.index = direction === -1 ? count - 1 : 0
    } else this.index = (this.index + direction + count) % count
    return this.entries[this.index]
  }
}
