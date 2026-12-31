import test from 'node:test'
import assert from 'node:assert/strict'
import { spokenOrder } from '../src/ui/spokenOrder'

test('spoken navigation preserves recipients, distances and group priority', () => {
  const cases = [
    ['S1, S2 Navigation Travel Direction East 4 Northwest 1', 'S1 and S2, travel 4 hexes east, then 1 hex northwest.'],
    ["G1 'Blue Wing' Navigation Patrol H1 H20", "G1 'Blue Wing', patrol through H1, then H20."],
    ['S1 Navigation Travel Hex 42 Now, then rejoin', 'S1, travel to hex 42 now, then rejoin your group.'],
    ['S1 Navigation Follow C2 Leave group', 'S1, leave your group and follow C2.'],
    ['!S1 Navigation Stop', 'Priority order! S1, stop and hold position.'],
    ['Queued S1 Navigation Travel Direction West', 'S1, queue the following order. Travel 1 hex west.'],
  ]
  for (const [label, expected] of cases) assert.equal(spokenOrder(label).text, expected)
})

test('spoken fire orders keep the target, power and focus together', () => {
  assert.equal(spokenOrder('S1 Follow and Fire Target C1 Power Full Focus Reactor').text,
    'S1, follow C1 and fire one shot at full power. Focus on the reactor.')
  assert.equal(spokenOrder('G2 Weapons Fire Power 50% Hex 42').text,
    'G2, fire on hex 42 with 50% of stored charge.')
  assert.equal(spokenOrder('S1 Weapons Fire Target S2 Power 10').text, 'S1, fire on S2 with 10 energy.')
  assert.equal(spokenOrder('S1 Weapons Charge to Maximum').text, 'S1, charge the laser to maximum.')
  assert.equal(spokenOrder('S1 Weapons Discharge 50%').text, 'S1, discharge 50% of the stored charge.')
})

test('free-form names stay separate from commands and colored IDs', () => {
  assert.deepEqual(spokenOrder("G1 Management Add S1 S2 Name St. John's S2"), {
    text: 'G1, add S1 and S2 to your group and name the group ',
    name: "St. John's S2",
  })
})

test('queue edits, alert replies and crew requests read as instructions', () => {
  const cases = [
    ['S1 Navigation Queue 2 Swap 1', 'S1, swap NQ2 with NQ1.'],
    ['S1 Weapons Queue 2', 'S1, execute WQ2.'],
    ['Alert 2 Wait 5 seconds', 'For A2, wait for clearance and report every 5 seconds.'],
    ['Alert 3 Find Way', 'For A3, find a way around the obstacle.'],
    ['Alert 4 Move C2', 'For A4, move to the new position of C2.'],
    ['S1 Comm', 'S1, open a direct channel.'],
    ['XO Status', 'XO, give me a fleet status report.'],
    ['Execute', 'All stations, execute your orders.'],
  ]
  for (const [label, expected] of cases) assert.equal(spokenOrder(label).text, expected)
})
