import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import type { State } from '../src/simulation/state'
const server = createServer(async (req, res) => {
  const file = req.url === '/arena/' ? 'index.html' : req.url?.match(/^\/arena\/(assets\/[\w.-]+)$/)?.[1]
  try {
    if (!file) throw Error()
    const data = await readFile('dist/' + file)
    res.setHeader(
      'content-type',
      file.endsWith('html') ? 'text/html' : file.endsWith('css') ? 'text/css' : 'text/javascript',
    )
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('response', (r) => {
    if (!r.ok()) errors.push(r.url())
  })
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/arena/'
  const shot = (name: string) => page.screenshot({ path: '/tmp/fleet-' + name + '.png' })
  const key = (k: string) => page.keyboard.press(k)
  const state = async () =>
    JSON.parse(await page.evaluate(() => Reflect.get(window, 'render_game_to_text')())) as State & {
      owner: string
      selected: string[]
      notice: string
      mode: string
      paused: boolean
      t: number
      replay: boolean
    }
  const command = async (s: string) => {
    await page.fill('#command', s)
    await key('Enter')
  }
  const advance = (ms: number) => page.evaluate((n) => Reflect.get(window, 'advanceTime')(n), ms)
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (at) {
      document.body.dataset.sounds = String(Number(document.body.dataset.sounds ?? 0) + 1)
      start.call(this, at)
    }
  })
  await page.goto(url)
  await shot('setup')
  if (process.argv.includes('--watch')) {
    await key('Enter')
    for (let i = 0; i < 70; i++) {
      await page.waitForTimeout(360)
      await shot('watch' + i)
      if ((await state()).mode === 'results') {
        console.log('Full match', i, (await state()).result)
        break
      }
    }
    assert.equal((await state()).mode, 'results')
  } else {
    await page.clock.install()
    await page.clock.pauseAt(new Date(Date.now() + 1000))
    await key('Enter')
    for (const k of ['1', 'c', 'p', ']', ']', 'g', 'Shift+Digit2', 'q', '2']) await key(k)
    assert.ok((await state()).selected.includes('A2'))
    await key('/')
    await page.fill('#command', 'selected coh')
    await key('Tab')
    assert.equal(await page.inputValue('#command'), 'selected cohesion ')
    await page.keyboard.type('85')
    await key('Enter')
    await key('ArrowUp')
    assert.equal(await page.inputValue('#command'), 'selected cohesion 85')
    await key('Escape')
    await key('Space')
    assert.ok((await state()).paused)
    await command('ship A2 strategy lifeline')
    assert.match((await state()).notice, /Pending/)
    await key('Escape')
    await key('.')
    const a = await state()
    assert.equal(a.tick, 1)
    assert.equal(a.ships.find((u) => u.id === 'A2')?.policy.strategy, 'lifeline')
    assert.equal(a.fleets.A.policy.strategy, 'phalanx')
    await key('Space')
    await command('fleet B auto')
    assert.match((await state()).notice, /Take command/)
    await command('selected aggression 101')
    assert.match((await state()).notice, /Invalid/)
    await command('select A2')
    await shot('play')
    await page.setViewportSize({ width: 1920, height: 1080 })
    await shot('wide')
    await page.setViewportSize({ width: 390, height: 844 })
    await shot('narrow')
    for (const id of ['canvas', '#command']) {
      const box = await page.locator(id).boundingBox()
      assert.ok(box && box.y + box.height <= 844 && box.width > 0)
    }
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.fill('#command', 'select A')
    await advance(12000)
    assert.equal(await page.inputValue('#command'), 'select A')
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'command')
    const live = (await state()).ships.map((u) => u.id)
    for (const x of await page.locator('#suggestions button').allTextContents())
      if (/^select A\d/.test(x)) assert.ok(live.includes(x.split(' ')[1]))
    await advance(90000)
    const end = await state()
    assert.equal(end.mode, 'results')
    await shot('end')
    await page.locator('#exact').evaluate((b: HTMLButtonElement) => b.click())
    await command('control B')
    assert.match((await state()).notice, /Read-only/)
    await command('speed 4')
    await advance(16000)
    const replay = await state()
    assert.equal(replay.result, end.result)
    assert.equal(replay.tick, end.tick)
    assert.deepEqual(replay.ships, end.ships)
    await page.locator('#same').evaluate((b: HTMLButtonElement) => b.click())
    await advance(1450)
    await shot('move1')
    await advance(130)
    await shot('move2')
    await key('Space')
    const frozen = await state()
    assert.ok(frozen.t > 0.5)
    await advance(3000)
    assert.deepEqual(await state(), frozen)
    await key('.')
    assert.equal((await state()).tick, 1)
    await key('Space')
    await advance(1060)
    await key('Space')
    await shot('beam')
    const beam = await state()
    assert.equal(beam.tick, 2)
    await advance(500)
    assert.deepEqual(await state(), beam)
    await key('Space')
    await advance(190)
    await key('+')
    await shot('impact')
    await page.locator('#sound').evaluate((b: HTMLButtonElement) => b.click())
    assert.equal(await page.textContent('#sound'), 'Muted')
    const sounds = await page.getAttribute('body', 'data-sounds')
    assert.ok(Number(sounds) > 0)
    await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }))
    const hidden = await state()
    await advance(3000)
    assert.deepEqual(await state(), hidden)
    await page.evaluate(() => Reflect.deleteProperty(document, 'hidden'))
    await advance(90000)
    await page.locator('#new').evaluate((b: HTMLButtonElement) => b.click())
    assert.equal((await state()).owner, '')
    assert.equal((await state()).tick, 0)
    assert.equal(await page.getAttribute('body', 'data-sounds'), sounds)
    await page.goto(url)
    await page.fill('#players', '6')
    await page.fill('#ships', '10')
    await page.locator('#advanced').evaluate((d: HTMLDetailsElement) => (d.open = true))
    await page.selectOption('#surplus', 'refund')
    await page.selectOption('#adaptive', 'adaptive')
    await page.selectOption('#commander', 'A')
    await page.selectOption('#styleA', 'phalanx')
    await page.locator('#start').evaluate((b: HTMLButtonElement) => b.click())
    assert.equal((await state()).ships.length, 60)
    assert.equal((await state()).owner, 'A')
    assert.equal((await state()).fleets.A.doctrine, 'phalanx')
    await advance(1190)
    await shot('dense')
    await page
      .locator('[data-cmd="select A2"]')
      .first()
      .evaluate((b: HTMLButtonElement) => b.click())
    assert.deepEqual((await state()).selected, ['A2'])
    await key('?')
    assert.ok(await page.isVisible('dialog'))
  }
  assert.deepEqual(errors, [])
  console.log('Browser passed', url)
} finally {
  await browser.close()
  server.close()
}
