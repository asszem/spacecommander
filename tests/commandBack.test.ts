import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, fresh } from '../src/simulation/sandbox'
import { CommandBack } from '../src/ui/commandBack'

test('Escape preserves typed parents, selections and earlier orders', () => {
  const run = new Run(fresh())
  const back = new CommandBack()
  run.fleet[0].name = 'Red Falcon'
  for (const path of [
    ['s1,s2NT', 's1,s2N', 's1,s2', ''],
    ['S1NTW, S2NTE', 'S1NTW, S2NT', 'S1NTW, S2N', 'S1NTW, S2', 'S1NTW, ', 'S1NTW'],
    ['SRed Falcon NT', 'SRed Falcon N', 'SRed Falcon'],
    ['S1S2MCreate group G5', 'S1S2MCreate group', 'S1S2M', 'S1S2'],
    ['G1G2 Management Combine', 'G1G2 Management', 'G1G2'],
    ['S1MNBlue Wing', 'S1MN', 'S1M'],
    ['!S1 Nav Tra Hex 42', '!S1 Nav Tra Hex', '!S1 Nav Tra', '!S1 Nav', '!S1'],
    ['S1WFP30H42', 'S1WFP30H', 'S1WFP30', 'S1WFP', 'S1WF'],
    ['S1WFH42P30', 'S1WFH42P', 'S1WFH42', 'S1WFH', 'S1WF', 'S1W'],
    ['S1NQ2Delete', 'S1NQ2', 'S1NQ', 'S1N'],
    ['S1NQ2Sw1', 'S1NQ2Sw', 'S1NQ2', 'S1NQ', 'S1N'],
    ['XO Help Ship', 'XO Help', 'XO', ''],
    ['A1 Wait 5s', 'A1 Wait', 'A1', ''],
  ]) {
    for (let i = 1; i < path.length; i++)
      assert.equal(back.back(path[i - 1], run, ''), path[i], path[i - 1])
  }
})
