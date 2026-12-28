// Digits end an ID or distance. Keep multi-digit values and incomplete
// command names (such as "mo" for Tab completion) intact.
const actionBeforeParameter =
  /\b(move|patrol|follow|[mpf])(?=(?:(?:ship|[shon])\d+|h|\d+|(?:north(?:east|west)?|south(?:east|west)?|east|west|right|left|up|down|ne|nw|se|sw|[ewns])\d*)\b)/gi
const directionBeforeDistance =
  /\b(north(?:east|west)?|south(?:east|west)?|east|west|right|left|up|down|ne|nw|se|sw|[ew])(?=\d)/gi

export function separateTokens(input: string) {
  return input
    .replace(/(\d)(?=[a-z])/gi, '$1 ')
    .replace(actionBeforeParameter, '$1 ')
    .replace(directionBeforeDistance, '$1 ')
}

export function expandCommand(input: string) {
  const spaced = separateTokens(input)
  // A heading makes the number a distance, even when it precedes the heading.
  const patrol = /\b(p|patrol)\b/i.test(spaced)
  const destination =
    /\b(m|move)\b/i.test(spaced) &&
    spaced.replace(/\b(?:s(?:hip)?\d+|move|m|\d+)\b/gi, '').replace(/[!\s]/g, '') === ''
  return patrol || destination ? spaced.replace(/\b(\d+)\b/g, 'H$1') : spaced
}
