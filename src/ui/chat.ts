import { profile } from './chatProfile'
import { playerPrefix, renameSuffix } from '../commands/player'
import { replyLabel } from '../commands/replies'
import { bridge } from '../commands/status'
import type { Message } from '../simulation/players'
import { tint } from './tint'
import { ownerColor, playerColor } from '../rendering/arena'
import { showGuide } from './commandGuide'
import { alertMessage, chatMessage } from './chatMessage'
import { chatCommand, chatText } from './chatText'

export type ChatItem = Message

export function chatCard(
  item: ChatItem,
  playerName: string,
  playerImage: string,
  time: string,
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
    chatText(title, item.sender, false, true)
    if (item.playerName) {
      const at = item.ack.lastIndexOf(item.playerName)
      const name = document.createElement('span')
      name.textContent = item.playerName
      tint(name, playerColor)
      card.append(item.ack.slice(0, at), name, item.ack.slice(at + item.playerName.length))
    } else if (item.guide) showGuide(card, item.guide)
    else chatMessage(card, item.ack)
  } else if ('command' in item) {
    card.className = 'outgoing'
    title.textContent = playerName
    const prefix = playerPrefix.exec(item.command)
    if (prefix) {
      const name = document.createElement('span')
      const rename = !item.switchId
      const rest = item.recognized?.[0]?.replace(/^Player /, '') ?? item.command.slice(prefix[0].length)
      name.textContent = rename ? rest.replace(renameSuffix, '') : rest
      tint(name, item.switchId ? ownerColor(item.switchId) : playerColor)
      chatText(card, rename ? 'Rename me to ' : 'Switch command to ')
      card.append(name, '.')
    } else chatCommand(card, item.command, item.recognized)
  } else {
    card.className = 'alert'
    const sender = item.order.groupSender ?? bridge(item.ship)
    chatText(title, sender + ' ' + item.ref, false, true)
    if (item.members || item.order.groupSender) card.classList.add('group-alert')
    chatMessage(card, alertMessage(item.text))
    if (item.answered) {
      card.classList.add('done')
      chatMessage(card, 'Answered — ' + item.answered)
    } else {
      const select = document.createElement('button')
      select.className = 'alert-sender'
      select.append(...title.childNodes)
      select.title = item.members ? 'Highlight affected group members' : 'Select this alert and highlight the sending ship'
      select.onclick = () => {
        if (!item.weapon && item.ship.report !== item) return
        selectAlert(item.ref)
      }
      title.replaceChildren(select)
      select.setAttribute('aria-label', select.textContent + '. ' + select.title)
      const actions = document.createElement('div')
      actions.className = 'reply-actions'
      card.append(actions)
      for (const reply of item.choices) {
        const button = document.createElement('button')
        button.textContent = replyLabel(reply)
        button.onclick = () => {
          if (item.weapon || item.ship.report === item) answer(item.ref + ' ' + replyLabel(reply))
        }
        actions.append(button)
      }
    }
  }
  card.prepend(profile(title, time, card.classList.contains('outgoing') ? playerImage : undefined))
  return card
}

export function showTyping(bar: HTMLElement, senders: string[]) {
  const label = senders.length > 1 ? senders[0] + ' and others are typing' : senders.length ? senders[0] + ' is typing' : ''
  if (bar.textContent === label) return
  bar.hidden = !label
  bar.replaceChildren()
  if (!label) return
  chatText(bar, label)
  for (let i = 0; i < 3; i++) bar.append(document.createElement('span'))
}
