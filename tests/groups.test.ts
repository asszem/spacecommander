import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '../src/commands/sandbox'
import { fresh, Run } from '../src/simulation/sandbox'

function fleet() {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 20, e: 25 }, { id: 'S3', i: 40, e: 25 })
  return new Run(layout)
}

test('unrecognized group text guides selection without issuing an order', () => {
  const run = fleet()
  assert.match(parse(run, 'gzzz').text, /no groups yet/)
  parse(run, 'G1 Madd S1 name Blue Wing').commit!()
  for (const input of ['gzzz', 'G foo', 'Group xyz']) {
    const draft = parse(run, input)
    assert.match(draft.text, /group number.*G List/)
    assert.equal(draft.commit, undefined)
  }
  assert.ok(parse(run, 'gBlu').groupChoices)
  assert.ok(parse(run, 'G List').commit)
})

test('overlapping groups add once, order together and disband independently', () => {
  const run = fleet()
  parse(run, 'g1Mas2 s3').commit!()
  parse(run, 'g1 Madd s2,s3').commit!()
  parse(run, 'g4 Madd all').commit!()
  parse(run, 'g4 Madd S1').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, ['S2', 'S3'])
  assert.deepEqual(run.groups.get('G4')?.members, ['S1', 'S2', 'S3'])
  assert.equal(parse(run, 'g1').sender, 'G1 commander')
  assert.deepEqual(parse(run, 'g1').groupMembers, ['S2', 'S3'])
  assert.deepEqual(parse(run, 'g1 NT').groupMembers, ['S2', 'S3'])
  assert.equal(parse(run, 's1').groupMembers, undefined)
  parse(run, 'g1 Mn Blue Team').commit!()
  const order = parse(run, 'g1NTne2')
  assert.equal(order.sender, "G1 'Blue Team' commander")
  order.commit!()
  assert.deepEqual(
    run.ships.map((u) => u.queue.length),
    [0, 1, 1],
  )
  assert.equal(parse(run, 'g d g1').commit, undefined)
  assert.equal(parse(run, 'g1 Mdisband').sender, "G1 'Blue Team' commander")
  parse(run, 'g1 Md').commit!()
  assert.deepEqual([...run.groups.keys()], ['G4'])
  assert.equal(parse(run, 'g1 status').commit, undefined)
})

test('drafts and invalid group commands leave the run untouched', () => {
  const run = fleet()
  assert.equal(parse(run, 'g1 Madd s2,s8').commit, undefined)
  assert.equal(parse(run, 'g1 Madd all, g1 Nfollow s2').commit, undefined)
  assert.equal(run.groups.size, 0)
  const batch = parse(run, 'g1 Madd s2,s3, g1 Mn 12345678901234567890, g1 status')
  assert.equal(run.groups.size, 0)
  batch.commit!()
  assert.equal(parse(run, 'g1 Mn 123456789012345678901').commit, undefined)
  assert.equal(parse(run, 'g1 status').sender, "G1 '12345678901234567890' commander")
})

test('group membership accepts mixed separators without splitting names or IDs', () => {
  for (const input of ['g1Mas1s2', 'g1Ma s1 s2', 'g1Mas1-s2', 'g1-Madd-s1-s2', 'g1Madds1,s2']) {
    const run = fleet()
    parse(run, input).commit!()
    assert.deepEqual(run.groups.get('G1')?.members, ['S1', 'S2'], input)
    parse(run, 'g1MnRed-2B').commit!()
    assert.equal(run.groups.get('G1')?.name, 'Red-2B')
    assert.equal(parse(run, 'g1s').commit!(), parse(run, 'g1 status').commit!())
    parse(run, 'g1Md').commit!()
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
    ['s1-NT-ne-3', 'S1 NT NE 3'],
    ['s1-Nf-s2', 'S1 Nfollow S2'],
    ['s1-Np-h12-h13', 'S1 Npatrol H12 H13'],
    ['s1-NT-s', 'S1 NT south'],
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
    parse(run, prefix + 'NTne2, s3NTw').commit!()
    assert.deepEqual(
      run.ships.map((u) => u.queue.map((o) => o.left)),
      [[2], [2], [1]],
    )
    assert.equal(run.groups.size, 0)
  }
})

test('temporary orders validate all recipients and preserve explicit targets', () => {
  const run = fleet()
  assert.equal(parse(run, 's1s8NTe').commit, undefined)
  assert.equal(parse(run, 's1s2Nfs2').commit, undefined)
  assert.deepEqual(
    run.ships.map((u) => u.queue.length),
    [0, 0, 0],
  )
  parse(run, 's1,s2Nfs3').commit!()
  assert.deepEqual(
    run.ships.map((u) => u.queue[0]?.follow),
    ['S3', 'S3', undefined],
  )
  parse(run, 's1s2s2g2Ma, g2 Mn Wing').commit!()
  parse(run, 's3 g2 Madd').commit!()
  assert.deepEqual(run.groups.get('G2'), {
    members: ['S1', 'S2', 'S3'],
    name: 'Wing',
  })
})

test('XO lists named and separate groups as of the list command', () => {
  const run = fleet()
  assert.equal(parse(run, 'g list').commit!(), 'We have no groups, Captain.')
  parse(run, 'g1Mas1s2, g1Mn Blue Team, g2Mas3').commit!()
  for (const command of ['g list', 'gl', 'g-list', 'Group list']) {
    const list = parse(run, command)
    assert.equal(list.sender, 'First Officer')
    assert.equal(list.commit!(), "G1 'Blue Team' includes S1 and S2.\nG2 includes S3.")
  }
  const batch = parse(run, 'g1Md, g list, g2Md')
  assert.equal(batch.commit!().split('\n')[1], 'G2 includes S3.')
  assert.equal(parse(run, 'gl').commit!(), 'We have no groups, Captain.')
})

test('commanders explain group changes and acknowledge shared orders once', () => {
  const run = fleet()
  const send = (input: string) => parse(run, input).commit!()
  assert.match(send('s1s2g2Ma'), /formed G2 with S1 and S2/)
  assert.match(send('g2Mas3'), /added S3 to G2/)
  assert.match(send('g2Mas3'), /S3 already belongs to G2/)
  assert.match(send('g2Mn Wing'), /G2 is now called 'Wing'/)
  for (const id of ['s2', 'g2']) {
    const status = parse(run, id + ' status')
    for (const alias of [id, id + 's']) {
      const request = parse(run, alias)
      assert.equal(request.sender, status.sender)
      assert.deepEqual(request.statusIds, status.statusIds)
      assert.equal(request.commit!(), status.commit!())
    }
  }
  assert.equal(send('g2NTe').match(/travel 1 hex east/g)?.length, 1)
  assert.match(send('g2Md'), /disbanded G2.*resume their individual orders/)
  assert.ok(run.ships.every((u) => u.queue.length === 0))
})

test('group creation accepts an optional name after the last ship', () => {
  const run = fleet()
  run.layout.ships.push({id: 'S4', i: 55, e: 25})
  const game = new Run(run.layout)
  const draft = parse(game, 'g1Mas2s3s4nGroupName')
  assert.equal(draft.sender, "G1 'GroupName' commander")
  assert.equal(game.groups.size, 0)
  draft.commit!()
  assert.deepEqual(game.groups.get('G1'), { name: 'GroupName', members: ['S2', 'S3', 'S4'] })
  parse(game, 'G1MrS3').commit!()
  parse(game, 'G2 Madd S1,S3 name Blue-2 Wing').commit!()
  assert.deepEqual(game.groups.get('G2'), { name: 'Blue-2 Wing', members: ['S1', 'S3'] })
  parse(game, 'G1Md,G2Md').commit!()
  parse(game, 'g3MaallnFleet').commit!()
  assert.equal(game.groups.get('G3')?.name, 'Fleet')
  assert.equal(parse(game, 'g4Mas1n').commit, undefined)
  assert.equal(parse(game, 'g4Mas1n123456789012345678901').commit, undefined)
  assert.equal(game.groups.has('G4'), false)
})

test('group addresses match full names and fragments, including compact orders', () => {
  const run = fleet()
  const name = 'András Glorious Army'
  parse(run, 'g1Mas1n' + name).commit!()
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
  parse(run, 'gArmy Madd s2,s3').commit!()
  parse(run, 'goriousNTne2').commit!()
  assert.ok(run.ships.every((ship) => ship.queue.length === 1))
  parse(run, 'gArmy Mn Blue Wing, gBlue Md').commit!()
  assert.equal(run.groups.size, 0)
})

test('group commands take priority and ambiguous fragments require a choice', () => {
  const run = fleet()
  parse(run, 'g1Mas1nListOne, g2Mas2nListener').commit!()
  for (const input of ['gl', 'g list', 'Group list'])
    assert.equal(parse(run, input).sender, 'First Officer')
  const ambiguous = parse(run, 'gList Md')
  assert.equal(ambiguous.commit, undefined)
  assert.deepEqual(ambiguous.groupChoices?.map((choice) => choice.value), ['G1 Md', 'G2 Md'])
  assert.equal(run.groups.size, 2)
  parse(run, 's3gListener Madd').commit!()
  assert.deepEqual(run.groups.get('G2')?.members, ['S2', 'S3'])
})

test('urgent group and selection orders replace only the recipients’ queues', () => {
  for (const command of ['!G1 NT H90', 'g1NTh90!', '!S1S2 NT H90', 'S1S2 NT H90!']) {
    const run = fleet()
    parse(run, 'g1Mas1s2, S1 NTE 2A, S2 NTNWA, S3 NTE 2, S3 NTNW').commit!()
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
  parse(run, 'g1Mas1s2').commit!()
  for (const command of ['g1NTh89', 'g1Nph89h92']) {
    const draft = parse(run, command)
    assert.equal(draft.batch, undefined)
    assert.deepEqual(draft.memberPreviews?.map((p) => p.u?.id), ['S1', 'S2'])
    for (const member of draft.memberPreviews!) {
      assert.ok(member.route?.some((point) => point.i === 88))
      assert.equal(member.route?.at(-1)?.i, command.includes('p') ? 91 : 88)
    }
  }
  assert.ok(run.ships.every((ship) => !ship.queue.length))
  parse(run, 'g1Nph89h92').commit!()
  assert.deepEqual(run.ships.map((ship) => ship.queue.length), [1, 1, 0])
})

test('selected ships can name a group and move with compact distances or destinations', () => {
  const run = fleet()
  parse(run, 's1s2g2ManAndrás').commit!()
  assert.deepEqual(run.groups.get('G2'), { members: ['S1', 'S2'], name: 'András' })
  parse(run, 'g3Mas3').commit!()
  for (const prefix of ['s2', 's1s2', 'g3', 'g2g3']) {
    const policy = prefix.startsWith('s') ? 'A' : ''
    const move = parse(run, prefix + 'NTn3' + policy)
    assert.ok(move.commit, move.text)
    assert.equal(move.text, parse(run, prefix + ' NT n 3' + policy).text)
    const destination = parse(run, prefix + 'NT3' + policy)
    assert.ok(destination.commit, destination.text)
    assert.deepEqual(destination.cursor, parse(run, prefix + 'NTH3' + policy).cursor)
  }
  parse(run, 'g2g3NTe2').commit!()
  parse(run, '!g2g3NTn3').commit!()
  for (const ship of run.ships) {
    assert.equal(ship.queue.length, 1)
    assert.equal(ship.queue[0].d, 6)
    assert.equal(ship.queue[0].left, 3)
  }
})

test('urgent group commands clear mixed queues and preserve orders submitted afterwards', () => {
  for (const command of ['G1!NTn3', 'G1 ! NT N 3', 'g1NTn3!', '!g1NTn3']) {
    const run = fleet()
    parse(run, 'g1Mas1s2, g2Mas3, S1 NTEA, G1 NTW, G2 NTNE, S2 NTNWA').commit!()
    const draft = parse(run, command)
    assert.deepEqual(run.ships.map((ship) => ship.queue.length + (ship.personal?.queue.length ?? 0)), [2, 2, 1])
    assert.match(draft.text, /Clears all group and individual orders/)
    assert.match(draft.commit!(), /cleared all group and individual orders for S1 and S2/)
    parse(run, 'S1 NTEA').commit!()
    assert.deepEqual(run.ships.map((ship) => [...ship.queue, ...(ship.personal?.queue ?? [])].map(({ d, left }) => [d, left])), [
      [[6, 3], [0, 1]], [[6, 3]], [[1, 1]],
    ])
  }
})

test('unique command prefixes can be submitted without Tab', () => {
  const run = fleet()
  parse(run, 'g1Mas1s2').commit!()
  for (const [partial, full] of [
    ['s1sta', 'S1 status'], ['s1he', 'S1 help'], ['s1Ntrne3A', 'S1 NT NE 3A'],
    ['s1Npa12', 'S1 Npatrol H12'], ['s1Nfos2', 'S1 Nfollow S2'], ['s1NTwe3A', 'S1 NT west 3A'],
    ['g1Mdisb', 'G1 Mdisband'], ['gli', 'G list'], ['xohg', 'XO help group'],
  ]) {
    const draft = parse(run, partial)
    assert.ok(draft.commit, partial)
    assert.equal(draft.text, parse(run, full).text, partial)
  }
  assert.ok(parse(run, 'S1st').commit)
})

test('group route prefixes submit directly and held groups retain the resume shortcut', () => {
  const run = fleet()
  parse(run, 'g1Mas1s2, g1MnBlue Fleet, g1Nph34').commit!()
  const full = parse(run, 'G1 Nrecalculate route')
  for (const prefix of ['g1Nrec', 'g1Nreca', 'G1Nrc', 'gBlueNRc', 'gBlueNrecalcu']) {
    const draft = parse(run, prefix)
    assert.equal(draft.recognized, full.recognized, prefix)
    assert.match(draft.commit!(), /S1 and S2.*recalculate/, prefix)
  }
  parse(run, 'G1Nsto').commit!()
  assert.ok(run.ships.slice(0, 2).every((u) => u.held))
  assert.match(parse(run, 'g1Nrc').commit!(), /no ships/)
  assert.match(parse(run, 'g1Nr').commit!(), /resume/)
  assert.ok(run.ships.slice(0, 2).every((u) => !u.held))
})

test('a group ! releases the ships to their individual orders', () => {
  const run = fleet()
  parse(run, 'g1Mas1s2, g2Mas3, S1 NTEA, G1 NTW, G2 NTNE, S2 NTNWA').commit!()
  const lengths = () => run.ships.map((ship) => ship.queue.length + (ship.personal?.queue.length ?? 0))
  const draft = parse(run, 'S2!')
  assert.deepEqual(lengths(), [2, 2, 1])
  assert.match(draft.commit!(), /cancel all orders/)
  assert.deepEqual(lengths(), [2, 0, 1])
  parse(run, 'S2 NTNWA').commit!()
  const group = parse(run, 'G1!')
  assert.deepEqual(lengths(), [2, 1, 1])
  assert.match(group.commit!(), /cancel all group orders/)
  assert.deepEqual(lengths(), [1, 1, 1])
  parse(run, 'G1 NTE').commit!()
  assert.deepEqual(lengths(), [2, 2, 1])
  parse(run, 'G1 Mn Blue Team').commit!()
  parse(run, 'GBlue!').commit!()
  assert.deepEqual(lengths(), [1, 1, 1])
})

test('ship names resolve in drafts, compact orders, queues, targets and membership', () => {
  const run = fleet()
  const draft = parse(run, 'S1MnRed-2 Falcon, S2 Mname Blue Star, SfalconNTne3')
  assert.equal(run.ships[0].name, undefined)
  draft.commit!()
  assert.equal(run.ships[0].name, 'Red-2 Falcon')
  assert.equal(run.ships[0].queue[0].left, 3)
  assert.equal(parse(run, 'Ship Red-2 Falcon').sender, "S1 'Red-2 Falcon' Bridge")
  parse(run, 'SFALConNq1d').commit!()
  assert.equal(run.ships[0].queue.length, 0)
  parse(run, 'SfalconNfSstar').commit!()
  assert.equal(run.ships[0].queue[0].follow, 'S2')
  parse(run, 'G1 Madd Sfalcon').commit!()
  assert.deepEqual(run.groups.get('G1')?.members, ['S1'])
  parse(run, 'Sstar Mname Étoile').commit!()
  assert.equal(run.ships[0].queue[0].follow, 'S2')
  assert.equal(parse(run, 'Sstar').commit, undefined)
  assert.equal(parse(run, 'Sétoi').u?.id, 'S2')
  parse(run, 'Sfalcon!').commit!()
  assert.equal(run.ships[0].queue.length, 0)
})

test('ship name choices preserve commands and never guess ambiguous matches', () => {
  const run = fleet()
  parse(run, 'S1 Mname Blue Falcon, S2 Mname Blue Moon').commit!()
  for (const command of ['Sblu', 'SBlue', 'SBlue NT', 'S3 Nfollow SBlue', 'S4 Mname Lost',
    'S1 Mname', 'S1 Mname 123456789012345678901']) assert.equal(parse(run, command).commit, undefined, command)
  assert.deepEqual(parse(run, 'SBlue NT').shipChoices?.map((item) => item.value), ['S1 NT', 'S2 NT'])
  assert.deepEqual(parse(run, 'Sfal').shipChoices, [{ label: "S1 'Blue Falcon'", value: 'S1 ' }])
  for (const command of ['S1 NTN', 'S1NTn3', 'S1 NTNE', 'S1 NTnorthwest']) assert.ok(parse(run, command).issuedOrders, command)
})

test('both combine shortcuts preserve the first name, unique members and orders', () => {
  for (const command of ['g1g2Mc', 'g1Mcg2', 'G1 Mcombine G2', 'G1G2Mcr', 'G1McG2 retain orders']) {
    const run = fleet()
    parse(run, 'G1Mas1s2nBlue, G2Mas3nRed, G1 NTE, G2 NTW').commit!()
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
  for (const command of ['g1g2Mc!', 'g1Mcg2!', '!G1McG2', 'G1!G2Mc', 'G1G2!Mc', 'G1G2Mcc', 'G1 Mcombine G2 clear orders']) {
    const run = fleet()
    parse(run, 'G1Mas1, G2Mas2, G3Mas3, G3 NTE, G1 NTE, G2 NTE, S1 NTWA, S2 NTNEA').commit!()
    const draft = parse(run, command + ', G1 NTNW')
    assert.deepEqual(run.ships.map((u) => u.queue.length + (u.personal?.queue.length ?? 0)), [2, 2, 1])
    draft.commit!()
    assert.deepEqual(run.ships.map((u) => u.queue.map((order) => order.d)), [[2], [2], [0]])
    assert.deepEqual([...run.groups.keys()], ['G1', 'G3'])
  }
})

test('invalid combines are atomic and joint moves remain separate', () => {
  const run = fleet()
  parse(run, 'G1Mas1, G2Mas2').commit!()
  for (const command of ['G1G1Mc!', 'G1McG9!', 'G1G2Mc!, G2 NTE', '!G1McG2!', 'G1G2NT', 'G1NTG2', 'G1G2Mc retain orders!', 'G1G2Mc east'])
    assert.equal(parse(run, command).commit, undefined, command)
  parse(run, 'G1G2NTn3').commit!()
  assert.equal(run.groups.size, 2)
  assert.deepEqual(run.ships.map((u) => u.queue.length), [1, 1, 0])
})

test('any number of groups can move together or combine into the first selected group', () => {
  for (const command of ['G3G1G2G4Mc', 'G3McG1G2G4', 'G3 G1 G2 G4 Mcombine', 'G3 Mcombine G1 G2 G4!']) {
    const run = fleet()
    run.layout.ships.push({ id: 'S4', i: 55, e: 25 }, { id: 'S5', i: 72, e: 25 })
    run.ships = new Run(run.layout).ships
    parse(run, 'G1Mas1, G2Mas2, G3Mas3nFleet, G4Mas4, G5Mas5').commit!()
    parse(run, 'G3G1G2G4NTn3').commit!()
    assert.deepEqual(run.ships.slice(0, 4).map((u) => u.queue.length), [1, 1, 1, 1])
    for (const invalid of ['G3G1G2G9Mc!', 'G3McG1G2G1!'])
      assert.equal(parse(run, invalid).commit, undefined)
    const draft = parse(run, command)
    assert.equal(run.groups.size, 5)
    draft.commit!()
    assert.deepEqual([...run.groups.keys()], ['G3', 'G5'])
    assert.deepEqual(run.groups.get('G3'), { name: 'Fleet', members: ['S3', 'S1', 'S2', 'S4'] })
    assert.deepEqual(run.ships.slice(0, 4).map((u) => u.queue.length), command.endsWith('!') ? [0, 0, 0, 0] : [1, 1, 1, 1])
  }
})

test('group status reports live members and combined resources without personal reports', () => {
  const run = fleet()
  parse(run, 'G1MAS1S2').commit!()
  const [a, b] = run.fleet
  a.charge = 9
  b.charge = 6
  const report = () => parse(run, 'G1S').commit!()
  assert.match(report(), /2 operational ships.*Members: S1, S2.*We have 15 charge across 2 working lasers/s)
  assert.match(report(), new RegExp('Hull: ' + (a.hull + b.hull) + '\nShield: ' + (a.shield + b.shield) + '\nEnergy: ' + (a.e + b.e)))
  assert.doesNotMatch(report(), /Bridge|S3|Our reactor|We are at/)
  b.integrity.Weapons = 0
  parse(run, 'G1NTE2').commit!('queue')
  assert.match(report(), /9 charge across 1 working laser.*on hold.*NQ1.*east/s)
})
