/**
 * Where maps live: the ones the plugin ships, and the ones made on this
 * machine. A shipped map is read-only, so nothing an agent or the editor
 * writes can break the demo; everything else goes to the user's own directory.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { MAP_ID, type MapFiles } from '@wdw/mapkit'
import type { MapEntry, MapSource } from '@wdw/protocol'

export type { MapEntry, MapSource }

const MAP_FILES = ['map.json', 'terrain.json', 'entities.json', 'defs/units.json', 'defs/skills.json', 'defs/items.json'] as const
const STORY_FILES = {
  triggers: 'triggers/triggers.json',
  quests: 'story/quests.json',
  dialogues: 'story/dialogues.json',
} as const

/** The directory of this machine's own maps, under the DSH home. */
export function userMapsDir(): string {
  return join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'wdw', 'maps')
}

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw cause
  }
}

export class MapStore {
  constructor(private readonly bundled: string, private readonly user: string) {}

  private dir(id: string, source: MapSource): string {
    return join(source === 'bundled' ? this.bundled : this.user, id)
  }

  private async has(id: string, source: MapSource): Promise<boolean> {
    return await readJson<unknown>(join(this.dir(id, source), 'map.json')) !== undefined
  }

  /** The files of one map directory, or null when it is not a map. */
  private async files(dir: string): Promise<MapFiles | null> {
    const [map, terrain, entities, units, skills, items] = await Promise.all(
      MAP_FILES.map(file => readJson<unknown>(join(dir, file))),
    )
    if (map === undefined || terrain === undefined || entities === undefined || units === undefined || skills === undefined || items === undefined) return null
    const [triggers, quests, dialogues] = await Promise.all([
      readJson<NonNullable<MapFiles['triggers']>>(join(dir, STORY_FILES.triggers)),
      readJson<NonNullable<MapFiles['quests']>>(join(dir, STORY_FILES.quests)),
      readJson<NonNullable<MapFiles['dialogues']>>(join(dir, STORY_FILES.dialogues)),
    ])
    return {
      map: map as MapFiles['map'],
      terrain: terrain as MapFiles['terrain'],
      entities: entities as MapFiles['entities'],
      defs: {
        units: units as MapFiles['defs']['units'],
        skills: skills as MapFiles['defs']['skills'],
        items: items as MapFiles['defs']['items'],
      },
      ...(triggers === undefined ? {} : { triggers }),
      ...(quests === undefined ? {} : { quests }),
      ...(dialogues === undefined ? {} : { dialogues }),
    }
  }

  /** Where a map is read from: this machine's copy first, then the shipped one. */
  async sourceOf(id: string): Promise<MapSource | null> {
    if (!MAP_ID.test(id)) return null
    if (await this.has(id, 'user')) return 'user'
    if (await this.has(id, 'bundled')) return 'bundled'
    return null
  }

  async exists(id: string): Promise<boolean> {
    return (await this.sourceOf(id)) !== null
  }

  async read(id: string): Promise<MapFiles | null> {
    const source = await this.sourceOf(id)
    return source === null ? null : this.files(this.dir(id, source))
  }

  async list(): Promise<MapEntry[]> {
    // A user's map shadows a shipped one of the same id, so it is found first.
    const sources: MapSource[] = ['user', 'bundled']
    const found = new Map<string, MapSource>()
    for (const source of sources) {
      let entries
      try {
        entries = await readdir(source === 'bundled' ? this.bundled : this.user, { withFileTypes: true })
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code === 'ENOENT') continue
        throw cause
      }
      for (const entry of entries) {
        if (entry.isDirectory() && MAP_ID.test(entry.name) && !found.has(entry.name)) found.set(entry.name, source)
      }
    }
    const listed = await Promise.all([...found].map(async ([id, source]) => {
      const map = await readJson<MapFiles['map']>(join(this.dir(id, source), 'map.json'))
      return map === undefined ? null : { id, name: map.name, source, w: map.size.w, h: map.size.h }
    }))
    return listed.filter((entry): entry is MapEntry => entry !== null).sort((a, b) => a.id.localeCompare(b.id))
  }

  /** Write a map to this machine's own directory. */
  async write(id: string, files: MapFiles): Promise<void> {
    if (!MAP_ID.test(id)) throw new Error(`"${id}" is not a usable map id`)
    if (!(await this.has(id, 'user')) && await this.has(id, 'bundled')) {
      throw new Error(`map "${id}" ships with the plugin and cannot be changed; create a copy under another id`)
    }
    const dir = this.dir(id, 'user')
    const parts: [string, unknown][] = [
      ['map.json', files.map],
      ['terrain.json', files.terrain],
      ['entities.json', files.entities],
      ['defs/units.json', files.defs.units],
      ['defs/skills.json', files.defs.skills],
      ['defs/items.json', files.defs.items],
    ]
    if (files.triggers !== undefined) parts.push([STORY_FILES.triggers, files.triggers])
    if (files.quests !== undefined) parts.push([STORY_FILES.quests, files.quests])
    if (files.dialogues !== undefined) parts.push([STORY_FILES.dialogues, files.dialogues])
    for (const [file, value] of parts) {
      const path = join(dir, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    }
  }
}
