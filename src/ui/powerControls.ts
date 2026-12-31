import { match, scenarioLimits, shipCount, type ScenarioSettings } from '../config'
import { shipPaths } from '../rendering/shipPaths'
import type { Player } from '../simulation/players'
import { tint } from './tint'
import './powerControls.css'

export function powerControls() {
  const list = document.getElementById('fleet-types')!
  const summary = document.getElementById('included-types')!
  const headers = Array.from(document.querySelectorAll<HTMLElement>('#starting-power .player-slot'))
  const totals = headers.map(() => {
    const total = document.createElement('b')
    document.getElementById('fleet-totals')!.append(total)
    return total
  })
  const rows = match.scenario.types.map(({ name }) => {
    const row = document.createElement('div')
    row.className = 'fleet-row'
    const label = document.createElement('span')
    const path = shipPaths[name]
    if (path) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '-56 -56 112 112')
      svg.setAttribute('aria-hidden', 'true')
      const hull = document.createElementNS(svg.namespaceURI, 'path')
      hull.setAttribute('d', path)
      svg.append(hull)
      label.append(svg)
    }
    label.append(name)
    row.append(label)
    function field(title: string, min: number, max: number) {
      const input = document.createElement('input')
      input.type = 'number'
      input.required = true
      input.min = String(min)
      input.max = String(max)
      input.setAttribute('aria-label', name + ' ' + title)
      row.append(input)
      return input
    }
    const all = field('all players', 0, scenarioLimits.ships)
    all.required = false
    all.placeholder = '—'
    all.className = 'shared-count'
    const counts = headers.map((header) => {
      const input = field(header.textContent! + ' count', 0, scenarioLimits.ships)
      input.oninput = () => {
        syncAll()
        update()
      }
      return input
    })
    function syncAll() {
      const first = counts[0].valueAsNumber
      all.value = counts.every(input => input.valueAsNumber === first) ? String(first) : ''
    }
    all.oninput = () => {
      if (!all.value && !all.validity.badInput) return
      for (const input of counts) input.value = all.value
      update()
    }
    all.onblur = syncAll
    const energy = field('starting energy', 0, scenarioLimits.energy)
    const maxCharge = field('laser capacity', 1, scenarioLimits.charge)
    list.append(row)
    return { name, counts, syncAll, energy, maxCharge }
  })

  function update() {
    totals.forEach((element, slot) => {
      const fields = rows.map(row => row.counts[slot])
      const total = fields.reduce((sum, input) => sum + input.valueAsNumber, 0)
      const valid = fields.every(input => input.validity.valid)
      element.textContent = valid ? String(total) : '—'
      element.classList.toggle('invalid', !valid || total > scenarioLimits.ships)
    })
    summary.textContent = totals.some(t => t.classList.contains('invalid'))
      ? `Choose 0–${scenarioLimits.ships} ships per player.`
      : totals.every(t => t.textContent === '0') ? 'Add at least one ship across all players.' : ''
    summary.hidden = !summary.textContent
  }

  return {
    refreshPlayers(players: Player[]) {
      headers.forEach((header, i) => {
        const player = players[i]
        header.title = player.name
        tint(header, player.color)
        for (const row of rows) {
          row.counts[i].title = player.name + ' · ' + row.name
          row.counts[i].setAttribute('aria-label', row.name + ' P' + (i + 1) + ' count for ' + player.name)
        }
      })
    },
    fill({ types }: ScenarioSettings) {
      rows.forEach((row, i) => {
        row.counts.forEach((input, slot) => { input.valueAsNumber = shipCount(types[i], slot) })
        row.syncAll()
        row.energy.valueAsNumber = types[i].energy
        row.maxCharge.valueAsNumber = types[i].maxCharge
      })
      update()
    },
    read: () => ({ types: rows.map(row => {
      const counts = row.counts.map(input => input.valueAsNumber)
      return {
        name: row.name, count: counts.every(n => n === counts[0]) ? counts[0] : counts,
        energy: row.energy.valueAsNumber, maxCharge: row.maxCharge.valueAsNumber,
      }
    }) }),
  }
}
