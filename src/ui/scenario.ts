import { powerControls } from './powerControls'
import { clearBoard } from '../simulation/setup'
import { match, scenarioLimits, validShipTypes, validScenario, type ScenarioSettings } from '../config'
import { decodeScenario, generateScenario, scenarioCode } from '../simulation/scenario'
import type { Layout, Run } from '../simulation/sandbox'

function positions(layout: Layout) {
  return JSON.stringify([layout.rocks, layout.ships.map(u => [u.owner, u.id, u.i])])
}

export function scenarioControls(current: () => Run, apply: (layout: Layout) => void, error: HTMLElement) {
  const panel = document.querySelector<HTMLElement>('#scenario-settings')!
  const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!
  const input = (id: string) => document.querySelector<HTMLInputElement>('#' + id)!
  const seed = document.querySelector<HTMLInputElement>('#scenario-code')!
  const copy = button('scenario-copy')
  const clearSeed = button('seed-clear')
  const options = button('scenario-options')
  const status = document.querySelector<HTMLElement>('#scenario-status')!
  const mode = document.querySelector<HTMLSelectElement>('#clustering')!
  const power = powerControls()
  const fields = { minRocks: input('min-rocks'), maxRocks: input('max-rocks') }
  const keys = Object.keys(fields) as (keyof typeof fields)[]
  for (const key of keys) {
    fields[key].min = '0'
    fields[key].max = String(scenarioLimits.rocks)
  }
  function fill(settings: ScenarioSettings) {
    for (const key of keys) fields[key].valueAsNumber = settings[key]
    power.fill(settings)
    mode.value = settings.clustering
  }
  fill(match.scenario)
  const parameters = Array.from(options.childNodes)
  function showParameters(open: boolean) {
    panel.hidden = !open
    options.setAttribute('aria-expanded', String(open))
    options.setAttribute('aria-label', open ? 'Back to setup' : 'Scenario Parameters')
    if (open) options.textContent = '← Back to setup'
    else options.replaceChildren(...parameters)
  }
  options.onclick = () => {
    showParameters(Boolean(panel.hidden))
    if (!panel.hidden) seed.scrollIntoView({ block: 'nearest' })
  }
  button('scenario-reset').onclick = () => {
    fill(match.scenario)
    error.textContent = ''
  }

  let original = ''
  let editedLayout: Layout | undefined
  function modified() {
    status.textContent = original && positions(current().layout) !== original ? 'Modified · Seed restores the original board.' : ''
    copy.disabled = !seed.value.trim()
    seed.style.setProperty('--characters', String(Math.max(1, seed.value.length)))
    clearSeed.hidden = !seed.value
    copy.textContent = 'Copy seed'
  }
  function resetSeed() {
    seed.value = ''
    error.textContent = ''
    modified()
    seed.focus()
  }
  clearSeed.onclick = resetSeed
  seed.onclick = () => {
    if (original && seed.value === current().layout.seed) resetSeed()
  }
  seed.oninput = modified
  button('scenario-clear').onclick = () => {
    apply(clearBoard(current()))
    original = ''
    resetSeed()
    button('generate').focus()
  }
  copy.onclick = async () => {
    const code = seed.value.trim()
    try {
      await navigator.clipboard.writeText(code)
      if (code === seed.value.trim()) copy.textContent = 'Copied'
    } catch {
      seed.select()
      error.textContent = 'Clipboard unavailable. Copy the selected code manually.'
    }
  }

  function replace(code: string) {
    const run = current()
    const decoded = decodeScenario(code, run.players.length)
    if (!decoded) {
      error.textContent = 'Enter a valid scenario code for ' + run.players.length + ' players.'
      return
    }
    const invalid = document.querySelector<HTMLInputElement>('#roster .invalid input')
    if (invalid) {
      invalid.focus()
      return
    }
    let layout: Layout
    try {
      layout = generateScenario(run, decoded.code)
    } catch (problem) {
      error.textContent = (problem as Error).message
      return
    }
    error.textContent = ''
    apply(layout)
    editedLayout = layout
    original = positions(layout)
    seed.value = decoded.code
    fill(decoded.code.startsWith('VC3-') ? { ...decoded.settings, types: match.scenario.types } : decoded.settings)
    modified()
    seed.select()
  }
  button('generate').onclick = () => {
    const settings = { ...match.scenario, ...power.read(), clustering: mode.value }
    for (const key of keys) settings[key] = fields[key].valueAsNumber
    if (power.focusInvalid()) return
    if (!validShipTypes(settings.types)) {
      error.textContent = 'Check the fleet total for each player.'
      if (panel.hidden) options.click()
      return
    }
    if (!validScenario(settings)) {
      error.textContent = `Use whole numbers, minimum first. Asteroids 0–${scenarioLimits.rocks}.`
      if (panel.hidden) options.click()
      return
    }
    replace(scenarioCode(crypto.getRandomValues(new Uint32Array(1))[0], current().players.length, settings))
  }
  button('scenario-load').onclick = () => replace(seed.value)
  seed.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      replace(seed.value)
    }
  }
  return {
    modified,
    get selected() { return power.read().types[power.selected] },
    validPlacement() {
      const type = power.read().types[power.selected]
      if (validShipTypes([{ ...type, count: 1 }])) return true
      error.textContent = 'Check energy, laser, hull and shield for ' + type.name + '.'
      return false
    },
    refreshPlayers: () => power.refreshPlayers(current().players),
    open() {
      showParameters(false)
      const run = current()
      power.refreshPlayers(run.players)
      const decoded = decodeScenario(run.layout.seed, run.players.length)
      seed.value = decoded?.code ?? ''
      original = ''
      if (decoded) {
        if (editedLayout !== run.layout) fill(decoded.code.startsWith('VC3-') ? { ...decoded.settings, types: match.scenario.types } : decoded.settings)
        original = positions(generateScenario(run, decoded.code))
      }
      editedLayout = run.layout
      modified()
    },
  }
}
