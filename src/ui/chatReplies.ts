import { view } from '../config'
import type { Crew, Message } from '../simulation/players'

export type Reply = Extract<Message, { sender: string }>
type Entry = { reply: Reply; delay: number; due: number }
type Inbox = { timer?: number; entries: Entry[] }
const inboxes = new WeakMap<Crew, Inbox>()
export const pendingReplies = new WeakSet<object>()

function sameReply(a: Reply, b: Reply) {
  return a.sender === b.sender && a.ack === b.ack
}

export function queueReply(crew: Crew, reply: Reply, delivered: (item: Reply) => void) {
  const inbox: Inbox = inboxes.get(crew) ?? { entries: [] }
  inboxes.set(crew, inbox)
  // Include pending replies in saves so reloading cannot lose an acknowledgement.
  crew.history.push(reply)
  pendingReplies.add(reply)
  const { min, max } = view.shipReplyDelayMs
  const delay = min + Math.floor(Math.random() * (max - min + 1))
  const due = performance.now() + delay
  const { entries } = inbox
  // A repeated order must not appear to get an instant answer from an older timer.
  const previous = entries.find(entry => sameReply(entry.reply, reply))
  if (previous) previous.due = Math.max(previous.due, due)
  entries.push({ reply, delay, due })
  clearTimeout(inbox.timer)
  schedule()

  function schedule() {
    inbox.timer = window.setTimeout(() => {
      const { reply: item } = entries.shift()!
      pendingReplies.delete(item)
      const index = crew.history.indexOf(item)
      if (index >= 0 && index < crew.history.length - 1) {
        crew.history.splice(index, 1)
        crew.history.push(item)
      }
      // Count the next typing delay from delivery, even for the same officer.
      if (entries.length) {
        entries[0].due = performance.now() + entries[0].delay
        schedule()
      }
      delivered(item)
    }, Math.ceil(entries[0].due - performance.now()))
  }
}
