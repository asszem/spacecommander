import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { cells, width, height } from '../src/board'

export async function centeredGame(page: Page) {
  await page.click('#new')
  await page.locator('canvas').press('Enter')
  await page.click('#close-setup')
  await page.click('#execute')
}

export async function setupBrowser(page: Page) {
  const state = () => page.evaluate(() => JSON.parse(Reflect.get(window, 'render_game_to_text')()))
  const input = page.locator('#command')
  const cards = page.locator('#roster > div')
  const board = page.locator('canvas')
  const point = async (i: number) => {
    const rect = (await board.boundingBox())!
    const scale = Math.min((rect.width - 10) / width, (rect.height - 10) / height)
    return [
      rect.x + rect.width / 2 + (cells[i].x - width / 2) * scale,
      rect.y + rect.height / 2 + (cells[i].y - height / 2) * scale,
    ] as const
  }
  const clickHex = async (i: number, button: 'left' | 'right' = 'left') =>
    page.mouse.click(...(await point(i)), { button })
  const drag = async (from: number, to: number) => {
    await page.mouse.move(...(await point(from)))
    await page.mouse.down()
    await page.mouse.move(...(await point(to)), { steps: 6 })
    await page.mouse.up()
  }
  await input.fill('S1 NT')
  await page.keyboard.press('Alt+h')
  const originalOverlay = (await state()).overlay
  await page.click('#players')
  assert.equal((await state()).overlay, 0)
  assert.equal(await page.locator('#setup-help button, #setup-help input').count(), 0)
  const frozen = await state()
  await page.keyboard.press('Shift+Space')
  await page.evaluate(() => Reflect.get(window, 'advanceTime')(3000))
  assert.equal((await state()).time, frozen.time)
  await page.keyboard.press('Escape')
  assert.equal(await input.inputValue(), 'S1 NT')
  assert.equal((await state()).overlay, originalOverlay)
  await page.keyboard.press('Alt+h')
  assert.equal((await state()).phase, 'paused')
  assert.match(
    await page.locator('#chat article').last().innerText(),
    /First Officer.*game is paused.*Resume.*Shift\+Space/s,
  )
  await page.click('#new')
  assert.equal((await state()).ships.length, 0)
  assert.equal(await cards.count(), 4)
  assert.deepEqual(
    await cards
      .locator('input[type=text]')
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLInputElement).value)),
    ['Bram', 'Ozzel', 'Piett', 'Pickard'],
  )
  assert.equal(await cards.first().getByRole('radio').count(), 8)
  assert.equal(await page.locator('#setup input[type=color]').count(), 0)
  assert.doesNotMatch(await page.innerText('#setup h2'), /Paused/)
  const palette = cards.first().getByRole('radio')
  await palette.first().press('ArrowRight')
  assert.ok(await palette.nth(1).isChecked())
  await palette.nth(1).press('ArrowLeft')
  assert.ok(await palette.first().isChecked())
  assert.ok(await cards.first().getByRole('switch').isDisabled())
  await clickHex(10)
  assert.equal(await page.locator('.runaway-pointer').count(), 0)
  await clickHex(11)
  await cards.nth(1).getByRole('switch').click()
  await cards.nth(1).locator('button').click()
  await clickHex(9)
  await clickHex(10, 'right')
  assert.equal((await state()).ships.length, 2)
  await clickHex(12)
  await page.click('#asteroids')
  await clickHex(13)
  assert.deepEqual((await state()).rocks, [13])
  await cards.first().locator('button').click()
  await clickHex(13, 'right')
  await page.click('#asteroids')
  await clickHex(14)
  await drag(9, 11)
  assert.deepEqual(
    (await state()).ships.map((s: { i: number }) => s.i),
    [11, 9, 12],
  )
  await drag(9, 22)
  assert.deepEqual(
    (await state()).ships.map((s: { i: number }) => s.i),
    [11, 22, 12],
  )
  await cards.first().locator('button').click()
  await drag(14, 17)
  assert.deepEqual((await state()).rocks, [17])
  await page.mouse.move(...(await point(35)))
  await page.screenshot({ path: '/tmp/011-preview.png' })
  await board.focus()
  await board.press('Enter')
  await board.press('Enter')
  await board.press('ArrowRight')
  await board.press('Enter')
  assert.equal((await state()).ships.at(-1).i, 36)
  await board.press('Delete')
  await page.locator('#setup').screenshot({ path: '/tmp/011-setup.png' })
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 1024, height: 600 })
  assert.ok(await page.locator('#setup').evaluate((node) => node.scrollWidth <= node.clientWidth))
  await page.screenshot({ path: '/tmp/011-narrow.png' })
  await page.click('#close-setup')
  await page.setViewportSize(size)
  await page.reload()
  assert.deepEqual(
    (await state()).ships.map((s: { i: number }) => s.i),
    [11, 22, 12],
  )
  assert.deepEqual((await state()).rocks, [17])
  await page.mouse.move(0, 0)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}
