import { replyLabel } from '../commands/replies'
import { alertTitle } from '../commands/status'
import { commandGuide } from '../commands/help'
import type { Report } from '../simulation/sandbox'
import { showGuide } from './commandGuide'
import { chatCommand, chatMessage, chatText } from './chatText'

export type ChatItem =
  string | Report | { command: string } | { sender: string; ack: string; helpTopic?: string }

export function chatCard(
  item: ChatItem,
  paused: boolean,
  selectAlert: (ref: string) => void,
  answer: (command: string) => void,
) {
  const card = document.createElement('article'),
    title = document.createElement('b')
  card.append(title)
  if (typeof item === 'string') {
    title.textContent = 'Bridge'
    chatMessage(card, item)
  } else if ('sender' in item) {
    chatText(title, item.sender)
    if (item.helpTopic !== undefined) showGuide(card, commandGuide(paused, item.helpTopic))
    else chatMessage(card, item.ack)
  } else if ('command' in item) {
    card.className = 'outgoing'
    title.textContent = 'You'
    chatCommand(card, item.command)
  } else {
    card.className = 'alert'
    chatText(title, alertTitle(item))
    if (item.order.groupSender) chatMessage(card, item.ship.id + ' Bridge\n')
    chatMessage(card, item.text)
    if (item.answered) {
      card.classList.add('done')
      chatMessage(card, '\nAnswered · ' + item.answered)
    } else {
      const select = document.createElement('button')
      select.className = 'alert-sender'
      select.append(...title.childNodes)
      select.title = 'Select this alert and highlight the sending ship'
      select.onclick = () => {
        if (item.ship.report !== item) return
        selectAlert(item.ref)
      }
      title.replaceChildren(select)
      card.append(document.createElement('br'))
      for (const reply of item.choices) {
        const button = document.createElement('button')
        button.textContent = replyLabel(reply)
        button.onclick = () => {
          if (item.ship.report === item) answer(item.ref + ' ' + replyLabel(reply))
        }
        card.append(button)
      }
    }
  }
  return card
}
