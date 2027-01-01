import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { encodeRun } from '../src/simulation/navigationSave'
import { vectorEncounter } from './vectorEncounter'

export async function vectorBrowser(page: Page, url: string) {
  const run = vectorEncounter()
  await page.goto(url)
  await page.evaluate(
    ({ layout, data }) => {
      localStorage.setItem('space-commander.navigation.v1', layout)
      localStorage.setItem('space-commander.run.v1', data)
    },
    { layout: JSON.stringify(run.layout), data: encodeRun(run) },
  )
  await page.reload()
  const canvas = page.locator('canvas')
  await page.locator('#command').fill('G1WFC1P1')
  await canvas.screenshot({ path: '/tmp/vector-target.png' })
  await page.click('#spectator')
  const advance = async (units: number) =>
    page.evaluate((n) => {
      const button = document.getElementById('execute')!
      button.click()
      Reflect.get(window, 'advanceTime')(60 * n)
      button.click()
      return JSON.parse(Reflect.get(window, 'render_game_to_text')())
    }, units)
  const tracking = await advance(550)
  assert.equal(tracking.player, null)
  assert.equal(tracking.time, 550)
  assert.equal(tracking.overlay, 0)
  assert.equal(tracking.beams, 0)
  await canvas.screenshot({ path: '/tmp/vector-tracking.png' })
  assert.equal((await advance(90)).beams, 0)
  await canvas.screenshot({ path: '/tmp/vector-commit.png' })
  assert.equal((await advance(460)).beams, 3)
  await canvas.screenshot({ path: '/tmp/vector-volley.png' })
}
