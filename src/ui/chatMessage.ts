import { chatText } from './chatText'

// Alert text also feeds the command panel. In chat the buttons supply the
// prompt, and the blocked order uses the same layout as a queue entry.
export function alertMessage(text: string) {
  return text.replace(/\sHow should we proceed\?$/, '')
    .replace(/ We have (\d+ energy) left\. Our current order is “(.+)”\.$/, ' We have $1 left.\nNQ1 $2')
}

function opening(text: string) {
  return text.replace(/^(?:(?:Yes|Understood), Captain\. |(?:Aye, )?Captain, )([a-z])/i, (_, first: string) =>
    first.toUpperCase(),
  )
}

// Saved messages are plain text. Unknown lines remain readable as paragraphs.
export function chatMessage(card: HTMLElement, text: string) {
  let readings: HTMLDListElement | undefined
  for (const raw of text.split('\n')) {
    if (!raw) continue
    const line = opening(raw).replaceAll(' · ', ' — ')
    const reading = /^(Hull|Shield|Energy|Speed|Reactor|Laser): (\d.*)$/.exec(line)
    if (reading) {
      if (!readings) {
        readings = document.createElement('dl')
        card.append(readings)
      }
      const cell = document.createElement('div')
      const label = document.createElement('dt')
      label.textContent = reading[1]
      const value = document.createElement('dd')
      value.textContent = reading[2]
      cell.append(label, value)
      readings.append(cell)
      continue
    }
    readings = undefined
    const ship = /^S\d+ (?:'.*' )?Bridge$/.test(line)
    const heading = line.endsWith(':')
    const row = document.createElement(ship || heading ? 'h3' : 'p')
    card.append(row)
    if (heading) {
      row.textContent = line.slice(0, -1)
      continue
    }
    if (ship) row.className = 'fleet-ship'
    const order = /^([NW]Q\d+) (?:— )?(.+)$/.exec(line)
    if (order) {
      row.className = 'order-line'
      const id = document.createElement('code')
      id.textContent = order[1]
      row.append(id, ' ')
      chatText(row, order[2], false, true)
    } else {
      chatText(row, line, false, true)
    }
  }
}
