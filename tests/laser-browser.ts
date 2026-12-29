import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { fresh, Run } from '../src/simulation/sandbox'
import { encodeRun } from '../src/simulation/navigationSave'

// The browser suite owns a fresh context. Slow playback keeps keystrokes inside the same step.
export async function laserBrowser(page: Page) {
  const run = new Run({ ...fresh(), ms: 60000 })
  run.paused = true
  run.editPlayer('Anna', '#ffff00')
  run.addShip(91, 2)
  run.addShip(89)
  run.layout.rocks.push(85)
  run.layout.objectIds!.push('O1')
  await page.evaluate(
    ({ layout, data }) => {
      localStorage.setItem('space-commander.navigation.v1', layout)
      localStorage.setItem('space-commander.run.v1', data)
    },
    { layout: JSON.stringify(run.layout), data: encodeRun(run) },
  )
  await page.reload()
  const input = page.locator('#command')
  const state = async () =>
    JSON.parse(await page.evaluate(() => Reflect.get(window, 'render_game_to_text')()))
  const send = async (raw: string) => {
    await input.fill(raw)
    await input.press('Enter')
    assert.equal(await input.inputValue(), '', raw)
  }
  async function step(n: number) {
    await send('E')
    await page.evaluate((n) => Reflect.get(window, 'advanceTime')(n * 60), n)
    await input.press('Space')
    assert.equal((await state()).phase, 'paused')
  }
  await input.fill('S1NT')
  const board = await import('../src/board')
  const box = (await page.locator('canvas').boundingBox())!
  const z = Math.min((box.width - 10) / board.width, (box.height - 10) / board.height)
  const cell = board.cells[89]
  await page.mouse.click(
    box.x + box.width / 2 + (cell.x - board.width / 2) * z,
    box.y + box.height / 2 + (cell.y - board.height / 2) * z,
  )
  assert.equal((await input.inputValue()).trim(), 'S1NT Ship2')
  await input.press('Escape')
  await send('S1WCP30')
  await step(260)
  await page.reload()
  assert.equal((await state()).ships[0].charge, 30)
  await send('S1WQ')
  assert.match(await page.innerText('#chat'), /30 stored/)
  await send('S1WD')
  assert.equal((await state()).ships[0].e, 400)
  await input.fill('S1W')
  assert.deepEqual(await page.locator('#hint .missing kbd').allTextContents(), ['F', 'C', 'D', 'Q'])
  await input.press('Tab')
  await input.press('Space')
  assert.equal(await input.inputValue(), 'S1 Weapons Fire ')
  await input.pressSequentially('C1P30')
  assert.match(await page.innerText('#hint'), /First hit: S2/)
  await input.press('Enter')
  await step(330)
  assert.equal((await state()).beams, 1)
  assert.equal((await state()).ships[2].e, 370)
  assert.match(await page.innerText('#chat'), /Watch your fire/)
  await page.screenshot({ path: '/tmp/space008-hit.png' })
  await send('S1WFO1P100')
  await step(300)
  assert.ok((await state()).ships[0].charge > 0)
  await page.reload()
  assert.ok((await state()).ships[0].charge > 0)
  await send('S1WD')
  assert.equal((await state()).ships[0].e, 370)
  await send('S1WFO1P100')
  await step(900)
  assert.equal((await state()).objects.length, 0)
  await send('Player Anna')
  await send('S1WFC1P100%')
  assert.match(await page.innerText('#chat'), /None of us will survive/)
  await send('Player Captain')
  await send('S1WFC1P100%')
  await page.reload()
  await send('A1C')
  await send('Player Anna')
  assert.equal((await state()).ships[1].report, 'A1')
  await send('A1C')
  await send('S1NTNE3')
  await send('S1WFC1P100')
  await step(400)
  await page.screenshot({ path: '/tmp/space008-moving.png' })
  await step(420)
  assert.ok((await state()).ships[1].report)
  await send((await state()).ships[1].report + 'F')
  assert.equal((await state()).ships[1].charge, 100)
}
