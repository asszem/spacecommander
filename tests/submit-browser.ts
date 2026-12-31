import type { Locator } from 'playwright'

// These scenarios compare frozen canvas pixels across commands. Resume, submit
// and pause in one browser task so no animation frame advances the board.
export async function submitLive(input: Locator, key = 'Enter') {
  const submitted = await input.evaluate((field: HTMLInputElement, key) => {
    if (
      !document.body.classList.contains('paused') ||
      /(^|,)\s*e(xecute)?\s*$/i.test(field.value) ||
      (key !== 'Shift+Enter' && !document.getElementById('command-ready')?.textContent)
    )
      return false
    const playback = document.getElementById('execute')!
    playback.click()
    if (key === 'Shift+Enter')
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }))
    else field.form!.requestSubmit()
    playback.click()
    return true
  }, key)
  if (!submitted) await input.press(key)
}
