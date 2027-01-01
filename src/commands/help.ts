import { levels } from './hierarchy'
import { replyLabel } from './replies'
import { actionOrder, availableActions } from './spacing'
import type { Pilot, Run } from '../simulation/sandbox'

export type Guide = { heading: string; rows: string[] }[]

// Brackets delimit the literal shortcut within a readable example.
const examples: Record<string, string[]> = {
  status: ['[S]tatus · Check position, energy and orders. The ID alone also requests status.'],
  help: ['[H]elp · Show commands for this selection.'],
  charge: ['[C]harge to 10 · Maintain 10 energy and refill after firing. Percentages use laser capacity. Maximum restores full automatic charging.'],
  move: [
    '[T]ravel [D]irection [NE] 3 · Travel northeast. Distance defaults to one hex. Arrow keys plot a route and Backspace retraces a step.',
    '[T]ravel [D]irection [E] · For a ship in a group, you must choose [A]fter group orders, [N]ow, then rejoin or [L]eave group.',
    '[T]ravel [H]ex 12 · Enter H12 or 12 for a destination.',
    '[T]ravel [T]arget S2 · Travel to the current position of a ship, contact or asteroid.',
  ],
  patrol: ['[P]atrol H12 H34 · Repeat a route. With one waypoint, return to the start.'],
  follow: ['[F]ollow S2 · Stay beside a ship or asteroid.'],
  fire: [
    '[F]ire [P]ower 10 [T]arget C1 · Track any bearing. Enter an ID to wait for range or a clear shot. Once committed, the bearing is locked. Use S1WCMax,S1WFC1 to track during recharge.',
    '[F]ire 50% [H]ex 42 · Use the arrows, keypad or a click to aim. Choose [F]ull for all stored charge, a percentage of it or an exact stored amount.',
  ],
  discharge: ['[D]ischarge [A]ll · Disable automatic charging and return all stored energy, a percentage (50%) or an amount (10). Cancel the active weapon order and hold the rest.'],
  'queue weapon': [
    '[W]eapons [Q]ueue · Inspect shots. WQ2 executes, WQ2D deletes and WQN advances or resumes.',
  ],
  queue: [
    '[Q]ueue · View all orders. Press Enter to list them in chat. Shift+Enter adds a new movement order when you have one ready.',
    '[Q]ueue [N]ext · Start the next order or resume a held queue.',
    '[Q]ueue 3 [E]xecute · Start NQ3 now. A ship can also start it by number.',
    '[Q]ueue 3 [T]op · Cancel NQ1 and make NQ3 the first order.',
    '[Q]ueue 1 [B]ottom · Move NQ1 to the end and keep the other orders in sequence.',
    '[Q]ueue 3 [S]wap 2 · Exchange NQ3 and NQ2. Choose any other order number.',
    '[Q]ueue 3 [D]elete · Remove NQ3. Deleting NQ1 starts the next order if available, even when the queue is held.',
  ],
  stop: ['[S]top · Stop and hold the remaining queue.'],
  resume: ['[R]esume · Continue a held queue.'],
  add: [
    '[A]dd S1 S2 · Create or extend the group.',
    '[A]dd [A]ll · Include every live ship in your fleet.',
    '[A]dd S1 [N]ame Red Wing · Optionally name the group as you add ships.',
  ],
  name: ['[N]ame Red Wing · Set a name of 1–20 characters.'],
  remove: ['[R]emove S1 S2 · Release ships to their individual queues.'],
  combine: [
    '[C]ombine <other groups> · Keep this group and its name. Choose [R]etain orders (default) or [C]lear orders.',
  ],
  disband: ['[D]isband · Discard group orders and resume individual queues.'],
  'recalculate route': [
    '[Rc] · Recalculate routes without clearing orders. Use R to resume when all members are held.',
  ],
}

const roots = [
  ['Ship', '[S]hip <number> (action) · Select a ship with S1.'],
  ['Object', '[O]bject <number> · Select an asteroid with O1 to see its hull in the status bar.'],
  ['Group', '[G]roup <number> (action) · Select a group with G1 or list groups with GL.'],
  ['XO', '[XO] (action) · Ask the First Officer for fleet status or help.'],
  ['H', '[H] (command) · Toggle hex numbers or show them during a command.'],
  ['Alert', '[A]lert <number> (reply) · Inspect an active alert or answer it.'],
  ['Execute', '[E]xecute · Resume the simulation.'],
  ['Contact', '[C]ontact · Choose a player and select a contact to read its energy and weapon charge.'],
  ['Player', '[P]layer <name> · Switch crews. Append rename to change your own name.'],
] as const

export function rootCommands(paused: boolean, alerts: boolean, hexPrefix = false, multiplayer = false) {
  return roots.filter(([label]) => {
    if (label === 'Player' || label === 'Contact') return multiplayer
    if (label === 'Execute') return paused
    if (label === 'Alert') return alerts
    if (label === 'H') return !hexPrefix
    return true
  })
}

const sections = ['Ship', 'Group', 'XO', 'Alert', 'Typing']
const topics = [
  ...sections,
  'Status',
  'Help',
  'Navigation',
  'Management',
  'Weapons',
  'Charge',
  'Travel',
  'Patrol',
  'Follow',
  'Fire',
  'Discharge',
  'Queue',
  'Stop',
  'Resume',
  'Add',
  'Name',
  'Disband',
  'Execute',
]

export function helpTopics(paused: boolean) {
  return topics.filter((topic) => paused || topic !== 'Execute')
}

export function topicKey(label: string, paused: boolean) {
  const others = helpTopics(paused).filter((topic) => topic !== label)
  for (let i = 1; i <= label.length; i++) {
    if (!others.some((topic) => topic.startsWith(label.slice(0, i)))) return label.slice(0, i)
  }
  return ''
}

function orders(id: string, actions: string[], target = 'S2') {
  const rows = actions.flatMap((action) => {
    if (action === 'status' && id.startsWith('G'))
      return [id + ' [S]tatus · Check group members, total firepower, reserves and group orders.']
    const verb = action === 'move' ? 'travel' : action
    const system = Object.keys(levels).find((key) =>
      Object.values(levels[key]).some((v) => v.toLowerCase() === verb),
    )
    const path = system && system !== 'root' ? '[' + system[0] + ']' + system.slice(1) + ' ' : ''
    return examples[action].map(
      (row) =>
        id +
        ' ' +
        path +
        (action === 'follow'
          ? row.replace('S2', target)
          : row.replace('C1', action === 'fire' && !target ? 'E' : target)),
    )
  })
  if (actions.includes('fire') && /^[SC]\d+$/.test(target))
    rows.push(id + ' [W]eapons [F]ire ' + target + ' [F]ocus [E]ngines · Trade hull damage for system damage. Choose E for Engines, W for Weapons, S for Shield generator or R for Reactor.')
  if (actions.includes('follow') && actions.includes('fire'))
    rows.push(id + ' [FF] ' + target + ' · Follow and Fire once. Follow continues after the shot.')
  rows.push(
    id +
      (id.startsWith('G')
        ? '[!] · Clear group orders and resume individual queues.'
        : '[!] · Cancel all active and queued orders.'),
  )
  return rows
}

export function commandGuide(paused: boolean, topic = '', multiplayer = false): Guide {
  const guide: Guide = []
  function add(section: string, heading: string, rows: string[]) {
    if (topic && topic !== section) {
      if (sections.includes(topic) || (topic === 'Execute' && section !== 'XO')) return
      rows = rows.filter((row) =>
        [...row.split(' · ')[0].matchAll(/\[([a-z]+)\]([a-z]*)/gi)].some(
          ([, key, rest]) => (key + rest).toLowerCase() === topic.toLowerCase(),
        ),
      )
    }
    if (rows.length) guide.push({ heading, rows })
  }
  if (!topic)
    add(
      '',
      'Start here',
      rootCommands(paused, true, false, multiplayer).map(([, example]) => example),
    )
  if (multiplayer && !topic)
    add('', 'Players and Contacts', [
      'Player Anna · Switch by full name or unique prefix. Tab cycles matching players.',
      'Player Anna Maria rename · Rename yourself. Send Player commands separately.',
      'S1 [N]avigation [F]ollow C1 · Follow another player’s ship. Only your crew sees your orders and alerts.',
      'G1 [N]avigation [T]ravel C1 · Move to the contact’s current hex. Each crew has its own IDs.',
    ])
  add('Ship', 'Ship orders', [
    ...orders('S1', actionOrder(false)),
    'S1 [C]omm or S1S2 [C]omm · Open a direct channel. Type Close to return to the crew channel.',
    'SFalcon · Use four or more letters of a unique ship name. Tab suggests IDs after three.',
    'S1S2 [N]avigation [T]ravel NE 3 · Order both ships once.',
    'S1NTH50 · Choose [A]fter group orders, [N]ow, then rejoin or [L]eave group.',
    'S1[M]anagement [L] · Leave all groups and resume individual orders.',
    'S1M[A]dd to group G1 · Join an existing group. Use S1M[T]ransfer to group G2 to change groups.',
    'S1S2M[T]G3 · Transfer both ships. If G3 does not exist, I will create it.',
    'S1S2M[L]eave group · Release each grouped ship from all its groups.',
    'S1S2M[C]reate group G3 · Form a new group with an unused ID. Tab suggests one.',
    'S1 A1 · Inspect an alert for this ship.',
  ])
  add('Group', 'Groups', [
    '[G] [L]ist · List groups and their members.',
    ...orders('G1', actionOrder(true), 'S3'),
    'G1 [C]omm · Open a direct channel with the group commander. Type Close to return.',
    'G1G2G3MC or G1MCG2G3 · Combine G2 and G3 into G1. Append ! to cancel all orders.',
    'G1G2MTG3 or G1G2MCreG4 · Move live members to an existing or new group.',
    'GWing · Use four or more letters of a unique name. Tab suggests IDs after three.',
    'G1![N]avigation [T]ravel NE 3 · Clear every member’s queue before moving.',
  ])
  add('XO', 'Bridge', [
    'XO [H]elp · Show this guide.',
    'XO [H]elp [G]roup · Filter help by topic. Tab lists topics.',
    'XO [S]tatus · Report on your fleet.',
    ...(paused && topic ? ['[E]xecute · Resume the simulation.'] : []),
  ])
  add('Alert', 'Alert replies', [
    'A1 [F]ollow / [W]ait / [C]ancel · Pursue, keep your current course or cancel a shot.',
    'A1 [W]ait / [F]ind way / [C]ancel · Wait for clearance, detour or cancel a blocked order.',
    'A1 [W]ait 5s · Optionally report every 5 seconds. Use m for minutes.',
    'A1 [F]ollow / [M]ove / [S]top · Respond to a moved target. Only available replies appear.',
  ])
  add('Typing', 'Typing orders', [
    'S1 [N]avigation [T]ravel [S] 3 · Move south. S1S requests status and S1NTShip3 targets Ship3.',
    '[!] · Replace orders and clear the queue. Separate commands with commas.',
    '[H] S1 · Show hex numbers until you submit or back out of H.',
    ':source · Restart this scenario and pause at the starting layout.',
    'Numpad · Move the crosshair in Visual mode or an empty Insert input on the crew channel. Press numpad 5 to select. Type IDs with the top number row.',
    'Escape · Go back one level. With empty input, enter Visual mode. Type jk to switch with a draft. Move with h, j, k, l or type an ID or name. Enter selects the lock. Press i to resume typing.',
    ':w, :e, :q, :q! · :w opens Save game. :e opens Load game. :q warns about unsaved progress. :q! starts a new game without saving.',
    ':history · Browse commands. Use S1 :history or G1 :history for one recipient. Add clear to erase that history.',
    'Up and Down after S1 or G1 recall only that recipient’s orders. Enter on an incomplete command · Go back one command level or restore your draft while browsing history.',
    'Space after a ship or command · Show available aliases. S1 [H]42 travels to hex 42. S1 [F] opens Fire Full Target. S1 [F]C1 fires at contact C1.',
    ':[A]lias · List aliases. S1NTT :alias F saves NTT without issuing it. S1 F uses it. :alias [R]emove F deletes it.',
    'Tab / Shift+Tab · Browse without editing. Space or Enter accepts a choice. Escape cancels browsing.',
    'Enter · Execute if ready, then go back one level. Shift+Enter queues an order and clears the input. An idle queue waits for Execute. Use S1NQ1E for navigation or S1WQ1E for weapons. Shift+Escape clears without executing. With Insert mode disabled, double Escape clears.',
    'Double Space · Keep the draft and choose another ship or group. Enter switches. Escape cancels.',
  ])
  return guide
}

export function guideText(sections: Guide) {
  return sections
    .map(({ heading, rows }) => [heading, ...rows].join('\n').replaceAll('[', '').replaceAll(']', ''))
    .join('\n\n')
}

export function selectionHelp(run: Run, id: string, ships: Pilot[]): Guide {
  const group = id.startsWith('G')
  const target = run.fleet.find((u) => !ships.includes(u))?.id ?? run.contacts[0] ?? run.objects[0]
  const actions = availableActions(ships, group).filter((action) => !action.startsWith('follow') || target)
  if (group && run.operations.get(id)?.held && !actions.includes('resume')) actions.push('resume')
  const rows = orders(id, actions, target ?? 'E')
  rows.push(id + ' [C]omm · Open a direct channel. Type Close to return to the crew channel.')
  if (group) return [{ heading: 'Groups', rows }]
  const ship = ships[0]
  if ([...run.groups.values()].some((record) => record.members.includes(id))) {
    rows.push(
      id + 'M[T]ransfer to group G2 · Leave previous groups and join G2. I will create G2 if needed.',
      id + 'NTH50 · Choose [A]fter group orders, [N]ow, then rejoin or [L]eave group.',
      id + '[M]anagement [L] · Leave all groups and resume individual orders.',
    )
  }
  else rows.push(id + 'M[A]dd to group G1 · Join an existing group.')
  if (ship.report) {
    const replies = ship.report.choices.map(replyLabel).map((label) => '[' + label[0] + ']' + label.slice(1))
    rows.push(ship.report.ref + ' ' + replies.join(', ') + ' · Choose a reply to the active alert.')
  }
  return [{ heading: 'Ship orders', rows }]
}
