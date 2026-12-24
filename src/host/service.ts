/**
 * Every map operation, once. The editor and the agent tools both call these,
 * so a change means the same thing however it was asked for.
 */
import {
  applyPatch, checkMap, previewOf, scaffoldMap,
  type LoadedMap, type MapBrief, type MapFiles, type MapPreview, type PatchOp,
} from '@wdw/mapkit'
import { playtest, type PlaytestOptions, type PlaytestReport } from '@wdw/sim'
import type { PageEditor } from '@wdw/server'
import type { MapEntry, MapStore } from './maps.ts'

/** A request the service cannot carry out; the message is meant for the caller. */
export class MapServiceError extends Error {}

/** What the page channel offers its own page: the service the agent tools use. */
export function pageEditor(store: MapStore, service: MapService): PageEditor {
  return {
    patch: (id, ops) => service.patch(id, ops),
    check: async id => (await service.check(id)).problems,
    create: brief => service.create(brief),
    playtest: (id, options) => service.playtest(id, options),
    watch: (id, listener) => store.watch(id, listener),
  }
}

export class MapService {
  constructor(private readonly store: MapStore) {}

  list(): Promise<MapEntry[]> {
    return this.store.list()
  }

  async files(id: string): Promise<MapFiles> {
    const files = await this.store.read(id)
    if (files === null) throw new MapServiceError(`there is no map "${id}"`)
    return files
  }

  async create(brief: MapBrief): Promise<MapFiles> {
    if (await this.store.exists(brief.id)) {
      throw new MapServiceError(`map "${brief.id}" already exists; patch it or pick another id`)
    }
    const files = scaffoldMap(brief)
    await this.store.write(brief.id, files)
    return files
  }

  /** Apply operations and save. A patch that cannot be applied leaves the map on disk alone. */
  async patch(id: string, ops: readonly PatchOp[]): Promise<MapFiles> {
    const next = applyPatch(await this.files(id), ops)
    await this.store.write(id, next)
    return next
  }

  async check(id: string): Promise<{ map: LoadedMap | null; problems: string[] }> {
    return checkMap(await this.files(id))
  }

  async preview(id: string): Promise<MapPreview> {
    return previewOf(await this.files(id))
  }

  async playtest(id: string, options?: PlaytestOptions): Promise<PlaytestReport> {
    const { map, problems } = await this.check(id)
    if (map === null) throw new MapServiceError(`map "${id}" does not pass validation: ${problems.join('; ')}`)
    return playtest(map, options)
  }
}
