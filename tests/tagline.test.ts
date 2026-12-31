import { test } from 'node:test'
import assert from 'node:assert/strict'
import { view } from '../src/config'
import { pickTagline } from '../src/ui/tagline'

test('tagline draws favor the configured group without repeating the previous line', () => {
  const { taglines, favoriteTaglineCount, favoriteTaglineChance } = view
  const favorites = taglines.slice(0, favoriteTaglineCount)
  for (const previous of taglines) {
    for (const draw of [0, favoriteTaglineChance - 0.001, favoriteTaglineChance, 0.999]) {
      const next = pickTagline(previous, () => draw)
      assert.ok(taglines.includes(next))
      assert.notEqual(next, previous)
      assert.equal(favorites.includes(next), draw < favoriteTaglineChance)
    }
  }
})
