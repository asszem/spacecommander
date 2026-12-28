import { fixture, type Placement } from '../simulation/practice'
import type { Context } from '../commands/registry'
import { actions } from '../rendering/actions'
import { el } from './input'
const names = [
  'Read your ship',
  'Change its mind',
  'Read a shot',
  'Work with an ally',
  'Command a fleet',
  'Open sandbox',
]
const hints = [
  'Click A1 or press K to select your ship.',
  'Select A1. Choose Line Hunter (A) or Recharge (H), then Step. Retry with the other preference. Compare cost and risk.',
  'Select A1 and choose Line Hunter (A). Step to see who paid and how much B1 lost.',
  'Drag a box over both allies. Select A1, choose Lifeline (L) and Step. Then try the pooled drill.',
  'Take command (C). Choose Phalanx (P) or type fleet A strategy phalanx with Tab completion. Step then Spectate to restore Watch.',
  'Edit the initial layout by cell index (row × 16 + column). Use ship preferences and playback controls to experiment.',
]
export function lessons(c: Context, restart: () => void, exit: () => void, step: () => void) {
  let level = -1,
    unlocked = 0,
    pool = false,
    layout: Placement[] = [['A1', 84, 8]]
  const panel = el('lesson'),
    p = c.p,
    comparison = new Map<string, string>()
  try {
    unlocked = Number(localStorage.getItem('hex.practice')) || 0
  } catch {}
  function reset() {
    const s = fixture(
      level === 5
        ? layout
        : level === 0
          ? [['A1', 84, 1]]
          : level === 3
            ? pool
              ? [
                  ['A1', 84, 4],
                  ['A2', 83, 4],
                  ['B1', 88, 6],
                ]
              : [
                  ['A1', 84, 8],
                  ['A2', 85, 1],
                  ['B1', 95, 8],
                ]
            : [
                ['A1', 84, 8],
                ['B1', 88, 8],
              ],
    )
    restart()
    p.state = s
    p.pause(true)
    p.drill = true
    el('exit').hidden = true
    p.single = level !== 5
    c.owner = level === 4 ? '' : 'A'
    c.fleet = 'A'
    panel.hidden = false
    panel.innerHTML =
      '<select aria-label="Lesson">' +
      names
        .map(
          (n, i) =>
            '<option ' +
            (i === level ? 'selected' : '') +
            (i > unlocked ? ' disabled' : '') +
            '>' +
            n +
            '</option>',
        )
        .join('') +
      '</select> <button id="retry">Retry</button> <button id="nextLesson" disabled>Next</button> <button id="leave">Exit practice</button><div id="goal" aria-live="polite">' +
      (pool ? 'Right-drag over both ships and Step. A2 can fund A1’s shot.' : hints[level]) +
      '</div><strong id="feedback"></strong>'
    panel.querySelector('select')!.onchange = (e) => open((e.target as HTMLSelectElement).selectedIndex)
    el('retry').onclick = reset
    el('leave').onclick = () => {
      level = -1
      panel.hidden = true
      p.drill = p.single = false
      exit()
    }
    el('nextLesson').onclick = () => {
      if (level === 0 && !p.completed) {
        step()
        return
      }
      if (level === 3 && !pool) {
        pool = true
        reset()
      } else open(level + 1)
    }
    if (level === 5) {
      el('nextLesson').hidden = true
      panel.insertAdjacentHTML('beforeend', '<button id="alertDrill">Charge alert · B3</button>')
      el('alertDrill').onclick = () => {
        layout = [
          ['A1', 84, 120],
          ['B3', 88, 103],
        ]
        reset()
        p.log = [
          { tick: 1, seq: 0, owner: 'A', targets: ['A1'], field: 'recharge', value: '' },
          { tick: 1, seq: 1, owner: 'B', targets: ['B3'], field: 'charge', value: '100' },
        ]
        step()
        el('goal').textContent = 'Inspect the warning, concentrate fire on that one and step.'
      }
      panel.insertAdjacentHTML(
        'beforeend',
        '<form id="place"><label>ID <input required pattern="[AB]([1-9]|10)" value="A1"></label><label>Cell <input type="number" min="0" max="175" value="84" required></label><label>Energy <input type="number" min="1" max="500" required value="8"></label><button>Add / replace</button><button>Remove</button> ' +
          layout.map((a) => a.join('/')).join(' ') +
          '</form>',
      )
      el('place').onsubmit = (e) => {
        e.preventDefault()
        const [id, i, n] = Array.from(panel.querySelectorAll('input'), (a) => a.value)
        const next = layout.filter((a) => a[0] !== id)
        if (e.submitter?.textContent !== 'Remove') next.push([id, +i, +n])
        try {
          if (!next.some((a) => a[0][0] === 'A')) throw Error('Keep a friendly ship')
          fixture(next)
          layout = next
          reset()
        } catch (err) {
          el('feedback').textContent = String(err)
        }
      }
    }
  }
  function open(n: number) {
    level = n
    pool = false
    reset()
  }
  function update() {
    if (!p.drill || level < 0 || level === 5) return
    if (!p.completed) {
      const selected = c.selected.includes('A1')
      const next = el('nextLesson') as HTMLButtonElement
      const goal = el('goal')
      if (level === 0) {
        next.disabled = !selected
        next.textContent = selected ? 'Step' : 'Next'
        goal.textContent = selected
          ? 'A1 selected · 1 energy. Click Step or press Shift+Space to recharge. Space runs or pauses.'
          : hints[0]
      } else if (level < 4) {
        goal.textContent = selected
          ? p.log.length
            ? 'Preference queued. Click Step or press Shift+Space to see the result.'
            : pool
              ? 'Both ships can pool energy. Step to see the volley.'
              : 'A1 selected. ' + hints[level].replace(/^.*Select A1( and choose |, choose |. )/, 'Choose ')
          : pool
            ? 'Right-drag over both ships and Step. A2 can fund A1’s shot.'
            : hints[level]
      }
      return
    }
    if (level === 0) {
      el('goal').textContent = 'A1 recharged and gained 1 energy. Choose Next or press N to continue.'
      el('nextLesson').textContent = 'Next'
    }
    const f = p.completed,
      a = f.decisions.find((u) => u.id === 'A1')
    if (!a) return
    const pref = a.policy.strategy ?? 'Auto'
    const msg =
      'You chose ' +
      pref +
      ' · The ship decided ' +
      actions(f, 'A1')
        .map((x) => x.label)
        .join(', ') +
      ' · What happened: ' +
      f.decisions
        .map((u) => u.id + ' ' + u.e + ' → ' + (f.state.ships.find((v) => v.id === u.id)?.e ?? 0))
        .join(', ') +
      ' energy · estimated risk ' +
      (a.choice?.threat ?? 0)
    if (level === 1 && ['hunter', 'recharge'].includes(pref)) comparison.set(pref, msg)
    el('feedback').textContent = level === 1 ? [...comparison.values()].join(' / ') || msg : msg
    const done = [
      f.events.some((e) => e.kind === 'rest' && e.id === 'A1'),
      comparison.size === 2,
      f.events.some((e) => e.kind === 'damage' && e.id === 'B1'),
      pool ? f.events.some((e) => e.shot?.pay.A2) : f.events.some((e) => e.kind === 'heal'),
      f.state.fleets.A.policy.strategy === 'phalanx' && !c.owner,
    ][level]
    if (done) {
      const next = el('nextLesson') as HTMLButtonElement
      next.disabled = false
      if (level === 3 && !pool) next.textContent = 'Pooled drill'
      else if (unlocked <= level) {
        unlocked = level + 1
        try {
          localStorage.setItem('hex.practice', String(unlocked))
        } catch {}
      }
    }
  }
  return { open, update }
}
