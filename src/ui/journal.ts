import { color } from '../rendering/arena'
import { view } from '../config'
import { rays, groups } from '../board'
import type { Context } from '../commands/registry'
import type { Event } from '../combat/resolve'
import type { Order, Ship } from '../simulation/state'
import { directions } from '../simulation/navigation'
import { describe } from '../rendering/timeline'
import { field, html } from './dom'
import { el } from './input'
export function orderText(o: Order) {
  return 'T' + o.tick + ' · ' + (o.targets.join(' ') || o.owner) + ' ' + o.field + ' ' + o.value
}
export function decision(u: Ship, events: Event[]) {
  const s = events.find((e) => e.id === u.id && e.schedule)?.schedule
  const w = s?.work,
    b = w?.beam
  const source = u.work
    ? 'Carryover'
    : u.direct || u.nav
      ? 'Player'
      : u.choice
        ? 'AI ' + u.choice.tactic
        : 'System'
  return (
    u.id +
    ' · ' +
    source +
    ' · ' +
    (b
      ? b.source === u.id
        ? 'Fire ' + directions[b.d] + ' ' + b.power
        : 'Supply ' + w!.goal + ' → ' + b.source
      : s?.move
        ? 'Move ' + directions[s.move.d]
        : w
          ? 'Charge ' + w.goal
          : (u.status ??
            u.direct?.field ??
            (events.some((e) => e.id === u.id && e.kind === 'idle') ? 'Recharge Energy' : 'Hold')))
  )
}
export function journal(c: Context, ids: string[], live: Event[], back: boolean) {
  const p = c.p,
    n = p.state.setup.rules.tick,
    past = Number(field('past').value),
    tick = past || p.state.tick + 1
  const f = past ? p.history[p.state.tick - past] : p.frame
  const root = el('journal')
  if (!f) {
    html(
      'journal',
      '<p>Command Phase · T' + tick + ' · Decisions unlocked</p><button data-tab="2">Review orders</button>',
    )
    return
  }
  const events = past ? f.events : live,
    base = (tick - 1) * n,
    now = past ? n : p.offset
  const ships = past ? f.decisions : c.ships
  const schedules = events.filter((e) => e.schedule)
  const subjects = f.decisions.filter((a) => ids.includes(a.id))
  const header = `<p class="accent">${past ? 'History' : 'Execution Phase'} · T${tick} · ${now} / ${n} ms</p>`
  const pct = (x: number) => Math.min(100, Math.max(0, (x * 100) / n)) + '%'
  const attr = (id: string, d = -1) => (past || !!record ? '' : `data-source="${id}" data-lane="${d}"`)
  const rows = (list: Ship[]) =>
    `<div class="axis">0　·　${n / 2}　·　${n} ms</div>` +
    list
      .map((a) => {
        const s = schedules.find((e) => e.id === a.id)?.schedule
        const end = (s?.move?.at || s?.eta || base + n) - base
        const lane = s?.work?.beam
        const label =
          lane && lane.source !== a.id
            ? ' · linked volley'
            : events.some((e) => e.id === a.id && e.kind === 'reject')
              ? ' · blocked'
              : ''
        const marks = events
          .filter((e) => e.id === a.id && ['damage', 'heal', 'launch', 'destroy', 'reject'].includes(e.kind))
          .map((e) => `<i class="${e.kind}" style="left:${pct(e.at - base)}" title="${describe(e)}"></i>`)
          .join('')
        return `<button class="track" ${past || !ships.some((u) => u.id === a.id) ? 'data-record' : 'data-drill'}="${a.id}">◇ ${decision(a, events)}${label}<span style="--end:${pct(end)};--now:${pct(now)}">${marks}</span></button>`
      })
      .join('')
  const record = root.dataset.tick === String(tick) ? root.dataset.record : ''
  if (root.dataset.tick !== String(tick)) root.dataset.record = ''
  root.dataset.tick = String(tick)
  root.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-record]')
    if (b) {
      root.dataset.record = b.dataset.record
      journal(c, ids, live, back)
    }
  }
  const u = record
    ? f.decisions.find((a) => a.id === record)
    : subjects.length === 1
      ? subjects[0]
      : undefined
  if (!u) {
    const list =
      record === 'all' || !subjects.length
        ? f.decisions
        : past && c.kind === 'fleet'
          ? f.decisions.filter((a) => a.id[0] === c.fleet)
          : past && c.kind === 'formation'
            ? (groups(f.decisions).find((g) => g.includes(subjects[0])) ?? subjects)
            : subjects
    html(
      'journal',
      header +
        (past && list !== f.decisions ? '<button data-record="all">All recorded ships</button>' : '') +
        rows(list),
    )
    return
  }
  const id = u.id,
    own = events.filter((e) => e.id === id)
  const orders = f.orders
    .map((o, i) =>
      o.owner === id[0] && (!o.targets.length || o.targets.includes(id))
        ? orderText(o) + ' · ' + f.messages[i]
        : '',
    )
    .filter(Boolean)
  const pending = p.log.filter(
    (o) =>
      !p.replay && o.tick === p.next && o.owner === id[0] && (!o.targets.length || o.targets.includes(id)),
  )
  const links = groups(f.decisions).find((g) => g.includes(u))!
  let content =
    header +
    (past || record
      ? '<button data-record="all">All recorded ships</button>'
      : back
        ? '<button data-parent="yes">Return to group</button>'
        : '') +
    `<p><b>${decision(u, events)}</b><br>At lock · ϟ ${u.e}　◈ ${u.charge} · ${links.map((a) => a.id).join(' + ')}<br>${orders.length ? 'Player · ' + orders.join('<br>') : ''}</p>` +
    (pending.length && !past
      ? `<button data-tab="2">Queued · ${pending.map(orderText).join(' / ')}</button>`
      : '')
  const entries: { at: number; body: string }[] = []
  function point(
    at: number,
    source: string,
    icon: string,
    title: string,
    key: string,
    state: string,
    detail = '',
    d = -1,
  ) {
    const stamp = at < 0 ? 'Prior' : at + ' ms'
    entries.push({
      at,
      body: `<details data-entry="${tick}-${id}-${key}" class="${state}" style="--fleet:${color(source)}" ${attr(source, d)}><summary><time>${stamp}</time><i aria-hidden="true">${icon}</i><b>${source}</b><span>${title}</span></summary><div class="pointInfo">${detail}${inspect(source)}</div></details>`,
    })
  }
  const scheduled = schedules.find((e) => e.id === id)
  const ownBeam = scheduled?.schedule?.work?.beam
  const eta = scheduled
    ? Math.max(...schedules.filter((e) => e.key === scheduled.key).map((e) => e.schedule!.eta)) - base
    : 0
  const future =
    ownBeam &&
    scheduled?.schedule?.work?.stage !== 'held' &&
    !past &&
    eta > now &&
    !own.some((e) => ['launch', 'hold', 'reject', 'destroy'].includes(e.kind))
  const transfers = own.filter((e) => e.kind === 'damage' || e.kind === 'heal')
  const totals = [...new Set(transfers.map((e) => e.source))].map((src) => {
    const delta = transfers.filter((e) => e.source === src).reduce((sum, e) => sum + e.delta, 0)
    return src + ' ' + (delta > 0 ? '+' : '') + delta
  })
  if (totals.length || future)
    content +=
      '<p class="accent">' +
      [...totals, ...(future ? ['Launch scheduled ' + eta + ' ms'] : [])].join(' · ') +
      '</p>'
  for (const [i, o] of f.orders.entries())
    if (o.field === 'cancel' && o.targets.includes(id) && f.messages[i].startsWith('Applied'))
      point(0, id, '×', 'Cancelled · ' + o.value, 'cancel' + i, 'Interrupted')
  function span(start: number, end: number, label: string, source = id, d = -1, predicted = false) {
    const stop = events.find(
      (e) => e.id === source && ['destroy', 'reject', 'hold'].includes(e.kind) && e.at - base <= end,
    )
    const interrupted = stop && stop.at - base >= start && !label.startsWith('Discharge')
    if (
      predicted &&
      (past || stop || now >= end || events.some((e) => e.id === source && e.kind === 'launch'))
    )
      return
    const finish = interrupted ? stop.at - base : end
    const icon = predicted
      ? '➤'
      : label.startsWith('Brake')
        ? '↘'
        : label.startsWith('Motion')
          ? '➜'
          : label.startsWith('Recharge')
            ? '◉'
            : label.startsWith('Discharge')
              ? '➤'
              : '◇'
    const key = source + '-' + start + '-' + icon
    if (predicted) {
      point(
        start,
        source,
        icon,
        'Scheduled ' + label,
        key,
        'Scheduled prediction',
        'Predicted from current positions',
        d,
      )
      return
    }
    const active = start <= now && finish > now
    const progress = active ? `<progress value="${now - start}" max="${finish - start}"></progress>` : ''
    const [action, ...amount] = label.split(' · ')
    const info = amount.length ? ' · ' + amount.join(' · ') : ''
    point(
      start,
      source,
      icon,
      action + (start < 0 ? ' continued' : ' started') + info + progress,
      key,
      start > now ? 'Scheduled' : active ? 'Active' : 'Completed',
      active ? finish - now + ' ms remaining' : Math.max(0, finish - start) + ' ms duration',
      d,
    )
    if (finish < n)
      point(
        finish,
        source,
        interrupted ? '×' : finish > now ? '◷' : '✓',
        action + (interrupted ? ' interrupted' : finish > now ? ' · scheduled completion' : ' completed'),
        key + 'end',
        interrupted ? 'Interrupted' : finish > now ? 'Scheduled' : 'Completed',
        interrupted ? stop.note : info,
        d,
      )
    else point(n, source, '→', action + ' continues into next tick', key + 'carry', 'Scheduled', info, d)
  }
  function inspect(source: string) {
    return !past && !record && c.ships.some((a) => a.id === source)
      ? ` <button data-cmd="select ${source}">Inspect ${source}</button>`
      : ''
  }
  for (const e of schedules) {
    const { work: w, move, eta } = e.schedule!,
      b = w?.beam
    if (e.id === id) {
      if (move) span(0, move.at - base, 'Motion ' + directions[move.d], id, move.d)
      const brake =
        w?.stage === 'brake'
          ? w.next - base
          : own.some((a) => a.kind === 'brake')
            ? p.state.setup.rules.brake
            : 0
      if (brake) span(0, brake, 'Brake')
      if (w && w.goal > u.charge && w.stage !== 'held')
        span(
          brake,
          eta - base - (b ? p.state.setup.rules.launch : 0),
          'Charging Weapon · ' +
            (own.findLast((e) => e.kind === 'charge')?.charge ?? u.charge) +
            ' / ' +
            w.goal,
        )
      if (own.some((a) => a.kind === 'idle')) span(0, n - 1, 'Recharge Energy')
    }
    if (!b || b.source !== e.id || w?.stage === 'held' || (!view.enemySchedule && id[0] !== e.id[0])) continue
    const lane = rays[e.p.i][b.d],
      target = lane.map((p) => ships.find((a) => a.p.i === p.i)).find(Boolean)
    if (schedules.some((a) => a.key === e.key && a.schedule?.work?.stage === 'held')) continue
    const launch = Math.max(...schedules.filter((a) => a.key === e.key).map((a) => a.schedule!.eta)) - base
    if (e.id === id || target?.id === id || b.pay[id])
      span(
        launch,
        launch,
        'launch · ' + e.id + ' ' + directions[b.d] + ' · Predicted → ' + (target?.id ?? 'void'),
        e.id,
        b.d,
        true,
      )
  }
  const interval = p.state.setup.rules.interval
  for (const b of [
    ...f.initial,
    ...events.flatMap((e) => (e.shot ? [{ ...e.shot, next: e.at + interval, left: e.amount }] : [])),
  ]) {
    const target = past ? undefined : b.path.map((p) => ships.find((a) => a.p.i === p.i)).find(Boolean)
    if (
      b.source !== id &&
      (target?.id !== id || (b.heal && target.id !== b.first)) &&
      !events.some((e) => e.key === b.key && e.id === id)
    )
      continue
    const end = b.next + (b.left - 1) * interval - base
    const termination = events.find((e) => e.ended?.includes(b.key))
    span(
      end - b.power * interval,
      termination ? termination.at - base : end,
      'Discharge · ' +
        (b.power -
          b.left +
          events.filter((e) => e.key === b.key && ['damage', 'heal', 'lost'].includes(e.kind)).length) +
        ' / ' +
        b.power,
      b.source,
      b.d,
    )
  }
  const runs: Event[][] = []
  for (const e of events) {
    if ((e.id !== id && e.source !== id) || e.kind === 'action' || e.kind === 'brake' || e.kind === 'idle')
      continue
    const prior = runs.findLast((r) => r[0].key === e.key && r[0].kind === e.kind)
    const last = prior?.at(-1)
    if (
      last &&
      ['damage', 'heal', 'charge', 'lost'].includes(e.kind) &&
      last.kind === e.kind &&
      last.key === e.key &&
      last.id === e.id &&
      e.at - last.at ===
        (e.kind === 'charge' ? schedules.find((a) => a.id === id)?.schedule?.period : interval) &&
      !runs.some((r) => r[0].key === e.key && r[0].kind === 'lost' && r.at(-1)!.at > last.at)
    )
      prior!.push(e)
    else runs.push([e])
  }
  for (const run of runs) {
    const a = run[0],
      z = run.at(-1)!,
      source = a.kind === 'release' ? a.id : (a.source ?? a.id)
    const label =
      run.length > 1
        ? (source === a.id ? a.id : source + ' → ' + a.id) + ' · ' + a.kind + ' ×' + run.length
        : describe(a)
    const detail = run
      .map(
        (e) =>
          `<div>${e.at - base} ms #${e.uid.split('.')[1]} · ${describe(e)} · ϟ ${e.after - e.delta} → ${e.after} · ◈ ${e.kind === 'release' ? e.amount : e.kind === 'charge' ? e.charge - 1 : e.charge} → ${e.kind === 'destroy' ? 0 : e.charge}</div>`,
      )
      .join('')
    const icons: Partial<Record<Event['kind'], string>> = {
      damage: '−',
      heal: '+',
      charge: '◇',
      release: '⇢',
      launch: '➤',
      destroy: '×',
      reject: '!',
      move: '➜',
      idle: '◉',
      rest: '◉',
      refund: '↩',
      lost: '×',
      ready: '✓',
    }
    const delta = run.reduce((sum, e) => sum + e.delta, 0)
    const range = a === z ? '' : ' · through ' + (z.at - base) + ' ms'
    point(
      a.at - base,
      source,
      icons[a.kind] ?? '•',
      label + range + (delta ? ' · ϟ ' + (delta > 0 ? '+' : '') + delta : '') + ' · ◈ ' + z.charge,
      a.uid,
      ['reject', 'destroy'].includes(a.kind) ? 'Interrupted' : 'Completed',
      detail,
      a.shot?.d,
    )
  }
  if (!past)
    entries.push({ at: now, body: `<strong class="now">${now} ms　▶ NOW · ${n - now} ms left</strong>` })
  const opened = new Set(
    Array.from(root.querySelectorAll('details[open]')).map((d) => d.getAttribute('data-entry')),
  )
  const focused = root.contains(document.activeElement)
    ? document.activeElement?.closest('details')?.getAttribute('data-entry')
    : null
  const rail = entries
    .sort((a, b) => a.at - b.at)
    .map((a) => a.body)
    .join('')
  html('journal', content + '<div class="rail">' + rail + '</div>')
  root.querySelectorAll('details').forEach((d) => {
    const key = d.dataset.entry
    d.open = opened.has(d.dataset.entry ?? null)
    if (key === focused && document.activeElement === document.body)
      d.querySelector('summary')?.focus({ preventScroll: true })
  })
}
