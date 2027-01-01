import { announceLoss, announceSummary } from './ui/commentary'
import { soundControl } from './ui/sound'
import { advanceBattle } from './ai/commander'
import { commitOrders } from './commands/submission'
import { inspect, showCommanders } from './ui/commanders'
import { VisualMode, moveCursor } from './ui/visualMode'
import { vimCommand } from './ui/vimCommand'
import { advanceRipples, fadingGrid, advanceGridLights, resetGridLights, rippleGrid } from './rendering/grid'
import { mouseRedirect } from './ui/mouseRedirect'
import { revealMessages, stopChatScroll } from './ui/chatScroll'
import { scheduledOrders } from './simulation/groupOperations'
import { encodeGame, gameFiles } from './ui/gameFile'
import { type RecipientPicker, recipientPicker } from './ui/recipient'
import { CommandBack } from './ui/commandBack'
import { commandResult } from './ui/commandDetails'
import { playerPortrait, portraits } from './rendering/kavics'
import { contactPrefix, playerPrefix } from './commands/player'
import { commandInk, tintIds } from './ui/tint'
import { emptyGame, editHex, enablePlayers, migratePlayerNames } from './simulation/setup'
import { playerControls, placementOwner, showRoster } from './ui/players'
import { groupAddress } from './commands/groupAddress'
import { orderMap, type MappedOrder } from './commands/orderMap'
import { shipAddress, shipNames } from './commands/shipAddress'
import { firstOfficer } from './commands/status'
import { addressed, channelSender, directPreview, inChannel, recipientOf, withoutAddress } from './commands/comm'
import { pendingReplies, queueReply, type Reply } from './ui/chatReplies'
import { captainOrders } from './ui/chatText'
import { messageTime } from './ui/chatProfile'
import { showTyping, chatCard } from './ui/chat'
import { showHistory } from './ui/historyDialog'
import { CommandHistory, historyCommand, historySelector } from './ui/commandHistory'
import { expandCommand, hexPrefix, separateTokens } from './commands/spacing'
import { completions, type Choice } from './ui/completion'
import { showSelection, showShipStats } from './ui/shipStatus'
import { Target, setFireHex } from './ui/target'
import { setHintShift, showHint } from './ui/commandHint'
import './ui/sandbox.css'
import './ui/chatProfile.css'
import './ui/chat.css'
import { load, loadProgress, save, saveProgress, checkpointOnExit, hexNumbers, commandOptions, type CommandOption, commandPreference, shipModel } from './ui/layout'
import { rotateTagline } from './ui/tagline'
import { controls, match, view } from './config'
import { Run, describe, type Layout, type Report } from './simulation/sandbox'
import { parse, splitOrders, type Preview } from './commands/sandbox'
import { at, boardPoint, canvas, updateShipColors } from './rendering/arena'
import { boardEntity, displayedFacing, draw } from './rendering/sandbox'
import { cells, type Cell } from './board'
const target = new Target()
const commandBack = new CommandBack()
let picker: RecipientPicker | undefined
let spaceDraft: string | undefined
let lastEscape: number | undefined
let resultDraft = ''
const el = (id: string) => document.getElementById(id)!
window.addEventListener('keydown', event => setHintShift(event.shiftKey), true)
window.addEventListener('keyup', event => setHintShift(event.shiftKey), true)
window.addEventListener('blur', () => setHintShift(false))

const input = el('command') as HTMLInputElement,
  chat = el('chat'),
  menu = el('menu')
const paintInput = commandInk(input)
const speed = el('speed')
for (const rate of view.gameSpeeds) {
  const button = document.createElement('button')
  button.textContent = rate + '×'
  button.title = 'Game speed ' + rate + '×'
  button.value = String(Math.round(match.tickMs / rate))
  button.onclick = () => {
    run.layout.ms = +button.value
    showSpeed()
    save(run.layout, add)
    saveProgress(run, add)
  }
  speed.append(button)
}
function showSpeed() {
  const ms = run.layout.ms
  for (const button of speed.querySelectorAll('button'))
    button.setAttribute('aria-pressed', String(+button.value === ms))
  speed.title = 'Game speed ' + Number((match.tickMs / ms).toFixed(3)) + '×'
}
let visual: VisualMode | undefined
let mapCursor: VisualMode | undefined
let insertEnabled = true
let pendingJ: number | undefined
function placeholder() {
  const hint = direct ? 'Order ' + direct + ' or type Close…' : 'Type an order…'
  return visual ? 'Visual mode' : insertEnabled ? 'Insert mode · ' + hint : hint
}
function changeMode(next?: VisualMode, draft = '') {
  if (next && mapCursor) next.cursor = mapCursor.cursor
  if (next) mapCursor = next
  visual = next
  pendingJ = undefined
  input.placeholder = placeholder()
  input.value = draft
  lastResult = ''
  commandBack.reset()
  input.dispatchEvent(new Event('input'))
}
const preserve = el('preserve-command')
const assistant = el('show-assistant')
function setCommandOption(option: CommandOption, enabled: boolean) {
  el(option).setAttribute('aria-checked', String(enabled))
  if (option === 'insert-mode') {
    insertEnabled = enabled
    if (run) mapCursor = enabled ? new VisualMode(run, '') : undefined
    if (!enabled && visual) changeMode(undefined, visual.draft)
    if (!input.readOnly) input.placeholder = placeholder()
  }
  if (option === 'allow-mouse') document.body.classList.toggle(option, enabled)
  if (option === 'show-assistant') el('hint').classList.toggle('hide-assistant', !enabled)
}
const execute = el('execute') as HTMLButtonElement
let run: Run, preview: Preview, hover: Cell | undefined, placement: Cell | undefined
let spectatorPoint: ReturnType<typeof boardPoint> | undefined
let hoverId: string | undefined
let fraction = 0,
  previous = performance.now()
const bindings = new Map<string, Report | null>()
let direct = ''
let lastResult = ''
let inspected: string[] = []
let mapped: MappedOrder[] = []
let cycle: Choice[] = [],
  index = 0
const histories = new Map<number, CommandHistory>()
function commandsFor(owner: number) {
  if (!histories.has(owner)) histories.set(owner, new CommandHistory(add, owner))
  return histories.get(owner)!
}
let commandHistory: CommandHistory
function prepareCrews() {
  for (const crew of run.crews.values()) {
    if (!crew.history.length)
      crew.history.push({
        sender: firstOfficer,
        ack: 'Welcome aboard, Captain. All systems are nominal. We’re ready to go. If you need help, type XO Help.',
      })
    for (const event of crew.events.splice(0)) {
      if (typeof event !== 'string' && 'sender' in event) recordReply(event, undefined, crew)
      else crew.history.push(event)
    }
  }
}
let channelChanged = true
function resetInput(channel = '') {
  channelChanged = true
  lastEscape = undefined
  lastResult = ''
  commandBack.reset()
  picker = undefined
  spaceDraft = undefined
  resultDraft = ''
  direct = channel
  chat.classList.toggle('direct', !!direct)
  el('channel').textContent = direct ? 'Direct Comm Channel' : 'Crew channel'
  visual = undefined
  mapCursor = insertEnabled && !input.readOnly ? new VisualMode(run, '') : undefined
  pendingJ = undefined
  input.placeholder = placeholder()
  commandHistory?.finish()
  commandHistory = commandsFor(run.active)
  target.clear()
  inspected = []
  bindings.clear()
  cycle = []
  input.value = ''
  menu.hidden = true
  spectatorPoint = undefined
  hover = placement = undefined
  hoverId = undefined
}
const spectatorButton = el('spectator')
let spectator = false
const commentary: HTMLElement[] = []
let visits = 0
let announcedLosses = 0
function setSpectator(enabled: boolean) {
  spectatorPoint = undefined
  hover = hoverId = undefined
  spectator = enabled
  spectatorButton.title = enabled ? 'Next commentary · Select a player to leave' : 'Spectator mode'
  spectatorButton.setAttribute('aria-pressed', String(enabled))
}
spectatorButton.onclick = () => {
  if (setup.active) return
  commentary.push(announceSummary(run, visits++))
  if (spectator) return renderChat(true)
  protectHuman()
  setSpectator(true)
  restoreInput()
  refresh()
}
function protectHuman() {
  if (spectator) return
  if (run.player.control === 'ai') return
  run.crew.human = {
    draft: visual?.draft ?? picker?.draft ?? input.value, channel: direct,
    alerts: [...bindings].map(([ref, report]) => [ref, report?.at ?? -1]),
  }
}
function restoreInput(channel = '') {
  if (spectator) {
    resetInput()
    input.readOnly = true
    input.placeholder = 'Spectating · Select a player to return'
    el('channel').textContent = 'Battle commentary'
    return
  }
  const ai = run.player.control === 'ai'
  input.readOnly = ai
  const human = run.crew.human
  const id = ai ? run.crew.commander?.channel : human?.channel ?? channel
  const stale = id && !channelSender(run, id)
  resetInput(stale ? '' : id)
  if (ai) input.value = run.crew.commander?.draft ?? ''
  else if (human && !stale) {
    input.value = human.draft
    for (const [ref, at] of human.alerts)
      bindings.set(ref, run.reports.find(r => r.ref === ref && r.at === at) ?? null)
  }
  if (!ai) run.crew.human = undefined
}
function watch(id: number) {
  if (!spectator && id === run.active) return input.focus()
  protectHuman()
  setSpectator(false)
  run.switchTo(id)
  rosterChanged()
}
function toggleControl(id: number) {
  const player = run.players.find(p => p.id === id)!
  if (id === run.active) protectHuman()
  player.control = player.control === 'ai' ? 'human' : 'ai'
  run.crews.get(id)!.commander = undefined
  if (!spectator && id === run.active) restoreInput()
  if (!setup.active) {
    refresh()
    if (id === run.active && !input.readOnly) input.focus()
  }
  save(run.layout, add)
  saveProgress(run, add)
}
function rosterChanged() {
  restoreInput()
  refresh()
  save(run.layout, add)
  saveProgress(run, add)
  chat.scrollTop = chat.scrollHeight
}
function changePlayer(id: number) {
  run.switchTo(id)
  run.crew.history.push({
    sender: firstOfficer,
    ack: 'You are now commanding as ' + run.player.name + '.',
    playerName: run.player.name,
  })
  rosterChanged()
  input.focus()
}
let setupNotice: { sender: string; ack: string } | undefined
const setup = playerControls(() => run, () => pause(true, ''), () => {
  updatePlayback()
  updateShipColors(run)
  paint()
  save(run.layout, add)
  saveProgress(run, add)
}, (resume) => {
  if (direct && !channelSender(run, direct)) resetInput()
  prepareCrews()
  if (resume) return pause(false)
  setupNotice = {
    sender: firstOfficer,
    ack: !run.ships.length
      ? 'Add at least one ship in Game Setup before starting the game.'
      : run.awaitingStart
      ? 'The game is paused. Select START! or press Shift+Space or Numpad Enter to begin.'
      : 'The game is paused. Select Resume or press Shift+Space or Numpad Enter to continue.',
  }
  run.crew.history.push(setupNotice)
  previous = performance.now()
  refresh()
  chat.scrollTop = chat.scrollHeight
  saveProgress(run, add)
  input.focus()
}, paint, toggleControl, restartPaused)
function add(message: string | Report) {
  run.crew.history.push(message)
  renderChat(true)
}
let delayedResult: { text: string; replies: object[] } | undefined
function recordReply(message: string | Reply, waiting?: object[], crew = run.crew) {
  const reply = typeof message === 'string' ? { sender: 'Bridge', ack: message } : message
  waiting?.push(reply)
  queueReply(crew, reply, (delivered) => {
    if (crew !== run.crew) return
    if (delayedResult?.replies.includes(delivered) && !delayedResult.replies.some(item => pendingReplies.has(item))) {
      if (lastResult === delayedResult.text) interpret()
      delayedResult = undefined
    }
    if (!direct || inChannel(delivered, direct)) renderChat()
  })
}
function renderChat(latest = false) {
  const bottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 10
  const previousCount = chat.childElementCount
  chat.replaceChildren()
  const crew = run.crew
  const typing = new Set<string>()
  const portrait = playerPortrait(run.roster, run.active)
  if (spectator) chat.append(...commentary)
  else for (const [index, entry] of crew.history.entries()) {
    // Give plain Bridge notices a stable identity across channel changes.
    const item = typeof entry === 'string' ? (crew.history[index] = { sender: 'Bridge', ack: entry }) : entry
    if (typeof item !== 'string' && 'sender' in item && pendingReplies.has(item)) {
      if (!direct || inChannel(item, direct)) typing.add(item.sender)
      continue
    }
    const time = messageTime(item)
    if (direct && !inChannel(item, direct)) continue
    const card = chatCard(
      item,
      run.player.name,
      portrait.url,
      time,
      (ref) => {
        if (run.crew !== crew || input.readOnly) return
        if (visual) changeMode()
        picker = undefined
        input.value = ref + ' '
        input.dispatchEvent(new Event('input'))
        input.focus()
      },
      (reply) => {
        if (run.crew === crew) submit(reply, true)
      },
    )
    chat.append(card)
  }
  showTyping(el('typing'), [...typing])
  const added = chat.childElementCount > previousCount
  if (channelChanged || added || latest) chat.style.removeProperty('--chat-space')
  if (channelChanged) {
    stopChatScroll()
    channelChanged = false
    chat.scrollTop = chat.scrollHeight
  } else if (added) {
    sound.message()
    revealMessages(chat, previousCount)
  } else if ((bottom || latest) && chat.scrollTop + chat.clientHeight < chat.scrollHeight) {
    chat.scrollTop = chat.scrollHeight
  }
}
function boardPreview() {
  if (input.readOnly || visual) return preview
  return showHexes || (!direct && hexPrefix.test(input.value)) ? { ...preview, overlay: true } : preview
}
const kavics = el('kavics')
let portraitIndex = 0
function selectModel(index: number) {
  portraitIndex = index ? 1 : 0
  kavics.title = portraitIndex ? 'Show ships' : 'Show Kavics guinea pigs'
  kavics.setAttribute('aria-pressed', String(Boolean(portraitIndex)))
  if (!portraitIndex) return
  for (const portrait of portraits) {
    if (portrait.image.src) continue
    portrait.image.onload = paint
    portrait.image.src = portrait.url
  }
}
kavics.onclick = () => {
  selectModel(1 - portraitIndex)
  shipModel(add, portraitIndex)
  paint()
  input.focus()
}
function paint() {
  const editor = setup.active ? setup.preview : undefined
  if (editor) showShipStats(el('orders'), run, run.ships.find(u => u.p.i === (editor.from ?? editor.hover?.i)))
  draw(
    run,
    editor ? { text: '' } : boardPreview(),
    editor?.hover,
    editor ? [] : mapped,
    Boolean(portraitIndex),
    editor,
    spectator,
    mapCursor && { cell: mapCursor.cursor, subtle: !visual },
  )
  if (!editor && spectator && spectatorPoint && hover) {
    const ship = boardEntity(run, spectatorPoint, hover)?.ship
    if (ship?.id !== hoverId) {
      hoverId = ship?.id
      showHoveredShip()
    }
  }
}
function readCommand(value: string): Preview {
  const vim = vimCommand(value)
  if (vim) return { text: vim.text, recognized: vim.label, completion: vim.label }
  const history = historyCommand(run, value, direct)
  if (history) {
    const text = value.trim() === ':'
      ? ':history shows orders. :alias lists aliases. :source restarts the scenario. :w saves, :e opens a game and :q asks to quit. :q! starts a new game without saving.'
      : (history.clear ? 'Clear' : 'Show') + ' command history for ' + (history.scope ?? run.player.name) + '.'
    return { text, note: text, recognized: value, commandOptions: { address: '', options: [history.completion.trim()] } }
  }
  return direct ? directPreview(run, direct, value) : parse(run, value)
}
function enterAction() {
  if (picker || !input.value.trim() || (preview.contactName && preview.completion)) return
  if (vimCommand(input.value)) return 'execute'
  const history = historyCommand(run, input.value, direct)
  if (history) return history.ready ? 'execute' : 'select'
  if (preview.quick && !preview.commit && !preview.comm)
    return preview.quick.canExpand ? 'expand' : 'escape'
  if (preview.asteroidId || preview.needsTravelPolicy || preview.ambiguous) return 'escape'
  const toggleHexes = !direct && input.value.trim().toLowerCase() === 'h'
  if (preview.commit || preview.execute || preview.comm || toggleHexes) return 'execute'
  const first = preview.commandOptions?.options[0]
  // Create group suggests an unused ID, not an existing target.
  if (first && /^G\d+$/.test(first) && preview.path?.endsWith(' Management Create group')) return 'select'
  if (preview.resolvedCommand?.endsWith(' move') && preview.path?.endsWith(' Travel')) return 'select'
  if (first && !preview.invalidTarget && !preview.report &&
      !/^[SGCO]\d+|^\d/.test(first) && preview.path &&
      !preview.path.endsWith(' Target')) return 'select'
  return 'back'
}

function quickParent(value: string) {
  return direct ? value.slice(direct.length + 1) : value
}

function backOneLevel() {
  input.value = commandHistory.browsing
    ? commandHistory.finish()
    : preview.quick ? quickParent(preview.quick.parent) : commandBack.back(input.value, run, direct)
  input.dispatchEvent(new Event('input'))
}

function interpret(followTarget = false) {
  if (input.readOnly) {
    preview = { text: '' }
    mapped = []
    const hint = el('hint')
    if (hint.hasChildNodes()) {
      hint.replaceChildren()
      el('command-ready').replaceChildren()
      el('command-ready').classList.remove('queue')
      el('switch-draft').hidden = true
    }
    if (spectator) showHoveredShip()
    else el('orders').replaceChildren()
    paintInput()
    paint()
    return
  }
  if (visual) {
    const { lock, matches } = visual.lookup(run, input.value)
    if (lock && lock.p !== visual.cursor) {
      visual.cursor = lock.p
      rippleGrid(lock.p, true)
    }
    const text = lock ? lock.id + ' locked. Press Enter to select it or i to resume your draft.'
      : input.value ? matches.length ? 'Keep typing to choose ' + matches.map(m => m.id).join(', ') + '.' : 'No match. Press Escape to clear your search.'
      : 'Move with h, j, k, l or type an ID or name. Press i to resume your draft.'
    preview = { text, commandOptions: { address: '', options: [] } }
    mapped = []
    showSelection(el('orders'), run, lock?.id.startsWith('S') ? [lock.id] : [], lock?.id.startsWith('O') ? lock.id : undefined)
    paintInput()
    showHint(el('hint'), run, preview, '', [], 0, text)
    const label = el('hint').querySelector('.command-preview')
    if (label) label.textContent = 'Visual mode' + (lock ? ' · ' + lock.id : '')
    paint()
    return
  }
  const recipients = picker ?? recipientPicker(run, input.value, direct)
  const draftLabel = el('switch-draft')
  if (draftLabel.hidden === !!picker) {
    draftLabel.hidden = !picker
    draftLabel.textContent = picker?.draft ?? ''
    if (picker) tintIds(draftLabel, true)
    input.placeholder = picker ? 'Ship or group…' : placeholder()
  }
  if (picker) {
    showSelection(el('orders'), run, picker.current)
    preview = picker.preview(run, input.value)
    paintInput()
    showHint(el('hint'), run, preview, input.value, [], 0, preview.text)
    return
  }
  if (!input.value) commandBack.reset()
  const draft = direct ? addressed(input.value, direct) : input.value
  const playerInput = playerPrefix.test(draft) || contactPrefix.test(draft)
  const commands = playerInput
    ? []
    : splitOrders(draft, run.groups).map((value) =>
        expandCommand(shipAddress(groupAddress(value, run.groups).command, shipNames(run)).command),
      )
  // Only bind alert addresses. Names may contain text such as A1.
  const refs = new Set(
    commands.flatMap((command) => {
      const ref = /^(?:[sg]\d+\s+)?(a\d+)\b/i.exec(command.trim())?.[1]
      return ref ? [ref.toUpperCase()] : []
    }),
  )
  for (const id of bindings.keys()) if (!refs.has(id)) bindings.delete(id)
  for (const id of refs)
    if (!bindings.has(id)) bindings.set(id, run.reports.find((r) => r.ref === id) ?? null)
  preview = commandHistory.recalledLegacy
    ? {
        text: 'Saved 008 command. Edit or replace it before submitting. Use NT for Travel, WF for Fire and M for Management.',
        commandOptions: { address: '', options: [] },
      }
    : [...bindings.values()].some((r) => !r || r.answered)
      ? { text: 'Alert expired. Clear this draft and review the current request.' }
      : readCommand(input.value)
  showSelection(el('orders'), run, preview.asteroidChoices ? [] : recipients?.current ?? [], preview.asteroidId)
  paintInput(
    preview.switchId
      ? run.players.find((p) => p.id === preview.switchId)?.color
      : preview.playerChoices && preview.commit
        ? run.player.color
        : undefined,
  )
  const expanded = preview.resolvedCommand
    ? expandCommand(preview.resolvedCommand)
    : (commands.at(-1) ?? input.value)
  const alertId = /^\s*(A\d+)\b/i.exec(expanded)?.[1].toUpperCase()
  const alert = alertId && bindings.get(alertId)
  if (alert && !alert.answered && !alert.members && (!direct || alert.ship.id === direct))
    preview.alertSender = alert.ship
  if (input.value && input.value !== resultDraft) {
    inspected = []
    lastResult = ''
  }
  mapped =
    preview.u && preview.queueIndex !== undefined
      ? orderMap(run, preview.u, true).filter((order) => order.index === preview.queueIndex)
      : run.fleet.filter((ship) => inspected.includes(ship.id)).flatMap((ship) => orderMap(run, ship))
  target.decorate(preview, expanded, run)
  // Only deliberate edits move the crosshair. Refreshes and the j in jk must
  // preserve a more recent pointer position, even with an active command.
  if (mapCursor && followTarget) {
    const aim = preview.aim
    const cell = aim?.target.startsWith('H') ? cells[Number(aim.target.slice(1)) - 1]
      : aim?.key ? run.entity(aim.target, run.active, aim.key) : preview.cursor
    if (cell) mapCursor.cursor = cell
  }
  const waiting = delayedResult?.text === lastResult && delayedResult.replies.some(item => pendingReplies.has(item))
  showHint(el('hint'), run, preview, expanded, cycle, index, waiting ? 'Awaiting reply…' : lastResult, enterAction())
  paint()
}
function updatePlayback() {
  const action = !run.paused ? 'Pause' : run.awaitingStart && !setup.active ? 'START!' : 'Resume'
  el('playback-action').textContent = action
  execute.classList.toggle('awaiting-start', run.awaitingStart)
  execute.dataset.paused = String(run.paused)
  document.body.classList.toggle('paused', run.paused)
  execute.disabled = setup.active && !run.ships.length
  execute.title = setup.active
    ? execute.disabled ? 'Add a ship to resume' : 'Resume'
    : run.paused ? action + ' (Shift+Space, Numpad Enter or E then Enter)' : 'Pause (Shift+Space or Numpad Enter)'
}
function refresh() {
  if (direct && !channelSender(run, direct)) resetInput()
  updateShipColors(run)
  showRoster(run, spectator)
  showCommanders(run, watch, toggleControl, spectator)
  const latest = run.events.length > 0
  prepareCrews()
  updatePlayback()
  interpret()
  renderChat(latest)
}
function restart(layout: Layout, restored?: Run, channel = '') {
  rotateTagline(el('tagline'))
  resetGridLights()
  commentary.length = 0
  visits = announcedLosses = 0
  run = restored ?? new Run(layout)
  restoreInput(channel)
  fraction = 0
  previous = performance.now()
  showSpeed()
  const migrated = migratePlayerNames(run)
  if (enablePlayers(run) || migrated) {
    save(layout, add)
    if (restored) saveProgress(run, add)
  }
  if (!restored) saveProgress(run.players.some(p => p.control === 'ai') ? run : null, add)
  refresh()
  input.focus()
}
function pause(value: boolean, message = value ? 'The simulation paused.' : 'The simulation resumed.') {
  if (!value && !run.ships.length) {
    value = true
    message = 'Add at least one ship in Game Setup before starting the game.'
    add(message)
  }
  lastResult = message
  cycle = []
  if (value && !run.paused) rotateTagline(el('tagline'))
  if (!value) {
    if (setupNotice && run.crew.history.at(-1) === setupNotice)
      setupNotice.ack = run.awaitingStart ? 'The game has started.' : 'The game has resumed.'
    setupNotice = undefined
    run.awaitingStart = false
  }
  run.paused = value
  saveProgress(run, add)
  previous = performance.now()
  menu.hidden = true
  refresh()
  input.focus()
}
function toggleHexes() {
  if (run.player.control === 'ai') return
  showHexes = !showHexes
  hexNumbers(add, showHexes)
  paint()
}

window.addEventListener(
  'keydown',
  (event) => {
    if (setup.active || document.querySelector('dialog[open]')) return
    if (event.ctrlKey || event.metaKey || event.isComposing) return
    if (!event.altKey && (event.shiftKey ? event.code === 'Space' : event.code === 'NumpadEnter')) {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) pause(!run.paused)
      return
    }
    if (!event.altKey) return
    if (event.code === 'KeyP') {
      event.preventDefault()
      const tabs = el('fleets')
      const active = tabs.querySelector<HTMLButtonElement>('[aria-pressed=true]:enabled')
      const available = tabs.querySelector<HTMLButtonElement>('[aria-pressed]:enabled')
      ;(active ?? available ?? tabs.querySelector('button'))?.focus()
      return
    }
    if (!['KeyH', 'KeyX'].includes(event.code) && !['h', 'x'].includes(event.key.toLowerCase())) return
    event.preventDefault()
    if (!event.repeat) toggleHexes()
  },
  { capture: true },
)

function submit(value: string, clicked = false, queue = false) {
  if (spectator) return
  if (run.player.control === 'ai') return
  if (picker && !clicked) {
    const id = picker.selection(run, value)
    if (!id) return
    const draft = picker.replace(id)
    picker = undefined
    if (direct) {
      resetInput(id)
      renderChat(true)
    }
    commandBack.reset()
    input.value = draft
    input.dispatchEvent(new Event('input'))
    input.focus()
    return
  }
  input.focus()
  cycle = []
  if (visual && clicked) changeMode(undefined, visual.draft)
  if (visual) {
    const { lock } = visual.lookup(run, value)
    if (lock) {
      if (direct) {
        resetInput()
        renderChat(true)
      }
      if (mapCursor) mapCursor.cursor = lock.p
      changeMode(undefined, lock.id)
    }
    return
  }
  const vim = !clicked && vimCommand(value)
  if (vim) {
    input.value = ''
    input.dispatchEvent(new Event('input'))
    if (vim.button) el(vim.button).click()
    else {
      lastResult = vim.text
      interpret()
    }
    return
  }
  const history = !clicked && historyCommand(run, value, direct)
  if (history) {
    if (!history.ready) return
    const { scope } = history
    input.value = history.prefix
    input.dispatchEvent(new Event('input'))
    if (history.clear) {
      commandHistory.clear(scope, run)
      lastResult = 'Cleared command history for ' + (scope ?? run.player.name) + '.'
      interpret()
    } else showHistory(commandHistory.list(scope, run), scope)
    return
  }
  const preserveEnabled = preserve.getAttribute('aria-checked') === 'true'
  const confirmation = (message: string) => preserveEnabled ? message : ''
  if (!direct && value.trim().toLowerCase() === 'h') {
    commandHistory.record(value.trim())
    input.value = ''
    toggleHexes()
    lastResult = confirmation(showHexes ? 'Hex numbers are visible.' : 'Hex numbers are hidden.')
    interpret()
    return
  }
  // Shift+Enter chooses the non-interrupting policy for a grouped ship.
  const afterGroup = queue && preview.needsTravelPolicy
  if (afterGroup) value = value.trimEnd() + ' After group orders'
  const cmd = clicked || afterGroup ? readCommand(value) : preview
  if (run.paused && cmd.commit && (cmd.batch || value.includes('!') ||
      (!cmd.playerChoices && !cmd.comm && !cmd.quick?.manage && !cmd.guide && !cmd.statusIds))) {
    lastResult = 'Resume before issuing orders. Your draft is still here.'
    interpret()
    return
  }
  if (cmd.quick?.manage && cmd.commit) {
    const ack = cmd.commit()
    run.crew.history.push({ sender: direct ? channelSender(run, direct)! : firstOfficer, ack })
    input.value = ''
    lastResult = ack
    saveProgress(run, add)
    refresh()
    return
  }
  if (cmd.comm) {
    const closing = cmd.comm === 'close'
    const recipient = closing ? direct : cmd.comm
    const sender = channelSender(run, recipient)
    if (!sender) return
    cmd.commit?.()
    run.crew.history.push({ command: value.trim(), recognized: captainOrders(run, cmd, value), recipient })
    recordReply({
      sender,
      ack: closing
        ? 'Captain, I’ve closed our direct channel. You’re back on the crew channel.'
        : 'Captain, our direct channel is open. I’ll receive your orders here. Type Close to return to the crew channel.',
    })
    resetInput(closing ? '' : recipient)
    lastResult = confirmation(closing ? 'You are back on the crew channel.' : 'Direct channel open. Orders now go to ' + recipient + '.')
    refresh()
    saveProgress(run, add)
    chat.scrollTop = chat.scrollHeight
    return
  }
  if (cmd.asteroidId) {
    input.value = cmd.asteroidId
    interpret()
    return
  }
  if (cmd.contactName && cmd.completion) {
    input.value = cmd.completion
    interpret()
    return
  }
  if (cmd.execute || cmd.commit) {
    const command = cmd.quick?.command ?? value.trim()
    const orders = cmd.batch ?? [cmd]
    const first = recipientOf(cmd)
    const recipient = direct || (orders.every((order) => recipientOf(order) === first) ? first : undefined)
    const full = direct && !cmd.quick ? addressed(command, direct) : command
    run.crew.history.push({ command: full, recognized: captainOrders(run, cmd, full, queue), recipient, switchId: cmd.switchId })
    commandHistory.record(full)
  }
  if (cmd.switchId !== undefined) {
    changePlayer(cmd.switchId)
    lastResult = confirmation('You are now commanding as ' + run.player.name + '.')
    interpret()
    return
  }
  if (cmd.playerChoices && cmd.commit) {
    const ack = cmd.commit()
    run.crew.history.push({ sender: firstOfficer, ack, playerName: run.player.name })
    rosterChanged()
    lastResult = confirmation(ack)
    interpret()
    input.focus()
    return
  }
  if (cmd.execute && !cmd.batch) {
    input.value = ''
    lastResult = confirmation(run.paused ? 'The simulation resumed.' : 'The simulation is already running.')
    if (!run.paused) add('Simulation already running.')
    pause(false, lastResult)
    return
  }
  if (!cmd.commit) {
    if (clicked) add(cmd.text)
    else if (!queue && cmd.quick?.canExpand && cmd.quick.command) {
      input.value = quickParent(cmd.quick.command)
      input.dispatchEvent(new Event('input'))
    } else if (!queue && enterAction() === 'back') backOneLevel()
    else interpret()
    return
  }
  // Only keep the active hierarchy. Never put completed batch orders back in the input.
  const retain = preserveEnabled &&
    !clicked && !queue && !cmd.execute && !cmd.report && (direct || cmd.path) &&
    splitOrders(value, run.groups).length === 1
  const parent = retain ? cmd.quick ? quickParent(cmd.quick.parent) : commandBack.back(value, run, direct) : ''
  const waiting: object[] = []
  const results = commitOrders(run, cmd, queue, reply => recordReply(reply, waiting))
    .map(({ order, ack, firing }) => firing ? 'Fire order issued.' : commandResult(order, ack))
  if (cmd.execute) results.push('The simulation resumed.')
  lastResult = confirmation(results.length > 2 ? results[0] + ' See chat for the other orders.' : results.join(' '))
  if (!clicked) {
    inspected = cmd.statusIds ?? []
    target.clear()
    input.value = resultDraft = parent
    if (parent) lastResult = ''
    bindings.clear()
  }
  delayedResult = waiting.length && lastResult ? { text: lastResult, replies: waiting } : undefined
  if (cmd.execute) pause(false, lastResult)
  else {
    saveProgress(run, add)
    refresh()
  }
}
input.onblur = () => { lastEscape = pendingJ = undefined }
input.oninput = (event) => {
  if (input.readOnly) {
    input.value = run.crew.commander?.draft ?? ''
    return
  }
  lastEscape = undefined
  const previousJ = pendingJ
  pendingJ = undefined
  if (picker) return interpret()
  if (insertEnabled && !visual && event instanceof InputEvent && !event.isComposing && event.inputType === 'insertText') {
    const end = input.selectionStart ?? 0
    if (event.data === 'j') pendingJ = end
    if (event.data === 'k' && previousJ === end - 1 && input.value.slice(end - 2, end) === 'jk')
      return changeMode(new VisualMode(run, input.value.slice(0, end - 2) + input.value.slice(end)))
  }
  if (resultDraft) {
    inspected = []
    lastResult = ''
    resultDraft = ''
  }
  if (!(event instanceof InputEvent) || event.data !== ' ') spaceDraft = undefined
  commandHistory.finish()
  // Select only on entry into rename mode. Deletion and cursor edits stay native.
  const tail = splitOrders(direct ? addressed(input.value, direct) : input.value, run.groups).at(-1)!
  const resolved = shipAddress(groupAddress(tail, run.groups).command, shipNames(run)).command
  const prefix = /^([sg]\d+)[ -]*m(?:anagement)?[ -]*n(?:ame)?[ -]*$/i.exec(resolved)
  if (prefix?.[0] === resolved && event instanceof InputEvent && event.inputType === 'insertText') {
    const id = prefix[1].toUpperCase().replace(/^SHIP\s*/, 'S')
    const name = run.groups.get(id)?.name ?? run.fleet.find((ship) => ship.id === id)?.name
    if (name && input.selectionStart === input.value.length) {
      if (!input.value.endsWith(' ')) input.value += ' '
      const start = input.value.length
      input.value += name
      input.setSelectionRange(start, input.value.length)
    }
  }
  target.clear()
  cycle = []
  interpret(event instanceof InputEvent && pendingJ === undefined)
}
// Handle Escape before document shortcuts can blur the command field.
window.addEventListener('keydown', (e) => {
  if (e.target !== input || input.readOnly || e.key !== 'Escape') return
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  spaceDraft = undefined
  e.preventDefault()
  e.stopPropagation()
  if (e.repeat) return
  if (cycle.length && !e.shiftKey) {
    cycle = []
    interpret()
    return
  }
  if (insertEnabled && !picker && !e.shiftKey && (visual || !input.value)) {
    changeMode(visual ?? new VisualMode(run, input.value))
    return
  }
  const clear = e.shiftKey || (!insertEnabled && lastEscape !== undefined && e.timeStamp - lastEscape <= controls.doubleEscapeMs)
  cycle = []
  if (clear || picker) {
    input.value = clear ? '' : picker!.draft
    picker = undefined
    inspected = []
    lastResult = ''
    input.dispatchEvent(new Event('input'))
  } else if (input.value) {
    // Escape edits the recalled order. Enter can still dismiss a legacy history entry.
    if (commandHistory.browsing) commandHistory.finish()
    backOneLevel()
  } else if (inspected.length || lastResult) {
    lastResult = ''
    inspected = []
    interpret()
  }
  // Back and picker cancellation dispatch input synchronously, resetting the timestamp.
  lastEscape = clear ? undefined : e.timeStamp
}, true)

function mapKey(e: KeyboardEvent) {
  if (!mapCursor || picker || e.shiftKey) return false
  const digit = /^Numpad([1-9])$/.exec(e.code)?.[1]
  const movement = visual && /^[hjkl]$/.test(e.key) && (!input.value || /^[sco]\d+$/i.test(input.value))
  if (!digit && !movement) return false
  // Drafts and direct channels retain the existing plotting and aiming controls.
  if (!visual && (direct || input.value)) return false
  e.preventDefault()
  const map = mapCursor
  if (digit === '5') {
    if (!e.repeat) {
      const { lock } = map.lookup(run, input.value)
      if (lock) {
        rippleGrid(lock.p, true)
        if (visual) submit(input.value)
        else selectEntity(lock.id)
      }
    }
    return true
  }
  input.value = ''
  const next = moveCursor(map.cursor, digit ?? e.key)
  if (next !== map.cursor) {
    map.cursor = next
    rippleGrid(next, !!map.lookup(run, '').lock)
  }
  interpret()
  return true
}

input.onkeydown = (e) => {
  if (input.readOnly) return
  lastEscape = undefined
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key !== 'k') pendingJ = undefined
  if (mapKey(e)) return
  if (visual) {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) submit(input.value)
    } else if (e.key === 'i' && (!input.value || !visual.lookup(run, input.value + 'i').matches.length)) {
      e.preventDefault()
      changeMode(undefined, visual.draft)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      const { lock } = visual.lookup(run, input.value)
      if (lock) {
        input.value = lock.id
        interpret()
      }
    }
    return
  }
  const previousSpace = spaceDraft
  spaceDraft = undefined
  if (picker) {
    if (e.key === 'Tab') {
      e.preventDefault()
      input.value = picker.tab(run, input.value, e.shiftKey)
      interpret()
    }
    if (e.key === 'Enter' && e.repeat) e.preventDefault()
    return
  }
  const history = historyCommand(run, input.value, direct)
  const vim = vimCommand(input.value)
  if (e.key === 'Tab') {
    e.preventDefault()
    if (e.repeat) return
    if (!cycle.length) {
      const completion = completions(run, input.value, direct, preview)
      const value = vim?.label ?? history?.completion ?? completion.address
      cycle = value ? [{ label: value.trim(), value }] : completion.options
      if (!cycle.length) return
      index = e.shiftKey ? cycle.length - 1 : 0
    } else index = (index + (e.shiftKey ? -1 : 1) + cycle.length) % cycle.length
    interpret()
    return
  }
  if (cycle.length && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault()
    if (!e.repeat) acceptChoice(cycle[index])
    return
  }
  if (cycle.length && e.key !== 'Shift') {
    cycle = []
    interpret()
  }
  if (history && e.key === 'Enter' && !history.ready) {
    e.preventDefault()
    input.value = history.completion
    input.dispatchEvent(new Event('input'))
    return
  }
  if (e.key === 'Enter' && e.shiftKey) {
    e.preventDefault()
    if (!e.repeat) submit(input.value, false, true)
    return
  }
  if (e.key === ' ' && !e.repeat && input.value && input.selectionStart === input.value.length) {
    const next = previousSpace && recipientPicker(run, previousSpace, direct)
    if (next) {
      e.preventDefault()
      picker = next
      cycle = []
      target.clear()
      input.value = ''
      interpret()
      return
    }
    spaceDraft = input.value
  }
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown'
  const recall = vertical && !e.shiftKey && !e.code.startsWith('Numpad')
  // Recalled movement commands must not capture the next history keystroke.
  const scope = recall && !direct ? historySelector(input.value, true, run) : undefined
  if (!recall || (!commandHistory.browsing && !scope)) {
    const before = input.value
    const previousCursor = preview.cursor
    const result = target.move(e, input, preview, run)
    if (result !== undefined) {
      commandHistory.finish()
      if (result) showHint(el('hint'), run, { ...preview, note: result }, input.value, [], 0, '', enterAction())
      else {
        if (direct) input.value = withoutAddress(input.value)
        commandBack.remember(before, input.value, run, direct)
        interpret(true)
        if (insertEnabled && preview.cursor && preview.cursor !== previousCursor)
          rippleGrid(preview.cursor, !!boardEntity(run, preview.cursor, preview.cursor))
      }
      return
    }
  }
  if (recall && !direct && (!input.value.trim() || scope || commandHistory.browsing)) {
    const command = commandHistory.recall(input.value, e.key === 'ArrowUp' ? -1 : 1, scope, run)
    if (scope) e.preventDefault()
    if (command !== undefined) {
      e.preventDefault()
      target.clear()
      commandBack.reset()
      bindings.clear()
      input.value = command
      input.setSelectionRange(command.length, command.length)
      interpret()
    }
    return
  }
  if (e.key === 'Enter' && e.repeat) e.preventDefault()
  if (e.key === 'Enter' && enterAction() === 'select') {
    e.preventDefault()
    if (e.repeat) return
    const { address, options } = completions(run, input.value, direct, preview)
    if (address) acceptChoice({ label: address.trim(), value: address })
    else if (options.length) acceptChoice(options[0])
  }
}

function acceptChoice(choice: Choice) {
  const before = input.value
  target.clear()
  commandHistory.finish()
  input.value = choice.value
  if (choice.label === 'Ship' && input.value.endsWith('Ship')) input.value += ' '
  commandBack.remember(before, input.value, run, direct)
  cycle = []
  input.setSelectionRange(input.value.length, input.value.length)
  interpret()
}
input.form!.onsubmit = (e) => {
  e.preventDefault()
  submit(input.value)
}
execute.onclick = () => setup.active ? setup.resume() : pause(!run.paused)
el('restart').onclick = () => {
  setup.dismiss()
  restartPaused(run.layout)
}
function restartPaused(layout: Layout) {
  const reset = new Run(layout)
  reset.paused = true
  reset.awaitingStart = true
  restart(reset.layout, reset)
  saveProgress(reset, add)
}
el('new').onclick = () => {
  setup.dismiss()
  restart(emptyGame(run))
  setup.open()
}
mouseRedirect(canvas, input, menu)
function selectEntity(id: string) {
  if (visual || input.readOnly || direct || picker || !menu.hidden) return false
  const draft = input.value.trim()
  if (draft && !/^(?:s(?:hip)?|c|o(?:bject)?)[ -]*\d+$/i.test(draft) && !preview.asteroidId) return false
  if (input.value !== id) {
    commandBack.reset()
    input.value = id
    input.dispatchEvent(new Event('input'))
  }
  input.focus({ preventScroll: true })
  input.setSelectionRange(id.length, id.length)
  return true
}

function showHoveredShip() {
  const ship = run.ships.find(u => u.id === hoverId)
  if (ship) showShipStats(el('orders'), run, ship)
  else el('orders').replaceChildren()
}

canvas.onmousemove = (e) => {
  if (setup.active || (e.buttons && !visual)) return
  const p = at(e)
  const point = boardPoint(e)
  if (spectator) spectatorPoint = point
  const hit = p && boardEntity(run, point, p)
  const id = spectator ? hit?.ship?.id : hit?.id
  // Keyboard movement and searches can move the crosshair within a cached hover.
  const resync = mapCursor && p && (mapCursor.cursor !== p || (visual && input.value))
  if (p === hover && id === hoverId && !resync) return
  hover = p
  hoverId = id
  if (p) rippleGrid(p, !!hit)
  if (mapCursor && p) mapCursor.cursor = p
  if (visual && p) {
    input.value = ''
    interpret()
  } else if (spectator) showHoveredShip()
  else {
    if (id) selectEntity(id)
    if (resync) paint()
  }
}
canvas.onmouseleave = () => {
  spectatorPoint = undefined
  if (spectator && !setup.active) el('orders').replaceChildren()
  hover = undefined
  hoverId = undefined
}
document.onpointerdown = (e) => {
  if (!menu.contains(e.target as Node)) menu.hidden = true
}
canvas.oncontextmenu = (e) => {
  e.preventDefault()
  menu.hidden = true
  const p = at(e)
  if (spectator || setup.active) return
  if (!p || run.ships.some((u) => u.p === p) || run.layout.rocks.includes(p.i)) return
  if (run.layout.ships.some((s) => s.i === p.i)) {
    add('Reserved starting cell. Select Restart game to restore the saved ships before editing.')
    return
  }
  pause(true)
  placement = p
  menu.hidden = false
  menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth) + 'px'
  menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight) + 'px'
  el('ship').focus()
}
menu.onkeydown = (e) => {
  if (e.key === 'Escape') {
    menu.hidden = true
    input.focus()
  }
}
function place(rock: boolean) {
  if (!placement || !run.paused || menu.hidden) return
  const i = placement.i,
    layout = run.layout
  const problem = editHex(run, i, rock ? null : +placementOwner.value, false)
  if (problem) add(problem)
  menu.hidden = true
  save(layout, add)
  saveProgress(run, add)
  refresh()
  input.focus()
}
el('ship').onclick = () => place(false)
el('rock').onclick = () => place(true)
canvas.onclick = (e) => {
  const p = at(e)
  if (!p) return
  if (setup.active) return
  if (input.readOnly) return
  if (mapCursor) {
    mapCursor.cursor = p
    input.focus({ preventScroll: true })
    if (visual) {
      input.value = ''
      const hit = boardEntity(run, boardPoint(e), p)
      if (hit?.ship) submit(hit.id)
      else interpret()
      return
    }
    paint()
  }
  if (preview.fireHexes) {
    if (preview.fireHexes.has(p.i)) {
      setFireHex(input, p.i)
      input.dispatchEvent(new Event('input'))
    }
    input.focus()
    return
  }
  const hit = boardEntity(run, boardPoint(e), p)
  const entity = hit?.id
  const ship = hit?.ship
  if (entity && selectEntity(entity)) return
  const id =
    entity &&
    (preview.u || preview.memberPreviews) &&
    (!ship || preview.u !== ship) &&
    preview.path?.endsWith('Travel')
      ? entity.replace(/^S(\d+)/, 'Ship$1')
      : preview.overlay
        ? 'H' + (p.i + 1)
        : ship || preview.follow ? entity : undefined
  if (!id) return
  const pos = input.selectionStart ?? 0
  const before = input.value.slice(0, pos)
  const partial =
    separateTokens(before.replace(hexPrefix, '')).match(
      preview.overlay ? /\b(?:h\d*|[soc]|\d+)$/i : preview.follow ? /\b[soc]$/i : /$/,
    )?.[0] ?? ''
  const start = pos - partial.length
  input.setRangeText(
    (start && !/\s/.test(before[start - 1]) ? ' ' : '') + id + ' ',
    start,
    input.selectionEnd ?? pos,
    'end',
  )
  input.dispatchEvent(new Event('input'))
  input.focus()
}
const fileDialogOpen = gameFiles(portraits.length, () => encodeGame(run, {
  insertMode: insertEnabled,
  allowMouse: document.body.classList.contains('allow-mouse'),
  assistant: assistant.getAttribute('aria-checked') === 'true',
  preserve: preserve.getAttribute('aria-checked') === 'true',
  hexes: showHexes,
  model: portraitIndex,
  channel: direct,
  fraction,
}, owner => commandsFor(owner).snapshot()), (data) => {
  setup.dismiss()
  const { settings } = data
  for (const owner of run.crews.keys())
    if (!data.run.crews.has(owner)) commandsFor(owner).clear()
  setCommandOption('insert-mode', settings.insertMode ?? true)
  setCommandOption('allow-mouse', settings.allowMouse ?? false)
  setCommandOption('preserve-command', settings.preserve)
  setCommandOption('show-assistant', settings.assistant ?? true)
  showHexes = settings.hexes
  selectModel(settings.model)
  restart(data.run.layout, data.run, settings.channel)
  fraction = settings.fraction
  for (const history of data.histories) commandsFor(history.owner).restore(history)
  commandPreference('insert-mode', add, settings.insertMode ?? true)
  commandPreference('allow-mouse', add, settings.allowMouse ?? false)
  commandPreference('preserve-command', add, settings.preserve)
  commandPreference('show-assistant', add, settings.assistant ?? true)
  hexNumbers(add, showHexes)
  shipModel(add, portraitIndex)
  save(run.layout, add)
  saveProgress(run, add)
})

function advance(delta: number) {
  if (fileDialogOpen()) return
  if (run.paused) {
    if (advanceRipples(delta)) paint()
    return
  }
  fraction += (delta * run.laser.tick) / run.layout.ms
  const n = Math.floor(fraction)
  fraction -= n
  const due = run.ships.some((u) => u.action && u.action.at <= run.now + n)
  const revision = run.alertRevision
  const completed = run.completedOrders
  const effects = run.beams.length > 0 || run.ships.some((u) => u.rotation || u.weapons.length)
  const power = run.ships.map(u => [u.e, u.shield, u.charge])
  let submitted = false
  run.emissions = []
  const fleet = run.ships
  const previousCount = commentary.length
  let before = run.ships
  advanceBattle(run, n, {
    impact: spectator ? () => {
      if (before.length === run.ships.length) return
      for (const ship of before)
        if (!ship.hull) commentary.push(announceLoss(run, ship, announcedLosses++))
      before = run.ships
    } : undefined,
    record(view, command, cmd, queue) {
      submitted = true
      commandsFor(view.active).record(command)
      return captainOrders(view, cmd, command, queue)
    },
    reply: (view, reply) => recordReply(reply, undefined, view.crew),
  })
  const losses = previousCount !== commentary.length
  if (run.emissions.length) sound.volley(run.emissions, Boolean(portraitIndex))
  if (fleet.length !== run.ships.length) {
    for (const ship of fleet) if (!ship.hull) sound.explode(ship.type)
  }
  const draft = run.crew.commander?.draft ?? ''
  const edited = !spectator && input.readOnly && input.value !== draft
  if (edited) input.value = draft
  inspect(run)
  const lights = advanceGridLights(run, delta)
  const waiting = due && run.ships.some((u) => u.action?.kind === 'retry')
  const alertsChanged = revision !== run.alertRevision
  const pending = [...run.crews.values()].some((crew) => crew.events.length)
  if (losses || alertsChanged || pending || submitted || run.paused) refresh()
  else if (edited || due || (effects && input.value) || run.ships.some((u,i) => u.e !== power[i][0] || u.shield !== power[i][1] || u.charge !== power[i][2]))
    interpret()
  else if (lights || effects || run.ships.some((u) => u.action?.move)) paint()
  // Refresh drains crew events into the private histories before checkpointing.
  if (submitted || run.paused || alertsChanged || waiting || run.completedOrders !== completed || pending) saveProgress(run, add)
}
window.addEventListener('pagehide', () => checkpointOnExit(run, add))
document.onvisibilitychange = () => {
  previous = performance.now()
}
function frame(now: number) {
  const delta = now - previous
  previous = now
  if (!document.hidden && delta > 0 && delta < 500) advance(delta)
  if (!document.hidden && fadingGrid()) paint()
  sound.update(run, fileDialogOpen())
  requestAnimationFrame(frame)
}
const warnings: string[] = []
const sound = soundControl(el('sound') as HTMLButtonElement, message => run ? add(message) : warnings.push(message))
let showHexes = hexNumbers((message) => warnings.push(message))
for (const option of commandOptions) {
  setCommandOption(option, commandPreference(option, message => warnings.push(message)))
  el(option).onclick = () => {
    const enabled = el(option).getAttribute('aria-checked') !== 'true'
    setCommandOption(option, enabled)
    commandPreference(option, add, enabled)
  }
}
const savedModel = shipModel((message) => warnings.push(message))
selectModel(portraits[savedModel - 1] ? savedModel : 0)
const initialLayout = load((message) => warnings.push(message))
restart(
  initialLayout,
  loadProgress(initialLayout, (message) => warnings.push(message)),
)
warnings.forEach(add)
new ResizeObserver(paint).observe(canvas)
Object.assign(window, {
  advanceTime: (ms: number) => {
    advance(ms)
    previous = performance.now()
  },
  render_game_to_text: () =>
    JSON.stringify({
      mode: visual ? 'visual' : insertEnabled ? 'insert' : 'classic',
      fadingGrid: fadingGrid(),
      phase: run.paused ? 'paused' : 'running',
      time: run.now,
      mapped: mapped.map(({ ship, label, targets }) => ({ ship, label, targets: targets.map((p) => p.i) })),
      overlay: setup.active ? 0 : boardPreview().fireHexes?.size ?? (boardPreview().overlay ? cells.length : 0),
      player: spectator ? null : run.player.name,
      draft: input.value,
      players: run.players.map((p) => ({
        name: p.name,
        control: p.control ?? 'human',
        color: p.color,
        unread: run.crews.get(p.id)!.unread.size,
      })),
      groups: spectator ? {} : Object.fromEntries(run.groups),
      objects: run.objects,
      asteroidEnergy: run.rocks.map((i) => run.rockEnergy(i)),
      beams: run.beams.length,
      rocks: run.rocks,
      ships: run.ships.map((u) =>
        spectator || u.owner !== run.active
          ? { id: spectator || setup.active ? u.id : run.label(u), i: u.p.i }
          : {
              id: u.id,
              i: u.p.i,
              hull:u.hull, shield:u.shield, integrity:u.integrity, chargeTarget:u.chargeTarget,
              e: u.e,
              charge: u.charge,
              facing: displayedFacing(u, run.laser.rotation),
              weapons: u.weapons,
              queue: scheduledOrders(u).map(describe),
              report: u.report?.ref ?? run.crew.weaponAlerts.find((r) => r.weapon?.amounts[u.id])?.ref,
              held: u.held,
            },
      ),
      cursor: mapCursor?.cursor.i ?? preview.cursor?.i,
      groupRoutes: preview.memberPreviews?.map((member) => member.route?.map((cell) => cell.i)),
      patrolRoute: preview.waypoints && preview.route?.map((cell) => cell.i),
      preview: preview.text,
    }),
})
requestAnimationFrame(frame)
