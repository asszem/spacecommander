import { foldName, playerError } from '../simulation/players'
import type { Run } from '../simulation/sandbox'
import type { Preview } from './sandbox'

export const playerPrefix = /^\s*p(?:l(?:a(?:y(?:er?)?)?)?)?\s*/i

// In compact input the first letters of a name may also extend the verb (PLeo).
function nameArgument(input: string, prefix: string, players: Run['players']) {
  const value = input.slice(prefix.length).trim()
  if (/\s$/.test(prefix) || prefix.trim().length === 1) return value
  const raw = input.trimStart()
  for (let i = 1; i < prefix.trim().length; i++) {
    const candidate = raw.slice(i).trim()
    if (players.some((player) => foldName(player.name) === foldName(candidate))) return candidate
  }
  return value
}

export const renameSuffix = /\s+r(?:e(?:n(?:a(?:me?)?)?)?)?\s*$/i

export function playerCommand(run: Run, input: string): Preview | undefined {
  const match = playerPrefix.exec(input)
  if (!match) return
  if (run.players.length < 2) return { text: 'Enable another player in Game Setup first.' }
  const value = nameArgument(input, match[0], run.players)
  if (/[,!]/.test(value)) return { text: 'Send Player on its own, without commas or !.' }
  const rename = renameSuffix.exec(value)
  if (rename && !run.players.some((p) => foldName(p.name).startsWith(foldName(value)))) {
    const name = value.slice(0, rename.index).trim()
    const error = playerError(run.players, name, run.player.color, run.active)
    if (error) return { text: error, playerChoices: [] }
    return {
      playerChoices: [],
      text: 'Rename ' + run.player.name + ' to ' + name,
      commit: () => {
        run.editPlayer(name, run.player.color, run.active)
        return 'Your name is now ' + name + '.'
      },
    }
  }
  const key = foldName(value)
  const matches = run.players.filter((p) => foldName(p.name).startsWith(key))
  const player =
    matches.find((p) => foldName(p.name) === key) ?? (matches.length === 1 ? matches[0] : undefined)
  const playerChoices = matches.map((p) => ({
    label: p.name,
    value: 'Player ' + p.name + ' ',
    color: p.color,
  }))
  if (!player)
    return {
      playerChoices,
      text: !value
        ? 'Choose a player or enter a new name followed by rename.'
        : matches.length
          ? 'Several players match. Choose one with Tab.'
          : 'No player matches. To change your name, append rename.',
    }
  return {
    text: 'Switch to ' + player.name,
    playerChoices,
    switchId: player.id,
    commit: () => {
      run.switchTo(player.id)
      return 'You are now commanding as ' + player.name + '.'
    },
  }
}

export const contactPrefix = /^\s*c(?!\d)(?:o(?:n(?:t(?:a(?:ct?)?)?)?)?)?\s*/i

export function contactCommand(run: Run, input: string): Preview | undefined {
  const match = contactPrefix.exec(input)
  if (!match) return
  const others = run.players.filter(p => p.id !== run.active)
  const key = foldName(nameArgument(input, match[0], others))
  const matches = others.filter(p => foldName(p.name).startsWith(key))
  const suffix = matches.length ? null : /\s+(c\d*)$/.exec(key)
  const owner = matches.find(p => foldName(p.name) === key)
    ?? (key && matches.length === 1 ? matches[0] : undefined)
    ?? (suffix && others.find(p => foldName(p.name) === key.slice(0, suffix.index).trimEnd()))
  if (!owner) {
    const contactChoices = matches.map(p => ({
      label: p.name,
      value: 'Contact ' + p.name + ' ',
      color: p.color,
    }))
    return { contactChoices, text: contactChoices.length ? 'Choose a player.' : 'No matching players.' }
  }
  const prefix = suffix?.[1].toUpperCase() ?? ''
  const contactChoices = run.ships.flatMap(ship => {
    if (ship.owner !== owner.id) return []
    const id = run.label(ship)
    if (!id.startsWith(prefix)) return []
    return [{ label: id, value: 'Contact ' + owner.name + ' ' + id + ' ', color: owner.color }]
  })
  return {
    contactName: owner.name,
    completion: suffix ? undefined : 'Contact ' + owner.name + ' ',
    contactChoices,
    text: contactChoices.length ? 'Use contacts with Travel or Follow.' : 'No matching contacts.',
  }
}
