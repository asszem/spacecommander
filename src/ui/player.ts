import { advance, type Frame } from '../simulation/tick'
import { init, type Order } from '../simulation/state'
import { view, match, defaults, validate, type Setup } from '../config'
import { shown, timing } from '../rendering/timeline'
import { play, silence } from '../audio/effects'
export class Player {
  drill = false
  single = false
  state = init(defaults)
  frame?: Frame
  times: number[] = []
  paused = true
  replay = false
  profile: 'watch' | 'command' = 'watch'
  speeds = { watch: view.watch, command: view.command }
  get speed() {
    return this.speeds[this.profile]
  }
  set speed(n: number) {
    this.speeds[this.profile] = n
  }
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
  // The committed boundary and log reconstruct execution without serializing presentation events.
  checkpoint() {
    return structuredClone({
      state: this.state,
      log: this.log,
      playhead: this.frame ? this.t : null,
      replay: this.replay,
    })
  }
  restore(data: ReturnType<Player['checkpoint']>) {
    validate(data.state.setup)
    const { state, log, playhead, replay } = structuredClone(data)
    this.pause(true)
    this.completed = this.frame = undefined
    this.state = state
    this.drill = state.practice
    this.replay = replay
    this.log = log
    this.t = playhead ?? 0
    if (playhead !== null) this.begin()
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
            'Command Phase · ' +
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
    if (this.drill) {
      if (this.single || !this.state.ships.length) this.pause(true)
      this.state.result = ''
    }
    this.frame = undefined
    this.t = 0
    if (this.state.result) this.pause(true)
  }
  get offset() {
    return Math.floor(this.t * this.state.setup.rules.tick + 1e-8)
  }
  batch() {
    this.pause(true)
    if (this.state.result) return
    if (!this.frame) {
      this.begin()
      this.t = this.times[0] ?? 0
      return
    }
    const next = this.times.find((time) => time > this.t)
    if (next === undefined) this.finish()
    else this.t = next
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
