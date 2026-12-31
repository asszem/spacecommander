import { match, ships, type ScenarioSettings } from '../config'
import './powerControls.css'

function rangeControl(id: string, label: string, limit: number, update: (min: number, max: number) => void) {
  const box = document.getElementById(id + '-range')!
  box.className = 'power-range'
  const track = document.createElement('div')
  track.className = 'power-track'
  const heading = document.createElement('span')
  heading.textContent = label
  function input(side: 'min' | 'max', type: 'number' | 'range') {
    const field = document.createElement('input')
    field.type = type
    field.min = '0'
    field.max = String(limit)
    field.id = side + '-' + id + (type === 'range' ? '-slider' : '')
    field.setAttribute('aria-label', (side === 'min' ? 'Minimum ' : 'Maximum ') + label.toLowerCase() +
      (type === 'range' ? ' slider' : ''))
    return field
  }
  const low = input('min', 'number')
  const high = input('max', 'number')
  const left = input('min', 'range')
  const right = input('max', 'range')
  track.append(left, right)
  box.append(heading, low, track, high)

  function set(min: number, max: number) {
    left.value = low.value = String(min)
    right.value = high.value = String(max)
    track.style.setProperty('--low', min / limit * 100 + '%')
    track.style.setProperty('--high', max / limit * 100 + '%')
  }
  function change(field: HTMLInputElement, lower: boolean) {
    if (!Number.isFinite(field.valueAsNumber)) return
    const n = Math.round(Math.max(0, Math.min(limit, field.valueAsNumber)))
    const min = lower ? n : Math.min(n, left.valueAsNumber)
    const max = lower ? Math.max(n, right.valueAsNumber) : n
    set(min, max)
    update(min, max)
  }
  left.oninput = () => change(left, true)
  right.oninput = () => change(right, false)
  // Commit numeric edits after typing so intermediate digits don't move the other endpoint.
  low.onchange = () => change(low, true)
  high.onchange = () => change(high, false)
  low.onblur = high.onblur = () => set(left.valueAsNumber, right.valueAsNumber)
  return set
}

export function powerControls() {
  const distribution = document.querySelector<HTMLSelectElement>('#distribution')!
  const select = document.querySelector<HTMLSelectElement>('#ship-type')!
  const enabled = document.querySelector<HTMLInputElement>('#include-type')!
  const summary = document.getElementById('included-types')!
  const help = document.getElementById('power-help')!
  let types = structuredClone(match.scenario.types)
  for (const t of types) select.add(new Option(t.name))
  const current = () => types[select.selectedIndex]
  const energy = rangeControl('energy', 'Battery energy', ships.battery, (minEnergy, maxEnergy) =>
    Object.assign(current(), { minEnergy, maxEnergy }))
  const charge = rangeControl('charge', 'Laser charge', ships.laser, (minCharge, maxCharge) =>
    Object.assign(current(), { minCharge, maxCharge }))
  function show() {
    const t = current()
    enabled.checked = t.enabled
    energy(t.minEnergy, t.maxEnergy)
    charge(t.minCharge, t.maxCharge)
    summary.textContent = 'Included: ' + (types.filter(t => t.enabled).map(t => t.name).join(', ') || 'None')
    help.textContent = distribution.value === 'matched'
      ? 'Matching ship numbers share a type and starting power across fleets.'
      : 'Each fleet shuffles its types and rolls starting power separately.'
  }
  enabled.onchange = () => {
    current().enabled = enabled.checked
    show()
  }
  select.onchange = distribution.onchange = show
  return {
    fill(settings: ScenarioSettings) {
      types = structuredClone(settings.types)
      distribution.value = settings.distribution
      select.selectedIndex = types.findIndex(t => t.enabled)
      show()
    },
    read: () => ({ types, distribution: distribution.value }),
  }
}
