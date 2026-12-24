/** Map files as they are stored on disk: the JSON an agent or the editor writes. */

export type LocalizedText = { zh?: string; en?: string }

export interface Stats {
  /** Hit points. */
  hp: number
  /** Damage per attack, before the target's defence. */
  atk: number
  /** Flat damage reduction per hit. */
  def: number
  /** Tiles per second. */
  speed: number
  /** Attack reach in tiles; 1 reaches the neighbouring tile. */
  range: number
  /** Ticks between attacks. */
  attackInterval: number
}

export type Faction = 'party' | 'hostile' | 'neutral'
export type AiKind = 'none' | 'guard' | 'chase'
export type BuffKind = 'slow' | 'fortify'
export type Facing = 'n' | 's' | 'e' | 'w'

export interface Art {
  sprite?: string
  palette?: string
}

/** One row of the unit table; `base` inherits everything it leaves out. */
export interface UnitDef {
  base?: string
  name?: LocalizedText
  stats?: Partial<Stats>
  skills?: string[]
  ai?: AiKind
  faction?: Faction
  structure?: boolean
  art?: Art
}

export type SkillTarget = 'self' | 'unit' | 'aoe'

export type Effect =
  | { kind: 'damage'; amount: number; scalePpm?: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'buff'; buff: BuffKind; ticks: number }

export interface SkillDef {
  name?: LocalizedText
  /** Ticks before the skill can be cast again. */
  cooldown: number
  /** Reach in tiles; 0 means the caster itself. */
  range: number
  target: SkillTarget
  /** Tiles around the target point, for `aoe`. */
  radius?: number
  effects: Effect[]
  art?: Art
}

export type ItemType = 'consumable' | 'equipment' | 'quest'

export interface ItemDef {
  name?: LocalizedText
  type: ItemType
  /** Applied to the user, for consumables. */
  effects?: Effect[]
  /** Added to the holder's stats, for equipment. */
  equip?: Partial<Stats>
  art?: Art
}

export type Rule =
  | { kind: 'kill'; tag: string }
  | { kind: 'reach'; region: string }
  | { kind: 'party-wiped' }
  | { kind: 'all-of'; of: Rule[] }
  | { kind: 'any-of'; of: Rule[] }

export interface MapFile {
  schema: 'wdw-map@1'
  id: string
  name: LocalizedText
  size: { w: number; h: number }
  seed: number
  party: { max: number; heroes: string[] }
  spawns: { id: string; x: number; y: number }[]
  rules: { win: Rule; lose: Rule }
  env: { palette: string; music?: string }
}

export interface TerrainFile {
  schema: 'wdw-terrain@1'
  /** One character per ground row to a tile id. */
  legend: Record<string, string>
  /** One string per row, one character per tile. */
  ground: string[]
  /** One digit per tile. */
  height: string[]
  /** `1` blocks movement, `0` does not. */
  block: string[]
  /** Purely decorative tiles; the simulation never reads them. */
  deco?: string[]
}

export interface UnitPlacement {
  def: string
  x: number
  y: number
  facing?: Facing
  level?: number
  tag?: string[]
  /** Overrides single stats for this one unit. */
  mods?: Partial<Stats>
  /** Not on the map until a trigger spawns it. */
  dormant?: boolean
  /** The dialogue a hero starts by talking to this unit. */
  dialogue?: string
}

export interface ItemPlacement {
  def: string
  x: number
  y: number
  count?: number
}

export interface StructurePlacement {
  def: string
  x: number
  y: number
  tag?: string[]
}

/** Inclusive tile rectangle: x0, y0, x1, y1. */
export type Rect = [number, number, number, number]

export interface EntitiesFile {
  schema: 'wdw-entities@1'
  units: Record<string, UnitPlacement>
  items: Record<string, ItemPlacement>
  structures: Record<string, StructurePlacement>
  regions: Record<string, { rect: Rect }>
}

export interface DefsFiles {
  units: Record<string, UnitDef>
  skills: Record<string, SkillDef>
  items: Record<string, ItemDef>
}

/* Story: quests, dialogues and the triggers that tie them to the map. */

export type QuestState = 'locked' | 'active' | 'done'

/** What wakes a trigger. Every event fires once, at the moment it happens. */
export type TriggerEvent =
  | { kind: 'start' }
  | { kind: 'kill'; tag: string }
  | { kind: 'reach'; region: string }
  | { kind: 'pickup'; item: string }
  | { kind: 'quest'; quest: string; state: QuestState }

export type TriggerCondition =
  | { kind: 'quest'; quest: string; state: QuestState }
  | { kind: 'flag'; flag: string; value?: boolean }
  | { kind: 'dead'; tag: string }
  | { kind: 'alive'; tag: string }

export type TriggerAction =
  | { kind: 'spawn'; tag: string }
  | { kind: 'remove'; tag: string }
  | { kind: 'flag'; flag: string; value: boolean }
  | { kind: 'quest'; quest: string; state: 'active' | 'done' }
  | { kind: 'dialogue'; dialogue: string }
  | { kind: 'give'; item: string; count?: number }

export interface Trigger {
  id: string
  event: TriggerEvent
  /** All of these must hold for the actions to run. */
  when?: TriggerCondition[]
  actions: TriggerAction[]
}

export interface TriggersFile {
  schema: 'wdw-triggers@1'
  triggers: Trigger[]
}

export type Objective =
  | { kind: 'kill'; tag: string; text?: LocalizedText }
  | { kind: 'reach'; region: string; text?: LocalizedText }
  | { kind: 'pickup'; item: string; text?: LocalizedText }
  | { kind: 'talk'; dialogue: string; text?: LocalizedText }

export interface QuestDef {
  name: LocalizedText
  text?: LocalizedText
  /** Placement id of the unit that hands the quest out. */
  giver?: string
  /** Quests that must be done before this one may start. */
  requires?: string[]
  objectives: Objective[]
  rewards?: { item: string; count?: number }[]
}

export interface QuestsFile {
  schema: 'wdw-quests@1'
  quests: Record<string, QuestDef>
}

export interface DialogueOption {
  text: LocalizedText
  /** The node to move to; without one the conversation ends. */
  next?: string
  actions?: TriggerAction[]
}

export interface DialogueNode {
  /** Placement id of the unit that speaks this line. */
  speaker?: string
  text: LocalizedText
  /** Run when the node is entered. */
  actions?: TriggerAction[]
  options?: DialogueOption[]
}

export interface DialogueDef {
  /** Defaults to the node named `start`. */
  start?: string
  nodes: Record<string, DialogueNode>
}

export interface DialoguesFile {
  schema: 'wdw-dialogues@1'
  dialogues: Record<string, DialogueDef>
}

export interface MapFiles {
  map: MapFile
  terrain: TerrainFile
  entities: EntitiesFile
  defs: DefsFiles
  triggers?: TriggersFile
  quests?: QuestsFile
  dialogues?: DialoguesFile
}
