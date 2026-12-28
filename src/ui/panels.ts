import { actions as decisions, overlay } from '../rendering/actions'
import {
  ai,
  controls,
  defaults,
  doctrines,
  ids,
  match,
  validate,
  view,
  type Setup,
  type Doctrine,
} from '../config'
import { actions, registry, type Context } from '../commands/registry'
import { groups } from '../board'
import { silhouettes, color } from '../rendering/arena'
import { describe } from '../rendering/timeline'
import type { Choice } from '../simulation/state'
import type { Event } from '../combat/resolve'
import { directions } from '../simulation/navigation'
import { stage } from './bridge'
import { el } from './input'
const keys = controls.keys
export { field } from './dom'
import { field, html } from './dom'
const button = (command: string, label: string, k = '', hint = '', on = false) =>
  `<button data-cmd="${command}" data-hint="${hint || command}" class="${on ? 'on' : ''}">${label} ${k ? '<kbd>' + k.toUpperCase() + '</kbd>' : ''}</button>`
const name = (id: string) => view.names[ids.indexOf(id)]
const badge = (f: string) => `<span class="badge" style="--fleet:${color(f)}"><i>${f}</i>${name(f)}</span>`
export function setupFields() {
  for (const key of ['players', 'ships', 'energy', 'seed', 'limit', 'surplus'] as const)
    field(key).value = String(defaults[key])
  field('adaptive').value = defaults.adaptive ? 'adaptive' : 'fixed'
  html(
    'presets',
    ids
      .split('')
      .map(
        (f) =>
          `<label id="preset${f}">${f} · ${name(f)}<select id="style${f}"><option value="">Seeded doctrine</option>${doctrines.map((d) => '<option value="' + d + '">' + ai.doctrines[d][0] + '</option>').join('')}</select></label>`,
      )
      .join(''),
  )
}
export const fresh = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase()
export function settings() {
  const players = +field('players').value,
    prior = field('commander').value
  const list = ids.slice(0, players).split('')
  html(
    'commander',
    '<option value="">Spectator · All AI</option>' +
      list.map((f) => '<option value="' + f + '">' + f + ' · ' + name(f) + '</option>').join(''),
  )
  field('commander').value = list.includes(prior) ? prior : ''
  const presets: Record<string, Doctrine> = {}
  for (const f of ids) {
    el('preset' + f).hidden = !list.includes(f)
    const d = field('style' + f).value
    if (d && list.includes(f)) presets[f] = d as Doctrine
  }
  return validate({
    ...defaults,
    players,
    ships: +field('ships').value,
    energy: +field('energy').value,
    limit: +field('limit').value,
    seed: field('seed').value,
    adaptive: field('adaptive').value === 'adaptive',
    surplus: field('surplus').value as Setup['surplus'],
    presets,
  })
}
export function legend(s: Setup) {
  html(
    'legend',
    ids
      .slice(0, s.players)
      .split('')
      .map((f) => badge(f))
      .join(''),
  )
  el('mapInfo').textContent =
    match.columns + ' × ' + match.rows + '   /   ' + s.surplus.toUpperCase() + '   /   ' + s.seed
}
const catalog = { ...ai.doctrines, ...ai.tactics }
function reason(a: Choice) {
  return (
    catalog[a.tactic][0] +
    ' ' +
    (a.power ? '×' + a.power : '') +
    (a.target ? ' → ' + a.target : '') +
    ' · ' +
    a.score.toFixed(1) +
    (a.threat !== undefined ? ' · risk ' + a.threat : '') +
    (a.collateral ? ' · ally risk ' + a.collateral : '')
  )
}
export function inspect(c: Context, events: Event[]) {
  const { p, fleet: f, owner, selected, ships } = c,
    state = p.frame?.state ?? p.state
  const team = (p.frame?.committed ?? state.fleets)[f],
    members = ships.filter((u) => u.id[0] === f)
  const u = selected.length === 1 ? ships.find((a) => a.id === selected[0]) : undefined
  const group = u ? groups(ships).find((g) => g.includes(u))! : members
  const sum = (units: typeof ships) => units.reduce((n, a) => n + a.e, 0)
  const edit = owner === f && !!owner && !p.replay && members.length > 0
  const own = events.filter((e) => e.id === u?.id)
  const last =
    own.find((e) => ['launch', 'move', 'rest', 'reject'].includes(e.kind)) ??
    own.find((e) => e.kind === 'release')
  const d = team?.doctrine
  html(
    'roster',

    Object.keys(state.fleets)
      .map((id, i) => {
        const g = ships.filter((u) => u.id[0] === id)
        return `<button class="fleet ${id === f && c.kind !== 'none' ? 'on' : ''}" title="Living ships · available energy · armed ships · ${g.reduce((n, a) => n + a.charge, 0)} stored" aria-description="Living count, available energy, armed count. ${g.reduce((n, a) => n + a.charge, 0)} stored" data-cmd="select ${id}" ${g.length ? '' : 'disabled'}>${badge(id)}<span>${owner === id ? 'YOU · ' : ''}${g.length} ship${g.length === 1 ? '' : 's'}</span><span>ϟ ${sum(g)} · ◈ ${g.filter((a) => a.charge).length} armed</span><kbd>${i + 1}</kbd></button>`
      })
      .join(''),
  )
  const pref = u?.policy.strategy
  const current = u?.choice
  const unavailable =
    pref && current && pref !== current.tactic
      ? u.options?.some((o) => o.tactic === pref)
        ? 'Lower score or formation priority'
        : pref === 'lifeline'
          ? 'Needs a clear ally at ≤3 and reserves ≥5'
          : pref === 'finisher'
            ? 'No safe lethal shot'
            : pref === 'withdraw'
              ? 'No safer escape lane'
              : 'No eligible top proposal'
      : ''
  const intent = own.find((e) => e.kind === 'action')?.note
  const action = last
    ? describe(last)
    : (own.findLast((e) => e.kind === 'ready' || e.kind === 'hold')?.note ?? intent ?? 'Awaiting orders')
  const adjustment = u && p.state.adjustments[u.id]
  const frame = p.frame ?? p.completed
  const context = events.filter((e) => e.id === u?.id && ['damage', 'heal'].includes(e.kind))
  const incoming = [...new Set(context.map((e) => e.source))]
    .map(
      (id) =>
        id + ' → ' + u?.id + ' ' + context.filter((e) => e.source === id).reduce((s, e) => s + e.delta, 0),
    )
    .join(' · ')
  const rows =
    '<div class="ships">' +
    members
      .slice()
      .sort((a, b) => Number(selected.includes(b.id)) - Number(selected.includes(a.id)))
      .map((a) => {
        const items = decisions(frame, a.id, events)
        const label = stage(a, events, !!p.frame) || items.map((x) => x.label).join(' ') || 'Awaiting orders'
        const work = events.find((e) => e.id === a.id && e.schedule)?.schedule?.work
        const contribution =
          p.frame && work?.beam
            ? work.beam.source === a.id
              ? ' · emitter ' + directions[work.beam.d]
              : ' · supplying ' + work.beam.source
            : ''
        const pending = p.log.some((o) => !p.replay && o.tick === p.next && o.targets.includes(a.id))
        return `<button data-ship="${a.id}" data-cmd="select ${a.id}" class="${selected.includes(a.id) || c.kind === 'fleet' ? 'on' : ''}" aria-label="${name(f)} ${a.id}, ${a.e} available energy, ${a.charge} weapon charge, ${label}"><b style="color:${color(f)}"><svg width="16" height="16" viewBox="-55 -55 110 110" fill="currentColor"><path d="${silhouettes[ids.indexOf(f)]}"/></svg> ${a.id}</b> <span title="Available energy">ϟ ${a.e}</span><span class="stored" title="Weapon charge">◈ ${a.charge}</span><small>${pending ? 'Pending · ' : ''}${label}${contribution}</small></button>`
      })
      .join('') +
    '</div>'
  html(
    'inspection',
    !team
      ? '<p>Select a fleet with 1–6 to inspect.</p>' +
          Object.entries(state.fleets)
            .map(
              ([id, t]) =>
                '<p>' +
                name(id) +
                ' · ' +
                t.doctrine +
                ' · ' +
                ships.filter((a) => a.id[0] === id).length +
                ' ships</p>',
            )
            .join('')
      : `<div class="eyebrow">${owner === f ? 'Commanding' : 'Inspecting'} ${f} · ${c.kind === 'fleet' ? members.length : selected.length} selected · T${frame?.state.tick ?? 0} / ${team.policy.strategy ? 'Human' : 'AI'} doctrine</div>
 <strong>${catalog[d][0]}</strong> <small> · ${team.reason} ${team.enemy ? ' · ' + team.enemy : ''}</small>
 <p>${catalog[d][1]}${team.policy.focus ? ' Focus ' + team.policy.focus : ''}</p>${incoming}${rows}
 ${
   u
     ? `<p><b>${u.id} · ${Object.keys(u.policy).length ? 'Human' : 'AI'}</b> ${pref ? catalog[pref][0] : ''} ${current ? reason(current) : 'Ready'}</p>
 <p>${u.status ?? ''} ${u.nav ? u.nav.mode + ' ' + u.nav.target + ' ' + (u.nav.left ? u.nav.left + ' steps left' : '') : ''}</p><p> ${action} · ${u.groupReason ?? ''}</p>
 <p>Link ϟ ${sum(group)} · ${group.map((a) => a.id).join(' ')} </p><p>${unavailable}</p><p>Momentum · ${u.heading === undefined ? 'stopped' : directions[u.heading]}</p>
 ${['aggression', 'cohesion']
   .map((k) => {
     const n = u.policy[k as 'aggression' | 'cohesion']
     return n === undefined ? '' : '<small>' + k + ' ' + Math.round(n * 100) + ' </small>'
   })
   .join('')}`
     : groups(members)
         .map((g) => '<p>ϟ ' + sum(g) + ' · ' + g.map((a) => a.id).join(' + ') + '</p>')
         .join('')
 }`,
  )
  for (const b of document.querySelectorAll<HTMLElement>('[data-ship]'))
    b.classList.toggle('hover', overlay.hover === b.dataset.ship)
  el('analysis').hidden = false
  html(
    'scores',
    u
      ? `<p>Base aggression ${u.weights.aggression.toFixed(2)} · cohesion ${u.weights.cohesion.toFixed(2)} · preference bonus +${ai.preferenceBonus}</p>${u.options?.map((a) => '<div>' + reason(a) + '</div>').join('') ?? ''}
 ${adjustment ? '<p>T' + adjustment.tick + ' ' + adjustment.cause + ' · ' + adjustment.key + ' ' + adjustment.from.toFixed(2) + ' → ' + adjustment.to.toFixed(2) + '</p>' : ''}`
      : 'Select an individual ship to inspect its decision.',
  )
  el('scope').textContent = p.replay ? 'Replay · locked' : owner ? 'Command ' + owner : 'Spectator'
  const quick = edit
    ? actions(c)
        .map((a) => button(a.command, a.info[0], a.key, a.info[1]))
        .join('') +
      button(selected.length ? 'selected auto' : 'fleet ' + f + ' auto', 'Auto', keys.auto) +
      button('fleet ' + f + ' reset', 'Reset fleet') +
      button('spectate', 'Spectate')
    : !p.replay && members.length
      ? button('control ' + f, 'Take command · ' + f, keys.control)
      : ''
  html(
    'quick',
    quick +
      (u ? button('select group ' + u.id, 'Group', keys.group) : '') +
      (owner ? button('select ' + owner, 'Fleet', keys.whole) : '') +
      (owner && !edit ? button('spectate', 'Spectate') : ''),
  )
}
export function results(c: Context) {
  const { result, tick, setup: s, ships, changes } = c.p.state
  html(
    'results',
    `<div class="eyebrow accent">${view.title} · Battle report · ${tick} ticks</div><h1>${result.length === 1 ? name(result) + ' wins' : result + ' · Draw'}</h1>
 <p>${s.seed} · v${s.version} · ${s.surplus} · ${s.adaptive ? 'Adaptive' : 'Fixed'} · ϟ ${s.energy} · limit ${s.limit}</p>
 ${ids
   .slice(0, s.players)
   .split('')
   .map(
     (f) =>
       '<div>' +
       badge(f) +
       ' &nbsp; ' +
       (s.ships - ships.filter((u) => u.id[0] === f).length) +
       ' / ' +
       s.ships +
       ' lost</div>',
   )
   .join('')}
 <small>Doctrine changes · ${changes.slice(-5).join(' / ') || 'None'}</small>
 <button class="primary" id="new">New battle →</button><button id="same">Replay seed · fresh AI</button><button id="exact">Exact replay · ${c.p.log.length} orders</button><button id="edit">Edit setup</button>`,
  )
}
export function manual() {
  document.querySelector('article')!.innerHTML = `<h2>${view.title} · Field manual</h2><h3>Command deck</h3>
 Shift+Space starts timed execution or finishes the running tick. Period steps one tick. Space runs or pauses. N advances an available practice action or steps one tick. Drag to select, right-drag to paint, Shift+right click removes. Manual waits for Execute tick. Choose 0 seconds for uninterrupted play. Execution duration overrides Watch and Command rates in development. Solid beams attack, segmented beams heal. Green inward pulses recharge available energy. Gold marks weapon charging. Click a formation, then a member to drill down. Timeline retains completed ticks without moving the map. Decision Analysis lists scored alternatives. 1–6 inspect · Shift-click multi-select · Shift+digit stores · Enter opens console · Tab completes · Esc dismisses · ↑ ↓ navigate or recall history · + adjusts the saved profile.
 <p>${Object.entries(keys)
   .map(
     ([k, v]) =>
       '<kbd>' +
       (v === ' ' ? 'Space' : v.toUpperCase()) +
       '</kbd> ' +
       (k === 'shiftPause'
         ? 'pause or resume · Shift+Space to execute or finish'
         : k === 'nextAction'
           ? 'next action'
           : k),
   )
   .join(' · ')}</p>
 ${[doctrines, Object.keys(ai.tactics)]
   .map(
     (list, i) =>
       '<h3>' +
       (i ? 'Ship tactics' : 'Fleet doctrines') +
       '</h3>' +
       list
         .map((k, j) => {
           const [title, desc] = catalog[k as keyof typeof catalog]
           return (
             '<div><kbd>' +
             (i ? controls.ship : controls.fleet)[j].toUpperCase() +
             '</kbd> <b>' +
             title +
             '</b> · ' +
             desc +
             '</div>'
           )
         })
         .join(''),
   )
   .join('')}
 <h3>Command Phase</h3><p>Plan while paused. Select your ship and open Navigation &amp; weapons. A new course replaces the previous one. Move NE 3 requests three successful steps. Force move W 2 risks death at 1 energy. Try approach B2, follow A, align B, avoid B, avoid LOS any or cancel movement. Click an officer report to inspect the enemy, then type concentrate fire on that one.</p>
 <h3>Execution Phase</h3><p>Orders lock for the tick. New instructions wait for the next Command Phase. Pause and use Next batch to inspect a whole timestamp. A burn costs 1 per successful step. Tied claims use weighted draws with bounded wait and crew bonuses. Movement precedes launch, damage, healing and refunds. Braking precedes firing. Recharge energy gives survivors +1 at tick end.</p>
 <p>ϟ Available energy keeps you alive. ◈ Weapon charge cannot protect you. Charge weapons to 120 transfers points into storage. Cancel charging preserves completed points. Fire NE 4 tops up before firing. Discharge NE releases all storage. A linked volley waits for every donor. Each participant contributes its entire store once.</p>
 <p>Hold Fire waits on shortage. Safe Fire leaves 1. Adaptive Fire holds on an empty lane, permits an exact lethal trade or reduces power. Last Stand permits a fatal final point. Select a fleet to set defaults, or ships to override. Inherit clears the override.</p>
 <p>Each beam spends one point every ${defaults.rules.interval} subticks, tracking the lane. Healing only reaches the original ally. Pierce can hit allies behind a kill. Refund divides unused power after a kill by contribution. Equal donors splitting 3 get 2 and 1 by ID. Dead shares and misses dissipate. Launched beams survive their emitter.</p>
 <p>Preferences bias scores. Aggression 0–100 shifts caution to attack. Cohesion 0–100 shifts dispersal to linking. Risk is estimated incoming power. Fleet auto clears commander orders only. Ship auto clears selected preferences. Reset fleet clears both. Experience lasts one battle.</p>
 <h3>Console</h3>${registry.map((s) => '<div><code>' + s.example + '</code> · ' + s.label + '</div>').join('')}`
}
