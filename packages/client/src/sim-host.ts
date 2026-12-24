/** The page's handle on the simulation worker: commands in, snapshots and a short log out. */
import type { LoadedMap } from '@wdw/mapkit'
import type { Command, SaveFile, SimEvent, Snapshot } from '@wdw/sim'
import type { FromWorker, ToWorker } from './sim-protocol.ts'

export interface LogEntry {
  id: number
  tick: number
  event: SimEvent
}

/** What the view and the HUD need from whatever is running a game. */
export interface GameSim {
  send(command: Command): void
  subscribe(listener: () => void): () => void
  /** The latest snapshot, or null before one has arrived. */
  snapshot(): Snapshot | null
  /** The last few events, oldest first; a new array whenever one arrives. */
  log(): readonly LogEntry[]
  failure(): string | null
}

export interface SimHost extends GameSim {
  save(): Promise<SaveFile>
  /** Start the map again from the beginning, or from a save. */
  restart(save?: SaveFile): void
  destroy(): void
}

const LOG_LIMIT = 40

export function createSimHost(map: LoadedMap, save?: SaveFile): SimHost {
  const url = URL.createObjectURL(new Blob([__WDW_WORKER_SRC__], { type: 'text/javascript' }))
  const worker = new Worker(url)
  const listeners = new Set<() => void>()
  const waiting: ((save: SaveFile) => void)[] = []
  let current: Snapshot | null = null
  let entries: readonly LogEntry[] = []
  let failure: string | null = null
  let nextId = 1

  const changed = (): void => {
    for (const listener of listeners) listener()
  }
  const post = (message: ToWorker): void => { worker.postMessage(message) }

  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data
    if (message.t === 'snapshot') {
      const { snapshot } = message
      current = snapshot
      if (snapshot.events.length > 0) {
        const added = snapshot.events.map(event => ({ id: nextId++, tick: snapshot.tick, event }))
        entries = [...entries, ...added].slice(-LOG_LIMIT)
      }
      changed()
      return
    }
    if (message.t === 'saved') {
      for (const resolve of waiting.splice(0)) resolve(message.save)
      return
    }
    failure = message.message
    changed()
  }
  worker.onerror = (event) => {
    failure = event.message === '' ? 'simulation worker failed' : event.message
    changed()
  }

  post({ t: 'start', map, ...(save === undefined ? {} : { save }) })

  return {
    send: command => { post({ t: 'command', command }) },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    snapshot: () => current,
    log: () => entries,
    failure: () => failure,
    save() {
      return new Promise<SaveFile>(resolve => {
        waiting.push(resolve)
        post({ t: 'save' })
      })
    },
    restart(next) {
      entries = []
      post({ t: 'start', map, ...(next === undefined ? {} : { save: next }) })
    },
    destroy() {
      worker.terminate()
      URL.revokeObjectURL(url)
      listeners.clear()
    },
  }
}
