import { submitLive } from './submit-browser'
import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { view } from '../src/config'
import { parse } from '../src/commands/sandbox'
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
    await submitLive(input)
    if (await input.inputValue()) await input.press('Shift+Escape')
    assert.equal(await input.inputValue(), '', raw)
  }
  async function step(n: number) {
    await send('E')
    await page.evaluate((n) => Reflect.get(window, 'advanceTime')(n * 60), n)
    await input.press('Shift+Space')
    assert.equal((await state()).phase, 'paused')
  }
  await input.fill('')
  const boardImage = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const plain = await boardImage()
  await input.press('o')
  assert.ok(await boardImage() !== plain)
  await input.press('Escape')
  assert.equal(await input.inputValue(), '')
  assert.ok(await boardImage() === plain)
  await input.fill('S1NT')
  const board = await import('../src/board')
  const box = (await page.locator('canvas').boundingBox())!
  const z = Math.min((box.width - 10) / board.width, (box.height - 10) / board.height)
  const redAt = async (x: number, y: number, radius: number) =>
    page.locator('canvas').evaluate(
      (canvas: HTMLCanvasElement, { x, y, radius }) => {
        const ratio = canvas.width / canvas.clientWidth
        const pixels = canvas
          .getContext('2d')!
          .getImageData(
            (x - radius) * ratio,
            (y - radius) * ratio,
            2 * radius * ratio,
            2 * radius * ratio,
          ).data
        return pixels.some((red, i) => i % 4 === 0 && red > 210 && pixels[i + 1] < 95 && pixels[i + 2] < 110)
      },
      {
        x: box.width / 2 + (x - board.width / 2) * z,
        y: box.height / 2 + (y - board.height / 2) * z,
        radius: radius * z,
      },
    )
  await input.press('Shift+Escape')
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape')
    assert.ok(await input.evaluate((node) => node === document.activeElement))
  }
  const source = run.fleet[0].p
  for (const [command, index] of [
    ['S1WFTO1', 85],
    ['S1WFH42P', 41],
  ] as const) {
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
  for (const [command, amount] of [
    ['wc', ''],
    ['wcmax', ' Maximum'],
    ['wc10%', ' 10%'],
    ['wc10', ' 10'],
  ]) {
    await input.fill('S1' + command)
    assert.ok(
      (await page.innerText('#hint')).includes('Weapons Charge to' + amount),
      await page.innerText('#hint'),
    )
  }
  assert.match(await page.innerText('#hint'), /vent 10 excess energy/)
  await send('S1WC10')
  await step(2100)
  await page.reload()
  assert.equal((await state()).ships[0].charge, 10)
  for (const command of ['S1WQ', 'Ship1 Weapons Queue', 'S1 Weap Que']) {
    await input.fill(command)
    assert.deepEqual(await page.locator('.command-preview .trail-item').allTextContents(), [
      'S1',
      'Weapons',
      'Queue',
    ])
  }
  await send('S1WQ')
  await page
    .locator('#chat article')
    .filter({ hasText: /10 stored/ })
    .first()
    .waitFor()
  await input.fill('S1WD')
  assert.deepEqual(await page.locator('#hint .missing').allTextContents(), ['All', '50%', '10'])
  await send('S1WD50%')
  assert.equal((await state()).ships[0].charge, 5)
  await send('S1WD')
  assert.equal((await state()).ships[0].e, 100)
  await input.fill('S1WFH')
  await input.press('Numpad6')
  await input.press('Numpad6')
  assert.equal(await input.inputValue(), 'S1WFH76')
  await input.press('ArrowRight')
  assert.equal(await input.inputValue(), 'S1WFH76')
  await input.fill('S1WFH92P10')
  assert.equal(await page.locator('#command-ready').innerText(), '')
  assert.match(await page.innerText('#hint'), /line of sight/)
  await send('S1WC10')
  await step(2100)
  await input.fill('S1W')
  assert.deepEqual(await page.locator('#hint .missing kbd').allTextContents(), ['F', 'C', 'D', 'Q'])
  await input.press('Tab')
  await input.press('Space')
  assert.equal(await input.inputValue(), 'S1 Weapons Fire ')
  await input.pressSequentially('10T')
  assert.match(await page.innerText('#hint'), /S1 has 10 stored/)
  await input.press('Tab')
  await input.press('Space')
  assert.equal(await input.inputValue(), 'S1 Weapons Fire Power 10 Target S2 ')
  assert.ok(await page.locator('#command-ready').isVisible())
  await input.fill('S1WF10C1')
  assert.match(await page.innerText('#hint'), /Blocked by S2/)
  await input.fill('S1WF10TS2')
  await submitLive(input)
  const tactical = page.locator('#chat article').filter({ hasText: /Ship1 Tactical Officer/i })
  assert.equal(await tactical.count(), 0)
  await step(310)
  assert.equal((await state()).beams, 1)
  assert.equal((await state()).ships[2].shield, 30)
  await page
    .locator('#chat article')
    .filter({ hasText: /Ship1 Tactical Officer.*We fired 10.*0 stored/is })
    .first()
    .waitFor()
  await page
    .locator('#chat article')
    .filter({ hasText: /Watch your fire/ })
    .first()
    .waitFor()
  await page.screenshot({ path: '/tmp/space008-hit.png' })
  await send('S1WCMax')
  await step(700)
  await page.reload()
  const partial = (await state()).ships[0].charge
  assert.ok(partial > 0 && partial < 20)
  await step(4000)
  assert.equal((await state()).ships[0].charge, 20)
  await input.fill('S1WFS2Focus')
  assert.match(await page.innerText('#hint'), /Engines/)
  await input.press('Tab')
  await input.press('Space')
  assert.match(await input.inputValue(), /Engines/i)
  await submitLive(input)
  assert.equal((await state()).ships[0].weapons[0].focus, 'Engines')
  await step(200)
  await page.screenshot({ path: '/tmp/space010-hit.png' })
  for (let i = 0; i < 5; i++) {
    await step(4100)
    await send('S1WFO1')
    await step(800)
  }
  assert.equal((await state()).objects.length, 0)
  await send('Player Anna')
  await send('S1WFC1FR')
  await step(400)
  assert.equal((await state()).ships[1].weapons[0].focus, 'Reactor')
  assert.ok((await state()).ships[1].report)
  await input.press('Shift+Escape')
  const blockedTarget = board.cells[(await state()).ships[0].i]
  assert.ok(await redAt(blockedTarget.x + 0.88, blockedTarget.y, 0.14), 'blocked shot target')
  await send((await state()).ships[1].report + 'F')
  assert.equal((await state()).ships[1].charge, 20)

  // C1 moves off axis after the first shot. Recall must use the current
  // firing angle and charge, just like fresh input and the default F alias.
  const repeat = new Run({ ...fresh(), ms: 60000 })
  repeat.paused = true
  repeat.editPlayer('Anna', '#ffff00')
  repeat.addShip(90, 2)
  repeat.switchTo(2)
  parse(repeat, 'S1NTNE').commit!()
  repeat.switchTo(1)
  await page.evaluate(({ layout, data }) => {
    localStorage.setItem('space-commander.navigation.v1', layout)
    localStorage.setItem('space-commander.run.v1', data)
  }, { layout: JSON.stringify(repeat.layout), data: encodeRun(repeat) })
  await page.reload()
  await send('s1wfftc1')
  assert.equal((await state()).ships[0].weapons[0].target, 'C1')
  await input.press('Shift+Space')
  await page.evaluate(() => Reflect.get(window, 'advanceTime')(300000))
  await input.press('Shift+Space')
  assert.equal((await state()).ships[0].charge, 20)
  assert.notEqual((await state()).ships[1].i, 90)
  await input.press('ArrowUp')
  assert.equal((await input.inputValue()).toLowerCase(), 's1wfftc1')
  for (const command of ['', 's1wfftc1', 's1 fc1']) {
    if (command) {
      await input.press('Shift+Escape')
      await input.pressSequentially(command)
    }
    assert.match((await state()).preview, /Clear to fire/i)
    assert.ok(await page.locator('#command-ready').isVisible())
  }
  await submitLive(input)
  assert.equal((await state()).ships[0].weapons[0].target, 'C1')

  // Two shots resolve in quick succession. Both reports need typing time.
  const combat = new Run({ ...fresh(), ms: 60000 })
  combat.paused = true
  combat.editPlayer('Anna', '#ffff00')
  combat.addShip(90, 2)
  combat.ships[1].shield = 0
  combat.ships[1].hull = 14
  await page.evaluate(({ layout, data }) => {
    localStorage.setItem('space-commander.navigation.v1', layout)
    localStorage.setItem('space-commander.run.v1', data)
  }, { layout: JSON.stringify(combat.layout), data: encodeRun(combat) })
  await page.reload()
  const times = page.evaluate(() => new Promise<number[]>((resolve) => {
    const chat = document.querySelector('#chat')!
    const stamps: number[] = []
    const observer = new MutationObserver(() => {
      const count = [...chat.querySelectorAll('article b')].filter(b => b.textContent === 'Ship1 Tactical Officer').length
      while (stamps.length < count) stamps.push(performance.now())
      if (count >= 2) {
        observer.disconnect()
        resolve(stamps)
      }
    })
    observer.observe(chat, { childList: true })
  }))
  await send('S1WF5TC1')
  await page.waitForTimeout(view.shipReplyDelayMs.max + 20)
  assert.equal(await tactical.count(), 0)
  await input.press('Shift+Space')
  await page.click('#players')
  const frozen = await state()
  await page.evaluate(() => Reflect.get(window, 'advanceTime')(60000))
  assert.deepEqual((await state()).ships, frozen.ships)
  assert.equal((await state()).time, frozen.time)
  await page.keyboard.press('Escape')
  await input.press('Shift+Space')
  await page.evaluate(() => Reflect.get(window, 'advanceTime')(18000))
  await input.press('Shift+Space')
  const remaining = (await state()).ships[0].charge
  await send('S1WFFTC1')
  await input.press('Shift+Space')
  await page.evaluate(() => Reflect.get(window, 'advanceTime')(18000))
  await input.press('Shift+Space')
  await tactical.nth(1).waitFor()
  const deliveryTimes = await times
  assert.ok(deliveryTimes[1] - deliveryTimes[0] >= view.shipReplyDelayMs.min - 5)
  await page.locator('#typing').waitFor({ state: 'hidden' })
  assert.equal(await tactical.count(), 2)
  assert.match(await tactical.nth(1).innerText(), new RegExp('We fired ' + remaining + '.*Contact1 lost.*destroyed.*0 stored', 's'))
  assert.doesNotMatch(await page.innerText('#chat'), /I have ordered/)

}

// H88 and H90 flank Anna's H89. After setup every action is a keystroke.
// Use the game's clock hook only to keep the pauses five ticks apart.
export async function componentEncounter(page: Page) {
  const run = new Run({ ...fresh(), ms: 60000 })
  run.paused = true
  run.editPlayer('Anna', '#ffff00')
  run.addShip(88, 2)
  run.addShip(89)
  await page.evaluate(
    ({ layout, data }) => {
      localStorage.setItem('space-commander.navigation.v1', layout)
      localStorage.setItem('space-commander.run.v1', data)
    },
    { layout: JSON.stringify(run.layout), data: encodeRun(run) },
  )
  await page.reload()
  const state = async () =>
    JSON.parse(await page.evaluate(() => Reflect.get(window, 'render_game_to_text')()))
  const send = async (command: string) => {
    await page.keyboard.type(command)
    if (command === 'G1WFC1FE') {
      assert.match(await page.innerText('.command-preview'), /Focus.*Engines/s)
      assert.ok(await page.locator('.assistant-briefing > .note').first()
        .evaluate(node => node.scrollHeight <= node.clientHeight))
    }
    await submitLive(page.locator('#command'))
    if (await page.locator('#command').inputValue()) await page.keyboard.press('Shift+Escape')
    assert.equal(await page.locator('#command').inputValue(), '', command)
  }
  const volley = async (command: string) => {
    await send(command)
    await page.keyboard.press('Shift+Space')
    await page.evaluate(() => Reflect.get(window, 'advanceTime')(300000))
    await page.keyboard.press('Shift+Space')
    assert.equal((await state()).phase, 'paused')
  }
  await send('G1MAA')
  await volley('S1FFC1')
  assert.deepEqual((await state()).ships[0].queue, ['Follow C1'])
  for (let i = 0; i < 3; i++) await volley('G1WFC1FR')
  for (let i = 0; i < 3; i++) {
    await send('Player Anna')
    const ship = (await state()).ships[1]
    assert.equal(ship.integrity.Reactor, 0)
    if (i === 2) assert.equal(ship.integrity.Engines, 0)
    await send('S1WFC1')
    await send('Player ' + view.playerNames[0])
    await volley('G1WFC1FE')
  }
  await send('Player Anna')
  const ship = (await state()).ships[1]
  assert.equal(ship.e, 0)
  assert.ok(ship.hull > 0)
  await send('S1S')
  await page
    .locator('#chat article dl div')
    .filter({ has: page.locator('dt', { hasText: 'Reactor' }) })
    .filter({ has: page.locator('dd', { hasText: /^0 energy$/ }) })
    .first()
    .waitFor()
  await page.screenshot({ path: '/tmp/space010-shortage.png' })
  await send('Player ' + view.playerNames[0])
  await volley('G1WFC1')
  assert.equal((await state()).ships.length, 2)
  assert.deepEqual((await state()).ships[0].queue, [])
}
