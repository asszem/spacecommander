import { rays } from '../src/board'
import { directPreview } from '../src/commands/comm'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, Run } from '../src/simulation/sandbox'
import { parse } from '../src/commands/sandbox'
import { decodeRun, encodeRun } from '../src/simulation/navigationSave'
import { choices } from '../src/ui/completion'

function send(run: Run, s: string) {
  const p = parse(run, s)
  assert.ok(p.commit, s + ' ' + p.text)
  return p.commit()
}
test('system shortcuts never submit partial or obsolete actions', () => {
  const r = new Run(fresh())
  send(r, 'G1MAA')
  const before = encodeRun(r)
  for (const s of [
    'S1N',
    'S1W',
    'G1M',
    'S1NE3',
    'S1NS3',
    'S1FiC3P30',
    'S1QW',
    'G1Di',
    'S1MN3',
    'S1MNE3',
    'S1WFE',
    'S1WCP100%',
    'S1FFE',
    'S1NTE, S1W, E',
    'S1E',
    'S1N3',
    'S1 move NE 3',
  ])
    assert.equal(parse(r, s).commit, undefined, s)
  assert.equal(encodeRun(r), before)
  for (const [d, dir] of ['E', 'NE', 'NW', 'W', 'SW', 'SE', 'N', 'S'].entries()) {
    assert.deepEqual(parse(r, 'S1NT' + dir + '3').issuedOrders, [{ d, left: 3 }])
  }
  send(r, 'S1MN 123')
  assert.equal(r.ships[0].name, '123')
  r.paused = true
  r.addShip(91)
  r.paused = false
  const options = choices(r, 'S1NT', parse(r, 'S1NT')).options
  assert.deepEqual(options.map((o) => o.label), ['Hex', 'Direction', 'Target'])
  const targets = choices(r, 'S1NTT', parse(r, 'S1NTT')).options
  assert.deepEqual(targets.map((o) => o.label), ['S2'])
  const value = targets[0].value
  assert.equal(value, 'S1 Navigation Travel Target S2 ')
  for (const invalid of ['S1NTT', 'S1NTTS1', 'S1NTTH42', 'S1NTTO99', 'S1NTTNE3'])
    assert.equal(parse(r, invalid).commit, undefined, invalid)
  assert.equal(parse(r, 'S1NTTS2').issuedOrders![0].entityId, 'S2')
  assert.equal(parse(r, value).issuedOrders![0].entityId, 'S2')
  assert.ok(parse(r, value + 'Now, then rejoin').commit)
})
test('Travel Target lists asteroids and excludes the selected group members', () => {
  const layout = fresh()
  layout.rocks.push(91)
  const run = new Run(layout)
  send(run, 'G1MAA')
  const input = 'G1 Navigation Travel Target'
  const options = choices(run, input, parse(run, input)).options
  assert.deepEqual(options.map((o) => o.label), ['O1'])
  assert.ok(parse(run, options[0].value).commit)
  assert.equal(parse(run, 'S1NTTO1').issuedOrders?.[0].entityId, 'O1')
})
test('Travel offers Direction and Hex and requires a valid destination', () => {
  const run = new Run(fresh())
  const labels = (input: string) => choices(run, input, parse(run, input)).options.map((o) => o.label)
  assert.deepEqual(labels('S1NT').slice(0, 2), ['Hex', 'Direction'])
  assert.deepEqual(labels('S1NTD'), ['E', 'NE', 'NW', 'W', 'SW', 'SE', 'N', 'S'])
  for (const tail of ['D', 'D42', 'DH42', 'H', 'Hex', 'H0', 'H99999', 'Hex NE'])
    assert.equal(parse(run, 'S1NT' + tail).commit, undefined, tail)
  for (const tail of ['DNW3', 'Direction Northwest 3'])
    assert.deepEqual(parse(run, 'S1NT' + tail).issuedOrders, [{ d: 2, left: 3 }])
  for (const tail of ['H42', '42', 'Hex 42'])
    assert.equal(parse(run, 'S1NT' + tail).issuedOrders?.[0].goal?.i, 41)
})
test('completed charge survives reload, discharge and partial shots use only stored points', () => {
  const run = new Run(fresh())
  send(run, 'S1 Weapons Charge Power 100')
  run.advance(100 * run.laser.charge)
  const r = decodeRun(encodeRun(run), run.layout)
  const u = r.ships[0]
  assert.deepEqual([u.e, u.charge, u.weapons.length, u.rotation], [300, 100, 0, 0])
  assert.match(send(r, 'S1WQ'), /100 stored/)
  assert.match(parse(r, 'S1WCP99').note!, /return 1 energy, leaving 99 stored/)
  assert.match(parse(r, '!S1WC30').note!, /return 70 energy, leaving 30 stored/)
  assert.ok(parse(r, 'S1WFEP99').commit)
  send(run, 'S1WD')
  assert.equal(run.ships[0].e, 400)
  assert.equal(parse(r, 'S1WFEP130').commit, undefined)
  send(r, 'S1WFEP50%')
  const copy = decodeRun(encodeRun(r), r.layout)
  copy.advance(r.laser.launch)
  assert.deepEqual([copy.ships[0].e, copy.ships[0].charge, copy.beams[0].power], [300, 50, 50])
})
test('partial charge, queued stored shot and navigation survive reload independently', () => {
  const run = new Run(fresh())
  send(run, 'S1NPH92, S1WCP100')
  run.advance(20 * run.laser.charge)
  send(run, 'S1WFE')
  send(run, 'S1WCP90')
  send(run, 'S1WQ3D')
  const r = decodeRun(encodeRun(run), run.layout)
  assert.equal(r.ships[0].charge, 20)
  r.advance(80 * r.laser.charge + r.laser.launch)
  assert.equal(r.beams[0].power, 100)
  assert.ok(r.ships[0].queue[0].patrol)
  assert.equal(r.ships[0].weapons.length, 0)
})
test('008 shots retain amount, pursuit and deadlines', () => {
  const r = new Run(fresh())
  r.paused = true
  r.addShip(91)
  r.paused = false
  send(r, 'S1NFS2')
  r.ships[0].weapons.push({ id: r.nextShot++, target: 'S2', key: r.targetKey('S2'), power: '100' })
  r.schedule()
  r.advance(70)
  const data = JSON.parse(encodeRun(r))
  data.rules = 6
  const loaded = decodeRun(JSON.stringify(data), r.layout)
  assert.deepEqual(JSON.parse(encodeRun(loaded)).ships, data.ships)
})
test('group charge and dependent Fire validate as one batch and fire once per member', () => {
  const r = new Run(fresh())
  r.paused = true
  r.addShip(91)
  r.paused = false
  send(r, 'G1MAA,G1WCP30,G1WFE')
  assert.match(send(r, 'G1WQ'), /WQ2 +Fire E using stored charge/)
  r.advance(30 * r.laser.charge + r.laser.launch)
  assert.equal(r.beams.length, 2)
  assert.ok(r.ships.every((u) => !u.weapons.length && !u.charge))
})
test('a removed dependency never becomes maximum Fire', () => {
  const r = new Run(fresh())
  send(r, 'S1WCP40,S1WFE')
  r.advance(60)
  send(r, 'S1WQ1D')
  r.advance(500)
  assert.equal(r.beams.length, 0)
  assert.equal(r.ships[0].charge, 0)
  assert.equal(r.ships[0].weapons.length, 0)
})

test('Fire Target filters blocked shots and Fire Hex accepts a map selection', () => {
  const layout = fresh()
  const [east, northeast] = rays[layout.ships[0].i]
  layout.ships.push({ id: 'S2', i: east[1].i, e: 100 }, { id: 'S3', i: northeast[0].i, e: 100 })
  layout.rocks.push(east[0].i)
  const run = new Run(layout)
  run.ships[0].charge = 30
  const menu = choices(run, 'S1WF30', parse(run, 'S1WF30')).options
  assert.deepEqual(menu.map((o) => o.label), ['Target', 'Hex'])
  assert.deepEqual(parse(run, menu[0].value).commandOptions?.options, ['S3', 'O1'])
  assert.equal(parse(run, menu[1].value).overlay, true)
  assert.equal(parse(run, 'S1WF30TS2').commit, undefined)
  assert.ok(parse(run, 'S1WF30TS3').commit)
  assert.equal(parse(run, 'S1WFTS2P10').commit, undefined)
  assert.ok(parse(run, 'S1WFTO1P10').commit)
  for (const mode of ['t', 'ta', 'tar', 'targ', 'targe', 'target']) {
    assert.ok(parse(run, 'S1WF' + mode + 'S3P10').commit, mode)
    assert.ok(directPreview(run, 'S1', 'Weapons Fire ' + mode + ' S3 Power 10').commit, mode)
  }
  assert.equal(parse(run, 'S1WFH' + (east[1].i + 1) + 'P10').commit, undefined)
  assert.equal(parse(run, 'S1WFH' + (northeast[1].i + 1) + 'P10').commit, undefined)
  assert.equal(parse(run, 'S1WFH1P10').commit, undefined)
  const n = east[0].i + 1
  for (const mode of ['h', 'he', 'hex']) {
    assert.equal(parse(run, 'S1WF' + mode + n + 'P10').aim?.target, 'H' + n)
    assert.ok(directPreview(run, 'S1', 'Weapons Fire ' + mode + ' H' + n + ' Power 10').commit)
  }
  send(run, 'S1 Weapons Fire Hex ' + n + ' Power 10')
  assert.equal(run.fleet[0].weapons[0].target, 'H' + n)
})

test('Charge accepts amounts directly, with optional to or legacy Power', () => {
  const run = new Run(fresh())
  for (const amount of ['m', 'ma', 'max', 'maxi', 'maxim', 'maximu', 'maximum', '30', '30%']) {
    const legacy = parse(run, 'S1 Weapons Charge Power ' + amount)
    assert.ok(legacy.commit)
    for (const input of ['wc' + amount, 'Weapons Charge to ' + amount, 'W Cha ' + amount]) {
      const preview = directPreview(run, 'S1', input)
      assert.ok(preview.commit, input)
      assert.equal(preview.recognized, legacy.recognized)
      assert.equal(preview.note, legacy.note)
    }
  }
  for (const input of ['S1WC', 'S1WC0', 'S1WC-30', 'S1WC101%', 'S1WC30P10'])
    assert.equal(parse(run, input).commit, undefined, input)
  for (const choice of choices(run, 'S1WC', parse(run, 'S1WC')).options)
    assert.ok(parse(run, choice.value).commit, choice.value)
})

test('weapon details state energy use and remaining energy in a sentence', () => {
  const layout = fresh()
  layout.ships[0].e = 1553
  const run = new Run(layout)
  for (const command of ['S1WC232', 'S1WCP232'])
    assert.equal(parse(run, command).note, 'S1 will use 232 energy, and 1321 will remain.')
})

test('Discharge offers All, a percentage and an amount in direct and addressed commands', () => {
  const run = new Run(fresh())
  send(run, 'S1WC100')
  run.advance(100 * run.laser.charge)
  const menu = choices(run, 'S1WD', parse(run, 'S1WD')).options
  assert.deepEqual(menu.map((o) => o.label), ['All', '50%', '30'])
  for (const option of menu) assert.ok(parse(run, option.value).commit, option.value)
  for (let i = 1; i <= 'Discharge'.length; i++) {
    const verb = 'discharge'.slice(0, i)
    for (const arg of ['a', 'al', 'all', '30', '50%']) {
      const expected = parse(run, 'S1 Weapons Discharge ' + arg)
      assert.ok(expected.commit)
      assert.equal(directPreview(run, 'S1', 'w' + verb + arg).note, expected.note, verb + arg)
    }
  }
  send(run, 'S1WD50%,S1WD30')
  assert.equal(run.fleet[0].charge, 20)
})

test('Fire offers Power before amounts and preserves stored-charge submission', () => {
  const layout = fresh()
  layout.rocks.push(rays[layout.ships[0].i][0][0].i)
  const run = new Run(layout)
  for (const input of ['S1WFTO1', 'S1WFH42', 'S1WFE']) {
    const draft = parse(run, input)
    assert.equal(draft.commit, undefined)
    const menu = choices(run, input, draft).options
    assert.deepEqual(menu.map((o) => o.label), ['Power'])
    run.ships[0].charge = 60
    const power = menu[0].value
    const amounts = choices(run, power, parse(run, power)).options
    assert.deepEqual(amounts.map((o) => o.label), ['Full', '50%', '30'])
    for (const option of amounts) assert.ok(parse(run, option.value).commit, option.value)
    for (const prefix of ['p', 'po', 'pow', 'powe', 'power']) {
      const command = input.slice(2) + prefix
      assert.equal(directPreview(run, 'S1', command).commit, undefined)
      const shot = directPreview(run, 'S1', command + '30')
      assert.ok(shot.commit, command)
      assert.equal(shot.note, parse(run, power + '30').note)
    }
    run.ships[0].charge = 0
  }
  send(run, 'S1WC10')
  const stored = parse(run, 'S1WFTO1')
  assert.ok(stored.commit)
  assert.deepEqual(stored.commandOptions?.options, ['Power'])
  assert.match(stored.text, /fire 10 energy/)
})

test('personal Travel waits for a group decision without losing the destination', () => {
  const layout = fresh()
  layout.ships.push({ id: 'S2', i: 20, e: 25 })
  const run = new Run(layout)
  send(run, 'G1MAS1')
  for (const command of ['S1NTDE', 'S1NTH42', 'S1NTTS2', 'S1S2NTE', 'S2S1NTE']) {
    const draft = parse(run, command)
    assert.equal(draft.commit, undefined, command)
    assert.ok(draft.needsTravelPolicy, command)
    assert.equal(draft.commandOptions?.options.length, 3)
    for (const policy of ['A', 'N', 'L']) assert.ok(parse(run, command + policy).commit, command + policy)
  }
  assert.equal(directPreview(run, 'S1', 'NTDE').commit, undefined)
  assert.equal(parse(run, 'S1NTE, S2NTE').commit, undefined)
  assert.ok(parse(run, 'S2NTE').commit)
  assert.ok(parse(run, 'G1NTE').commit)
  assert.ok(parse(run, '!S1NTE').commit)
})

test('Fire takes power before a visible target or hex', () => {
  const r = new Run(fresh())
  r.ships[0].charge = 61
  for (const prefix of ['', 'P', 'Po', 'Pow', 'Powe', 'Power ']) {
    const input = 'WF' + prefix + '30H42'
    assert.ok(parse(r, 'S1' + input).commit, input)
    assert.ok(directPreview(r, 'S1', input).commit, input)
  }
  for (const input of ['S1WF30', 'S1WFP0H42', 'S1WF101%H42', 'S1WF30H1', 'S1WFMH42', 'S1WFMaxH42',
    'S1 Weapons Fire Maximum Hex 42', 'S1WFH42PM', 'S1WF62H42'])
    assert.equal(parse(r, input).commit, undefined, input)
  for (const prefix of ['f', 'Fu', 'fuL', 'Full']) {
    assert.ok(parse(r, 'S1WF' + prefix + 'H42').commit, prefix)
    assert.ok(directPreview(r, 'S1', 'Weapons Fire ' + prefix + ' Hex 42').commit)
  }
  assert.deepEqual(parse(r, 'S1WF').commandOptions?.options, ['Full', '50%', '30'])
  send(r, 'S1WF50%H42,S1WF30H42,S1WFFH42')
  r.advance(2000)
  assert.equal(r.ships[0].charge, 0)
  assert.equal(r.completedOrders, 3)
})
