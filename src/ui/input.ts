import { formation, selection } from './selection'
import { controls, ids, excludedKeys } from '../config'
import { submit, complete, actions, select, living, type Context } from '../commands/registry'
export const el = (id: string) => document.getElementById(id)!
export const input = () => el('command') as HTMLInputElement
export function bind(c: Context, refresh: () => void, active: () => boolean) {
  const entry = input(),
    list = el('suggestions'),
    keys = controls.keys
  let history: string[] = [],
    index = 0,
    items: ReturnType<typeof complete> = [],
    cursor = 0
  let saved: Record<string, string[]> = {},
    prefix = 0
  function cancel() {
    clearTimeout(prefix)
    prefix = 0
    el('prefix').textContent = ''
  }
  function hide() {
    items = []
    list.hidden = true
    entry.setAttribute('aria-expanded', 'false')
  }
  function suggest() {
    items = complete(c, entry.value)
    cursor = 0
    paint()
  }
  function paint() {
    list.replaceChildren()
    list.hidden = !items.length
    entry.setAttribute('aria-expanded', String(!!items.length))
    const start = Math.max(0, cursor - 4)
    items.slice(start, start + 6).forEach(({ value, label }, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = value + '    ·    ' + label
      b.classList.toggle('picked', i + start === cursor)
      b.onmousedown = (e) => e.preventDefault()
      b.onclick = () => fill(i + start)
      list.append(b)
    })
  }
  function fill(n: number) {
    entry.value = items[n].value + ' '
    entry.focus()
    suggest()
  }
  function run(cmd: string) {
    const result = submit(c, cmd)
    c.p.notice = result.text
    refresh()
    return result.ok
  }
  entry.oninput = suggest
  entry.onblur = hide
  entry.onkeydown = (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Escape') {
      if (items.length) hide()
      else entry.blur()
    } else if (e.key === 'Tab' && !e.shiftKey && items.length) {
      e.preventDefault()
      fill(cursor)
    } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      const d = e.key === 'ArrowDown' ? 1 : -1
      if (items.length) {
        cursor = (cursor + d + items.length) % items.length
        paint()
      } else {
        index = Math.max(0, Math.min(history.length, index + d))
        entry.value = history[index] ?? ''
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (run(entry.value)) {
        history.push(entry.value)
        index = history.length
        entry.value = ''
        hide()
      }
    }
  }
  function toggle(id: string, shift: boolean) {
    if (!shift) return run('select ' + id)
    if (c.selected.length && c.fleet !== id[0]) {
      c.p.notice = 'Select one fleet at a time'
      refresh()
      return
    }
    const current = selection(c)
    select(c, id[0], current.includes(id) ? current.filter((a) => a !== id) : [...current, id])
    refresh()
  }
  document.addEventListener('keydown', (e) => {
    if (
      !active() ||
      excludedKeys.includes(e.key) ||
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      document.querySelector('dialog[open]')
    )
      return
    const target = e.target as HTMLElement
    if (
      e.key === keys.shiftPause &&
      !target.closest('textarea,[contenteditable],input:not([type=range]):not([type=number])')
    ) {
      e.preventDefault()
      if (e.repeat) return
      if (!e.shiftKey) run(c.p.paused ? 'resume' : 'pause')
      else if (c.p.development && !c.p.frame) el('execute').click()
      else run('step')
      return
    }
    if (e.key === 'Escape' && target.matches('input[type=range]')) {
      target.blur()
      return
    }
    if (
      target.closest('input,select,textarea,[contenteditable]') ||
      (target.closest('button,summary') && ['Enter', ' '].includes(e.key))
    )
      return
    const k = e.key.toLowerCase(),
      digit = e.code.match(/^Digit(\d)$/)?.[1] ?? (/^[0-9]$/.test(k) ? k : '')
    const u = c.ships.filter((s) => s.id[0] === c.fleet),
      id = c.selected.at(-1)
    const action = actions(c).find((a) => a.key === k)
    const tab = document.querySelector<HTMLButtonElement>('#tabs [data-key="' + CSS.escape(k) + '"]')
    if (tab) tab.click()
    else if (digit) {
      if (prefix) {
        cancel()
        if (saved[digit]?.length) run('select ' + saved[digit].join(' '))
        else c.p.notice = 'Group empty'
      } else if (e.shiftKey) {
        if (selection(c).length) {
          saved[digit] = [...selection(c)]
          c.p.notice = 'Stored ' + digit + ' · ' + saved[digit].join(' ')
        } else c.p.notice = 'Select ships first'
      } else if (living(c).includes(ids[+digit - 1])) run('select ' + ids[+digit - 1])
      else c.p.notice = 'Fleet unavailable'
    } else if (k === 'escape') {
      if (prefix) cancel()
      else if (target.closest('button,summary')) target.blur()
      else select(c, '')
    } else if (k === keys.recall) {
      cancel()
      el('prefix').textContent = keys.recall.toUpperCase() + ' → digit'
      prefix = window.setTimeout(cancel, controls.prefixMs)
    } else if (k === keys.console || k === 'enter') {
      entry.focus()
      suggest()
    } else if (k === keys.help) run('help')
    else if (k === keys.control) run('control ' + c.fleet)
    else if (k === keys.whole) run('select ' + c.owner)
    else if (k === keys.group) run('select group ' + (id ?? ''))
    else if (k === keys.previous || k === keys.next) {
      const i = u.findIndex((a) => a.id === id),
        d = k === keys.next ? 1 : -1
      if (u.length) run('select ' + u[((i < 0 && d < 0 ? 0 : i) + d + u.length) % u.length].id)
      else c.p.notice = 'Select a living fleet'
    } else if (k === keys.auto) run(c.selected.length ? 'selected auto' : 'fleet ' + c.fleet + ' auto')
    else if (action) run(action.command)
    else if ((k === keys.step || k === keys.nextAction) && e.repeat) {
      e.preventDefault()
      return
    } else if (k === keys.nextAction) {
      const next = document.querySelector<HTMLButtonElement>('#nextLesson')
      if (c.p.drill && next && !next.hidden && !next.disabled) next.click()
      else run('step')
    } else if (k === keys.step) run('step')
    else if ([keys.slower, keys.faster, '+'].includes(k))
      run('speed ' + Math.min(4, Math.max(0.25, c.p.speed + (k === keys.slower ? -0.25 : 0.25))))
    else if (controls.ship.includes(k)) c.p.notice = 'Select a ship first'
    else return
    e.preventDefault()
    refresh()
  })
  c.p.onTopology = (ships) => {
    if (c.kind !== 'formation') return
    const next = formation(ships, c.selected)
    if (!next.length) select(c, '')
    else c.selected = next
  }
  let last = ''
  function prune() {
    const ids = c.ships.map((s) => s.id)
    c.p.onTopology?.(c.ships)
    if (last === ids.join()) return
    last = ids.join()
    const survivors = (list: string[]) => list.filter((id) => ids.includes(id))
    for (const n in saved) saved[n] = survivors(saved[n])
    if (c.selected.length) {
      c.selected = survivors(c.selected)
      if (!c.selected.length) {
        select(c, '')
        c.p.notice = 'Selection destroyed'
      }
    }
    if (items.length) suggest()
  }
  return {
    run,
    toggle,
    prune,
    reset() {
      cancel()
      hide()
      saved = {}
      history = []
      index = 0
      entry.value = ''
      entry.blur()
    },
  }
}
