import { view } from '../config'

const key = 'vim-commander.tagline'

export function pickTagline(previous: string, random = Math.random) {
  const { taglines, favoriteTaglineCount: count, favoriteTaglineChance: chance } = view
  const favorites = taglines.slice(0, count).filter(line => line !== previous)
  const others = taglines.slice(count).filter(line => line !== previous)
  const pool = !others.length || (favorites.length && random() < chance) ? favorites : others
  return pool[Math.floor(random() * pool.length)]
}

export function rotateTagline(target: HTMLElement) {
  let previous = target.textContent
  try {
    previous ||= sessionStorage.getItem(key) ?? ''
  } catch {
    // When storage is blocked, the current page still prevents repeats.
  }
  const line = pickTagline(previous)
  try {
    sessionStorage.setItem(key, line)
  } catch {
    // Persistence between reloads is optional.
  }
  target.classList.toggle('long', line.length > 42)
  const highlights = /(:w|:q!?|\bEsc\b|\bVim\b|Insert mode)/
  target.replaceChildren(...line.split(highlights).map((part, i) => {
    if (i % 2 === 0) return part
    const code = document.createElement('code')
    if (part.startsWith(':')) code.className = part.startsWith(':w') ? 'win' : 'quit'
    code.textContent = part
    return code
  }))
}
