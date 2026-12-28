import { guide } from '../commands/help'

export function showGuide(card: HTMLElement, paused: boolean) {
  card.classList.add('guide')
  card.append('Type the underlined letters as shortcuts.')
  for (const [heading, rows] of guide) {
    const title = document.createElement('h3')
    title.textContent = heading
    card.append(title)
    for (const row of rows) {
      if (!paused && row.startsWith('[E]xecute')) continue
      const [example, detail] = row.split(' · ')
      const line = document.createElement('div')
      const code = document.createElement('code')
      example.split(/\[([^\]]+)\]/).forEach((part, i) => {
        if (i % 2 === 0) code.append(part)
        else {
          const key = document.createElement('kbd')
          key.textContent = part
          code.append(key)
        }
      })
      line.append(code, ' ', detail)
      card.append(line)
    }
  }
}
