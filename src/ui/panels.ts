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
import { color } from '../rendering/arena'
import { describe } from '../rendering/timeline'
import type { Choice } from '../simulation/state'
import type { Event } from '../combat/resolve'
import { el } from './input'
const keys = controls.keys
export const field = (id: string) => el(id) as HTMLInputElement
export function html(id: string, value: string) {
  const e = el(id)
  if (e.dataset.content === value) return
  const active = document.activeElement as HTMLElement
  const focus = e.contains(active) ? active.dataset.cmd : undefined
  e.innerHTML = value
  e.dataset.content = value
  if (focus)
    Array.from(e.querySelectorAll('button'))
      .find((b) => b.dataset.cmd === focus)
      ?.focus({ preventScroll: true })
}
const button = (command: string, label: string, k = '', hint = '', on = false) =>
  `<button data-cmd="${command}" title="${hint || command}" class="${on ? 'on' : ''}">${label} ${k ? '<kbd>' + k.toUpperCase() + '</kbd>' : ''}</button>`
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
export function inspect(c: Context, events: Event[], history: string[]) {
  const { p, fleet: f, owner, selected, ships } = c,
    state = p.frame?.state ?? p.state
  const team = state.fleets[f],
    members = ships.filter((u) => u.id[0] === f)
  const u = ships.find((a) => a.id === selected.at(-1))
  const group = u ? groups(ships).find((g) => g.includes(u))! : members
  const snapshot = p.frame?.decisions ?? ships
  const participants = u ? (groups(snapshot).find((g) => g.some((a) => a.id === u.id)) ?? []) : []
  const projection =
    p.frame && u
      ? participants
          .map((a) => {
            const costs = p
              .frame!.events.filter((e) => e.kind === 'spend' && e.id === a.id)
              .reduce((n, e) => n + e.amount, 0)
            return costs ? a.id + ' → ' + (a.e - costs) : ''
          })
          .filter(Boolean)
          .join(' · ')
      : ''
  const sum = (units: typeof ships) => units.reduce((n, a) => n + a.e, 0)
  const edit = owner === f && !!owner && !p.replay && members.length > 0
  const own = events.filter((e) => e.id === u?.id)
  const last =
    own.find((e) => ['launch', 'move', 'rest', 'reject'].includes(e.kind)) ??
    own.find((e) => e.kind === 'spend')
  const d = team?.doctrine
  html(
    'roster',
    '<div class="eyebrow">Fleet telemetry</div>' +
      Object.keys(state.fleets)
        .map((id, i) => {
          const g = ships.filter((u) => u.id[0] === id)
          return `<button class="fleet ${id === f ? 'on' : ''}" data-cmd="select ${id}" ${g.length ? '' : 'disabled'}>${badge(id)}<span>${owner === id ? 'YOU · ' : ''}${g.length} ships</span><span>ϟ ${sum(g)}</span><kbd>${i + 1}</kbd></button>`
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
  const emitter = events.find((e) => e.shot && e.key === last?.key)?.id
  const action =
    last?.kind === 'spend'
      ? emitter
        ? 'Contributed ' + last.amount + ' to ' + emitter
        : 'Moving · −1'
      : last
        ? describe(last)
        : 'Awaiting action'
  const adjustment = u && p.state.adjustments[u.id]
  const rows = members
    .map((a) =>
      button('select ' + a.id, a.id + ' · ' + a.e, '', 'Inspect or Shift-click', selected.includes(a.id)),
    )
    .join('')
  html(
    'inspection',
    !team
      ? '<p>Select a fleet with 1–6 to inspect.</p>'
      : `<div class="eyebrow">${f} / ${team.policy.strategy ? 'Human' : 'AI'} doctrine</div>
 <strong>${catalog[d][0]}</strong> <small> · ${team.reason} ${team.enemy ? ' · ' + team.enemy : ''}</small>
 <p>${catalog[d][1]}${team.policy.focus ? ' Focus ' + team.policy.focus : ''}</p>${rows}
 ${
   u
     ? `<p><b>${u.id} · ${Object.keys(u.policy).length ? 'Human' : 'AI'}</b> ${pref ? catalog[pref][0] : ''} ${current ? reason(current) : 'Ready'}</p>
 <p> ${action} · ${u.groupReason ?? ''}</p>
 <p>Link ϟ ${sum(group)} · ${group.map((a) => a.id).join(' ')} </p><p>${unavailable}</p><p>${projection ? 'After costs · ' + projection : ''}</p>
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
  el('analysis').hidden = !u
  html(
    'scores',
    u
      ? `<p>Base aggression ${u.weights.aggression.toFixed(2)} · cohesion ${u.weights.cohesion.toFixed(2)} · preference bonus +${ai.preferenceBonus}</p>${u.options?.map((a) => '<div>' + reason(a) + '</div>').join('') ?? ''}
 ${adjustment ? '<p>T' + adjustment.tick + ' ' + adjustment.cause + ' · ' + adjustment.key + ' ' + adjustment.from.toFixed(2) + ' → ' + adjustment.to.toFixed(2) + '</p>' : ''}`
      : '',
  )
  html(
    'events',
    '<span class="eyebrow">Activity</span>' + history.map((t) => '<div>' + t + '</div>').join(''),
  )
  el('scope').textContent = p.replay ? 'Replay · locked' : owner ? 'Command ' + owner : 'Spectator'
  const quick = edit
    ? actions(c)
        .map((a) => button(a.command, a.info[0], a.key, a.info[1]))
        .join('') +
      button(u ? 'selected auto' : 'fleet ' + f + ' auto', 'Auto', keys.auto) +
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
    `<div class="eyebrow accent">Battle report · ${tick} ticks</div><h1>${result.length === 1 ? name(result) + ' wins' : result + ' · Draw'}</h1>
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
  document.querySelector('article')!.innerHTML = `<h2>Field manual</h2><h3>Command deck</h3>
 1–6 inspect · Shift-click multi-select · Shift+digit stores · Enter opens console · Tab completes · Esc dismisses · ↑ ↓ navigate or recall history · + accelerates.
 <p>${Object.entries(keys)
   .map(([k, v]) => '<kbd>' + (v === ' ' ? 'Space' : v.toUpperCase()) + '</kbd> ' + k)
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
 <h3>Energy and resolution</h3><p>Energy is life. Zero destroys immediately. Orders apply before decisions. Linked allies may pool across a chain. All costs commit together. Movement costs 1. Shots cost their power and still launch on death. Seeded impacts precede refunds, movement and +1 for surviving idle ships.</p>
 <p>Green rings transfer energy to the first ally only. A lost ally wastes the transfer. Hostile beams keep damaging even after their first target disappears. Red dashed lanes warn of potential collateral in Pierce. Refund stops at the original target and returns all unused power, even after an earlier kill. Two equal donors splitting 3 receive 2 and 1 by ID. Dead shares dissipate. Empty shots are lost.</p>
 <p>Preferences bias scores. Aggression 0–100 shifts caution to attack. Cohesion 0–100 shifts dispersal to linking. Risk is estimated incoming power. Fleet auto clears commander orders only. Ship auto clears selected preferences. Reset fleet clears both. Experience lasts one battle.</p>
 <h3>Console</h3>${registry.map((s) => '<div><code>' + s.example + '</code> · ' + s.label + '</div>').join('')}`
}
