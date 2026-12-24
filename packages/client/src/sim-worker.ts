/** The simulation, ticking 20 times a second on its own thread. */
import { Simulation, TICKS_PER_SECOND, type Command } from '@wdw/sim'
import type { FromWorker, ToWorker } from './sim-protocol.ts'

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null
  postMessage(message: FromWorker): void
}

let sim: Simulation | undefined
let timer: ReturnType<typeof setInterval> | undefined
const queue: Command[] = []

function stop(): void {
  if (timer !== undefined) clearInterval(timer)
  timer = undefined
}

function fail(cause: unknown): void {
  stop()
  scope.postMessage({ t: 'failed', message: cause instanceof Error ? cause.message : String(cause) })
}

function tick(): void {
  if (sim === undefined) return
  try {
    sim.step(queue.splice(0))
    scope.postMessage({ t: 'snapshot', snapshot: sim.snapshot() })
  } catch (cause) {
    fail(cause)
  }
}

scope.onmessage = (event) => {
  const message = event.data
  try {
    if (message.t === 'start') {
      stop()
      queue.length = 0
      sim = new Simulation(message.map, message.save === undefined ? {} : { save: message.save })
      scope.postMessage({ t: 'snapshot', snapshot: sim.snapshot() })
      timer = setInterval(tick, 1000 / TICKS_PER_SECOND)
      return
    }
    if (sim === undefined) return
    if (message.t === 'command') queue.push(message.command)
    else scope.postMessage({ t: 'saved', save: sim.save() })
  } catch (cause) {
    fail(cause)
  }
}
