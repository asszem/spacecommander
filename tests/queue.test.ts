import { test } from 'node:test'
import assert from 'node:assert/strict'
import { directPreview } from '../src/commands/comm'
import { parse } from '../src/commands/sandbox'
import { Run, fresh } from '../src/simulation/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { choices } from '../src/ui/completion'
import { navigationDetails } from '../src/ui/navigationDetails'

function send(run: Run, input: string, mode?: 'queue') {
  const draft = parse(run, input)
  assert.ok(draft.commit, input + ' ' + draft.text)
  return draft.commit(mode)
}

function setup(id: string) {
  const run = new Run(fresh())
  if (id === 'G1') send(run, 'G1MAA')
  for (const leg of ['E2', 'W3', 'NE4', 'SW5']) send(run, id + 'NT' + leg)
  return run
}

for (const id of ['S1', 'G1']) {
  test(id + ' queue reports include the new ID, current order, and all later orders', () => {
    const run = setup(id)
    const reply = send(run, id + 'NTH42', 'queue')
    assert.match(reply, /queued this order as NQ5\.\nNQ1 +Travel 2 hexes east.*NQ5 +Travel to H42$/s)
    const list = parse(run, id + 'NQ')
    assert.match(list.commit!(), /^Aye, Captain.*NQ1.*NQ2.*NQ3.*NQ4.*NQ5/s)
    assert.doesNotMatch(list.commit!(), /·/)
    assert.match(navigationDetails(run, list)!, /NQ1.*east.*NQ5.*H42/s)
    assert.match(navigationDetails(run, parse(run, id + 'NQ1'))!, /NQ1.*2 hexes east/)
    assert.match(navigationDetails(run, parse(run, id + 'NQ4'))!, /NQ4.*5 hexes southwest/)
  })

  test(id + ' queue actions accept shortcuts and intermediate prefixes in direct and crew channels', () => {
    const run = setup(id)
    const order = () => (run.operations.get(id) ?? run.fleet[0]).queue.map(o => o.left)
    for (const [label, target] of [['Top', ''], ['Bottom', ''], ['Swap', '1']]) {
      const expected = parse(run, id + ' Navigation Queue 3 ' + label + ' ' + target)
      assert.ok(expected.commit)
      for (let i = 1; i <= label.length; i++) {
        const part = label.slice(0, i).toLowerCase()
        for (const tail of ['nq3' + part + target, 'Nav Que 3 ' + part + ' ' + target]) {
          for (const draft of [parse(run, id + tail), directPreview(run, id, tail)]) {
            assert.ok(draft.commit, tail)
            assert.equal(draft.text, expected.text)
          }
        }
      }
    }
    const swap = parse(run, id + 'NQ3S')
    assert.deepEqual(choices(run, id + 'NQ3S', swap).options.map(o => o.label), ['1', '2', '4'])
    for (const invalid of ['NQ3S', 'NQ3S0', 'NQ3S3', 'NQ3Swap5', 'NQ3S-1', 'NQ3To2', 'WQ3S1', 'NQ2B!'])
      assert.equal(parse(run, id + invalid).commit, undefined, invalid)
    assert.deepEqual(order(), [2, 3, 4, 5])
    send(run, id + 'NQ2B')
    assert.deepEqual(order(), [2, 4, 5, 3])
    send(run, id + 'NQ3SW1')
    assert.deepEqual(order(), [5, 4, 2, 3])
    assert.equal(run.fleet[0].queue[0].left, 5)
    send(run, id + 'NQ1Bott')
    assert.deepEqual(order(), [4, 2, 3, 5])
    const result = send(run, id + 'NQ3T')
    assert.deepEqual(order(), [3, 2, 5])
    assert.equal(run.fleet[0].queue[0].left, 3)
    assert.match(result, /NQ1 +Travel 3 hexes west\nNQ2 +Travel 2 hexes east\nNQ3 +Travel 5 hexes southwest/)
    const restored = decodeRun(encodeRun(run), run.layout)
    assert.equal(send(restored, id + 'NQ'), send(run, id + 'NQ'))
  })
}

test('reordering suspended orders leaves group duty intact', () => {
  const run = setup('S1')
  send(run, 'G1MAA, G1NTE6')
  send(run, 'S1NQ1S3')
  send(run, 'S1NQ2B')
  send(run, 'S1NQ3T')
  assert.deepEqual(run.fleet[0].personal!.queue.map(o => o.left), [5, 2, 3])
  assert.equal(run.fleet[0].queue[0].left, 6)
  send(run, 'G1!')
  assert.deepEqual(run.fleet[0].queue.map(o => o.left), [5, 2, 3])
})

test('moving an active order preserves the remaining distance after a committed step', () => {
  const run = setup('S1')
  const ship = run.fleet[0]
  run.advance(300)
  assert.match(send(run, 'S1NQ1Bottom'), /NQ1 +Travel 3 hexes west.*NQ4 +Travel 1 hex east/s)
  assert.match(parse(run, 'S1NQ1').text, /NQ1 +Travel 3 hexes west/)
  run.advance(ship.action!.at - run.now)
  assert.deepEqual(ship.queue.map(o => o.left), [3, 4, 5, 1])
})

test('a queued weapon order reports its own position and preserves navigation', () => {
  const run = setup('S1')
  run.fleet[0].charge = 0
  send(run, 'S1WC10')
  assert.match(send(run, 'S1WFE', 'queue'), /queued this order as WQ2.*WQ1 +Charge P10.*WQ2 +Fire E/s)
  assert.equal(run.fleet[0].queue.length, 4)
})

test('group members finish only the remaining distance after deferral and reload', () => {
  const run = new Run(fresh())
  send(run, 'G1MAA, G1NTE4, G1NTW1')
  const ship = run.fleet[0]
  const start = ship.p.i
  run.advance(ship.action!.at)
  assert.equal(ship.p.i, start + 1)
  send(run, 'G1NQ1Bottom')
  const restored = decodeRun(encodeRun(run), run.layout)
  restored.advance(15000)
  assert.equal(restored.fleet[0].p.i, start + 3)
  assert.equal(restored.operations.size, 0)
})
