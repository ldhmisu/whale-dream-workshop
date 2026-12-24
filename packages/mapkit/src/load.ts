/** Turns the JSON files of a map directory into the immutable runtime form the simulation reads. */
import { reachableFrom } from './walk.ts'
import type {
  Art, DefsFiles, DialogueDef, Effect, Faction, ItemDef, LocalizedText, MapFiles, Objective, QuestDef,
  QuestState, Rect, Rule, SkillDef, Stats, Trigger, TriggerAction, TriggerCondition, TriggerEvent, UnitDef,
} from './types.ts'

export interface ResolvedUnitDef {
  id: string
  name: LocalizedText
  stats: Stats
  skills: string[]
  ai: 'none' | 'guard' | 'chase'
  faction: Faction
  structure: boolean
  art: Art
}

export interface PlacedUnit {
  id: string
  def: string
  x: number
  y: number
  level: number
  tags: string[]
  mods: Partial<Stats>
  /** Waiting off the map until a trigger spawns it. */
  dormant: boolean
  dialogue: string | null
}

export interface PlacedItem {
  id: string
  def: string
  x: number
  y: number
  count: number
}

export interface PlacedStructure {
  id: string
  def: string
  x: number
  y: number
  tags: string[]
}

export interface LoadedMap {
  id: string
  name: LocalizedText
  w: number
  h: number
  seed: number
  /** Tile ids, indexed by the numbers in `ground`. */
  tiles: string[]
  ground: Uint8Array
  height: Uint8Array
  block: Uint8Array
  /** Tile index per cell, or {@link NO_DECO} where the map has no decoration. */
  deco: Uint8Array
  spawns: { id: string; x: number; y: number }[]
  heroes: string[]
  partyMax: number
  rules: { win: Rule; lose: Rule }
  env: { palette: string; music?: string }
  units: Record<string, ResolvedUnitDef>
  skills: Record<string, SkillDef>
  items: Record<string, ItemDef>
  triggers: Trigger[]
  quests: Record<string, QuestDef>
  dialogues: Record<string, DialogueDef>
  placements: {
    units: PlacedUnit[]
    items: PlacedItem[]
    structures: PlacedStructure[]
    regions: Record<string, Rect>
  }
}

const STAT_KEYS: (keyof Stats)[] = ['hp', 'atk', 'def', 'speed', 'range', 'attackInterval']
const BLOCKED = 1
/** The value in `deco` that means "nothing drawn here". */
export const NO_DECO = 255

/** The band every number in a map must stay inside, so an agent cannot ship a unit that one-shots the party. */
export const BALANCE = {
  stats: {
    hp: [1, 5000], atk: [0, 500], def: [0, 200],
    speed: [0, 12], range: [0, 8], attackInterval: [1, 200],
  },
  level: [1, 20],
  cooldown: [0, 2000],
  skillRange: [0, 12],
  radius: [0, 8],
  amount: [0, 1000],
  scalePpm: [0, 100_000],
  ticks: [1, 2000],
  count: [1, 99],
} as const

class Problems {
  private readonly list: string[] = []
  add(message: string): void { this.list.push(message) }
  get all(): string[] { return this.list }
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function inBand(value: number, band: readonly [number, number]): boolean {
  return value >= band[0] && value <= band[1]
}

function checkNumber(owner: string, label: string, value: unknown, band: readonly [number, number], problems: Problems): void {
  if (!isCount(value)) {
    problems.add(`${owner} has a ${label} that is not a whole number of at least 0`)
    return
  }
  if (!inBand(value, band)) problems.add(`${owner} has ${label} ${value}, outside the allowed ${band[0]}..${band[1]}`)
}

function checkStat(owner: string, key: keyof Stats, value: unknown, problems: Problems): void {
  checkNumber(owner, key, value, BALANCE.stats[key], problems)
}

/** Read `rows` as one number per tile, checking the grid shape once per layer. */
function readLayer(
  rows: string[] | undefined, w: number, h: number, label: string, problems: Problems,
  read: (char: string) => number | null, optional = false,
): Uint8Array {
  const data = new Uint8Array(w * h)
  if (rows === undefined || (optional && rows.length === 0)) return data
  if (rows.length !== h) problems.add(`${label} has ${rows.length} rows, expected ${h}`)
  for (let y = 0; y < rows.length && y < h; y++) {
    const row = rows[y]!
    if (row.length !== w) problems.add(`${label} row ${y} has ${row.length} tiles, expected ${w}`)
    for (let x = 0; x < row.length && x < w; x++) {
      const value = read(row[x]!)
      if (value === null) {
        problems.add(`${label} row ${y} column ${x} has an unreadable character ${JSON.stringify(row[x])}`)
        continue
      }
      data[y * w + x] = value
    }
  }
  return data
}

function resolveUnit(defs: Record<string, UnitDef>, id: string, chain: string[]): ResolvedUnitDef {
  const raw = defs[id]
  if (raw === undefined) throw new Error(`unknown unit def "${id}"`)
  if (chain.includes(id)) throw new Error(`unit def "${id}" inherits itself (${[...chain, id].join(' -> ')})`)
  const base = raw.base === undefined ? undefined : resolveUnit(defs, raw.base, [...chain, id])
  const stats = { ...base?.stats, ...raw.stats }
  const missing = STAT_KEYS.filter(key => stats[key] === undefined)
  if (missing.length > 0) throw new Error(`unit def "${id}" leaves ${missing.join(', ')} undefined`)
  return {
    id,
    name: raw.name ?? base?.name ?? {},
    stats: stats as Stats,
    skills: raw.skills ?? base?.skills ?? [],
    ai: raw.ai ?? base?.ai ?? 'none',
    faction: raw.faction ?? base?.faction ?? 'neutral',
    structure: raw.structure ?? base?.structure ?? false,
    art: raw.art ?? base?.art ?? {},
  }
}

function checkEffects(owner: string, effects: Effect[] | undefined, problems: Problems): void {
  for (const effect of effects ?? []) {
    if (effect.kind === 'damage' || effect.kind === 'heal') {
      checkNumber(owner, `${effect.kind} amount`, effect.amount, BALANCE.amount, problems)
      if (effect.kind === 'damage' && effect.scalePpm !== undefined) {
        checkNumber(owner, 'damage scalePpm', effect.scalePpm, BALANCE.scalePpm, problems)
      }
      continue
    }
    if (effect.kind === 'buff') {
      if (effect.buff !== 'slow' && effect.buff !== 'fortify') problems.add(`${owner} uses unknown buff "${String(effect.buff)}"`)
      checkNumber(owner, 'buff length', effect.ticks, BALANCE.ticks, problems)
      continue
    }
    problems.add(`${owner} uses unknown effect "${String((effect as { kind?: unknown }).kind)}"`)
  }
}

function checkDefs(defs: DefsFiles, problems: Problems): Record<string, ResolvedUnitDef> {
  const units: Record<string, ResolvedUnitDef> = {}
  for (const id of Object.keys(defs.units)) {
    try {
      const unit = resolveUnit(defs.units, id, [])
      for (const key of STAT_KEYS) checkStat(`unit def "${id}"`, key, unit.stats[key], problems)
      for (const skill of unit.skills) {
        if (defs.skills[skill] === undefined) problems.add(`unit def "${id}" uses unknown skill "${skill}"`)
      }
      units[id] = unit
    } catch (cause) {
      problems.add(cause instanceof Error ? cause.message : String(cause))
    }
  }
  for (const [id, skill] of Object.entries(defs.skills)) {
    checkNumber(`skill "${id}"`, 'cooldown', skill.cooldown, BALANCE.cooldown, problems)
    checkNumber(`skill "${id}"`, 'range', skill.range, BALANCE.skillRange, problems)
    if (skill.target === 'aoe') checkNumber(`skill "${id}"`, 'radius', skill.radius, BALANCE.radius, problems)
    if (skill.target !== 'self' && skill.target !== 'unit' && skill.target !== 'aoe') {
      problems.add(`skill "${id}" uses unknown target "${String(skill.target)}"`)
    }
    checkEffects(`skill "${id}"`, skill.effects, problems)
  }
  for (const [id, item] of Object.entries(defs.items)) {
    if (item.type !== 'consumable' && item.type !== 'equipment' && item.type !== 'quest') {
      problems.add(`item "${id}" uses unknown type "${String(item.type)}"`)
    }
    checkEffects(`item "${id}"`, item.effects, problems)
    for (const [key, value] of Object.entries(item.equip ?? {})) {
      if (!STAT_KEYS.includes(key as keyof Stats)) problems.add(`item "${id}" equips an unknown stat ${key}`)
      else checkStat(`item "${id}" equip`, key as keyof Stats, value, problems)
    }
  }
  return units
}

/** What a map refers to, gathered while the reference checks run. */
interface References {
  tags: Set<string>
  dormantTags: Set<string>
  regions: Set<string>
  quests: Set<string>
  dialogues: Set<string>
  items: Set<string>
  /** Tags some action removes, so their structures do not count as walls. */
  removed: Set<string>
}

const QUEST_STATES: QuestState[] = ['locked', 'active', 'done']

function checkRule(rule: Rule, refs: References, problems: Problems, owner: string): void {
  if (rule.kind === 'kill') {
    if (!refs.tags.has(rule.tag)) problems.add(`${owner} wants tag "${rule.tag}", which no placed unit or structure carries`)
    return
  }
  if (rule.kind === 'reach') {
    refs.regions.add(rule.region)
    return
  }
  if (rule.kind === 'party-wiped') return
  if (rule.kind === 'all-of' || rule.kind === 'any-of') {
    if (rule.of.length === 0) problems.add(`${owner} is an empty ${rule.kind}`)
    rule.of.forEach((child, index) => checkRule(child, refs, problems, `${owner}[${index}]`))
    return
  }
  problems.add(`${owner} uses unknown rule "${String((rule as { kind?: unknown }).kind)}"`)
}

function checkAction(owner: string, action: TriggerAction, refs: References, problems: Problems): void {
  switch (action.kind) {
    case 'spawn':
      if (!refs.dormantTags.has(action.tag)) problems.add(`${owner} spawns tag "${action.tag}", which no dormant unit carries`)
      return
    case 'remove':
      refs.removed.add(action.tag)
      if (!refs.tags.has(action.tag)) problems.add(`${owner} removes tag "${action.tag}", which no placed unit or structure carries`)
      return
    case 'flag':
      if (typeof action.flag !== 'string' || action.flag === '') problems.add(`${owner} sets a flag without a name`)
      if (typeof action.value !== 'boolean') problems.add(`${owner} sets flag "${String(action.flag)}" to something that is not true or false`)
      return
    case 'quest':
      if (refs.quests.has(action.quest) === false) problems.add(`${owner} changes unknown quest "${action.quest}"`)
      if (action.state !== 'active' && action.state !== 'done') problems.add(`${owner} moves quest "${action.quest}" to unknown state "${String(action.state)}"`)
      return
    case 'dialogue':
      if (!refs.dialogues.has(action.dialogue)) problems.add(`${owner} opens unknown dialogue "${action.dialogue}"`)
      return
    case 'give':
      if (!refs.items.has(action.item)) problems.add(`${owner} gives unknown item "${action.item}"`)
      if (action.count !== undefined) checkNumber(owner, 'item count', action.count, BALANCE.count, problems)
      return
    default:
      problems.add(`${owner} uses unknown action "${String((action as { kind?: unknown }).kind)}"`)
  }
}

function checkActions(owner: string, actions: TriggerAction[] | undefined, refs: References, problems: Problems): void {
  for (const [index, action] of (actions ?? []).entries()) {
    checkAction(`${owner} action ${index}`, action, refs, problems)
  }
}

function checkCondition(owner: string, condition: TriggerCondition, refs: References, problems: Problems): void {
  switch (condition.kind) {
    case 'quest':
      if (!refs.quests.has(condition.quest)) problems.add(`${owner} asks about unknown quest "${condition.quest}"`)
      if (!QUEST_STATES.includes(condition.state)) problems.add(`${owner} asks about unknown quest state "${String(condition.state)}"`)
      return
    case 'flag':
      if (typeof condition.flag !== 'string' || condition.flag === '') problems.add(`${owner} asks about a flag without a name`)
      if (condition.value !== undefined && typeof condition.value !== 'boolean') {
        problems.add(`${owner} asks about flag "${String(condition.flag)}" with a value that is not true or false`)
      }
      return
    case 'dead':
    case 'alive':
      if (!refs.tags.has(condition.tag)) problems.add(`${owner} asks about tag "${condition.tag}", which no placed unit or structure carries`)
      return
    default:
      problems.add(`${owner} uses unknown condition "${String((condition as { kind?: unknown }).kind)}"`)
  }
}

function checkEvent(owner: string, event: TriggerEvent, refs: References, problems: Problems): void {
  switch (event.kind) {
    case 'start':
      return
    case 'kill':
      if (!refs.tags.has(event.tag)) problems.add(`${owner} listens for tag "${event.tag}", which no placed unit or structure carries`)
      return
    case 'reach':
      refs.regions.add(event.region)
      return
    case 'pickup':
      if (!refs.items.has(event.item)) problems.add(`${owner} listens for unknown item "${event.item}"`)
      return
    case 'quest':
      if (!refs.quests.has(event.quest)) problems.add(`${owner} listens for unknown quest "${event.quest}"`)
      if (!QUEST_STATES.includes(event.state)) problems.add(`${owner} listens for unknown quest state "${String(event.state)}"`)
      return
    default:
      problems.add(`${owner} uses unknown event "${String((event as { kind?: unknown }).kind)}"`)
  }
}

function checkObjective(owner: string, objective: Objective, refs: References, problems: Problems): void {
  switch (objective.kind) {
    case 'kill':
      if (!refs.tags.has(objective.tag)) problems.add(`${owner} wants tag "${objective.tag}", which no placed unit or structure carries`)
      return
    case 'reach':
      refs.regions.add(objective.region)
      return
    case 'pickup':
      if (!refs.items.has(objective.item)) problems.add(`${owner} wants unknown item "${objective.item}"`)
      return
    case 'talk':
      if (!refs.dialogues.has(objective.dialogue)) problems.add(`${owner} wants unknown dialogue "${objective.dialogue}"`)
      return
    default:
      problems.add(`${owner} uses unknown objective "${String((objective as { kind?: unknown }).kind)}"`)
  }
}

/** The key a signal and a trigger's event have to share to match. */
export function eventKey(event: TriggerEvent): string {
  switch (event.kind) {
    case 'start': return 'start'
    case 'kill': return `kill:${event.tag}`
    case 'reach': return `reach:${event.region}`
    case 'pickup': return `pickup:${event.item}`
    case 'quest': return `quest:${event.quest}:${event.state}`
  }
}

/** The keys an action can set off, directly or by what it puts into the world. */
function producedKeys(action: TriggerAction, dialogueKeys: Map<string, string[]>): string[] {
  switch (action.kind) {
    case 'quest':
      // Starting a quest can also end it, once its objectives are met.
      return action.state === 'active'
        ? [`quest:${action.quest}:active`, `quest:${action.quest}:done`]
        : [`quest:${action.quest}:done`]
    case 'spawn':
      return [`kill:${action.tag}`]
    case 'dialogue':
      return dialogueKeys.get(action.dialogue) ?? []
    default:
      return []
  }
}

/** Report every loop in a graph of ids, one message per loop. */
function reportCycles(ids: string[], edges: Map<number, number[]>, label: string, problems: Problems): void {
  const color = ids.map(() => 0)
  const stack: number[] = []
  const reported = new Set<string>()
  const visit = (node: number): void => {
    color[node] = 1
    stack.push(node)
    for (const next of edges.get(node) ?? []) {
      if (color[next] === 1) {
        const loop = stack.slice(stack.indexOf(next)).map(index => ids[index]!)
        const key = [...loop].sort().join('|')
        if (!reported.has(key)) {
          reported.add(key)
          problems.add(`${label} can loop forever: ${[...loop, ids[next]].join(' -> ')}`)
        }
        continue
      }
      if (color[next] === 0) visit(next)
    }
    stack.pop()
    color[node] = 2
  }
  for (let index = 0; index < ids.length; index++) if (color[index] === 0) visit(index)
}

/** A trigger may not be able to wake itself, directly or through other triggers and dialogues. */
function checkTriggerCycles(
  triggers: Trigger[], dialogues: Record<string, DialogueDef>, problems: Problems,
): void {
  const dialogueKeys = new Map<string, string[]>()
  for (const [id, dialogue] of Object.entries(dialogues)) {
    const keys = new Set<string>()
    for (const node of Object.values(dialogue.nodes)) {
      const actions = [...(node.actions ?? []), ...(node.options ?? []).flatMap(option => option.actions ?? [])]
      for (const action of actions) {
        if (action.kind === 'quest' || action.kind === 'spawn') {
          for (const key of producedKeys(action, dialogueKeys)) keys.add(key)
        }
      }
    }
    dialogueKeys.set(id, [...keys])
  }

  const listeners = new Map<string, number[]>()
  triggers.forEach((trigger, index) => {
    const key = eventKey(trigger.event)
    listeners.set(key, [...(listeners.get(key) ?? []), index])
  })
  const edges = new Map<number, number[]>()
  triggers.forEach((trigger, index) => {
    const targets = new Set<number>()
    for (const action of trigger.actions) {
      for (const key of producedKeys(action, dialogueKeys)) {
        for (const target of listeners.get(key) ?? []) targets.add(target)
      }
    }
    edges.set(index, [...targets])
  })
  reportCycles(triggers.map(trigger => `trigger "${trigger.id}"`), edges, 'the triggers', problems)
}

function checkQuestCycles(quests: Record<string, QuestDef>, problems: Problems): void {
  const ids = Object.keys(quests)
  const index = new Map(ids.map((id, position) => [id, position]))
  const edges = new Map<number, number[]>()
  ids.forEach((id, position) => {
    const needs: number[] = []
    for (const need of quests[id]!.requires ?? []) {
      const target = index.get(need)
      if (target !== undefined) needs.push(target)
    }
    edges.set(position, needs)
  })
  reportCycles(ids.map(id => `quest "${id}"`), edges, 'the quest chain', problems)
}

/** Everything the party has to be able to walk to, judged with the gate structures a trigger can remove. */
function checkReachability(
  map: LoadedMap, refs: References, problems: Problems,
): void {
  const { w, h } = map
  const grid = { w, h, block: Uint8Array.from(map.block), height: map.height }
  for (const structure of map.placements.structures) {
    if (structure.tags.some(tag => refs.removed.has(tag))) continue
    grid.block[structure.y * w + structure.x] = BLOCKED
  }
  const first = map.spawns[0]
  if (first === undefined) return
  const seen = reachableFrom(grid, first.y * w + first.x)

  for (const spawn of map.spawns.slice(1)) {
    if (seen[spawn.y * w + spawn.x] !== 1) {
      problems.add(`spawn "${spawn.id}" cannot be reached from spawn "${first.id}"`)
    }
  }
  for (const id of refs.regions) {
    const rect = map.placements.regions[id]
    if (rect === undefined) continue
    const [x0, y0, x1, y1] = rect
    let reachable = false
    for (let y = y0; y <= y1 && !reachable; y++) {
      for (let x = x0; x <= x1; x++) {
        if (seen[y * w + x] === 1) { reachable = true; break }
      }
    }
    if (!reachable) problems.add(`region "${id}" cannot be reached from spawn "${first.id}"`)
  }
  const touches = (x: number, y: number): boolean => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        if (seen[ny * w + nx] === 1) return true
      }
    }
    return false
  }
  for (const unit of map.placements.units) {
    if (!touches(unit.x, unit.y)) problems.add(`unit "${unit.id}" stands where the party can never reach it`)
  }
  for (const item of map.placements.items) {
    if (!touches(item.x, item.y)) problems.add(`item "${item.id}" lies where the party can never reach it`)
  }
}

export interface MapCheck {
  /** The runtime map, or null when it has problems. */
  map: LoadedMap | null
  problems: string[]
}

/** Check every file of a map and build the runtime form, listing all problems instead of throwing. */
export function checkMap(files: MapFiles): MapCheck {
  const { map, terrain, entities, defs } = files
  const problems = new Problems()
  const refs: References = {
    tags: new Set(), dormantTags: new Set(), regions: new Set(), quests: new Set(),
    dialogues: new Set(), items: new Set(), removed: new Set(),
  }

  if (map.schema !== 'wdw-map@1') problems.add(`map.json declares schema "${String(map.schema)}"`)
  if (terrain.schema !== 'wdw-terrain@1') problems.add(`terrain.json declares schema "${String(terrain.schema)}"`)
  if (entities.schema !== 'wdw-entities@1') problems.add(`entities.json declares schema "${String(entities.schema)}"`)
  if (files.triggers !== undefined && files.triggers.schema !== 'wdw-triggers@1') {
    problems.add(`triggers.json declares schema "${String(files.triggers.schema)}"`)
  }
  if (files.quests !== undefined && files.quests.schema !== 'wdw-quests@1') {
    problems.add(`quests.json declares schema "${String(files.quests.schema)}"`)
  }
  if (files.dialogues !== undefined && files.dialogues.schema !== 'wdw-dialogues@1') {
    problems.add(`dialogues.json declares schema "${String(files.dialogues.schema)}"`)
  }

  const w = map.size.w
  const h = map.size.h
  if (!isCount(w) || !isCount(h) || w < 1 || h < 1) problems.add('map.json needs a size of at least one tile')

  const legendKeys = Object.keys(terrain.legend).sort()
  const legendIndex = new Map(legendKeys.map((char, index) => [char, index]))
  const tiles = legendKeys.map(char => terrain.legend[char]!)
  if (tiles.length > NO_DECO) problems.add(`terrain legend has ${tiles.length} tiles, more than ${NO_DECO}`)
  const ground = readLayer(terrain.ground, w, h, 'terrain ground', problems, char => legendIndex.get(char) ?? null)
  const height = readLayer(terrain.height, w, h, 'terrain height', problems, char => {
    const digit = char.charCodeAt(0) - 48
    return digit >= 0 && digit <= 9 ? digit : null
  })
  const block = readLayer(terrain.block, w, h, 'terrain block', problems, char => (char === '1' ? 1 : char === '0' ? 0 : null))
  const deco = readLayer(terrain.deco, w, h, 'terrain deco', problems, char => legendIndex.get(char) ?? null, true)
  if (terrain.deco === undefined || terrain.deco.length === 0) deco.fill(NO_DECO)

  const units = checkDefs(defs, problems)
  for (const id of Object.keys(defs.items)) refs.items.add(id)
  const inBounds = (x: number, y: number): boolean => isCount(x) && isCount(y) && x < w && y < h

  const regions: Record<string, Rect> = {}
  for (const [id, region] of Object.entries(entities.regions)) {
    const [x0, y0, x1, y1] = region.rect
    if (!inBounds(x0, y0) || !inBounds(x1, y1) || x1 < x0 || y1 < y0) {
      problems.add(`region "${id}" is not a rectangle inside the map`)
      continue
    }
    regions[id] = region.rect
  }

  const structures: PlacedStructure[] = []
  for (const [id, placed] of Object.entries(entities.structures)) {
    const def = units[placed.def]
    if (def === undefined) problems.add(`structure "${id}" uses unknown unit def "${placed.def}"`)
    else if (!def.structure) problems.add(`structure "${id}" uses unit def "${placed.def}", which is not a structure`)
    if (!inBounds(placed.x, placed.y)) { problems.add(`structure "${id}" stands outside the map`); continue }
    if (block[placed.y * w + placed.x] === BLOCKED) problems.add(`structure "${id}" stands on a blocked tile`)
    for (const tag of placed.tag ?? []) refs.tags.add(tag)
    structures.push({ id, def: placed.def, x: placed.x, y: placed.y, tags: placed.tag ?? [] })
  }
  const occupied = new Set(structures.map(s => s.y * w + s.x))

  const placedUnits: PlacedUnit[] = []
  const placedUnitIds = new Set<string>()
  for (const [id, placed] of Object.entries(entities.units)) {
    const def = units[placed.def]
    if (def === undefined) problems.add(`unit "${id}" uses unknown unit def "${placed.def}"`)
    else if (def.structure) problems.add(`unit "${id}" uses structure def "${placed.def}"`)
    if (!inBounds(placed.x, placed.y)) { problems.add(`unit "${id}" stands outside the map`); continue }
    if (block[placed.y * w + placed.x] === BLOCKED || occupied.has(placed.y * w + placed.x)) {
      problems.add(`unit "${id}" stands on a tile it cannot stand on`)
    }
    if (placed.level !== undefined) checkNumber(`unit "${id}"`, 'level', placed.level, BALANCE.level, problems)
    for (const [key, value] of Object.entries(placed.mods ?? {})) {
      if (!STAT_KEYS.includes(key as keyof Stats)) problems.add(`unit "${id}" overrides an unknown stat ${key}`)
      else checkStat(`unit "${id}" override`, key as keyof Stats, value, problems)
    }
    if (placed.dialogue !== undefined && files.dialogues?.dialogues[placed.dialogue] === undefined) {
      problems.add(`unit "${id}" starts unknown dialogue "${placed.dialogue}"`)
    }
    for (const tag of placed.tag ?? []) {
      refs.tags.add(tag)
      if (placed.dormant === true) refs.dormantTags.add(tag)
    }
    placedUnitIds.add(id)
    placedUnits.push({
      id, def: placed.def, x: placed.x, y: placed.y,
      level: placed.level ?? 1, tags: placed.tag ?? [], mods: placed.mods ?? {},
      dormant: placed.dormant === true, dialogue: placed.dialogue ?? null,
    })
  }

  const placedItems: PlacedItem[] = []
  for (const [id, placed] of Object.entries(entities.items)) {
    if (defs.items[placed.def] === undefined) problems.add(`item "${id}" uses unknown item def "${placed.def}"`)
    if (!inBounds(placed.x, placed.y)) { problems.add(`item "${id}" lies outside the map`); continue }
    if (placed.count !== undefined) checkNumber(`item "${id}"`, 'count', placed.count, BALANCE.count, problems)
    placedItems.push({ id, def: placed.def, x: placed.x, y: placed.y, count: placed.count ?? 1 })
  }

  if (map.spawns.length === 0) problems.add('map.json needs at least one spawn')
  for (const spawn of map.spawns) {
    if (!inBounds(spawn.x, spawn.y)) { problems.add(`spawn "${spawn.id}" is outside the map`); continue }
    if (block[spawn.y * w + spawn.x] === BLOCKED || occupied.has(spawn.y * w + spawn.x)) {
      problems.add(`spawn "${spawn.id}" is on a tile a hero cannot stand on`)
    }
  }

  if (map.party.heroes.length === 0) problems.add('map.json needs at least one hero')
  if (map.party.heroes.length > map.party.max) problems.add('map.json lists more heroes than the party allows')
  for (const hero of map.party.heroes) {
    const def = units[hero]
    if (def === undefined) problems.add(`map.json lists unknown hero def "${hero}"`)
    else if (def.structure) problems.add(`hero def "${hero}" is a structure`)
    else if (isCount(def.stats.speed) && def.stats.speed < 1) problems.add(`hero def "${hero}" cannot move, so it has a speed of 0`)
  }

  checkRule(map.rules.win, refs, problems, 'the win rule')
  checkRule(map.rules.lose, refs, problems, 'the lose rule')

  const quests = files.quests?.quests ?? {}
  const dialogues = files.dialogues?.dialogues ?? {}
  const triggers = files.triggers?.triggers ?? []
  for (const id of Object.keys(quests)) refs.quests.add(id)
  for (const id of Object.keys(dialogues)) refs.dialogues.add(id)

  for (const [id, quest] of Object.entries(quests)) {
    const owner = `quest "${id}"`
    if (quest.giver !== undefined && !placedUnitIds.has(quest.giver)) {
      problems.add(`${owner} is given by unknown unit "${quest.giver}"`)
    }
    for (const need of quest.requires ?? []) {
      if (quests[need] === undefined) problems.add(`${owner} requires unknown quest "${need}"`)
    }
    if (quest.objectives === undefined || quest.objectives.length === 0) problems.add(`${owner} has no objectives`)
    quest.objectives?.forEach((objective, index) => checkObjective(`${owner} objective ${index}`, objective, refs, problems))
    quest.rewards?.forEach((reward, index) => {
      if (defs.items[reward.item] === undefined) problems.add(`${owner} reward ${index} is unknown item "${reward.item}"`)
      if (reward.count !== undefined) checkNumber(`${owner} reward ${index}`, 'count', reward.count, BALANCE.count, problems)
    })
  }

  for (const [id, dialogue] of Object.entries(dialogues)) {
    const owner = `dialogue "${id}"`
    const nodeIds = Object.keys(dialogue.nodes ?? {})
    if (nodeIds.length === 0) problems.add(`${owner} has no nodes`)
    const start = dialogue.start ?? 'start'
    if (dialogue.nodes?.[start] === undefined) problems.add(`${owner} has no node "${start}" to start from`)
    for (const [nodeId, node] of Object.entries(dialogue.nodes ?? {})) {
      if (node.speaker !== undefined && !placedUnitIds.has(node.speaker)) {
        problems.add(`${owner} node "${nodeId}" is spoken by unknown unit "${node.speaker}"`)
      }
      checkActions(`${owner} node "${nodeId}"`, node.actions, refs, problems)
      for (const [index, option] of (node.options ?? []).entries()) {
        if (option.next !== undefined && dialogue.nodes?.[option.next] === undefined) {
          problems.add(`${owner} node "${nodeId}" option ${index} leads to unknown node "${option.next}"`)
        }
        checkActions(`${owner} node "${nodeId}" option ${index}`, option.actions, refs, problems)
      }
    }
  }

  const triggerIds = new Set<string>()
  for (const [index, trigger] of triggers.entries()) {
    const owner = typeof trigger.id === 'string' && trigger.id !== '' ? `trigger "${trigger.id}"` : `trigger ${index}`
    if (typeof trigger.id !== 'string' || trigger.id === '') problems.add(`trigger ${index} has no id`)
    else if (triggerIds.has(trigger.id)) problems.add(`${owner} is defined twice`)
    else triggerIds.add(trigger.id)
    checkEvent(owner, trigger.event, refs, problems)
    for (const [position, condition] of (trigger.when ?? []).entries()) {
      checkCondition(`${owner} condition ${position}`, condition, refs, problems)
    }
    if (trigger.actions === undefined || trigger.actions.length === 0) problems.add(`${owner} has no actions`)
    checkActions(owner, trigger.actions, refs, problems)
  }

  const loaded: LoadedMap = {
    id: map.id,
    name: map.name,
    w, h,
    seed: map.seed,
    tiles, ground, height, block, deco,
    spawns: map.spawns.map(spawn => ({ id: spawn.id, x: spawn.x, y: spawn.y })),
    heroes: [...map.party.heroes],
    partyMax: map.party.max,
    rules: { win: map.rules.win, lose: map.rules.lose },
    env: { palette: map.env.palette, ...(map.env.music === undefined ? {} : { music: map.env.music }) },
    units,
    skills: defs.skills,
    items: defs.items,
    triggers,
    quests,
    dialogues,
    placements: { units: placedUnits, items: placedItems, structures, regions },
  }

  // Regions and triggers may name each other, so these run once every reference is known.
  for (const id of refs.regions) {
    if (regions[id] === undefined) problems.add(`something wants region "${id}", which the map does not define`)
  }
  checkQuestCycles(quests, problems)
  checkTriggerCycles(triggers, dialogues, problems)
  checkReachability(loaded, refs, problems)

  return { map: problems.all.length === 0 ? loaded : null, problems: problems.all }
}

/** Load and check a map. Throws one error listing every problem it found. */
export function loadMap(files: MapFiles): LoadedMap {
  const { map, problems } = checkMap(files)
  if (map === null) throw new Error(`map is invalid: ${problems.join('; ')}`)
  return map
}
