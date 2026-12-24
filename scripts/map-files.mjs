/** Reads a map directory the way the Host does, so scripts and the plugin agree on its shape. */
import { readFile } from 'node:fs/promises'

const REQUIRED = {
  map: 'map.json',
  terrain: 'terrain.json',
  entities: 'entities.json',
  units: 'defs/units.json',
  skills: 'defs/skills.json',
  items: 'defs/items.json',
}

const OPTIONAL = {
  triggers: 'triggers/triggers.json',
  quests: 'story/quests.json',
  dialogues: 'story/dialogues.json',
}

export async function readMapFiles(mapId) {
  const root = new URL(`../packages/plugin/maps/${mapId}/`, import.meta.url)
  const read = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'))
  const files = {
    map: await read(REQUIRED.map),
    terrain: await read(REQUIRED.terrain),
    entities: await read(REQUIRED.entities),
    defs: {
      units: await read(REQUIRED.units),
      skills: await read(REQUIRED.skills),
      items: await read(REQUIRED.items),
    },
  }
  for (const [key, path] of Object.entries(OPTIONAL)) {
    try {
      files[key] = await read(path)
    } catch (cause) {
      if (cause.code !== 'ENOENT') throw cause
    }
  }
  return files
}
