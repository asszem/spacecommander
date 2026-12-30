import { directPreview } from '../src/commands/comm'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { choices } from '../src/ui/completion'

function fleet() {
  const run = new Run(fresh())
  run.paused = true
  run.addShip(91)
  parse(run, 'G1MAS1').commit!()
  parse(run, 'G2MAS2').commit!()
  return run
}

function prefixes(word: string, start = 1) {
  return Array.from({ length: word.length - start + 1 }, (_, i) => word.slice(0, i + start))
}

test('direct Comm recognizes every prefix without Tab', () => {
  const run = fleet()
  for (const id of ['S1', 'G1']) {
    for (const word of prefixes('Comm')) {
      for (const input of [(id + word).toLowerCase(), id + ' ' + word]) {
        const draft = parse(run, input)
        assert.equal(draft.comm, id, input)
        assert.equal(choices(run, input, draft).options[0].value, id + ' Comm ', input)
      }
    }
  }
})

test('intermediate prefixes produce the same preview as expanded commands', () => {
  const run = fleet()
  run.ships[0].charge = 10
  const cases: [string, string, string, number?][] = [
    ['', 'Ship', '1S'],
    ['', 'Group', '1S'],
    ['G', 'List', ''],
    ['XO', 'Help', ''],
    ['XO', 'Status', ''],
    ['S1', 'Status', ''],
    ['G1', 'Help', ''],
    ['S1', 'Navigation', 'TE2A'],
    ['S1', 'Management', 'N Blue'],
    ['S1', 'Weapons', 'CP10'],
    ['S1N', 'Travel', 'NE2A'],
    ['S1NT', 'Direction', 'SE2A'],
    ['S1NT', 'Hex', '42A'],
    ['S1NT', 'Target', 'S2A'],
    ['S1N', 'Patrol', 'H42'],
    ['S1N', 'Follow', 'S2'],
    ['S1W', 'Charge', 'P10'],
    ['S1WC', 'Power', '10'],
    ['S1WCP', 'Maximum', ''],
    ['S1W', 'Fire', 'S2P10'],
    ['G1M', 'Remove', 'S1'],
    ['G1M', 'Add', 'S2'],
    ['G1MA', 'All', ''],
    ['G1M', 'Disband', ''],
    ['G1M', 'Combine', 'G2'],
    ['G1MCG2', 'Retain orders', ''],
    ['G1MCG2', 'Clear orders', ''],
    ['S1M', 'Leave group', ''],
    ['G1N', 'Recalculate route', '', 3],
    ['S1NTDE', 'After group orders', ''],
    ['S1NTDN', 'Now, then rejoin', ''],
    ['S1NTNE', 'Leave group', ''],
    ['S1NTH42', 'After group orders', ''],
    ['S1NTH42', 'Leave group', ''],
    ['S1NTH42', 'Now, then rejoin', ''],
  ]
  for (const [before, label, after, start] of cases) {
    const expected = parse(run, [before, label, after].join(' ').trim())
    assert.ok(expected.commit, label)
    for (const word of prefixes(label, start)) {
      for (const space of ['', ' ']) {
        const input = [before, word, after].join(space).trim()
        const actual = parse(run, input)
        assert.ok(actual.commit, input)
        assert.equal(actual.text, expected.text, input)
      }
    }
  }
})

test('travel directions lead to group priorities in direct channels and completion', () => {
  const run = fleet()
  const draft = directPreview(run, 'S1', 'ntde')
  const options = choices(run, 'S1NTDE', draft).options
  assert.deepEqual(options.map(option => option.label), ['After group orders', 'Now, then rejoin', 'Leave group'])
  for (const option of options) {
    const compact = directPreview(run, 'S1', 'ntde' + option.label[0].toLowerCase())
    assert.ok(compact.commit)
    assert.equal(compact.policy, option.label)
    assert.equal(parse(run, option.value).text, compact.text)
  }
  const ambiguous = parse(run, 'S1NTDNo')
  assert.equal(ambiguous.commit, undefined)
  assert.deepEqual(choices(run, 'S1NTDNo', ambiguous).options.map(option => option.label),
    ['Northeast', 'Northwest', 'North'])
  assert.equal(parse(run, 'S1NTDNorth').issuedOrders?.[0].d, 6)
  assert.equal(parse(run, 'S1NTDNE').issuedOrders?.[0].d, 1)
})

test('queue edits and shortcuts preserve their meaning', () => {
  const run = new Run(fresh())
  run.fleet[0].charge = 0
  for (const input of ['S1NTE', 'S1NTW', 'S1WCP10', 'S1WCP20']) parse(run, input).commit!()
  for (const system of ['S1N', 'S1W']) {
    for (const queue of prefixes('Queue')) {
      for (const label of ['Next', 'Execute', 'Delete']) {
        for (const word of prefixes(label)) {
          const input = system + queue + (label === 'Next' ? '' : '2') + word
          assert.ok(parse(run, input).commit, input)
        }
      }
    }
  }
  assert.equal(parse(run, 'S1MNAnna').text, "S1 · Name 'Anna'")
  assert.equal(parse(run, 'S1NTDShip2').commit, undefined)
  assert.equal(parse(run, 'S1NTDirection2').commit, undefined)
})

test('player, contact and rename prefixes preserve names and matching players', () => {
  const run = fleet()
  run.editPlayer('Anna', '#ff8669')
  run.editPlayer('Leo', '#ff2255')
  for (const word of prefixes('Player')) {
    assert.equal(parse(run, word + 'Anna').switchId, 2, word)
    assert.equal(parse(run, word + ' Anna').switchId, 2, word)
  }
  for (const word of prefixes('Contact')) assert.equal(parse(run, word + 'Anna').contactName, 'Anna', word)
  for (const word of prefixes('rename'))
    assert.equal(parse(run, 'Player Grace ' + word).text, 'Rename ' + run.player.name + ' to Grace')
  assert.equal(parse(run, 'PLeo').switchId, 3)
})

test('ambiguous group navigation prefix offers both available options without submitting', () => {
  const run = fleet()
  parse(run, 'G1NTE').commit!()
  parse(run, 'G1NS').commit!()
  const draft = parse(run, 'G1NRe')
  assert.equal(draft.commit, undefined)
  assert.deepEqual(draft.commandOptions?.options, ['Resume', 'Recalculate route'])
  assert.ok(parse(run, 'G1NR').commit)
  assert.ok(parse(run, 'G1NRc').commit)
})

test('membership menus and required destinations follow staged membership', () => {
  const run = fleet()
  parse(run, 'S2ML').commit!()
  const options = (input: string) => parse(run, input).commandOptions?.options
  assert.deepEqual(options('S2M'), ['Name', 'Add to group'])
  assert.deepEqual(options('S1M'), ['Name', 'Leave group', 'Transfer to group'])
  assert.deepEqual(options('S1S2M'), ['Transfer to group', 'Create group', 'Leave group'])
  for (const [before, label, target] of [
    ['S2M', 'Add to group', 'G1'],
    ['S1S2M', 'Transfer to group', 'G2'],
    ['S1S2M', 'Create group', 'G3'],
  ]) {
    for (const prefix of prefixes(label)) {
      for (const input of [before + prefix.replaceAll(' ', '') + target, [before, prefix, target].join(' ').toLowerCase()])
        assert.ok(parse(run, input).commit, input)
    }
  }
  for (const input of ['S2MA', 'S2MAG9', 'S1MT', 'S1S2MC', 'S1S2MCG2'])
    assert.equal(parse(run, input).commit, undefined, input)
  assert.deepEqual(options('S1S2MCG2'), ['G3'])
  assert.deepEqual(run.groups.get('G1')?.members, ['S1'])
  parse(run, 'S1S2MTG2').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, [])
  assert.deepEqual(run.groups.get('G2')?.members, ['S1', 'S2'])
  parse(run, 'S1S2MCG4').commit!()
  assert.deepEqual(run.groups.get('G2')?.members, [])
  assert.deepEqual(run.groups.get('G4')?.members, ['S1', 'S2'])
})

test('direct transfers clear overlapping memberships and group creation preserves Combine shortcuts', () => {
  const run = fleet()
  parse(run, 'G3MAS1').commit!()
  assert.deepEqual(directPreview(run, 'S1', 'MTG').commandOptions?.options, ['G1', 'G2', 'G3'])
  directPreview(run, 'S1', 'MTG2').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, [])
  assert.deepEqual(run.groups.get('G3')?.members, [])
  assert.deepEqual(run.groups.get('G2')?.members, ['S2', 'S1'])
  parse(run, 'G1G2MCreG4').commit!()
  assert.deepEqual(run.groups.get('G4')?.members, ['S1', 'S2'])
  assert.deepEqual(run.groups.get('G2')?.members, [])
})

test('transfer previews creation and stages the destination for later orders', () => {
  const run = fleet()
  const draft = directPreview(run, 'S1', 'MTG9')
  assert.match(draft.text, /G9 will be created/)
  assert.equal(run.groups.has('G9'), false)
  assert.match(draft.commit!(), /formed G9/)
  assert.deepEqual(run.groups.get('G9')?.members, ['S1'])
  assert.deepEqual(run.groups.get('G1')?.members, [])
  assert.doesNotMatch(parse(run, 'S1MTG2').text, /created/)
  parse(run, 'S1S2MTG5, S1ML').commit!()
  assert.deepEqual(run.groups.get('G5')?.members, ['S2'])
})

test('multi-ship Leave accepts prefixes and skips ungrouped ships', () => {
  const run = fleet()
  parse(run, 'S2ML, G3MAS1').commit!()
  for (const prefix of prefixes('Leave group')) {
    for (const input of ['S1S2M' + prefix.replaceAll(' ', ''), 's1 s2 management ' + prefix.toLowerCase()])
      assert.ok(parse(run, input).commit, input)
  }
  assert.equal(parse(run, 'S1S2MLG1').commit, undefined)
  assert.deepEqual(run.groups.get('G1')?.members, ['S1'])
  parse(run, 'S1S2ML').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, [])
  assert.deepEqual(run.groups.get('G3')?.members, [])
  assert.equal(parse(run, 'S1S2ML').commit, undefined)
  assert.deepEqual(parse(run, 'S1S2M').commandOptions?.options, ['Add to group', 'Create group'])
})
