import { advance, type Frame } from '../simulation/tick'
import { init, type Order } from '../simulation/state'
import { match, defaults, type Setup } from '../config'
import { shown, timing } from '../rendering/timeline'
import { play, silence } from '../audio/effects'
export class Player {
  state = init(defaults)
  frame?: Frame
  times: number[] = []
  paused = true
  replay = false
  speed = 1
  t = 0
  log: Order[] = []
  notice = ''
  completed?: Frame
  get ships() {
    return this.frame ? shown(this.frame, this.t, this.times) : this.state.ships
  }
  get next() {
    return this.state.tick + (this.frame ? 2 : 1)
  }
  start(setup: Setup, replay = false) {
    this.completed = undefined
    silence()
    this.state = init(setup)
    this.t = 0
    this.frame = undefined
    this.paused = false
    this.replay = replay
    this.notice = ''
    if (!replay) this.log = []
  }
  pause(value: boolean) {
    this.paused = value
    if (value) silence()
  }
  begin() {
    const orders = this.log.filter((o) => o.tick === this.next)
    this.frame = advance(this.state, orders)
    this.times = timing(this.frame)
    if (orders.length)
      this.notice = orders
        .map(
          (o, i) =>
            this.frame!.messages[i] +
            ' T' +
            o.tick +
            ' · ' +
            (o.targets.join(' ') || o.owner) +
            ' ' +
            o.field +
            ' ' +
            o.value,
        )
        .join(' / ')
  }
  finish() {
    this.completed = this.frame
    this.state = this.frame!.state
    this.frame = undefined
    this.t = 0
    if (this.state.result) this.pause(true)
  }
  step() {
    if (!this.paused || this.state.result) return
    if (!this.frame) this.begin()
    this.finish()
  }
  update(ms: number) {
    if (this.paused || document.hidden || this.state.result) return
    let dt = (ms * this.speed) / match.tickMs
    while (dt > 0 && !this.paused) {
      if (!this.frame) this.begin()
      const old = this.t,
        inc = Math.min(dt, 1 - old)
      this.t += inc
      dt -= inc
      this.frame!.events.forEach((e, i) => {
        if (this.times[i] > old && this.times[i] <= this.t) play(e)
      })
      if (this.t >= 1) this.finish()
    }
  }
}
