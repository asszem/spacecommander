import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { view } from '../src/config'

export async function mouseBrowser(page: Page) {
  const board = page.locator('canvas')
  const input = page.locator('#command')
  const pointer = page.locator('.runaway-pointer')
  assert.equal(await page.locator('#restart').innerText(), '↻ Restart game')
  await input.fill('S1')
  await input.blur()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await board.hover()
  assert.equal(await pointer.count(), 0)
  await page.mouse.move(0, 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await board.hover()
  assert.equal(await board.evaluate((el) => getComputedStyle(el).cursor), 'none')
  assert.ok(view.mouseMessages.includes(await page.locator('.mouse-notice').innerText()))
  assert.equal(await pointer.evaluate(el => el.getAnimations()[0].effect?.getTiming().duration), view.mouseFlightMs)
  await pointer.waitFor({ state: 'detached', timeout: view.mouseFlightMs + 2000 })
  assert.ok(await input.evaluate((el) => el === document.activeElement))
  assert.equal(await input.inputValue(), 'S1')
  assert.equal(await board.evaluate((el) => getComputedStyle(el).cursor), 'none')
  await page.mouse.move(0, 0)
  await board.hover()
  if (view.mouseCooldownMs > view.mouseFlightMs + 1000) assert.equal(await pointer.count(), 0)
  await page.mouse.move(0, 0)
  await page.reload()
  await board.hover()
  assert.equal(await pointer.count(), 1)
  await page.mouse.move(0, 0)
  assert.equal(await pointer.count(), 0)
  await page.reload()
  const lights = await board.evaluate((canvas: HTMLCanvasElement) => {
    const advance = Reflect.get(window, 'advanceTime')
    const ctx = canvas.getContext('2d')!
    const rect = canvas.getBoundingClientRect()
    const x = Math.round(canvas.width * .3)
    const y = Math.round(canvas.height * .4)
    advance(20)
    const idle = canvas.toDataURL()
    advance(180)
    const animated = idle !== canvas.toDataURL()
    const before = ctx.getImageData(x - 60, y - 60, 120, 120).data
    canvas.dispatchEvent(new MouseEvent('mousemove', {
      clientX: rect.left + rect.width * .3, clientY: rect.top + rect.height * .4,
    }))
    advance(35)
    const ripple = ctx.getImageData(x - 60, y - 60, 120, 120).data.some((value, i) => value > before[i] + 45)
    return { animated, ripple }
  })
  assert.deepEqual(lights, { animated: true, ripple: true })
  await input.press('Shift+Space')
  const image = () => board.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const frozen = await image()
  await board.hover()
  await page.evaluate(() => Reflect.get(window, 'advanceTime')(2000))
  assert.ok(await image() === frozen, 'paused grid stays frozen even with pointer motion')
  assert.equal(await pointer.count(), 0)
  await page.mouse.move(0, 0)
  await input.press('Shift+Space')
  await page.reload()
}
