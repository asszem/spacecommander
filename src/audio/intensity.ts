import { classes } from './samples'

export function size(type?: string) {
  return Math.max(0, classes.indexOf(type ?? '')) / Math.max(1, classes.length - 1)
}

export type Emission = { type?: string; hit: boolean; target?: string }

export function activity(shots: Emission[]) {
  return shots.reduce((total, shot) =>
    total + 0.045 * (1 + size(shot.type)) + (shot.hit ? 0.08 * (1 + size(shot.target)) : 0), 0)
}

export class Intensity {
  value = 0
  private events: { time: number; weight: number }[] = []

  get bpm() { return 120 + 50 * this.value }

  add(time: number, weight: number) {
    while (this.events.length && time - this.events[0].time >= 3) this.events.shift()
    this.events.push({time, weight})
  }

  advance(now: number, seconds: number, manual?: number) {
    this.events = this.events.filter(event => now - event.time < 3)
    const target = manual ?? Math.min(1, this.events.reduce((sum, e) => sum + e.weight, 0))
    this.value += Math.max(-seconds / 7, Math.min(seconds, target - this.value))
    return this.value
  }
}
