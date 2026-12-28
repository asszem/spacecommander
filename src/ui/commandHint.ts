import type { Preview } from '../commands/sandbox'

export function showHint(target: HTMLElement, preview: Preview) {
  target.replaceChildren()
  function part(kind: string, text?: string) {
    if (!text) return
    const span = document.createElement('span')
    span.className = kind
    span.textContent = text
    target.append(span)
  }
  part('recognized', preview.recognized)
  part('missing', preview.missing)
  if (preview.completion) part('suggestion', 'Tab ↹ ' + preview.completion.trim())
  part(
    'note',
    preview.note ??
      ((preview.route && preview.report) || (!preview.recognized && !preview.missing) ? preview.text : ''),
  )
}
