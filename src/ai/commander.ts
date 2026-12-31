import { cells, random } from '../board'
import { parse } from '../commands/sandbox'
import { editAI, type Editor } from './editor'
import { forIssuer, type Delivery } from '../commands/submission'
import type { Run } from '../simulation/sandbox'
import { decide, observe, spell, viable, type Intent } from './pursuit'

export type Commander = Editor & {
  due: number
  cursor: number
  typing: number
  decisions: number
  keys: string
  intent?: Intent
  planned: string
  reason: string
}
export type Hooks = Delivery & {
  submitted?: (run: Run, text: string, accepted: boolean) => void
  impact?: (run: Run) => void
}

export function start(now: number): Commander {
  return {
    due: now,
    cursor: 0,
    typing: 0,
    decisions: 0,
    channel: '',
    draft: '',
    keys: '',
    planned: '',
    reason: 'Observing the fleet.',
  }
}

export function validCommander(s: Commander, now: number) {
  if (!s) return false
  const i = s.intent
  if (
    s.cycle &&
    !(
      Array.isArray(s.cycle.values) &&
      typeof s.cycle.start === 'string' &&
      s.cycle.values.every((v) => typeof v === 'string') &&
      Number.isInteger(s.cycle.index) &&
      s.cycle.values[s.cycle.index] === s.draft
    )
  )
    return false
  return (
    [s.due, s.cursor, s.typing, s.decisions].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    s.due >= now &&
    [s.channel, s.draft, s.keys, s.planned, s.reason].every(
      (t) => typeof t === 'string' && t.length <= 512,
    ) &&
    (!i ||
      (/^S\d+$/.test(i.ship) &&
        /^[CA]\d+$/.test(i.target) &&
        (i.action !== 'travel' || (Number.isSafeInteger(i.hex) && !!cells[i.hex! - 1])) &&
        ['travel', 'fire', 'pursue', 'follow', 'reply'].includes(i.action) &&
        typeof i.reason === 'string' &&
        (i.action !== 'reply' || (typeof i.reply === 'string' && Number.isSafeInteger(i.at))) &&
        [0, 1, 2].some((form) => spell(i, form) === s.planned)))
  )
}

function act(run: Run, s: Commander, hooks: Hooks) {
  const profile = run.profile
  const roll = () => random(run.layout.seed, run.active, 'typing', s.typing++)
  const delay = ([min, max]: number[]) => min + Math.floor(roll() * (max - min + 1))
  const wait = () => {
    s.intent = undefined
    s.cycle = undefined
    s.keys = s.draft = s.planned = ''
    s.due = run.now + delay(profile.think)
  }
  if (!s.intent) {
    const view = observe(run)
    if (s.decisions === 0)
      s.cursor = Math.floor(random(run.layout.seed, run.active, 'strategy') * view.fleet.length)
    s.decisions++
    const intent = decide(view, s.cursor % view.fleet.length)
    wait()
    if (!intent) {
      s.reason = 'Waiting for an opening.'
      return
    }
    s.cursor = view.fleet.findIndex((u) => u.id === intent.ship) + 1
    s.intent = intent
    s.reason = intent.reason
    const style = roll()
    const form = style < profile.compact ? 0 : style < profile.compact + profile.mixed ? 1 : 2
    const text = spell(intent, form)
    // A user-defined space alias must never redirect an intended order.
    s.keys = s.planned = form && parse(run, text).quick ? spell(intent, 0) : text
    if (roll() < profile.typoChance) {
      const index = Math.floor(roll() * s.keys.length)
      const wrong = s.keys[index] === 'S' ? 'A' : 'S'
      s.keys = s.keys.slice(0, index) + wrong + '\b' + s.keys.slice(index)
    }
    return
  }
  if (s.keys) {
    const key = s.keys[0]
    s.keys = s.keys.slice(1)
    editAI(run, key)
    s.due = run.now + delay(profile.key)
    if ((key === ' ' || /\d/.test(key)) && roll() < profile.pauseChance) s.due += delay(profile.pause)
    return
  }
  if (s.draft !== s.planned || s.channel || parse(run, s.draft).quick || !viable(observe(run), s.intent)) {
    s.reason = 'The situation changed. Reconsidering the order.'
    wait()
    return
  }
  const draft = s.draft
  const accepted = editAI(run, 'Enter', hooks)
  hooks.submitted?.(run, draft, accepted)
  wait()
  if (accepted) s.due = run.now
  else s.reason = 'Order unavailable. Rechecking the fleet.'
}

export function outcome(run: Run) {
  const owners = new Set(run.ships.map((u) => u.owner))
  if (owners.size > 1 || new Set(run.layout.ships.map((u) => u.owner ?? 1)).size < 2) return
  return owners.size ? run.ships[0].owner : 'draw'
}

// Resolve simultaneous movement and fire first, then one edit per due crew in
// stable roster order. A successful Enter can start thinking at the same time.
export function advanceBattle(run: Run, delta: number, hooks: Hooks = {}) {
  if (run.paused) return
  const players = run.players.filter((p) => p.control === 'ai')
  const reportImpact = hooks.impact ? () => {
    hooks.impact!(run)
    return false
  } : undefined
  if (!players.length) return run.advance(delta, reportImpact)
  const end = run.now + Math.floor(delta)
  const views = players.map((p) => forIssuer(run, p.id))
  while (true) {
    const contested = new Set(run.ships.map((u) => u.owner)).size > 1
    let next = Infinity
    for (const view of views) {
      if (!contested || !view.fleet.length) {
        view.crew.commander = undefined
        continue
      }
      const s = (view.crew.commander ??= start(run.now))
      next = Math.min(next, s.due)
    }
    if (!contested) {
      if (outcome(run) !== undefined) run.paused = true
      else run.advance(end - run.now, reportImpact)
      return
    }
    if (next > run.now) {
      run.advance(Math.min(next, end) - run.now, () => {
        hooks.impact?.(run)
        return true
      })
      if (run.now < Math.min(next, end) || outcome(run) !== undefined) continue
    }
    if (next > end) return
    for (const view of views) {
      const s = view.crew.commander
      if (s && s.due <= run.now && view.fleet.length && outcome(run) === undefined) act(view, s, hooks)
    }
  }
}
