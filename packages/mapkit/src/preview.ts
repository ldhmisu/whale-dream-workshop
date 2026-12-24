/** A small picture of a map for a chat card or a map list: colours and marks, nothing else. */
import type { DefsFiles, Faction, MapFiles, Rect, UnitDef } from './types.ts'

const TILE_COLORS: Record<string, number> = {
  grass: 0xbfe8b0,
  sand: 0xf6e3b8,
  path: 0xe8d3a2,
  water: 0x9ad8f2,
  cliff: 0x8d99ae,
}

/** The colour a tile name is drawn in; a name nobody knows still gets a stable colour. */
export function tileColor(name: string): number {
  const known = TILE_COLORS[name]
  if (known !== undefined) return known
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 0xffffff
  return hash
}

export type PreviewMark = 'spawn' | 'party' | 'hostile' | 'neutral' | 'structure' | 'item'

export interface MapPreview {
  w: number
  h: number
  /** One `#rrggbb` per tile, row-major. */
  ground: string[]
  marks: { x: number; y: number; kind: PreviewMark }[]
  regions: { id: string; rect: Rect }[]
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`
}

/** The faction a unit def belongs to, following `base` until it says so. */
export function factionOf(units: DefsFiles['units'], id: string): Faction {
  let current: string | undefined = id
  for (let depth = 0; current !== undefined && depth < 16; depth++) {
    const def: UnitDef | undefined = units[current]
    if (def === undefined) return 'neutral'
    if (def.faction !== undefined) return def.faction
    current = def.base
  }
  return 'neutral'
}

/**
 * Read whatever a map directory holds and draw it. Nothing here fails on a map
 * that is not valid yet, so a half-written map can still be looked at.
 */
export function previewOf(files: MapFiles): MapPreview {
  const { w, h } = files.map.size
  const ground: string[] = []
  for (let y = 0; y < h; y++) {
    const row = files.terrain.ground[y] ?? ''
    for (let x = 0; x < w; x++) {
      const name = files.terrain.legend[row[x] ?? '']
      ground.push(hex(name === undefined ? 0x202020 : tileColor(name)))
    }
  }

  const marks: MapPreview['marks'] = []
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h
  for (const spawn of files.map.spawns) {
    if (inside(spawn.x, spawn.y)) marks.push({ x: spawn.x, y: spawn.y, kind: 'spawn' })
  }
  for (const unit of Object.values(files.entities.units)) {
    if (inside(unit.x, unit.y)) marks.push({ x: unit.x, y: unit.y, kind: factionOf(files.defs.units, unit.def) })
  }
  for (const structure of Object.values(files.entities.structures)) {
    if (inside(structure.x, structure.y)) marks.push({ x: structure.x, y: structure.y, kind: 'structure' })
  }
  for (const item of Object.values(files.entities.items)) {
    if (inside(item.x, item.y)) marks.push({ x: item.x, y: item.y, kind: 'item' })
  }

  const regions = Object.entries(files.entities.regions)
    .filter(([, region]) => Array.isArray(region?.rect) && region.rect.length === 4)
    .map(([id, region]) => ({ id, rect: region.rect }))

  return { w, h, ground, marks, regions }
}
