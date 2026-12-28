import type { Page } from 'playwright'
import assert from 'node:assert/strict'
import { width, height, cells } from '../src/board'
export async function exchangeChecks(page: Page, url: string) {
  await page.goto(url + '?fixture=exchange')
  await page.setViewportSize({ width: 1366, height: 768 })
  const state = async () =>
    JSON.parse(await page.evaluate(() => Reflect.get(window, 'render_game_to_text')()))
  const advance = (ms: number) => page.evaluate((n) => Reflect.get(window, 'advanceTime')(n), ms)
  const click = (s: string) => page.locator(s).evaluate((b: HTMLButtonElement) => b.click())
  const cell = async (i: number) => {
    const r = (await page.locator('canvas').boundingBox())!
    const z = Math.min((r.width - 10) / width, (r.height - 10) / height)
    await page.mouse.click(
      r.x + r.width / 2 + (cells[i].x - width / 2) * z,
      r.y + r.height / 2 + (cells[i].y - height / 2) * z,
    )
  }
  const shot = (id: string) => page.screenshot({ path: '/tmp/exchange-' + id + '.png' })
  await advance(15000)
  assert.equal((await state()).tick, 0)
  await cell(19)
  assert.equal((await state()).kind, 'formation')
  await cell(19)
  assert.deepEqual((await state()).selected, ['A5'])
  await click('#roster button:first-child')
  assert.equal((await state()).selected.length, 10)
  await cell(85)
  await page.keyboard.press('Shift+Space')
  await advance(1490)
  await shot('149')
  const sounds = async () => Number((await page.getAttribute('body', 'data-sounds')) ?? 0)
  const initial = await sounds()
  await advance(10)
  await shot('150')
  assert.equal((await state()).offset, 150)
  assert.equal(await sounds(), initial + 1)
  await advance(2700)
  await shot('420')
  assert.equal(await sounds(), initial + 3)
  await advance(600)
  await click('#pause')
  assert.equal((await state()).offset, 480)
  assert.ok(await page.isVisible('#timeline'))
  const text = await page.innerText('#journal')
  for (const word of ['Brake completed', 'Charging Weapon started', '400 ms', 'damage', 'heal', '880'])
    assert.ok(text.includes(word), text)
  await page.fill('#command', 'A1 recharge energy')
  await page.keyboard.press('Enter')
  assert.equal((await state()).pending[0].tick, 2)
  await shot('expanded')
  await click('#expand')
  await shot('normal')
  await click('#expand')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await shot('wide')
  await click('[data-key=o]')
  await advance(5000)
  assert.equal((await state()).offset, 480)
  assert.ok(await page.isVisible('#overview'))
  await cell(17)
  assert.equal((await state()).kind, 'formation')
  await page.selectOption('#duration', '5')
  await page.keyboard.press('Space')
  await advance(355)
  await shot('551')
  await advance(1595)
  assert.equal((await state()).offset, 870)
  await shot('870')
  assert.equal(await sounds(), initial + 4)
  await advance(650)
  assert.equal((await state()).tick, 1)
  await shot('after-move')
  assert.equal((await state()).kind, 'none')
  await click('[data-key=t]')
  await page.selectOption('#past', '1')
  const before = await state()
  await click('#journal [data-record=A1]')
  assert.deepEqual(await state(), before)
  for (let i = 0; i < 6; i++) await click('#step')
  assert.equal(await page.locator('#past option').count(), 6)
  assert.equal(await page.inputValue('#past'), '')
  await click('#exit')
  await click('#start')
  await click('[data-key=t]')
  assert.equal(await page.locator('#past option').count(), 1)
  await page.selectOption('#planning', '2')
  await page.keyboard.press('Space')
  await advance(2300)
  assert.equal((await state()).phase, 'Command Phase')
  await page.keyboard.press('Space')
  await advance(1800)
  assert.equal((await state()).phase, 'Command Phase')
  await click('#explore')
  await advance(3000)
  await click('#explore')
  assert.equal((await state()).phase, 'Command Phase')
  await advance(200)
  assert.equal((await state()).phase, 'Execution Phase')
  await page.goto(url + '?fixture=interruption')
  await cell(85)
  await page.keyboard.press('Shift+Space')
  await advance(4100)
  await click('#pause')
  assert.match(await page.innerText('#journal'), /Launch scheduled 880 ms/)
  await page.keyboard.press('Shift+Space')
  await click('#tab-timeline')
  await page.selectOption('#past', '1')
  await click('#journal [data-record=A1]')
  assert.match(await page.innerText('#journal'), /Interrupted before launch/)
  await page.setViewportSize({ width: 390, height: 844 })
  await click('#drawer')
  assert.ok(await page.isVisible('#back'))
  await click('#back')
  assert.ok(await page.isVisible('#command'))
}

// Observe live animation frames independently of the deterministic advanceTime tests.
export async function timingChecks(page: Page, url: string) {
  await page.goto(url + '?fixture=exchange')
  await page.click('#execute')
  const frames = await page.evaluate(async () => {
    const start = performance.now() - JSON.parse(Reflect.get(window, 'render_game_to_text')()).offset * 10
    const frames = []
    for (const offset of [150, 420, 550, 870]) {
      while (JSON.parse(Reflect.get(window, 'render_game_to_text')()).offset < offset) {
        if (performance.now() - start > 12000) throw Error('Playback stalled')
        await new Promise(requestAnimationFrame)
      }
      frames.push({
        offset: JSON.parse(Reflect.get(window, 'render_game_to_text')()).offset,
        ms: Math.round(performance.now() - start),
        sounds: Number(document.body.dataset.sounds ?? 0),
        image: document.querySelector('canvas')!.toDataURL(),
      })
    }
    return frames
  })
  const { writeFile } = await import('node:fs/promises')
  for (const [i, { offset, ms, sounds, image }] of frames.entries()) {
    const expected = [150, 420, 550, 870][i]
    console.log({ expected, offset, ms, sounds })
    await writeFile('/tmp/launch-' + expected + '.png', Buffer.from(image.split(',')[1], 'base64'))
    assert.equal(sounds, [1, 3, 3, 4][i])
    assert.ok(Math.abs(ms - expected * 10) < 300)
  }
}
