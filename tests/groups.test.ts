import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'

function fleet() {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 20, e: 25 }, { id: 'S3', i: 40, e: 25 })
  return new Run(layout)
}

test('exclusive groups add once, order together and disband independently', () => {
  const run = fleet()
  parse(run, 'g1as2 s3').commit!()
  parse(run, 'g1 add s2,s3').commit!()
  assert.equal(parse(run, 'g4 add all').commit, undefined)
  parse(run, 'g4 add S1').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, ['S2', 'S3'])
  assert.deepEqual(run.groups.get('G4')?.members, ['S1'])
  assert.equal(parse(run, 'g1').sender, 'G1 commander')
  assert.deepEqual(parse(run, 'g1').groupMembers, ['S2', 'S3'])
  assert.deepEqual(parse(run, 'g1 m').groupMembers, ['S2', 'S3'])
  assert.equal(parse(run, 's1').groupMembers, undefined)
  parse(run, 'g1 n Blue Team').commit!()
  const order = parse(run, 'g1mne2')
  assert.equal(order.sender, "G1 'Blue Team' commander")
  order.commit!()
  assert.deepEqual(
    run.ships.map((u) => u.queue.length),
    [0, 1, 1],
  )
  assert.equal(parse(run, 'g d g1').commit, undefined)
  assert.equal(parse(run, 'g1 disband').sender, "G1 'Blue Team' commander")
  parse(run, 'g1 d').commit!()
  assert.deepEqual([...run.groups.keys()], ['G4'])
  assert.equal(parse(run, 'g1 status').commit, undefined)
})

test('drafts and invalid group commands leave the run untouched', () => {
  const run = fleet()
  assert.equal(parse(run, 'g1 add s2,s8').commit, undefined)
  assert.equal(parse(run, 'g1 add all, g1 follow s2').commit, undefined)
  assert.equal(run.groups.size, 0)
  const batch = parse(run, 'g1 add s2,s3, g1 n 12345678901234567890, g1 status')
  assert.equal(run.groups.size, 0)
  batch.commit!()
  assert.equal(parse(run, 'g1 n 123456789012345678901').commit, undefined)
  assert.equal(parse(run, 'g1 status').sender, "G1 '12345678901234567890' commander")
})

test('group membership accepts mixed separators without splitting names or IDs', () => {
  for (const input of ['g1as1s2', 'g1a s1 s2', 'g1as1-s2', 'g1-add-s1-s2', 'g1adds1,s2']) {
    const run = fleet()
    parse(run, input).commit!()
    assert.deepEqual(run.groups.get('G1')?.members, ['S1', 'S2'], input)
    parse(run, 'g1nRed-2B').commit!()
    assert.equal(run.groups.get('G1')?.name, 'Red-2B')
    assert.equal(parse(run, 'g1s').commit!(), parse(run, 'g1 status').commit!())
    parse(run, 'g1d').commit!()
    assert.equal(run.groups.size, 0)
  }
})

test('shortcuts, hyphens and compact commands have equivalent results', () => {
  const run = fleet()
  for (const [short, full] of [
    ['xoh', 'XO help'],
    ['xo-s', 'XO status'],
    ['s1h', 'S1 help'],
    ['s1s', 'S1 status'],
    ['s1-m-ne-3', 'S1 move NE 3'],
    ['s1-f-s2', 'S1 follow S2'],
    ['s1-p-h12-h13', 'S1 patrol H12 H13'],
    ['s1-m-s', 'S1 move south'],
  ]) {
    const draft = parse(run, short)
    assert.ok(draft.commit, short)
    assert.equal(draft.text, parse(run, full).text, short)
  }
})

test('temporary selections deduplicate recipients and end after one order', () => {
  for (const prefix of ['s1s2', 's1 s2', 's1,s2', 's1-s2', 'ship1s2s2']) {
    const run = fleet()
    const draft = parse(run, prefix)
    assert.deepEqual(draft.groupMembers, ['S1', 'S2'])
    assert.equal(draft.commit, undefined)
    parse(run, prefix + 'mne2, s3w').commit!()
    assert.deepEqual(
      run.ships.map((u) => u.queue.map((o) => o.left)),
      [[2], [2], [1]],
    )
    assert.equal(run.groups.size, 0)
  }
})

test('temporary orders validate all recipients and preserve explicit targets', () => {
  const run = fleet()
  assert.equal(parse(run, 's1s8e').commit, undefined)
  assert.equal(parse(run, 's1s2fs2').commit, undefined)
  assert.deepEqual(
    run.ships.map((u) => u.queue.length),
    [0, 0, 0],
  )
  parse(run, 's1,s2fs3').commit!()
  assert.deepEqual(
    run.ships.map((u) => u.queue[0]?.follow),
    ['S3', 'S3', undefined],
  )
  parse(run, 's1s2s2g2a, g2 n Wing').commit!()
  parse(run, 's3 g2 add').commit!()
  assert.deepEqual(run.groups.get('G2'), {
    members: ['S1', 'S2', 'S3'],
    name: 'Wing',
  })
})

test('XO lists named and separate groups as of the list command', () => {
  const run = fleet()
  assert.equal(parse(run, 'g list').commit!(), 'We have no groups, Captain.')
  parse(run, 'g1as1s2, g1n Blue Team, g2as3').commit!()
  for (const command of ['g list', 'gl', 'g-list', 'Group list']) {
    const list = parse(run, command)
    assert.equal(list.sender, 'First Officer (XO)')
    assert.equal(list.commit!(), "G1 'Blue Team' includes S1 and S2.\nG2 includes S3.")
  }
  const batch = parse(run, 'g1d, g list, g2d')
  assert.equal(batch.commit!().split('\n')[1], 'G2 includes S3.')
  assert.equal(parse(run, 'gl').commit!(), 'We have no groups, Captain.')
})

test('commanders explain group changes and acknowledge shared orders once', () => {
  const run = fleet()
  const send = (input: string) => parse(run, input).commit!()
  assert.match(send('s1s2g2a'), /formed G2 with S1 and S2/)
  assert.match(send('g2as3'), /added S3 to G2/)
  assert.match(send('g2as3'), /S3 already belongs to G2/)
  assert.match(send('g2n Wing'), /G2 is now called 'Wing'/)
  for (const id of ['s2', 'g2']) {
    const status = parse(run, id + ' status')
    for (const alias of [id, id + 's']) {
      const request = parse(run, alias)
      assert.equal(request.sender, status.sender)
      assert.deepEqual(request.statusIds, status.statusIds)
      assert.equal(request.commit!(), status.commit!())
    }
  }
  assert.equal(send('g2e').match(/move 1 hex east/g)?.length, 1)
  assert.match(send('g2d'), /disbanded G2.*resume their individual orders/)
  assert.ok(run.ships.every((u) => u.queue.length === 0))
})

test('group creation accepts an optional name after the last ship', () => {
  const run = fleet()
  run.layout.ships.push({id: 'S4', i: 55, e: 25})
  const game = new Run(run.layout)
  const draft = parse(game, 'g1as2s3s4nGroupName')
  assert.equal(draft.sender, "G1 'GroupName' commander")
  assert.equal(game.groups.size, 0)
  draft.commit!()
  assert.deepEqual(game.groups.get('G1'), { name: 'GroupName', members: ['S2', 'S3', 'S4'] })
  parse(game, 'G1rS3').commit!()
  parse(game, 'G2 add S1,S3 name Blue-2 Wing').commit!()
  assert.deepEqual(game.groups.get('G2'), { name: 'Blue-2 Wing', members: ['S1', 'S3'] })
  parse(game, 'G1d,G2d').commit!()
  parse(game, 'g3aallnFleet').commit!()
  assert.equal(game.groups.get('G3')?.name, 'Fleet')
  assert.equal(parse(game, 'g4as1n').commit, undefined)
  assert.equal(parse(game, 'g4as1n123456789012345678901').commit, undefined)
  assert.equal(game.groups.has('G4'), false)
})

test('group addresses match full names and fragments, including compact orders', () => {
  const run = fleet()
  const name = 'András Glorious Army'
  parse(run, 'g1as1n' + name).commit!()
  for (const fragment of ['A', 'An', 'And']) {
    assert.equal(parse(run, 'g' + fragment).commit, undefined)
    assert.equal(parse(run, 'g' + fragment + ' d').commit, undefined)
  }
  assert.equal(parse(run, 'gand').groupChoices?.[0].value, 'G1 ')
  for (const fragment of ['Andr', 'ANDRÁS', 'rás Glo', 'orious', 'Army', name]) {
    const draft = parse(run, 'g' + fragment)
    assert.equal(draft.sender, "G1 'András Glorious Army' commander", fragment)
    assert.deepEqual(draft.groupMembers, ['S1'])
    assert.equal(parse(run, 'g' + fragment + ' status').commit!(), parse(run, 'g1s').commit!())
  }
  parse(run, 'gArmy add s2,s3').commit!()
  parse(run, 'goriousmne2').commit!()
  assert.ok(run.ships.every((ship) => ship.queue.length === 1))
  parse(run, 'gArmy n Blue Wing, gBlue d').commit!()
  assert.equal(run.groups.size, 0)
})

test('group commands take priority and ambiguous fragments require a choice', () => {
  const run = fleet()
  parse(run, 'g1as1nListOne, g2as2nListener').commit!()
  for (const input of ['gl', 'g list', 'Group list'])
    assert.equal(parse(run, input).sender, 'First Officer (XO)')
  const ambiguous = parse(run, 'gList d')
  assert.equal(ambiguous.commit, undefined)
  assert.deepEqual(ambiguous.groupChoices?.map((choice) => choice.value), ['G1 d', 'G2 d'])
  assert.equal(run.groups.size, 2)
  parse(run, 's3gListener add').commit!()
  assert.deepEqual(run.groups.get('G2')?.members, ['S2', 'S3'])
})

test('urgent group and selection orders replace only the recipients’ queues', () => {
  for (const command of ['!G1 m H90', 'g1mh90!', '!S1S2 m H90', 'S1S2 m H90!']) {
    const run = fleet()
    parse(run, 'g1as1s2, S1 E 2, S2 NW, S3 E 2, S3 NW').commit!()
    parse(run, command).commit!()
    for (const ship of run.ships.slice(0, 2)) {
      assert.equal(ship.queue.length, 1, command)
      assert.equal(ship.queue[0].goal?.i, 89)
    }
    assert.equal(run.ships[2].queue.length, 2)
  }
})

test('group move and patrol previews retain each route and submit once', () => {
  const run = fleet()
  parse(run, 'g1as1s2').commit!()
  for (const command of ['g1mh89', 'g1ph89h92']) {
    const draft = parse(run, command)
    assert.equal(draft.batch, undefined)
    assert.deepEqual(draft.memberPreviews?.map((p) => p.u?.id), ['S1', 'S2'])
    for (const member of draft.memberPreviews!) {
      assert.ok(member.route?.some((point) => point.i === 88))
      assert.equal(member.route?.at(-1)?.i, command.includes('p') ? 91 : 88)
    }
  }
  assert.ok(run.ships.every((ship) => !ship.queue.length))
  parse(run, 'g1ph89h92').commit!()
  assert.deepEqual(run.ships.map((ship) => ship.queue.length), [1, 1, 0])
})

test('selected ships can name a group and move with compact distances or destinations', () => {
  const run = fleet()
  parse(run, 's1s2g2anAndrás').commit!()
  assert.deepEqual(run.groups.get('G2'), { members: ['S1', 'S2'], name: 'András' })
  parse(run, 'g3as3').commit!()
  for (const prefix of ['s2', 's1s2', 'g3', 'g2g3']) {
    const move = parse(run, prefix + 'mn3')
    assert.ok(move.commit, move.text)
    assert.equal(move.text, parse(run, prefix + ' m n 3').text)
    const destination = parse(run, prefix + 'm3')
    assert.ok(destination.commit, destination.text)
    assert.deepEqual(destination.cursor, parse(run, prefix + 'mH3').cursor)
  }
  parse(run, 'g2g3me2').commit!()
  parse(run, '!g2g3mn3').commit!()
  for (const ship of run.ships) {
    assert.equal(ship.queue.length, 1)
    assert.equal(ship.queue[0].d, 6)
    assert.equal(ship.queue[0].left, 3)
  }
})

test('urgent group commands clear mixed queues and preserve orders submitted afterwards', () => {
  for (const command of ['G1!mn3', 'G1 ! move N 3', 'g1mn3!', '!g1mn3']) {
    const run = fleet()
    parse(run, 'g1as1s2, g2as3, S1 E, G1 W, G2 NE, S2 NW').commit!()
    const draft = parse(run, command)
    assert.deepEqual(run.ships.map((ship) => ship.queue.length + (ship.personal?.queue.length ?? 0)), [2, 2, 1])
    assert.match(draft.text, /Clears all group and individual orders/)
    assert.match(draft.commit!(), /cleared all group and individual orders for S1 and S2/)
    parse(run, 'S1 E').commit!()
    assert.deepEqual(run.ships.map((ship) => [...ship.queue, ...(ship.personal?.queue ?? [])].map(({ d, left }) => [d, left])), [
      [[6, 3], [0, 1]], [[6, 3]], [[1, 1]],
    ])
  }
})

test('unique command prefixes can be submitted without Tab', () => {
  const run = fleet()
  parse(run, 'g1as1s2').commit!()
  for (const [partial, full] of [
    ['s1sta', 'S1 status'], ['s1he', 'S1 help'], ['s1movne3', 'S1 move NE 3'],
    ['s1pa12', 'S1 patrol H12'], ['s1fos2', 'S1 follow S2'], ['s1mwe3', 'S1 move west 3'],
    ['g1di', 'G1 disband'], ['gli', 'G list'], ['xohg', 'XO help group'],
  ]) {
    const draft = parse(run, partial)
    assert.ok(draft.commit, partial)
    assert.equal(draft.text, parse(run, full).text, partial)
  }
  assert.equal(parse(run, 'S1st').commit, undefined)
})

test('group route prefixes submit directly and held groups retain the resume shortcut', () => {
  const run = fleet()
  parse(run, 'g1as1s2, g1nBlue Fleet, g1ph34').commit!()
  const full = parse(run, 'G1 recalculate route')
  for (const prefix of ['g1r', 'G1 re', 'g1rec', 'g1reca', 'G1rc', 'gBlueR', 'gBluerecalcu']) {
    const draft = parse(run, prefix)
    assert.equal(draft.recognized, full.recognized, prefix)
    assert.match(draft.commit!(), /S1 and S2.*recalculate/, prefix)
  }
  parse(run, 'G1sto').commit!()
  assert.ok(run.ships.slice(0, 2).every((u) => u.held))
  assert.match(parse(run, 'g1rc').commit!(), /no ships/)
  assert.match(parse(run, 'g1r').commit!(), /resume/)
  assert.ok(run.ships.slice(0, 2).every((u) => !u.held))
})

test('a group ! releases the ships to their individual orders', () => {
  const run = fleet()
  parse(run, 'g1as1s2, g2as3, S1 E, G1 W, G2 NE, S2 NW').commit!()
  const lengths = () => run.ships.map((ship) => ship.queue.length + (ship.personal?.queue.length ?? 0))
  const draft = parse(run, 'S2!')
  assert.deepEqual(lengths(), [2, 2, 1])
  assert.match(draft.commit!(), /cancel all orders/)
  assert.deepEqual(lengths(), [2, 0, 1])
  parse(run, 'S2 NW').commit!()
  const group = parse(run, 'G1!')
  assert.deepEqual(lengths(), [2, 1, 1])
  assert.match(group.commit!(), /cancel all group orders/)
  assert.deepEqual(lengths(), [1, 1, 1])
  parse(run, 'G1 E').commit!()
  assert.deepEqual(lengths(), [2, 2, 1])
  parse(run, 'G1 n Blue Team').commit!()
  parse(run, 'GBlue!').commit!()
  assert.deepEqual(lengths(), [1, 1, 1])
})

test('ship names resolve in drafts, compact orders, queues, targets and membership', () => {
  const run = fleet()
  const draft = parse(run, 'S1nRed-2 Falcon, S2 name Blue Star, Sfalconmne3')
  assert.equal(run.ships[0].name, undefined)
  draft.commit!()
  assert.equal(run.ships[0].name, 'Red-2 Falcon')
  assert.equal(run.ships[0].queue[0].left, 3)
  assert.equal(parse(run, 'Ship Red-2 Falcon').sender, "S1 'Red-2 Falcon' Bridge")
  parse(run, 'SFALConq1d').commit!()
  assert.equal(run.ships[0].queue.length, 0)
  parse(run, 'SfalconfSstar').commit!()
  assert.equal(run.ships[0].queue[0].follow, 'S2')
  parse(run, 'G1 add Sfalcon').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, ['S1'])
  parse(run, 'Sstar name Étoile').commit!()
  assert.equal(run.ships[0].queue[0].follow, 'S2')
  assert.equal(parse(run, 'Sstar').commit, undefined)
  assert.equal(parse(run, 'Sétoi').u?.id, 'S2')
  parse(run, 'Sfalcon!').commit!()
  assert.equal(run.ships[0].queue.length, 0)
})

test('ship name choices preserve commands and never guess ambiguous matches', () => {
  const run = fleet()
  parse(run, 'S1 name Blue Falcon, S2 name Blue Moon').commit!()
  for (const command of ['Sblu', 'SBlue', 'SBlue m', 'S3 follow SBlue', 'S4 name Lost',
    'S1 name', 'S1 name 123456789012345678901']) assert.equal(parse(run, command).commit, undefined, command)
  assert.deepEqual(parse(run, 'SBlue m').shipChoices?.map((item) => item.value), ['S1 m', 'S2 m'])
  assert.deepEqual(parse(run, 'Sfal').shipChoices, [{ label: "S1 'Blue Falcon'", value: 'S1 ' }])
  for (const command of ['S1 N', 'S1n3', 'S1 NE', 'S1 northwest']) assert.ok(parse(run, command).issuedOrders, command)
})

test('both combine shortcuts preserve the first name, unique members and orders', () => {
  for (const command of ['g1g2c', 'g1cg2', 'G1 combine G2', 'G1G2cr', 'G1cG2 retain orders']) {
    const run = fleet()
    parse(run, 'G1as1s2nBlue, G2as3nRed, G1 E, G2 W').commit!()
    const draft = parse(run, command)
    assert.equal(run.groups.size, 2)
    assert.deepEqual(run.groups.get('G1')?.members, ['S1', 'S2'])
    assert.match(draft.commit!(), /combined G2 into G1/)
    assert.deepEqual([...run.groups], [['G1', { name: 'Blue', members: ['S1', 'S2', 'S3'] }]])
    assert.deepEqual(run.operations.get('G1')?.queue.map((order) => order.d), [0, 3])
    assert.deepEqual(run.ships.map((u) => u.queue.length), [1, 1, 1])
  }
})

test('urgent combines cancel orders on both sides and preserve later orders and outsiders', () => {
  for (const command of ['g1g2c!', 'g1cg2!', '!G1cG2', 'G1!G2c', 'G1G2!c', 'G1G2cc', 'G1 combine G2 clear orders']) {
    const run = fleet()
    parse(run, 'G1as1, G2as2, G3as3, G3 E, G1 E, G2 E, S1 W, S2 NE').commit!()
    const draft = parse(run, command + ', G1 NW')
    assert.deepEqual(run.ships.map((u) => u.queue.length + (u.personal?.queue.length ?? 0)), [2, 2, 1])
    draft.commit!()
    assert.deepEqual(run.ships.map((u) => u.queue.map((order) => order.d)), [[2], [2], [0]])
    assert.deepEqual([...run.groups.keys()], ['G1', 'G3'])
  }
})

test('invalid combines are atomic and joint moves remain separate', () => {
  const run = fleet()
  parse(run, 'G1as1, G2as2').commit!()
  for (const command of ['G1G1c!', 'G1cG9!', 'G1G2c!, G2 E', '!G1cG2!', 'G1G2m', 'G1mG2', 'G1G2c retain orders!', 'G1G2c east'])
    assert.equal(parse(run, command).commit, undefined, command)
  parse(run, 'G1G2mn3').commit!()
  assert.equal(run.groups.size, 2)
  assert.deepEqual(run.ships.map((u) => u.queue.length), [1, 1, 0])
})

test('any number of groups can move together or combine into the first selected group', () => {
  for (const command of ['G3G1G2G4c', 'G3cG1G2G4', 'G3 G1 G2 G4 combine', 'G3 combine G1 G2 G4!']) {
    const run = fleet()
    run.layout.ships.push({ id: 'S4', i: 55, e: 25 }, { id: 'S5', i: 72, e: 25 })
    run.ships = new Run(run.layout).ships
    parse(run, 'G1as1, G2as2, G3as3nFleet, G4as4, G5as5').commit!()
    parse(run, 'G3G1G2G4mn3').commit!()
    assert.deepEqual(run.ships.slice(0, 4).map((u) => u.queue.length), [1, 1, 1, 1])
    for (const invalid of ['G3G1G2G9c!', 'G3cG1G2G1!'])
      assert.equal(parse(run, invalid).commit, undefined)
    const draft = parse(run, command)
    assert.equal(run.groups.size, 5)
    draft.commit!()
    assert.deepEqual([...run.groups.keys()], ['G3', 'G5'])
    assert.deepEqual(run.groups.get('G3'), { name: 'Fleet', members: ['S3', 'S1', 'S2', 'S4'] })
    assert.deepEqual(run.ships.slice(0, 4).map((u) => u.queue.length), command.endsWith('!') ? [0, 0, 0, 0] : [1, 1, 1, 1])
  }
})
