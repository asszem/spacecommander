import assert from 'node:assert/strict'
import test from 'node:test'
import { vimCommand } from '../src/ui/vimCommand'

test('Vim file commands accept every prefix and require an explicit bang to discard', () => {
  for (const [label, button] of [['source', 'restart'], ['quit', ''], ['quit!', 'new'], ['write', 'save-game'], ['edit', 'load-game']]) {
    const bang = label.endsWith('!') ? '!' : ''
    const word = label.replace('!', '')
    for (let n = 1; n <= word.length; n++) {
      const prefix = word.slice(0, n)
      for (const draft of [':' + prefix + bang, ': ' + prefix.toUpperCase() + ' ' + bang]) {
        assert.equal(vimCommand(draft)?.label, ':' + label)
        assert.equal(vimCommand(draft)?.button, button)
      }
    }
  }
  for (const draft of [':', ':history', ':alias', ':q!!', ':w!', ':e!', 'E', 'S1 :q!', ':quit now'])
    assert.equal(vimCommand(draft), undefined)
})
