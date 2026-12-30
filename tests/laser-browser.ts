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
    await input.press('Shift+Enter')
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
  const redAt = async (x: number, y: number, radius: number) =>
    page.locator('canvas').evaluate((canvas: HTMLCanvasElement, { x, y, radius }) => {
      const ratio = canvas.width / canvas.clientWidth
      const pixels = canvas.getContext('2d')!.getImageData(
        (x - radius) * ratio, (y - radius) * ratio, 2 * radius * ratio, 2 * radius * ratio,
      ).data
      return pixels.some((red, i) => i % 4 === 0 && red > 210 && pixels[i + 1] < 95 && pixels[i + 2] < 110)
    }, {
      x: box.width / 2 + (x - board.width / 2) * z,
      y: box.height / 2 + (y - board.height / 2) * z,
      radius: radius * z,
    })
  await input.press('Shift+Escape')
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape')
    assert.ok(await input.evaluate(node => node === document.activeElement))
  }
  const source = run.fleet[0].p
  for (const [command, index] of [['S1WFTO1', 85], ['S1WFH42P', 41]] as const) {
    const target = board.cells[index]
    await input.fill(command)
    assert.ok(await redAt(target.x + 0.88, target.y, 0.14), command + ' crosshair')
    assert.ok(await redAt((source.x + target.x) / 2, (source.y + target.y) / 2, 0.32), command + ' line')
    await page.locator('canvas').screenshot({ path: '/tmp/space-aim-' + index + '.png' })
    await input.press('Escape')
    if (command.endsWith('P')) {
      assert.equal(await input.inputValue(), 'S1WFH42')
      await input.press('Escape')
    }
    assert.equal(await redAt(target.x + 0.88, target.y, 0.14), false)
  }
  await input.fill('S1NT')
  const cell = board.cells[89]
  await page.mouse.click(
    box.x + box.width / 2 + (cell.x - board.width / 2) * z,
    box.y + box.height / 2 + (cell.y - board.height / 2) * z,
  )
  assert.equal((await input.inputValue()).trim(), 'S1NT Ship2')
  await input.press('Escape')
  for (const [command, amount] of [['wc', ''], ['wcmax', ' Maximum'], ['wc30%', ' 30%'], ['wc30', ' 30']]) {
    await input.fill('S1' + command)
    assert.ok((await page.innerText('#hint')).includes('Weapons Charge to' + amount), await page.innerText('#hint'))
  }
  assert.match(await page.innerText('#hint'), /S1 will use 30 energy, and \d+ will remain\./)
  await send('S1WC30')
  await step(260)
  await page.reload()
  assert.equal((await state()).ships[0].charge, 30)
  for (const command of ['S1WQ', 'Ship1 Weapons Queue', 'S1 Weap Que']) {
    await input.fill(command)
    assert.deepEqual(await page.locator('.command-preview .trail-item').allTextContents(), ['S1', 'Weapons', 'Queue'])
  }
  await send('S1WQ')
  await page.locator('#chat article').filter({ hasText: /30 stored/ }).first().waitFor()
  await input.fill('S1WD')
  assert.deepEqual(await page.locator('#hint .missing').allTextContents(), ['All', '50%', '30'])
  await send('S1WD50%')
  assert.equal((await state()).ships[0].charge, 15)
  await send('S1WD')
  assert.equal((await state()).ships[0].e, 400)
  await input.fill('S1WFH')
  await input.press('Numpad6')
  await input.press('Numpad6')
  assert.equal(await input.inputValue(), 'S1WFH90')
  await input.press('ArrowRight')
  assert.equal(await input.inputValue(), 'S1WFH90')
  await input.fill('S1WFH92P30')
  assert.equal(await page.locator('#command-ready').innerText(), '')
  assert.match(await page.innerText('#hint'), /line of sight/)
  await send('S1WC30')
  await step(260)
  await input.fill('S1W')
  assert.deepEqual(await page.locator('#hint .missing kbd').allTextContents(), ['F', 'C', 'D', 'Q'])
  await input.press('Tab')
  await input.press('Space')
  assert.equal(await input.inputValue(), 'S1 Weapons Fire ')
  await input.pressSequentially('30T')
  assert.match(await page.innerText('#hint'), /S1 has 30 stored/)
  await input.press('Tab')
  assert.equal(await input.inputValue(), 'S1 Weapons Fire Power 30 Target S2 ')
  assert.ok(await page.locator('#command-ready').isVisible())
  await input.fill('S1WF30C1')
  assert.match(await page.innerText('#hint'), /The shot will hit S2 first/)
  await input.press('Enter')
  await page.locator('#chat article').filter({ hasText: /S1 Tactical Officer/i }).first().waitFor()
  await step(330)
  assert.equal((await state()).beams, 1)
  assert.equal((await state()).ships[2].e, 370)
  await page.locator('#chat article').filter({ hasText: /S1 Tactical Officer.*We fired 30.*0 stored/is }).first().waitFor()
  await page.locator('#chat article').filter({ hasText: /Watch your fire/ }).first().waitFor()
  await page.screenshot({ path: '/tmp/space008-hit.png' })
  await send('S1WC100,S1WFO1P100')
  await step(300)
  assert.ok((await state()).ships[0].charge > 0)
  await page.reload()
  assert.ok((await state()).ships[0].charge > 0)
  await send('S1WD')
  assert.equal((await state()).ships[0].e, 370)
  await send('S1WQ1D')
  await send('S1WC100,S1WFO1P100')
  await step(1600)
  assert.equal((await state()).objects.length, 0)
  await send('Player Anna')
  await input.fill('S1WFC1P100%')
  assert.equal(await page.locator('#command-ready').innerText(), '')
  assert.match(await page.innerText('#hint'), /0 stored/)
  await send('S1NTNE3')
  await send('S1WC100,S1WFC1P100')
  await step(400)
  await page.screenshot({ path: '/tmp/space008-moving.png' })
  await step(420)
  assert.ok((await state()).ships[1].report)
  await input.press('Shift+Escape')
  const blockedTarget = board.cells[(await state()).ships[0].i]
  assert.ok(await redAt(blockedTarget.x + 0.88, blockedTarget.y, 0.14), 'blocked shot target')
  await send((await state()).ships[1].report + 'F')
  assert.equal((await state()).ships[1].charge, 100)
}
