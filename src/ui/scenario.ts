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
  const seed = input('scenario-code')
  const copy = button('scenario-copy')
  const copyLabel = copy.querySelector('span')!
  const clearSeed = button('seed-clear')
  const options = button('scenario-options')
  const status = document.querySelector<HTMLElement>('#scenario-status')!
  const mode = document.querySelector<HTMLSelectElement>('#clustering')!
  const equal = input('equal')
  const power = powerControls()
  const fields = { minShips: input('min-ships'), maxShips: input('max-ships'), minRocks: input('min-rocks'), maxRocks: input('max-rocks') }
  const keys = Object.keys(fields) as (keyof typeof fields)[]
  for (const key of keys) {
    const ships = key.endsWith('Ships')
    fields[key].min = ships ? '1' : '0'
    fields[key].max = String(ships ? scenarioLimits.ships : scenarioLimits.rocks)
  }
  function fill(settings: ScenarioSettings) {
    for (const key of keys) fields[key].valueAsNumber = settings[key]
    power.fill(settings)
    mode.value = settings.clustering
    equal.checked = settings.equal
  }
  fill(match.scenario)
  options.onclick = () => {
    panel.hidden = !panel.hidden
    options.setAttribute('aria-expanded', String(!panel.hidden))
    if (!panel.hidden) seed.scrollIntoView({ block: 'nearest' })
  }
  button('scenario-reset').onclick = () => {
    fill(match.scenario)
    error.textContent = ''
  }

  let original = ''
  function modified() {
    status.textContent = original && positions(current().layout) !== original ? 'Modified · Seed restores the original board.' : ''
    copy.disabled = !seed.value.trim()
    clearSeed.hidden = !seed.value
    copyLabel.textContent = 'Copy'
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
      if (code === seed.value.trim()) copyLabel.textContent = 'Copied'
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
    original = positions(layout)
    seed.value = decoded.code
    fill(decoded.settings)
    modified()
    seed.select()
  }
  button('generate').onclick = () => {
    const settings = { ...match.scenario, ...power.read(), equal: equal.checked, clustering: mode.value }
    for (const key of keys) settings[key] = fields[key].valueAsNumber
    if (!validShipTypes(settings.types)) {
      error.textContent = 'Include at least one ship type and check the starting power ranges.'
      if (panel.hidden) options.click()
      return
    }
    if (!validScenario(settings)) {
      error.textContent = `Use whole numbers, minimum first. Ships 1–${scenarioLimits.ships}, asteroids 0–${scenarioLimits.rocks}.`
      if (panel.hidden) options.click()
      return
    }
    replace(scenarioCode(crypto.getRandomValues(new Uint32Array(1))[0], current().players.length, settings))
  }
  button('scenario-load').onclick = () => replace(seed.value)
  seed.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) replace(seed.value)
  }
  return {
    modified,
    open() {
      const run = current()
      const decoded = decodeScenario(run.layout.seed, run.players.length)
      seed.value = decoded?.code ?? ''
      original = ''
      if (decoded) {
        fill(decoded.settings)
        original = positions(generateScenario(run, decoded.code))
      }
      modified()
    },
  }
}
