/**
 * Builds a complete, playable map from a short brief: rooms joined by gates,
 * guards in every room, a quest chain that opens the gates, and bosses at the
 * end. The agent edits what comes out of here instead of writing a map from
 * nothing, which is what keeps generated maps valid and winnable.
 */
import type {
  DefsFiles, DialogueDef, EntitiesFile, LocalizedText, MapFile, MapFiles, QuestDef, TerrainFile, Trigger,
} from './types.ts'

export type ThemeId = 'meadow' | 'desert' | 'harbor' | 'ruins' | 'snow'
export type Difficulty = 'easy' | 'normal' | 'hard'

export interface MapBrief {
  /** Directory name of the map: lower-case letters, digits and dashes. */
  id: string
  name: LocalizedText
  theme?: ThemeId
  /** Rooms between the start and the bosses, 2 to 6. */
  areas?: number
  /** Bosses waiting in the last room, 1 to 3. */
  bosses?: number
  difficulty?: Difficulty
  seed?: number
  hero?: LocalizedText
  guide?: LocalizedText
  boss?: LocalizedText
  /** The first line the guide says. */
  intro?: LocalizedText
  /** The name of the last quest. */
  goal?: LocalizedText
}

export const MAP_ID = /^[a-z0-9-]+$/

const AREA_WIDTH = 9
const GAP = 1
const HEIGHT = 15
const DOOR_ROW = 7

interface Theme {
  base: string
  accent: string
  palette: string
}

const THEMES: Record<ThemeId, Theme> = {
  meadow: { base: 'grass', accent: 'sand', palette: 'meadow' },
  desert: { base: 'sand', accent: 'path', palette: 'desert' },
  harbor: { base: 'sand', accent: 'water', palette: 'harbor' },
  ruins: { base: 'path', accent: 'grass', palette: 'ruins' },
  snow: { base: 'sand', accent: 'water', palette: 'snow' },
}

interface Tuning {
  slime: { hp: number; atk: number }
  guard: { hp: number; atk: number }
  boss: { hp: number; atk: number }
  guardLevel: (area: number) => number
  bossLevel: number
  guardsPerArea: number
  potionsPerArea: number
}

const TUNING: Record<Difficulty, Tuning> = {
  easy: {
    slime: { hp: 24, atk: 4 }, guard: { hp: 55, atk: 8 }, boss: { hp: 140, atk: 12 },
    guardLevel: () => 1, bossLevel: 2, guardsPerArea: 2, potionsPerArea: 3,
  },
  normal: {
    slime: { hp: 30, atk: 5 }, guard: { hp: 70, atk: 10 }, boss: { hp: 180, atk: 14 },
    guardLevel: area => Math.min(3, 1 + area), bossLevel: 3, guardsPerArea: 3, potionsPerArea: 2,
  },
  hard: {
    slime: { hp: 36, atk: 6 }, guard: { hp: 85, atk: 12 }, boss: { hp: 220, atk: 16 },
    guardLevel: area => Math.min(3, 1 + area), bossLevel: 3, guardsPerArea: 3, potionsPerArea: 3,
  },
}

/** Free tiles inside a room, as offsets from its left column. */
const SLOTS: readonly (readonly [number, number])[] = [
  [2, 3], [6, 3], [4, 4], [7, 5], [3, 6], [6, 6],
  [2, 9], [5, 9], [7, 10], [3, 11], [6, 12], [4, 12],
]
/** Bosses stand at the far end, far enough apart to be met one at a time. */
const BOSS_SLOTS: readonly (readonly [number, number])[] = [[7, 2], [7, 12], [7, 7]]
/** Item tiles never sit on a guard or boss tile, so a room never runs out of them. */
const ITEM_SLOTS: readonly (readonly [number, number])[] = [
  [1, 2], [4, 10], [2, 12], [1, 13], [8, 6], [4, 2], [6, 13], [2, 6],
]

/** A small deterministic generator, so one brief always builds the same map. */
function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/** The same tiles in a seeded order, so guards spread over a room instead of bunching at its door. */
function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(next() * (index + 1))
    const kept = copy[index]!
    copy[index] = copy[swap]!
    copy[swap] = kept
  }
  return copy
}

function clamp(value: number | undefined, low: number, high: number, fallback: number): number {
  if (value === undefined || !Number.isInteger(value)) return fallback
  return Math.min(high, Math.max(low, value))
}

function text(value: LocalizedText | undefined, zh: string, en: string): LocalizedText {
  return value ?? { zh, en }
}

function defs(brief: MapBrief, tuning: Tuning, bossCount: number): DefsFiles {
  /** Every boss past the first is weaker, so a room of them is a little harder than one big boss, not three. */
  const share = 1 / bossCount ** 0.75
  return {
    units: {
      'base.humanoid': {
        name: { zh: '人形', en: 'Humanoid' },
        stats: { hp: 60, atk: 8, def: 2, speed: 3, range: 1, attackInterval: 20 },
        faction: 'neutral',
        ai: 'none',
      },
      'unit.hero.guardian': {
        base: 'base.humanoid',
        name: text(brief.hero, '守灯人', 'The Keeper'),
        stats: { hp: 150, atk: 12, def: 3, speed: 4, range: 1, attackInterval: 14 },
        skills: ['skill.slash', 'skill.mend', 'skill.shockwave'],
        faction: 'party',
        art: { palette: 'keeper' },
      },
      'unit.slime': {
        base: 'base.humanoid',
        name: { zh: '潮泥', en: 'Tide Ooze' },
        stats: { hp: tuning.slime.hp, atk: tuning.slime.atk, def: 0, speed: 2, range: 1, attackInterval: 20 },
        faction: 'hostile',
        ai: 'guard',
        art: { palette: 'ooze' },
      },
      'unit.guard': {
        base: 'base.humanoid',
        name: { zh: '失落守卫', en: 'Lost Guard' },
        stats: { hp: tuning.guard.hp, atk: tuning.guard.atk, def: 2, speed: 3, range: 1, attackInterval: 18 },
        faction: 'hostile',
        ai: 'guard',
        art: { palette: 'rust' },
      },
      'unit.captain': {
        base: 'base.humanoid',
        name: text(brief.boss, '首领', 'The Boss'),
        stats: {
          hp: Math.round(tuning.boss.hp * share),
          atk: Math.round(tuning.boss.atk * share),
          def: 4, speed: 3, range: 1, attackInterval: 20,
        },
        faction: 'hostile',
        ai: 'guard',
        art: { palette: 'captain' },
      },
      'unit.apprentice': {
        base: 'base.humanoid',
        name: text(brief.guide, '向导', 'The Guide'),
        stats: { hp: 60, atk: 0, def: 0, speed: 0, range: 0, attackInterval: 20 },
        faction: 'party',
        ai: 'none',
        art: { palette: 'apprentice' },
      },
      'struct.gate': {
        base: 'base.humanoid',
        name: { zh: '闸门', en: 'Gate' },
        stats: { hp: 200, atk: 0, def: 10, speed: 0, range: 0, attackInterval: 20 },
        faction: 'neutral',
        structure: true,
        art: { palette: 'gate' },
      },
    },
    skills: {
      'skill.slash': {
        name: { zh: '重斩', en: 'Heavy Slash' },
        cooldown: 40,
        range: 1,
        target: 'unit',
        effects: [{ kind: 'damage', amount: 20, scalePpm: 10000 }],
      },
      'skill.mend': {
        name: { zh: '自我修复', en: 'Mend' },
        cooldown: 120,
        range: 0,
        target: 'self',
        effects: [{ kind: 'heal', amount: 45 }],
      },
      'skill.shockwave': {
        name: { zh: '震荡波', en: 'Shockwave' },
        cooldown: 100,
        range: 0,
        target: 'aoe',
        radius: 2,
        effects: [
          { kind: 'damage', amount: 15, scalePpm: 5000 },
          { kind: 'buff', buff: 'slow', ticks: 60 },
        ],
      },
    },
    items: {
      'item.potion': {
        name: { zh: '治疗药剂', en: 'Healing Tonic' },
        type: 'consumable',
        effects: [{ kind: 'heal', amount: 50 }],
      },
      'item.blade': {
        name: { zh: '旧剑', en: 'Old Blade' },
        type: 'equipment',
        equip: { atk: 4 },
      },
    },
  }
}

function terrain(areas: number, theme: Theme, next: () => number): TerrainFile {
  const w = areas * (AREA_WIDTH + GAP) + 1
  const ground: string[] = []
  const block: string[] = []
  for (let y = 0; y < HEIGHT; y++) {
    let groundRow = ''
    let blockRow = ''
    for (let x = 0; x < w; x++) {
      const border = x === 0 || y === 0 || x === w - 1 || y === HEIGHT - 1
      const column = (x - 1) % (AREA_WIDTH + GAP)
      const wall = !border && x !== w - 1 && column === AREA_WIDTH
      const door = wall && y === DOOR_ROW
      const road = y === DOOR_ROW && !border && !wall
      if (border || (wall && !door)) {
        groundRow += '#'
        blockRow += '1'
        continue
      }
      blockRow += '0'
      if (door || road) groundRow += ':'
      else groundRow += next() < 0.12 ? ',' : '.'
    }
    ground.push(groundRow)
    block.push(blockRow)
  }
  return {
    schema: 'wdw-terrain@1',
    legend: { '.': theme.base, ',': theme.accent, ':': 'path', '~': 'water', '#': 'cliff' },
    ground,
    height: ground.map(row => '0'.repeat(row.length)),
    block,
  }
}

/** Build the whole map. The result is a template to edit, not a finished level. */
export function scaffoldMap(brief: MapBrief): MapFiles {
  if (!MAP_ID.test(brief.id)) throw new Error(`"${brief.id}" is not a usable map id`)
  const areas = clamp(brief.areas, 2, 6, 3)
  const bossCount = clamp(brief.bosses, 1, 3, 1)
  const difficulty: Difficulty = brief.difficulty ?? 'normal'
  const tuning = TUNING[difficulty]
  const theme = THEMES[brief.theme ?? 'meadow']
  const seed = Number.isInteger(brief.seed) ? brief.seed! : 1
  const next = random(seed)

  const w = areas * (AREA_WIDTH + GAP) + 1
  const areaX = (area: number): number => 1 + area * (AREA_WIDTH + GAP)
  const taken = new Set<number>()
  const claim = (x: number, y: number): { x: number; y: number } => {
    const key = y * w + x
    if (taken.has(key)) throw new Error(`tile ${x},${y} is taken twice`)
    taken.add(key)
    return { x, y }
  }
  /** The first free tile of a list, in a fixed order. */
  const free = (x0: number, slots: readonly (readonly [number, number])[]): { x: number; y: number } => {
    for (const [dx, y] of slots) {
      if (!taken.has(y * w + x0 + dx)) return claim(x0 + dx, y)
    }
    throw new Error('the template ran out of free tiles')
  }

  const spawn = claim(areaX(0) + 1, DOOR_ROW)
  const guide = free(areaX(0), SLOTS)
  const last = areaX(areas - 1)

  const units: EntitiesFile['units'] = {
    'u.guide': { def: 'unit.apprentice', ...guide, dialogue: 'd.intro' },
  }
  const items: EntitiesFile['items'] = {}
  const structures: EntitiesFile['structures'] = {}

  /** Bosses take their tiles first; everything else in that room works around them. */
  const bossTags: string[] = []
  for (let index = 0; index < bossCount; index++) {
    const tag = `boss-${index + 1}`
    bossTags.push(tag)
    units[`u.boss-${index + 1}`] = { def: 'unit.captain', ...free(last, BOSS_SLOTS), level: tuning.bossLevel, tag: [tag] }
  }

  for (let area = 0; area < areas; area++) {
    const x0 = areaX(area)
    const lastArea = area === areas - 1
    /** The bosses' room keeps its guards few: the bosses are the fight there. */
    const guards = lastArea ? Math.min(2, tuning.guardsPerArea) : tuning.guardsPerArea
    const potions = tuning.potionsPerArea + (lastArea ? bossCount : 0)
    const slots = shuffled(SLOTS, next)
    for (let index = 0; index < guards; index++) {
      units[`u.a${area}.guard-${index + 1}`] = {
        def: area === 0 ? 'unit.slime' : 'unit.guard',
        ...free(x0, slots),
        level: tuning.guardLevel(area),
        tag: [`a${area}-guard`],
      }
    }
    for (let index = 0; index < potions; index++) {
      items[`i.a${area}.potion-${index + 1}`] = { def: 'item.potion', ...free(x0, ITEM_SLOTS), count: 1 }
    }
    if (!lastArea) {
      structures[`s.gate-${area}`] = { def: 'struct.gate', ...claim(x0 + AREA_WIDTH, DOOR_ROW), tag: [`gate-${area}`] }
    }
  }
  items['i.blade'] = { def: 'item.blade', ...free(areaX(0), ITEM_SLOTS), count: 1 }

  const entities: EntitiesFile = {
    schema: 'wdw-entities@1',
    units,
    items,
    structures,
    regions: { 'r.final': { rect: [last + 4, 2, last + AREA_WIDTH - 1, HEIGHT - 3] } },
  }

  const quests: Record<string, QuestDef> = {}
  const triggers: Trigger[] = [{
    id: 't.start',
    event: { kind: 'start' },
    actions: [{ kind: 'quest', quest: 'q.area-0', state: 'active' }],
  }]
  for (let area = 0; area < areas; area++) {
    quests[`q.area-${area}`] = {
      name: { zh: `第 ${area + 1} 区`, en: `Area ${area + 1}` },
      text: {
        zh: `清掉第 ${area + 1} 区的守卫，通往下一区的闸门才会打开。`,
        en: `Clear the guards of area ${area + 1} to open the gate to the next one.`,
      },
      ...(area === 0 ? { giver: 'u.guide' } : {}),
      ...(area === 0 ? {} : { requires: [`q.area-${area - 1}`] }),
      objectives: [{
        kind: 'kill',
        tag: `a${area}-guard`,
        text: { zh: `击败第 ${area + 1} 区的守卫`, en: `Defeat the guards of area ${area + 1}` },
      }],
      rewards: [{ item: 'item.potion', count: 1 }],
    }
    if (area < areas - 1) {
      triggers.push({
        id: `t.gate-${area}`,
        event: { kind: 'quest', quest: `q.area-${area}`, state: 'done' },
        actions: [
          { kind: 'remove', tag: `gate-${area}` },
          { kind: 'quest', quest: `q.area-${area + 1}`, state: 'active' },
        ],
      })
    }
  }
  quests['q.boss'] = {
    name: text(brief.goal, '击败首领', 'Defeat the Boss'),
    requires: [`q.area-${areas - 1}`],
    objectives: bossTags.map(tag => ({ kind: 'kill' as const, tag })),
    rewards: [{ item: 'item.potion', count: 2 }],
  }
  triggers.push({
    id: 't.boss',
    event: { kind: 'quest', quest: `q.area-${areas - 1}`, state: 'done' },
    actions: [{ kind: 'quest', quest: 'q.boss', state: 'active' }],
  })

  const intro = text(brief.intro, '前面每一道闸门都有守卫守着，清掉他们，门才会开。', 'Guards hold every gate ahead. Clear them and the way opens.')
  const dialogues: Record<string, DialogueDef> = {
    'd.intro': {
      nodes: {
        start: {
          speaker: 'u.guide',
          text: intro,
          options: [{ text: { zh: '我这就出发。', en: 'I am on my way.' }, next: 'gift' }],
        },
        gift: {
          speaker: 'u.guide',
          text: { zh: '带上这个，路上用得着。', en: 'Take this. You will need it.' },
          actions: [{ kind: 'give', item: 'item.potion', count: 1 }],
          options: [{ text: { zh: '多谢。', en: 'Thank you.' } }],
        },
      },
    },
  }

  const map: MapFile = {
    schema: 'wdw-map@1',
    id: brief.id,
    name: brief.name,
    size: { w, h: HEIGHT },
    seed,
    party: { max: 4, heroes: ['unit.hero.guardian'] },
    spawns: [{ id: 'start', x: spawn.x, y: spawn.y }],
    rules: {
      win: { kind: 'all-of', of: bossTags.map(tag => ({ kind: 'kill' as const, tag })) },
      lose: { kind: 'party-wiped' },
    },
    env: { palette: theme.palette, music: 'calm' },
  }

  return {
    map,
    terrain: terrain(areas, theme, next),
    entities,
    defs: defs(brief, tuning, bossCount),
    triggers: { schema: 'wdw-triggers@1', triggers },
    quests: { schema: 'wdw-quests@1', quests },
    dialogues: { schema: 'wdw-dialogues@1', dialogues },
  }
}
