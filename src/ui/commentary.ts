import type { Run, Pilot } from '../simulation/sandbox'
import { battleSummary, type Line } from './battleSummary'
import { messageTime, profile } from './chatProfile'
import { tint } from './tint'
import portrait from '../../assets/chat/commentator.svg'

export const commentator = {
  name: 'Commentator',
  color: '#ffb951',
  url: portrait,
}

const variants = ['was destroyed at', 'went down at', 'was lost at']

function broadcast(line: Line) {
  const card = document.createElement('article')
  const title = document.createElement('b')
  title.textContent = commentator.name
  card.append(profile(title, messageTime(card), portrait))
  for (const part of line) {
    if (typeof part === 'string') {
      card.append(part)
      continue
    }
    const span = document.createElement('span')
    span.textContent = part.text
    if (part.color) tint(span, part.color)
    else span.className = 'chat-value'
    card.append(span)
  }
  return card
}

export function announceSummary(run: Run, visit: number) {
  return broadcast(battleSummary(run, visit))
}

export function announceLoss(run: Run, ship: Pilot, index: number) {
  const player = run.players.find((p) => p.id === ship.owner)!
  return broadcast([
    { text: player.name + '’s ' + ship.id, color: player.color },
    ' ' + variants[index % variants.length] + ' ',
    { text: 'H' + (ship.p.i + 1) },
    '.',
  ])
}
