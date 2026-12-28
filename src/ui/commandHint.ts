import type { Preview } from '../commands/sandbox'

export function showHint(
  target: HTMLElement,
  preview: Preview,
  input: string,
  cycle: string[] = [],
  index = 0,
) {
  target.replaceChildren()
  function part(kind: string, text?: string) {
    if (!text) return
    const span = document.createElement('span')
    span.className = kind
    span.textContent = text
    target.append(span)
  }
  if (!input.trim()) return
  if (preview.sender) return part('recognized', preview.text)
  if (/\bh$/i.test(input.trim())) return part('missing', 'Hex number')
  if (cycle.length) {
    const start = Math.max(0, Math.min(index - 2, cycle.length - 5))
    cycle
      .slice(start, start + 5)
      .forEach((value, i) =>
        part(i + start === index ? 'recognized' : 'missing', value.trim().split(/\s+/).at(-1)),
      )
    part('suggestion', 'Tab / ⇧ Tab · Space to accept')
  } else {
    part('recognized', preview.recognized)
    part(
      'missing',
      preview.canTarget
        ? preview.overlay
          ? 'Direction or H destination'
          : 'Move · Patrol · Follow · Status · Help'
        : preview.missing,
    )
    if (preview.completion && !input.endsWith(' ')) part('suggestion', 'Tab ↹ ' + preview.completion.trim())
  }
  if (preview.waypoints && !preview.commit) part('note', preview.text + ' · ' + preview.note)
  else if (preview.report || preview.commit || preview.execute || preview.invalidTarget)
    part('note', preview.report ? preview.text : preview.note)
  else if (!preview.canTarget && !cycle.length && (!preview.missing || preview.note === preview.text))
    part('note', preview.text)
}
