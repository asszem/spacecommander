import { advance, type Frame } from '../simulation/tick'
import { init, type Order } from '../simulation/state'
import { view, match, defaults, validate, type Setup } from '../config'
import { shown, timing } from '../rendering/timeline'
import { play, silence } from '../audio/effects'
export class Player {
  planning = -1
  elapsed = 0
  duration = 10
  history: Pick<Frame, 'decisions' | 'events' | 'orders' | 'messages' | 'initial'>[] = []
  get development() {
    return view.developmentPlayback && !this.drill
  }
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
    this.history = []
    this.elapsed = 0
    this.completed = this.frame = undefined
    this.state = state
    this.drill = state.practice
    this.replay = replay
    this.log = log
    this.t = playhead ?? 0
    if (playhead !== null) this.begin()
  }
  start(setup: Setup, replay = false) {
    this.history = []
    this.elapsed = 0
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
    this.elapsed = 0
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
    this.elapsed = 0
    this.completed = this.frame
    const { events, decisions, orders, messages, initial } = this.frame!
    // Drop scoring alternatives and complete state snapshots from the history window.
    const members = decisions.map((a) => ({
      ...a,
      options: undefined,
      choice: a.choice && { ...a.choice, plan: undefined },
    }))
    this.history.unshift({ events, decisions: members, orders, messages, initial })
    this.history.splice(view.historyTicks)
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
  onTopology?: (units: Frame['decisions']) => void
  // A tick step can cross several distinct movement and casualty batches.
  private topology(from: number, to: number) {
    if (!this.frame || !this.onTopology) return
    let previous = -1
    this.frame.events.forEach((e, i) => {
      const time = this.times[i]
      if (time <= from || time > to || time === previous || !(e.kind === 'move' || e.kind === 'destroy'))
        return
      previous = time
      this.onTopology!(shown(this.frame!, time, this.times))
    })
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
    this.topology(this.t, 1)
    this.finish()
  }
  update(ms: number) {
    if (this.paused || document.hidden || this.state.result) return
    let dt = ms
    while (dt > 0 && !this.paused) {
      if (!this.frame) {
        if (this.development) {
          if (this.planning < 0) return
          const part = Math.min(dt, Math.max(0, this.planning * 1000 - this.elapsed))
          this.elapsed += part
          dt -= part
          if (this.elapsed < this.planning * 1000) return
        }
        this.begin()
        for (const e of this.frame!.events) if (e.at % this.state.setup.rules.tick === 0) play(e)
      }
      const duration = this.development ? this.duration * 1000 : match.tickMs / this.speed
      const old = this.t,
        inc = Math.min(dt / duration, 1 - old)
      this.t += inc
      dt -= inc * duration
      // Snap only numerical noise at exact subtick boundaries.
      const total = this.state.setup.rules.tick
      if (Math.abs(this.t * total - Math.round(this.t * total)) < 1e-8)
        this.t = Math.round(this.t * total) / total
      if (dt < 1e-8) dt = 0
      this.frame!.events.forEach((e, i) => {
        if (this.times[i] > old && this.times[i] <= this.t) play(e)
      })
      this.topology(old, this.t)
      if (this.t >= 1) this.finish()
    }
  }
}
