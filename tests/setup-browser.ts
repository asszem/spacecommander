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
  const avatars = await cards.locator('img').evaluateAll(nodes => nodes.map(node => (node as HTMLImageElement).src))
  assert.equal(new Set(avatars).size, 4)
  assert.match(avatars[0], /pig2/)
  assert.equal(await page.locator('#close-setup').innerText(), 'Ready')
  assert.deepEqual(
    await cards
      .locator('input[type=text]')
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLInputElement).value)),
    ['Bram', 'Ozzel', 'Piett', 'Pickard'],
  )
  assert.equal(await cards.locator('.swatch[aria-expanded=false]').count(), 4)
  assert.equal(await page.locator('#setup input[type=color]').count(), 0)
  assert.doesNotMatch(await page.innerText('#setup h2'), /Paused/)
  const first = cards.first()
  const second = cards.nth(1)
  const selected = second.locator('button[aria-pressed]')
  const name = second.locator('input')
  const box = (await second.boundingBox())!
  const label = (await name.boundingBox())!
  const chip = (await second.locator('.swatch').boundingBox())!
  assert.ok(label.width < box.width / 3)
  for (const [x, y] of [
    [box.x + 3, box.y + 5],
    [box.x + box.width - 5, box.y + box.height - 5],
    [box.x + 42, box.y + 32],
    [box.x + box.width - 35, box.y + box.height / 2],
    [label.x + label.width + 40, label.y + 10],
    [chip.x + chip.width + 8, chip.y + 10],
  ]) {
    await first.locator('button[aria-pressed]').click()
    await page.mouse.move(x, y)
    assert.equal(await second.evaluate(el => getComputedStyle(el).outlineStyle), 'solid')
    await page.mouse.click(x, y)
    assert.equal(await selected.getAttribute('aria-pressed'), 'true')
  }
  await first.locator('button[aria-pressed]').click()
  await name.click()
  assert.ok((await name.boundingBox())!.width > label.width * 2)
  assert.ok(await name.evaluate(el => document.activeElement === el))
  assert.equal(await selected.getAttribute('aria-pressed'), 'false')
  const palette = second.locator('.swatch')
  await palette.click()
  assert.equal((await name.boundingBox())!.width, label.width)
  assert.equal(await selected.getAttribute('aria-pressed'), 'false')
  assert.ok(await second.locator('span').isHidden())
  assert.equal(await second.locator('.swatches button[title]').count(), 9)
  const original = await palette.getAttribute('aria-label')
  const swatch = second.locator('.swatches button[title]').first()
  await swatch.hover()
  assert.equal(await second.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
  const rect = (await swatch.boundingBox())!
  await page.mouse.move(rect.x + rect.width + 3, rect.y + 10)
  assert.equal(await second.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
  await palette.press('ArrowRight')
  assert.equal(await palette.getAttribute('aria-label'), original)
  await page.keyboard.press('Escape')
  assert.equal(await palette.getAttribute('aria-expanded'), 'false')
  assert.equal(await palette.getAttribute('aria-label'), original)
  await second.locator('span').waitFor({ state: 'visible' })
  assert.equal(await cards.getByRole('switch').count(), 0)
  await drag(24, 27)
  assert.deepEqual((await state()).ships.map((s: { i: number }) => s.i), [24, 25, 26, 27])
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(...(await point(24)))
  await page.mouse.up({ button: 'right' })
  assert.equal((await state()).ships.length, 0)
  const [x, y] = await point(10)
  const origin = () => page.screenshot({ clip: { x: x - 10, y: y - 10, width: 20, height: 20 } })
  const emptyHex = await origin()
  await clickHex(10)
  await page.mouse.down()
  await page.mouse.move(...(await point(11)))
  assert.ok((await origin()).equals(emptyHex), 'drag leaves the original hex visually empty')
  await page.mouse.move(x, y)
  await page.mouse.up()
  assert.equal(await page.locator('.runaway-pointer').count(), 0)
  await clickHex(11)

  await cards.nth(1).locator('button[aria-pressed]').click()
  await clickHex(9)
  await clickHex(10, 'right')
  assert.equal((await state()).ships.length, 2)
  await clickHex(12)
  assert.deepEqual((await state()).ships.map((s: { id: string }) => s.id), ['S6', 'S1', 'S2'])
  await page.click('#asteroids')
  await clickHex(13)
  assert.deepEqual((await state()).rocks, [13])
  await cards.first().locator('button[aria-pressed]').click()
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
  await cards.first().locator('button[aria-pressed]').click()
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
  assert.deepEqual((await state()).ships.map((s: { id: string }) => s.id), ['S6', 'C1', 'C2'])
  await page.setViewportSize(size)
  await page.reload()
  assert.deepEqual(
    (await state()).ships.map((s: { i: number }) => s.i),
    [11, 22, 12],
  )
  assert.deepEqual((await state()).rocks, [17])
  await input.fill('obj')
  const objectTrail = page.locator('#hint .command-preview .trail-item')
  assert.deepEqual(await objectTrail.allTextContents(), ['Object'])
  await input.press('Tab')
  const asteroid = await input.inputValue()
  assert.match(asteroid, /^O\d+$/)
  assert.deepEqual(await objectTrail.allTextContents(), ['Object', asteroid])
  assert.match(await page.innerText('#hint .note'), new RegExp(asteroid + ' as a Potato-class asteroid'))
  await input.fill('object ' + asteroid.slice(1))
  await input.press('Enter')
  assert.equal(await input.inputValue(), asteroid)
  assert.equal((await state()).cursor, 17)
  assert.deepEqual(await page.locator('#orders b').allTextContents(), [
    asteroid, 'H18', String((await state()).asteroidEnergy[0]),
  ])
  const hover = async (i: number) => page.mouse.move(...(await point(i)))
  await input.fill('')
  await input.blur()
  await hover(11)
  assert.equal(await input.inputValue(), 'S6')
  await hover(10)
  await page.mouse.move(0, 0)
  assert.equal(await input.inputValue(), 'S6')
  await page.keyboard.type('NTE2')
  await hover(17)
  await hover(22)
  assert.equal(await input.inputValue(), 'S6NTE2')
  await input.fill('s6')
  await hover(17)
  assert.equal(await input.inputValue(), asteroid)
  await hover(22)
  assert.equal(await input.inputValue(), 'C1')
  await hover(11)
  await clickHex(11)
  assert.equal(await input.inputValue(), 'S6')
  await input.fill('S6S7')
  await hover(17)
  assert.equal(await input.inputValue(), 'S6S7')
  await page.mouse.move(0, 0)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}
