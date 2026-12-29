import { chatText } from './chatText'
import type { Guide } from '../commands/help'

export function showGuide(card: HTMLElement, guide: Guide) {
  card.classList.add('guide')
  card.append(guide.length ? 'Type the boxed letters together for a shortcut. Angle brackets mark required values. Parentheses mark optional steps.' : 'Available while paused.')
  for (const { heading, rows } of guide) {
    const title = document.createElement('h3')
    title.textContent = heading
    card.append(title)
    for (const row of rows) {
      const [example, detail] = row.split(' · ')
      const line = document.createElement('div')
      const code = document.createElement('code')
      example.split(/\[([^\]]+)\]/).forEach((part, i) => {
        if (i % 2 === 0) chatText(code, part)
        else {
          const key = document.createElement('kbd')
          key.textContent = part
          code.append(key)
        }
      })
      line.append(code, document.createElement('br'))
      chatText(line, detail)
      card.append(line)
    }
  }
}
