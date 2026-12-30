import { playerPrefix, renameSuffix } from '../commands/player'
import { color, backdrop } from '../rendering/arena'

export function tint(element: HTMLElement, ink: string) {
  element.classList.add('owned')
  element.style.color = ink
  element.style.backgroundColor = backdrop(ink)
}

// Preserve keyboard shortcut boxes and the enclosing hint's text and semantics.
export function tintIds(element: HTMLElement, confirmedPreview = false) {
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType !== Node.TEXT_NODE) continue
    const text = node.textContent!
    const pattern = /(?:Ship|Group|Contact|[SGC])\d+|'[^']+'/gi
    let start = 0
    for (const match of text.matchAll(pattern)) {
      const span = document.createElement('span')
      span.textContent = match[0]
      const ink = color(match[0].toUpperCase().replace(/^CONTACT/, 'C'))
      const ship = /^s(?:hip)?\d/i.test(match[0])
      const shipName = match[0].startsWith("'") && /\bS(?:hip)?\d+\s+$/i.test(text.slice(0, match.index))
      if (confirmedPreview && (ship || shipName) && backdrop(ink) === '#000') span.style.color = ink
      else tint(span, ink)
      node.before(text.slice(start, match.index), span)
      start = match.index + match[0].length
    }
    if (start) node.textContent = text.slice(start)
  }
}

// Keep native editing, selection and IME behavior. The mirror only paints the
// unselected text and scrolls with the actual single-line input.
export function commandInk(input: HTMLInputElement) {
  const mirror = document.createElement('span')
  mirror.id = 'command-ink'
  mirror.setAttribute('aria-hidden', 'true')
  input.before(mirror)
  const sync = () => {
    mirror.scrollLeft = input.scrollLeft
    input.parentElement!.classList.toggle(
      'show-ink',
      !!input.value && input.selectionStart === input.selectionEnd,
    )
  }
  input.addEventListener('scroll', sync)
  input.addEventListener('selectionchange', sync)
  input.addEventListener('compositionstart', () => input.parentElement!.classList.add('composing'))
  input.addEventListener('compositionend', () => input.parentElement!.classList.remove('composing'))
  return (ownerInk?: string) => {
    mirror.textContent = input.value
    const address = playerPrefix.exec(input.value)
    if (address && ownerInk) {
      const name = document.createElement('span')
      const rest = input.value.slice(address[0].length)
      name.textContent = rest.replace(renameSuffix, '')
      tint(name, ownerInk)
      mirror.replaceChildren(address[0], name, rest.slice(name.textContent.length))
    } else if (!address) tintIds(mirror)
    sync()
  }
}
