import { submitLive } from './submit-browser'
import { centeredGame } from './setup-browser'
import assert from 'node:assert/strict'
import type { Page } from 'playwright'

export async function queueBrowser(page: Page) {
  const input = page.locator('#command')
  const details = page.locator('#hint .note')
  const options = page.locator('#hint .missing')
  const latest = page.locator('aside:has(#typing[hidden]) #chat article:last-child:not(.outgoing)')
  const send = async (command: string, key = 'Enter') => {
    await input.fill(command)
    await submitLive(input, key)
  }
  const queue = () => page.evaluate(() => JSON.parse(Reflect.get(window, 'render_game_to_text')()).ships[0].queue)
  await centeredGame(page)
  await input.press('Shift+Space')
  for (const [i, command] of ['S1NTE2', 'S1NTW3', 'S1NTH42'].entries()) {
    await send(command, 'Shift+Enter')
    assert.equal(await input.inputValue(), '')
    assert.match(await latest.innerText(), new RegExp('queued this order as NQ' + (i + 1)))
  }
  assert.match(await latest.innerText(), /NQ1 +Travel 2 hexes east.*NQ2 +Travel 3 hexes west.*NQ3 +Travel to H42/s)
  assert.match(await latest.innerText(), /S1NQ1E/)
  assert.doesNotMatch(await latest.innerText(), /Captain,|Ship1NQ/)
  await input.fill('S1NQ')
  assert.match(await details.innerText(), /NQ1.*east.*NQ2.*west.*NQ3.*H42/s)
  await page.locator('aside').screenshot({ path: '/tmp/space-queue.png' })
  await submitLive(input)
  assert.match(await latest.innerText(), /These orders are on hold.*NQ1.*east.*NQ3.*H42/s)
  await input.fill('S1NQ1')
  assert.match(await details.innerText(), /NQ1.*2 hexes east/)
  await input.fill('S1NQ2Sw')
  assert.deepEqual(await options.allTextContents(), ['1', '3'])
  await input.press('Tab')
  await input.press('Space')
  assert.equal(await input.inputValue(), 'S1NQ2S1 ')
  assert.deepEqual(await page.locator('.command-preview .trail-item').allTextContents(),
    ['S1', 'Navigation', 'Queue', '2', 'Swap', '1'])
  await page.locator('aside').screenshot({ path: '/tmp/space-swap.png' })
  await submitLive(input)
  assert.deepEqual(await queue(), ['3 hexes west', '2 hexes east', 'Travel to H42'])
  await send('S1 Navigation Queue 1 Bot')
  assert.deepEqual(await queue(), ['2 hexes east', 'Travel to H42', '3 hexes west'])
  await send('S1C')
  await send('nq3to')
  assert.deepEqual(await queue(), ['3 hexes west', 'Travel to H42'])
  await send('close')
  await send('G1MAA')
  await send('G1NTE4', 'Shift+Enter')
  await send('S1NTW5', 'Shift+Enter')
  assert.match(await latest.innerText(), /queued this order as NQ3.*NQ3.*5 hexes west/s)
  await input.fill('G1NQ1')
  assert.match(await details.innerText(), /NQ1.*4 hexes east/)
  await input.press('Shift+Escape')
}
