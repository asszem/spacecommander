import { addressed, channelSender, directPreview, recipientOf } from './comm'
import { parse, type Preview } from './sandbox'
import { bridge, firstOfficer } from './status'
import { tacticalOfficer } from '../simulation/lasers'
import type { Run } from '../simulation/sandbox'
import type { Message } from '../simulation/players'

export type Reply = Extract<Message, { sender: string }>
export type Delivery = {
  reply?: (run: Run, reply: Reply) => void
  record?: (run: Run, command: string, preview: Preview, queue: boolean) => string[]
}

// The parser resolves fleet, groups, aliases and alert numbers through active.
// Bind that getter to the issuer while sharing all simulation writes with Run.
export function forIssuer(run: Run, owner: number) {
  if (!run.crews.has(owner)) throw Error('Unknown commander.')
  return new Proxy(run, {
    get(target, key, receiver) {
      return key === 'active' ? owner : Reflect.get(target, key, receiver)
    },
  })
}

function administration(item: Preview): boolean {
  return !!(
    item.execute ||
    item.switchId !== undefined ||
    item.playerChoices ||
    item.batch?.some(administration) ||
    item.commandParts?.some(administration)
  )
}

export function commitOrders(run: Run, cmd: Preview, queue: boolean, reply: (message: Reply) => void) {
  return (cmd.batch ?? [cmd]).map((order) => {
    const shotId = run.nextShot
    const ack = order.commit!(queue ? 'queue' : undefined)
    if (
      order.aim &&
      order.fireSummary &&
      !order.sender &&
      order.u?.weapons[0]?.id === shotId &&
      !order.u.weaponHeld
    )
      return { order, ack, firing: true }
    const sender =
      order.sender ??
      order.report?.order.groupSender ??
      (order.fireSummary && order.u ? tacticalOfficer(order.u) : undefined)
    if (sender) reply({ sender, ack, guide: order.guide })
    else if (order.u) reply({ sender: bridge(order.u), ack: ack.replace(/^S\d+ (?:· )?/, '') })
    else reply({ sender: 'Bridge', ack })
    return { order, ack }
  })
}

export function submitAI(run: Run, input: string, delivery: Delivery = {}, queue = false) {
  const state = run.crew.commander
  if (run.paused || run.player.control !== 'ai' || !state) return false
  const direct = state.channel
  const read = (text: string) => (direct ? directPreview(run, direct, text) : parse(run, text))
  let cmd = read(input)
  if (queue && cmd.needsTravelPolicy) cmd = read(input + ' After group orders')
  if (administration(cmd) || (!cmd.commit && !cmd.comm)) return false
  const reply = (message: Reply) =>
    delivery.reply ? delivery.reply(run, message) : run.crew.history.push(message)
  const command = cmd.quick?.command ?? (direct && !cmd.comm ? addressed(input, direct) : input)
  const orders = cmd.batch ?? [cmd]
  const first = recipientOf(cmd)
  const recipient =
    direct || cmd.comm || (orders.every((order) => recipientOf(order) === first) ? first : undefined)
  const recognized = delivery.record?.(run, command, cmd, queue)
  run.crew.history.push({ command, recognized, recipient })
  if (cmd.comm) {
    const closing = cmd.comm === 'close'
    const sender = channelSender(run, recipient!)!
    cmd.commit?.()
    state.channel = closing ? '' : cmd.comm
    reply({
      sender,
      ack: closing
        ? 'Captain, I’ve closed our direct channel. You’re back on the crew channel.'
        : 'Captain, our direct channel is open. I’ll receive your orders here. Type Close to return to the crew channel.',
    })
  } else if (cmd.quick?.manage) {
    reply({ sender: direct ? channelSender(run, direct)! : firstOfficer, ack: cmd.commit!() })
  } else commitOrders(run, cmd, queue, reply)
  return true
}
