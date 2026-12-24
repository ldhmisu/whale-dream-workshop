/** What the page and the simulation worker say to each other. */
import type { LoadedMap } from '@wdw/mapkit'
import type { Command, SaveFile, Snapshot } from '@wdw/sim'

export type ToWorker =
  | { t: 'start'; map: LoadedMap; save?: SaveFile }
  | { t: 'command'; command: Command }
  | { t: 'save' }

export type FromWorker =
  | { t: 'snapshot'; snapshot: Snapshot }
  | { t: 'saved'; save: SaveFile }
  | { t: 'failed'; message: string }
