import type { BuffKind, Faction, QuestState } from '@wdw/mapkit'

export type EntityKind = 'hero' | 'unit' | 'structure' | 'item'
export type SimStatus = 'playing' | 'won' | 'lost'

export interface Buff {
  kind: BuffKind
  /** The tick this buff stops applying. */
  until: number
}

export type Order =
  | { t: 'idle' }
  | { t: 'move'; tile: number }
  | { t: 'attack'; target: number }

export interface Entity {
  id: number
  /** Unit def id, or item def id for an item lying on the ground. */
  def: string
  kind: EntityKind
  faction: Faction
  /** Position in subunits; a tile centre is `tile * TILE + TILE / 2`. */
  x: number
  y: number
  hp: number
  maxHp: number
  atk: number
  /** Flat damage reduction; the unit table calls it `def`. */
  armor: number
  /** Subunits per tick; 0 never moves. */
  speed: number
  /** Attack reach in subunits. */
  range: number
  attackInterval: number
  attackCd: number
  /** Ticks left before each skill can be cast again. */
  cooldowns: Record<string, number>
  buffs: Buff[]
  /** Tiles still to walk through, nearest first. */
  path: number[]
  target: number | null
  order: Order
  inventory: { def: string; count: number }[]
  tags: string[]
  ai: 'none' | 'guard' | 'chase'
  /** The tile this entity returns to when it loses its target. */
  home: number
  level: number
  alive: boolean
  /** How many of an item this ground entity holds. */
  count: number
  /** The dialogue a hero starts by talking to this entity. */
  dialogue: string | null
}

export type Command =
  | { t: 'move'; actor: number; x: number; y: number }
  | { t: 'attack'; actor: number; target: number }
  | { t: 'cast'; actor: number; skill: string; target?: number; x?: number; y?: number }
  | { t: 'use'; actor: number; item: string }
  | { t: 'talk'; actor: number; target: number }
  /** Answer the open dialogue: an option index, or nothing to end a line without options. */
  | { t: 'choose'; actor: number; option?: number }

export type SimEvent =
  | { t: 'hit'; target: number; amount: number }
  | { t: 'heal'; target: number; amount: number }
  | { t: 'death'; id: number; def: string }
  | { t: 'pickup'; actor: number; item: string; count: number }
  | { t: 'cast'; actor: number; skill: string }
  | { t: 'status'; status: 'won' | 'lost' }
  | { t: 'quest'; quest: string; state: QuestState }
  | { t: 'objective'; quest: string; index: number }
  | { t: 'dialogue'; dialogue: string; node: string }
  | { t: 'dialogue-end'; dialogue: string }

export interface EntityView {
  id: number
  def: string
  kind: EntityKind
  faction: Faction
  x: number
  y: number
  hp: number
  maxHp: number
  alive: boolean
  level: number
  buffs: BuffKind[]
  /** Only heroes carry these two. */
  cooldowns?: Record<string, number>
  inventory?: { def: string; count: number }[]
  count?: number
  /** Set when a hero can talk to this entity. */
  dialogue?: string
}

export interface QuestProgress {
  state: QuestState
  /** One flag per objective, in the order the quest lists them. */
  objectives: boolean[]
}

/** Everything the story layer has to remember to resume a run. */
export interface StoryState {
  quests: Record<string, QuestProgress>
  flags: Record<string, boolean>
  /** Dialogues that have been read to the end. */
  talked: string[]
  /** Dormant placements a trigger has already spawned. */
  spawned: string[]
  dialogue: { id: string; node: string } | null
}

export interface StoryView {
  quests: { id: string; state: QuestState; objectives: boolean[] }[]
  dialogue: { id: string; node: string } | null
}

export interface Snapshot {
  tick: number
  status: SimStatus
  /** The first hero of the party, or 0 before the map has one. */
  hero: number
  entities: EntityView[]
  /** What happened during the tick this snapshot ends; drained when read. */
  events: SimEvent[]
  story: StoryView
}

export interface SaveFile {
  v: 2
  map: string
  tick: number
  nextId: number
  status: SimStatus
  entities: Entity[]
  story: StoryState
}
