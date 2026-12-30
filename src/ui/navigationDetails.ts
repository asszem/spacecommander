import type { Preview } from '../commands/sandbox'
import type { Run } from '../simulation/sandbox'
import { directionPlot } from './target'

function exampleTarget(run: Run, preview: Preview) {
  const members = preview.groupMembers ?? (preview.u ? [preview.u.id] : [])
  return run.fleet.find(ship => !members.includes(ship.id))?.id ?? run.contacts[0] ?? run.objects[0]
}

function queueDetails(p: Preview) {
  const options = p.queueChoices?.map(choice => choice.label.toLowerCase()) ??
    p.commandOptions?.options.map(label => label.toLowerCase()) ?? []
  if (p.queueIndex !== undefined && options.includes('delete')) {
    const keys = options.includes('execute') ? 'Type E to start it now or D to delete it.' : 'Type D to delete this order.'
    return p.text + '\n' + keys
  }
  if (p.resolvedCommand?.endsWith(' Queue') && p.commit) {
    if (!options.length) return p.text + '\nPress Escape to return to Navigation.'
    return 'Review or change queued movement orders.\nType 1 to inspect the first order or press Enter to list them in chat.'
  }
  if (p.commit) return p.text + '\nPress Enter to confirm or Escape to go back.'
  return p.text
}

// Show keys relative to the current level. Keep the simulation's order summaries
// and warnings once the captain has supplied a destination or heading.
export function navigationDetails(run: Run, p: Preview): string | undefined {
  const match = / Navigation(?: (.+))?$/.exec(p.path ?? '')
  if (!match) return
  if (p.invalidTarget && !p.commit) return p.note || p.text
  if (p.needsTravelPolicy) return p.text
  const action = match[1]
  const options = p.commandOptions?.options ?? []
  switch (action) {
    case undefined:
      if (options.includes('Resume') && !options.includes('Travel'))
        return 'Resume paused orders or find a new route.\nType R for Resume or Rc for Recalculate route.'
      if (!options.includes('Travel')) return
      if (!options.includes('Patrol')) return 'Plan a shared route.\nType T for Travel or Escape to go back.'
      return 'Plan a route or manage movement orders.\nType T for Travel' +
        (options.includes('Follow') ? ', F for Follow' : '') +
        (options.includes('Queue') ? ', P for Patrol or Q for Queue.' : ' or P for Patrol.')
    case 'Travel': {
      if (!p.resolvedCommand?.endsWith(' move')) break
      const target = exampleTarget(run, p)
      return target
        ? 'Travel by Direction, Hex or Target.\nTry DE2 for two hexes east, H42 for hex 42 or T\u00a0' + target + ' for that target’s position.'
        : 'Choose Direction or Hex (no Target available).\nType DE2 to go east two hexes or H42 for hex 42.'
    }
    case 'Travel Direction':
      if (!p.commit && !p.canTarget && !p.invalidTarget)
        return 'Choose a more specific heading.\nPress Tab to cycle through matching directions.'
      if (p.canTarget) return 'Choose a heading and distance.\nType NE2 for two hexes northeast or use the arrow keys to plot a route.'
      if (directionPlot(p)) return p.text + '\nUse the arrow keys to extend, Backspace to retrace or Enter to send.'
      break
    case 'Travel Hex':
      return 'Travel to a fixed hex on the map.\nType a destination number like 42 or click a hex.'
    case 'Travel Target':
      if (!p.commit && options.length)
        return 'Travel to a target’s current position.\nType ' + options[0] + ' or press Tab to cycle through targets.'
      if (!p.commit) return p.text + '\nPress Escape to choose Direction or Hex.'
      break
    case 'Follow': {
      if (p.commit || !p.resolvedCommand?.endsWith(' Follow')) break
      const target = exampleTarget(run, p)
      return target
        ? 'Stay beside a ship, contact or asteroid.\nType ' + target + ' or press Tab to choose a target.'
        : 'There is no target to follow.\nPress Escape to return to Navigation.'
    }
    case 'Patrol':
      if (p.resolvedCommand?.endsWith(' Patrol'))
        return 'Repeat a route between waypoints.\nType H42\u00a0H43 or use the arrow keys and press Space to pin each waypoint.'
      if (p.commit) return p.text + '\nPress Space to pin a waypoint or Enter to start the patrol.'
      break
    case 'Queue':
      return queueDetails(p)
    case 'Stop':
      return p.commit
        ? 'Pause movement and keep the remaining orders.\nPress Enter to stop or Escape to go back.'
        : 'There is no active movement to stop.\nPress Escape to return to Navigation.'
    case 'Resume':
      return p.commit
        ? 'Continue the paused movement orders.\nPress Enter to resume or Escape to go back.'
        : 'There are no paused orders to resume.\nPress Escape to return to Navigation.'
    case 'Recalculate route':
      return 'Find new routes without changing destinations or queued orders.\nPress Enter to recalculate or Escape to go back.'
  }
  if (p.commit) {
    const keys = options.includes('After group orders')
      ? 'Type A to wait for group orders, N to go now and rejoin or L to leave the group.'
      : 'Press Enter to send or Escape to go back.'
    return p.text + '\n' + keys
  }
  return p.text
}
