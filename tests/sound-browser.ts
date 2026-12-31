import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import { samples } from '../src/audio/samples'
import { fresh } from '../src/simulation/sandbox'

export async function soundBrowser(page: Page, url: string) {
  // Observe real Web Audio nodes without adding a test API to the game.
  await page.addInitScript(
    (layout) => {
      if (!localStorage.getItem('space-commander.navigation.v1'))
        localStorage.setItem('space-commander.navigation.v1', JSON.stringify(layout))
      const loops: GainNode[] = []
      const effects: number[] = []
      const createGain = AudioContext.prototype.createGain
      AudioContext.prototype.createGain = function () {
        const gain = createGain.call(this)
        loops.push(gain)
        return gain
      }
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (!this.loop) effects.push(this.buffer!.length)
        start.apply(this, args)
      }
      Object.assign(window, {
        playback() {
          return {
            duck: loops[2]?.gain.value,
            state: loops[0]?.context.state,
            layers: loops.slice(1, 2).map((node) => node.gain.value > 0.5),
            effects,
          }
        },
      })
    },
    { ...fresh(), rocks: [90], objectIds: ['O1'] },
  )
  await page.goto(url)
  const sound = page.getByRole('switch', { name: 'Sound' })
  const input = page.locator('#command')
  const playback = async () =>
    page.evaluate(() => Reflect.get(window, 'playback')()) as Promise<{
      state?: string
      layers: boolean[]
      effects: number[]
    }>
  const mix = (expected: boolean[]) =>
    page.waitForFunction(
      (expected) => JSON.stringify(Reflect.get(window, 'playback')().layers) === JSON.stringify(expected),
      expected,
      { timeout: 3000 },
    )
  const send = async (command: string) => {
    await input.fill(command)
    await input.press('Enter')
    await page.evaluate(() => Reflect.get(window, 'advanceTime')(450))
  }
  assert.equal(await sound.isChecked(), false)
  assert.equal((await playback()).state, undefined)
  const music = page.getByRole('switch', { name: 'Music' })
  assert.equal(await music.isChecked(), false)
  assert.ok(await page.locator('#music + #sound').isVisible())
  assert.ok(await music.locator('.mute').isVisible())
  await page.locator('header').screenshot({ path: '/tmp/vim-music-muted.png' })
  await sound.press('Space')
  assert.deepEqual((await playback()).layers, [])
  await music.press('Space')
  assert.ok(await music.locator('.mute').isHidden())
  await mix([true])
  await page.locator('header').screenshot({ path: '/tmp/vim-sound-header.png' })
  await send('S1WF5TO1')
  await send('S1WF5TO1')
  assert.ok(await page.locator('#kavics img').evaluate((img: HTMLImageElement) => img.naturalWidth > 0))
  await page.click('#kavics')
  assert.ok(await page.locator('#kavics svg').isVisible())
  assert.ok(await page.locator('#kavics img').isHidden())
  await send('S1WF5TO1')
  await send('S1WF5TO1')
  await send('S1NTDW3')
  await mix([true])
  await input.press('Shift+Space')
  await mix([false])
  const bank = samples()
  const { effects } = await playback()
  assert.ok(effects.includes(bank.chat.length))
  const shots = effects.filter((length) => length !== bank.chat.length)
  assert.equal(shots.length, 4)
  assert.equal(shots[0], shots[1])
  assert.notEqual(shots[2], shots[3])
  for (const [i, length] of shots.entries())
    assert.ok((i < 2 ? bank.lasers : bank.squeaks).some((clip) => clip.length === length))
  await music.click()
  await sound.click()
  await page.waitForFunction(() => Reflect.get(window, 'playback')().state === 'suspended')
  await input.press('Shift+Space')
  await send('S1 Status')
  assert.deepEqual((await playback()).effects, effects)
  await music.click()
  await mix([true])
  await send('S1 Status')
  assert.deepEqual((await playback()).effects, effects)
  await sound.click()
  await page.reload()
  assert.equal(await music.isChecked(), true)
  assert.equal(await sound.isChecked(), true)
  assert.equal((await playback()).state, undefined)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => Reflect.get(window, 'playback')().state === 'running')

  await page.goto(url + 'sound-test.html')
  const buttons = page.locator('section button')
  assert.equal(await buttons.count(), 13)
  for (const button of await buttons.all()) {
    await button.press('Enter')
    assert.equal(await page.locator('output').textContent(), await button.textContent())
  }
  assert.equal((await playback()).effects.length, 13)
  await page.getByRole('slider').press('End')
  await mix([true])
  await page.getByText('1.00 intensity · 170 BPM').waitFor({ timeout: 3000 })
  await page.getByRole('button', { name: 'Destroyer explosion' }).click()
  await page.waitForFunction(() => Reflect.get(window, 'playback')().duck < 0.5)
  await page.waitForFunction(() => Reflect.get(window, 'playback')().duck > 0.95)
  await page.getByRole('button', { name: 'Pause music' }).click()
  await mix([false])
  await page.getByRole('button', { name: 'Play music' }).click()
  await mix([true])
  await page.getByRole('button', { name: 'Stop all' }).click()
  await mix([false])
}
