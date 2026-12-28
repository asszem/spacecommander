import { unlock } from '../audio/effects'
import { color, silhouettes } from '../rendering/arena'
import { controls, ids as fleetIds, view } from '../config'
import type { Context } from '../commands/registry'
import type { Event } from '../combat/resolve'
import { el } from './input'
import { field, html } from './dom'
import { selection, formation } from './selection'
import { stage } from './bridge'
import { journal, orderText, decision } from './journal'

import { overlay } from '../rendering/actions'
const tabs = ['overview', 'timeline', 'orders', 'strategy', 'analysis'] as const
const hints = [
  'Ships and links',
  'Scheduled and actual events',
  'Review or replace orders',
  'Policies and tactics',
  'Decision scores',
]
export function consoleUI(c: Context, run: (s: string) => boolean, refresh: () => void) {
  const p = c.p
  let tab = 0,
    last = '',
    parent = '',
    wasPaused = false,
    original: string[] = []
  const options = (a: number[]) =>
    a.map((n) => `<option value="${n}">${n < 0 ? 'Manual' : n + ' s'}</option>`).join('')
  html('planning', options(Array.from({ length: 12 }, (_, i) => i - 1)))
  html('duration', options([0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)]))
  field('duration').value = '10'
  field('planning').onchange = () => {
    p.planning = +field('planning').value
    p.elapsed = 0
    refresh()
  }
  field('duration').onchange = () => {
    p.duration = +field('duration').value
    refresh()
  }
  el('execute').onclick = () => {
    if (p.frame) run('step')
    else if (!p.state.result) {
      unlock()
      p.begin()
      p.pause(false)
      refresh()
    }
    el('execute').blur()
  }
  el('back').onclick = () => {
    el('panel').classList.remove('open')
    el('drawer').focus()
  }
  el('expand').onmousedown = (e) => e.preventDefault()
  el('expand').onclick = () => {
    const wide = document.body.classList.toggle('expanded')
    el('expand').setAttribute('aria-expanded', String(wide))
    el('expand').textContent = wide ? 'Collapse' : 'Expand'
    refresh()
  }
  const buttons = tabs.map((name, i) => {
    const b = document.createElement('button'),
      k = controls.keys[name]
    b.dataset.key = k
    b.title = hints[i] + ' · ' + k.toUpperCase()
    b.dataset.hint = b.title
    b.setAttribute('role', 'tab')
    const panel = el('views').children[i]
    panel.setAttribute('role', 'tabpanel')
    b.id = 'tab-' + name
    panel.setAttribute('aria-labelledby', b.id)
    b.setAttribute('aria-controls', panel.id)
    b.setAttribute('aria-keyshortcuts', k)
    b.innerHTML = `<span>${['⌖', '≡', '▤', '◇', '∑'][i]}</span> ${name[0].toUpperCase() + name.slice(1)}<b></b>`
    b.onclick = (event) => {
      if (event.detail) b.blur()
      tab = i
      el('views').scrollTop = 0
      refresh()
    }
    b.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      tab = e.key === 'Home' ? 0 : e.key === 'End' ? 4 : (i + (e.key === 'ArrowRight' ? 1 : 4)) % 5
      refresh()
      buttons[tab].focus()
    }
    el('tabs').append(b)
    return b
  })
  field('past').onchange = () => {
    parent = ''
    el('journal').dataset.record = ''
    refresh()
  }
  el('intel').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b) return
    if (b.dataset.tab) {
      tab = +b.dataset.tab
      el('views').scrollTop = 0
      refresh()
    }
    if (b.dataset.drill) {
      original = [...c.selected]
      parent = !selection(c).length
        ? ''
        : c.kind === 'fleet'
          ? 'select ' + c.fleet
          : c.kind === 'formation'
            ? 'select group ' + c.selected[0]
            : 'select ' + c.selected.join(' ')
      run('select ' + b.dataset.drill)
    }
    if (b.dataset.parent) {
      run(parent)
      parent = ''
    }
    if (b.dataset.cancel) {
      const o = p.log.find((o) => o.seq === +b.dataset.cancel! && o.owner === c.owner && o.tick === p.next)
      if (o && !p.replay) {
        p.log.splice(p.log.indexOf(o), 1)
        p.notice = 'Cancelled · ' + orderText(o)
        refresh()
      }
    }
  })
  for (const type of ['mouseover', 'focusin', 'mouseout', 'focusout'])
    el('journal').addEventListener(type, (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-source]')
      if (!row) return
      overlay.source = type.endsWith('out') ? '' : row.dataset.source!
      overlay.lane = Number(row.dataset.lane ?? -1)
      overlay.preview = overlay.source ? [overlay.source, ...selection(c)] : []
      refresh()
    })
  for (const key of ['aggression', 'cohesion']) {
    el('bias').insertAdjacentHTML(
      'beforeend',
      `<label>${key} <output id="${key}Value"></output><input type=range id="${key}" min=0 max=100></label>`,
    )
    field(key).onchange = () => run('selected ' + key + ' ' + field(key).value)
  }
  return {
    reset() {
      last = parent = ''
      tab = 0
      wasPaused = false
      field('past').value = ''
    },
    clock() {
      el('playback').hidden = false
      for (const id of ['planning', 'duration']) field(id).parentElement!.hidden = !p.development
      for (const id of ['speed', 'rate']) el(id).hidden = p.development
      el('execute').hidden = !p.development
      const execution = el('execute')
      if (execution.dataset.active !== String(!!p.frame)) {
        execution.dataset.active = String(!!p.frame)
        execution.innerHTML = (p.frame ? 'Finish tick' : 'Execute tick') + ' <kbd>⇧Space</kbd>'
      }
      const wait = p.development && !p.frame && p.planning < 0
      const phase = p.frame
        ? 'Execution Phase · ' + p.offset + '/' + p.state.setup.rules.tick
        : 'Command Phase' +
          (!wait && p.development ? ' · ' + Math.max(0, p.planning - p.elapsed / 1000).toFixed(1) + ' s' : '')
      el('phase').textContent =
        'T' +
        (p.state.tick + 1) +
        ' · ' +
        phase +
        ' · ' +
        (p.paused ? 'Paused' : wait ? 'Waiting' : 'Running')
      ;(el('progress') as HTMLProgressElement).value = p.frame
        ? p.t
        : p.planning > 0
          ? p.elapsed / (p.planning * 1000)
          : 0
    },
    update(events: Event[]) {
      if (tab !== 1 || field('past').value || last !== c.kind + selection(c).join()) {
        if (overlay.source) overlay.preview = []
        overlay.source = ''
      }
      const ids = selection(c),
        units = c.ships.filter((u) => ids.includes(u.id)),
        u = units[0]
      const paused = p.paused && !!p.frame,
        key = c.kind + ids.join()
      if (key !== last || paused !== wasPaused) {
        if (paused && ids.length === 1) {
          field('past').value = ''
          el('views').scrollTop = 0
        }
        if (!ids.length && key !== last && !(tab === 1 && field('past').value)) tab = 0
        else if (paused && ids.length === 1) tab = 1
        if (key !== last && !field('past').value) {
          if (!ids.length) parent = ''
          el('views').scrollTop = 0
          el('journal').dataset.record = ''
        }
        last = key
        wasPaused = paused
      }
      if (parent.includes('group')) {
        original = formation(c.ships, original)
        parent = original.length ? 'select group ' + original[0] : ''
      }
      const pending = p.log.filter((o) => o.tick === p.next && !p.replay)
      buttons.forEach((b, i) => {
        b.setAttribute('aria-selected', String(tab === i))
        b.tabIndex = i === tab ? 0 : -1
        ;(el('views').children[i] as HTMLElement).hidden = tab !== i
      })
      const badge = buttons[2].querySelector('b')!,
        count = pending.length ? ' ' + pending.length : ''
      if (badge.textContent !== count) badge.textContent = count
      const total = (k: 'e' | 'charge') => units.reduce((s, a) => s + a[k], 0)
      const editable = !!u && c.owner === c.fleet && !p.replay
      const single = units.length === 1
      const status = single ? stage(u, events, !!p.frame) || 'Ready' : ''
      const fleetIndex = fleetIds.indexOf(c.fleet)
      html(
        'summary',
        (u
          ? single
            ? `<div class="identity" style="--fleet:${color(u.id)}"><svg aria-hidden="true" viewBox="-55 -55 110 110"><path d="${silhouettes[fleetIndex]}"/></svg><strong>${u.id}</strong><div><b>${view.names[fleetIndex]} · ${status}</b><small>${u.choice?.tactic ?? u.policy.strategy ?? (u.direct || u.nav ? 'Direct control' : 'Autonomous')} · XP ${u.xp}</small></div><div class="reserves"><b>ϟ ${u.e}</b> <b>◈ ${u.charge}</b><small>Energy / weapon</small></div></div>`
            : `<strong>${c.kind} · ${c.fleet} × ${units.length}</strong>　ϟ ${total('e')}　<span class="stored">◈ ${total('charge')}</span>`
          : 'Select a fleet or ship') +
          (pending.length
            ? `<button class="queued" data-tab="2">Pending T${p.next} · ${pending.length}</button>`
            : ''),
      )
      html(
        'context',
        p.replay
          ? 'Replay · read only'
          : editable
            ? `<button data-tab="2">Orders T${p.next}</button><button data-tab="3">Strategy</button><button data-cmd="spectate">Spectate</button>`
            : c.fleet
              ? `<button data-cmd="control ${c.fleet}">Take command · ${c.fleet}</button>`
              : '1–6 · Inspect fleet',
      )
      const frame = p.frame
      const committed = frame?.orders
        .map((o, i) => [o, frame.messages[i]] as const)
        .filter(
          ([o]) => o.owner === c.fleet && (!o.targets.length || o.targets.some((id) => ids.includes(id))),
        )
        .map(([o, status]) => 'Player · ' + orderText(o) + ' · ' + status)
        .join('<br>')
      html(
        'queue',
        '<b>Committed</b><p>' +
          (frame
            ? (committed ? committed + '<br>' : '') + units.map((a) => decision(a, events)).join('<br>')
            : 'Awaiting execution') +
          '</p><b>Queued · player</b><p>' +
          (pending
            .map(
              (o) =>
                orderText(o) + (o.owner === c.owner ? ` <button data-cancel="${o.seq}">Cancel</button>` : ''),
            )
            .join('<br>') || 'None') +
          '</p><b>Persistent instructions</b><p>' +
          units
            .map((a) =>
              [
                a.id,
                a.nav && [a.nav.mode, a.nav.target, a.nav.left || 'ongoing'].join(' '),
                a.work &&
                  !events.some((e) => e.id === a.id && e.kind === 'release') &&
                  'Carryover ' + a.work.goal,
                a.policy.strategy,
                a.status,
                events.findLast((e) => e.id === a.id && ['reject', 'hold'].includes(e.kind))?.note,
              ]
                .filter(Boolean)
                .join(' · '),
            )
            .join('<br>') +
          '</p>',
      )
      el('bias').hidden = !c.selected.length
      for (const k of ['aggression', 'cohesion'] as const) {
        const vals = new Set(units.map((a) => a.policy[k]))
        const n = u?.policy[k]
        field(k).disabled = !editable
        if (document.activeElement !== field(k)) field(k).value = String((n ?? 0.5) * 100)
        el(k + 'Value').textContent =
          vals.size > 1 ? 'Mixed' : n === undefined ? 'Autonomous' : Math.round(n * 100) + '% human'
      }
      const team = (frame?.committed ?? p.state.fleets)[c.fleet]
      const mixed =
        new Set(units.map((a) => a.policy.strategy)).size > 1 ||
        new Set(units.map((a) => a.policy.fire)).size > 1
      html(
        'preferences',
        team
          ? '<b>' +
              team.doctrine +
              ' · ' +
              (team.policy.strategy ? 'human' : 'autonomous') +
              '</b> · Target ' +
              (team.policy.focus ?? team.enemy ?? 'automatic') +
              (mixed ? ' · Mixed overrides' : '') +
              (editable
                ? '<p>' +
                  c.ships
                    .filter((a) => a.id[0] !== c.owner)
                    .map((a) => '<button data-cmd="focus ' + a.id + '">Focus ' + a.id + '</button>')
                    .join(' ') +
                  '</p>'
                : '')
          : 'Choose a fleet',
      )
      if (tab === 1) {
        const past = field('past').value
        html(
          'past',
          '<option value="">Current tick</option>' +
            p.history
              .map((_, i) => `<option value="${p.state.tick - i}">History · T${p.state.tick - i}</option>`)
              .join(''),
        )
        field('past').value = past && p.state.tick - Number(past) < p.history.length ? past : ''
        el('trace').hidden = !!field('past').value
        const back = parent
        journal(c, ids, events, !!back)
      }
    },
  }
}
