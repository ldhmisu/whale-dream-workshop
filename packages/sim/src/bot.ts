/**
 * A headless player that knows nothing about any particular map: it reads the
 * map's own quests, rules, skills and items, and plays towards them. That is
 * what makes a playtest a real check instead of a replay of a known solution.
 */
import type { LoadedMap, Objective, QuestState, Rule } from '@wdw/mapkit'
import { TALK_RANGE, TILE, TICKS_PER_SECOND } from './constants.ts'
import { findPath, type Grid } from './path.ts'
import { Simulation } from './sim.ts'
import type { Command, Entity, SimStatus } from './types.ts'

export interface PlaytestOptions {
  /** Give up after this many ticks; 30 minutes of game time by default. */
  maxTicks?: number
  /** Call the run stuck after this many ticks without progress; 30 seconds by default. */
  patience?: number
}

export interface Stuck {
  reason: string
  quest?: string
  objective?: number
  /** Where the hero stood, in tiles. */
  x: number
  y: number
}

export interface PlaytestReport {
  mapId: string
  status: SimStatus | 'timeout'
  /** Whether a run of this map can be won at all. */
  winnable: boolean
  ticks: number
  seconds: number
  hero: { hp: number; maxHp: number; level: number; items: { def: string; count: number }[] } | null
  quests: { id: string; state: QuestState; objectives: boolean[] }[]
  /** Unit and structure defs that died, in order. */
  kills: string[]
  stuck: Stuck | null
  /** Quest changes and other turning points, oldest first. */
  log: string[]
}

const DEFAULT_MAX_TICKS = TICKS_PER_SECOND * 60 * 30
const DEFAULT_PATIENCE = TICKS_PER_SECOND * 30
/** How often the bot re-plans; orders in between are kept by the simulation. */
const DECIDE_EVERY = 4
/** A hostile this close is fought before anything else is attempted. */
const DEFEND_RANGE = 5 * TILE
/** How far the bot walks for loot nobody asked for. */
const LOOT_RANGE = 12 * TILE
const LOOT_PATH = 24

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1],
]

interface Goal {
  kind: 'kill' | 'reach' | 'pickup' | 'talk' | 'loot' | 'blocked'
  label: string
  target?: Entity
  tile?: number
  quest?: string
  objective?: number
  note?: string
}

function tileOf(entity: Entity, w: number): number {
  return Math.floor(entity.y / TILE) * w + Math.floor(entity.x / TILE)
}

function distance(a: Entity, b: Entity): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

class Bot {
  private readonly sim: Simulation
  private readonly map: LoadedMap
  private readonly maxTicks: number
  private readonly patience: number
  private lastProgress = 0
  private readonly heroTiles = new Map<number, number>()
  private readonly health = new Map<number, number>()
  private readonly seen = new Set<number>()
  private readonly quests = new Map<string, { state: QuestState; objectives: boolean[] }>()
  private readonly kills: string[] = []
  private readonly log: string[] = []
  private blocked: Goal | null = null
  private note = ''
  private dialogueKey = ''

  constructor(sim: Simulation, options: PlaytestOptions) {
    this.sim = sim
    this.map = sim.map
    this.maxTicks = options.maxTicks ?? DEFAULT_MAX_TICKS
    this.patience = options.patience ?? DEFAULT_PATIENCE
  }

  run(): PlaytestReport {
    try {
      while (this.sim.status === 'playing' && this.sim.tick < this.maxTicks) {
        const commands = this.decide()
        for (let step = 0; step < DECIDE_EVERY; step++) {
          this.sim.step(step === 0 ? commands : [])
          if (this.sim.status !== 'playing' || this.sim.tick >= this.maxTicks) break
        }
        if (this.sim.status === 'playing' && this.sim.tick - this.lastProgress > this.patience) break
      }
    } catch (error) {
      this.note = error instanceof Error ? error.message : String(error)
      return this.report('timeout')
    }
    return this.report(this.sim.status === 'playing' ? 'timeout' : this.sim.status)
  }

  private report(status: SimStatus | 'timeout'): PlaytestReport {
    const entities = this.sim.list()
    const hero = entities.find(entity => entity.kind === 'hero')
    const stuck = status === 'won' ? null : this.stuckAt(status, hero)
    return {
      mapId: this.map.id,
      status,
      winnable: status === 'won',
      ticks: this.sim.tick,
      seconds: Math.round(this.sim.tick / TICKS_PER_SECOND),
      hero: hero === undefined ? null : {
        hp: hero.hp,
        maxHp: hero.maxHp,
        level: hero.level,
        items: hero.inventory.map(entry => ({ ...entry })),
      },
      quests: this.sim.storyView().quests.map(quest => ({
        id: quest.id, state: quest.state, objectives: [...quest.objectives],
      })),
      kills: [...this.kills],
      stuck,
      log: [...this.log],
    }
  }

  private stuckAt(status: SimStatus | 'timeout', hero: Entity | undefined): Stuck {
    const x = hero === undefined ? 0 : Math.floor(hero.x / TILE)
    const y = hero === undefined ? 0 : Math.floor(hero.y / TILE)
    if (this.note !== '') return { reason: this.note, x, y }
    if (status === 'lost') return { reason: 'the party was wiped', x, y }
    const goal = this.blocked
    if (goal === null) {
      return {
        reason: status === 'timeout' && this.sim.tick >= this.maxTicks ? 'ran out of time' : 'made no progress',
        x,
        y,
      }
    }
    return {
      reason: goal.note ?? `could not get to ${goal.label}`,
      ...(goal.quest === undefined ? {} : { quest: goal.quest }),
      ...(goal.objective === undefined ? {} : { objective: goal.objective }),
      x,
      y,
    }
  }

  private decide(): Command[] {
    const entities = this.sim.list()
    const story = this.sim.storyView()
    this.blocked = null
    this.observe(entities, story.quests, story.dialogue)

    const heroes = entities.filter(entity => entity.alive && entity.kind === 'hero')
    if (heroes.length === 0) return []
    if (story.dialogue !== null) return [this.answer(heroes[0]!, story.dialogue.id, story.dialogue.node)]

    const grid = this.grid(entities)
    const goals = this.goals(entities, story.quests, heroes[0]!, grid)
    const commands: Command[] = []
    for (const hero of heroes) commands.push(...this.act(hero, goals, entities, grid))
    return commands
  }

  /** Notice every change that counts as progress, so a run that goes nowhere is caught. */
  private observe(
    entities: readonly Entity[],
    quests: { id: string; state: QuestState; objectives: boolean[] }[],
    dialogue: { id: string; node: string } | null,
  ): void {
    let progress = false
    const line = dialogue === null ? '' : `${dialogue.id}:${dialogue.node}`
    if (line !== this.dialogueKey) {
      this.dialogueKey = line
      progress = true
    }
    for (const entity of entities) {
      if (entity.kind === 'hero') {
        const tile = tileOf(entity, this.map.w)
        if (this.heroTiles.get(entity.id) !== tile) progress = true
        this.heroTiles.set(entity.id, tile)
      } else if (entity.kind !== 'item') {
        const before = this.health.get(entity.id)
        if (before !== undefined && before !== entity.hp) progress = true
        this.health.set(entity.id, entity.hp)
      }
      if (entity.alive || this.seen.has(entity.id)) continue
      this.seen.add(entity.id)
      progress = true
      if (entity.kind === 'unit' || entity.kind === 'structure') {
        this.kills.push(entity.def)
        this.log.push(`t${this.sim.tick}: ${entity.def} died`)
      }
    }
    for (const quest of quests) {
      const before = this.quests.get(quest.id)
      const objectives = [...quest.objectives]
      if (before !== undefined && (before.state !== quest.state || before.objectives.join() !== objectives.join())) {
        progress = true
        this.log.push(`t${this.sim.tick}: ${quest.id} is ${quest.state}`)
      }
      this.quests.set(quest.id, { state: quest.state, objectives })
    }
    if (progress) this.lastProgress = this.sim.tick
  }

  private grid(entities: readonly Entity[]): Grid {
    const { w, h } = this.map
    const block = new Uint8Array(this.map.block)
    for (const entity of entities) {
      if (entity.alive && entity.kind === 'structure') block[tileOf(entity, w)] = 1
    }
    return { w, h, block, height: this.map.height }
  }

  /** A route to `tile`, or to the tile next to it when something stands on it. */
  private route(from: number, tile: number, grid: Grid): { tile: number; path: number[] } | null {
    const direct = findPath(grid, from, tile)
    if (direct !== null) return { tile, path: direct }
    let best: { tile: number; path: number[] } | null = null
    const x = tile % grid.w
    const y = (tile - x) / grid.w
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue
      const next = ny * grid.w + nx
      const path = findPath(grid, from, next)
      if (path !== null && (best === null || path.length < best.path.length)) best = { tile: next, path }
    }
    return best
  }

  private goals(
    entities: readonly Entity[],
    quests: { id: string; state: QuestState; objectives: boolean[] }[],
    hero: Entity,
    grid: Grid,
  ): Goal[] {
    const goals: Goal[] = []
    const threat = this.nearestHostile(entities, hero, grid, DEFEND_RANGE)
    if (threat !== undefined) goals.push({ kind: 'kill', label: `the ${threat.def} that is attacking`, target: threat })

    const hunting = this.nearestHostile(entities, hero, grid, LOOT_RANGE) !== undefined
    const loot = this.loot(entities, hero, grid, hunting)
    /** A hurt hero tops up before the next fight instead of after it. */
    if (loot !== null && hero.hp * 4 < hero.maxHp * 3) goals.push(loot)

    for (const quest of quests) {
      if (quest.state !== 'active') continue
      const def = this.map.quests[quest.id]
      if (def === undefined) continue
      def.objectives.forEach((objective, index) => {
        if (quest.objectives[index] === true) return
        const goal = this.fromObjective(quest.id, index, objective, entities)
        if (goal !== null) goals.push(goal)
      })
    }
    goals.push(...this.fromRule(this.map.rules.win, entities))

    if (loot !== null && !goals.includes(loot)) goals.push(loot)
    return goals
  }

  private fromObjective(quest: string, index: number, objective: Objective, entities: readonly Entity[]): Goal | null {
    switch (objective.kind) {
      case 'kill':
        return this.killGoal(objective.tag, `the units tagged "${objective.tag}"`, quest, index, entities)
      case 'reach': {
        const tile = this.tileIn(objective.region, entities)
        return tile === null
          ? { kind: 'blocked', label: objective.region, quest, objective: index, note: `the region "${objective.region}" has no tile a hero can stand on` }
          : { kind: 'reach', label: `the region "${objective.region}"`, tile, quest, objective: index }
      }
      case 'pickup': {
        const item = entities.find(entity => entity.alive && entity.kind === 'item' && entity.def === objective.item)
        if (item !== undefined) return { kind: 'pickup', label: `a ${objective.item}`, target: item, quest, objective: index }
        const carried = entities.some(entity => entity.alive && entity.kind === 'hero'
          && entity.inventory.some(entry => entry.def === objective.item))
        return carried ? null : {
          kind: 'blocked', label: objective.item, quest, objective: index,
          note: `no ${objective.item} lies on the map and nobody carries one`,
        }
      }
      case 'talk': {
        const speaker = entities.find(entity => entity.alive && entity.dialogue === objective.dialogue)
        return speaker === undefined ? {
          kind: 'blocked', label: objective.dialogue, quest, objective: index,
          note: `nobody on the map can start the dialogue "${objective.dialogue}"`,
        } : { kind: 'talk', label: `whoever starts "${objective.dialogue}"`, target: speaker, quest, objective: index }
      }
    }
  }

  private fromRule(rule: Rule, entities: readonly Entity[]): Goal[] {
    switch (rule.kind) {
      case 'kill': {
        const goal = this.killGoal(rule.tag, `the units tagged "${rule.tag}"`, undefined, undefined, entities)
        return goal === null ? [] : [goal]
      }
      case 'reach': {
        const tile = this.tileIn(rule.region, entities)
        return tile === null ? [] : [{ kind: 'reach', label: `the region "${rule.region}"`, tile }]
      }
      case 'party-wiped':
        return []
      case 'all-of':
        return rule.of.flatMap(child => this.fromRule(child, entities))
      case 'any-of': {
        for (const child of rule.of) {
          const goals = this.fromRule(child, entities)
          if (goals.length > 0) return goals
        }
        return []
      }
    }
  }

  private killGoal(
    tag: string, label: string, quest: string | undefined, objective: number | undefined, entities: readonly Entity[],
  ): Goal | null {
    const carriers = entities.filter(entity => entity.tags.includes(tag))
    const alive = carriers.find(entity => entity.alive && entity.kind !== 'item' && entity.faction !== 'party')
    if (alive !== undefined) return { kind: 'kill', label, target: alive, quest, objective }
    if (carriers.length > 0) return null
    const waiting = this.map.placements.units.some(unit => unit.dormant && unit.tags.includes(tag))
    return {
      kind: 'blocked',
      label,
      quest,
      objective,
      note: waiting
        ? `nothing carrying "${tag}" is on the map yet: a trigger has to spawn it`
        : `nothing on the map carries the tag "${tag}"`,
    }
  }

  /** The walkable tile of a region that is nearest to the hero. */
  private tileIn(region: string, entities: readonly Entity[]): number | null {
    const rect = this.map.placements.regions[region]
    if (rect === undefined) return null
    const hero = entities.find(entity => entity.alive && entity.kind === 'hero')
    const hx = hero === undefined ? 0 : Math.floor(hero.x / TILE)
    const hy = hero === undefined ? 0 : Math.floor(hero.y / TILE)
    const [x0, y0, x1, y1] = rect
    let best: number | null = null
    let bestDistance = Number.MAX_SAFE_INTEGER
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) continue
        const tile = y * this.map.w + x
        if (this.map.block[tile] !== 0) continue
        const reach = Math.abs(x - hx) + Math.abs(y - hy)
        if (reach < bestDistance) {
          bestDistance = reach
          best = tile
        }
      }
    }
    return best
  }

  private nearestHostile(entities: readonly Entity[], hero: Entity, grid: Grid, range: number): Entity | undefined {
    let best: Entity | undefined
    let bestDistance = range
    for (const entity of entities) {
      if (!entity.alive || entity.faction !== 'hostile' || entity.kind === 'item') continue
      const gap = distance(hero, entity)
      if (gap > bestDistance) continue
      if (this.route(tileOf(hero, this.map.w), tileOf(entity, this.map.w), grid) === null) continue
      best = entity
      bestDistance = gap
    }
    return best
  }

  /** Something useful lying close by; a hurt hero goes for a tonic even with enemies about. */
  private loot(entities: readonly Entity[], hero: Entity, grid: Grid, hunting: boolean): Goal | null {
    const hurt = hero.hp * 4 < hero.maxHp * 3
    if (hunting && !hurt) return null
    const from = tileOf(hero, this.map.w)
    let best: Goal | null = null
    let bestLength = LOOT_PATH
    for (const entity of entities) {
      if (!entity.alive || entity.kind !== 'item') continue
      const def = this.map.items[entity.def]
      if (def === undefined || def.type === 'quest') continue
      if (hunting && def.type !== 'consumable') continue
      const route = this.route(from, tileOf(entity, this.map.w), grid)
      if (route === null || route.path.length >= bestLength) continue
      bestLength = route.path.length
      best = { kind: 'loot', label: `a ${entity.def} lying nearby`, target: entity }
    }
    return best
  }

  private act(hero: Entity, goals: readonly Goal[], entities: readonly Entity[], grid: Grid): Command[] {
    const commands: Command[] = []
    const from = tileOf(hero, this.map.w)

    let chosen: Goal | null = null
    let route: { tile: number; path: number[] } | null = null
    for (const goal of goals) {
      if (goal.kind === 'blocked') {
        this.blocked ??= goal
        continue
      }
      const target = goal.target === undefined ? goal.tile! : tileOf(goal.target, this.map.w)
      const found = this.route(from, target, grid)
      if (found === null) {
        this.blocked ??= goal
        continue
      }
      chosen = goal
      route = found
      break
    }
    if (chosen === null || route === null) return commands

    const skill = this.skill(hero, chosen, entities)
    if (skill !== null) commands.push(skill)
    if (hero.hp * 2 < hero.maxHp) {
      const item = hero.inventory.find(entry => this.map.items[entry.def]?.type === 'consumable')
      if (item !== undefined) commands.push({ t: 'use', actor: hero.id, item: item.def })
    }

    const x = route.tile % this.map.w
    const y = (route.tile - x) / this.map.w
    if (chosen.kind === 'kill' && chosen.target !== undefined) {
      const target = chosen.target
      const inReach = distance(hero, target) <= hero.range + TILE / 2
      if (inReach) commands.push({ t: 'attack', actor: hero.id, target: target.id })
      else if (grid.block[tileOf(target, this.map.w)] === 1) commands.push({ t: 'move', actor: hero.id, x, y })
      else commands.push({ t: 'attack', actor: hero.id, target: target.id })
      return commands
    }
    if (chosen.kind === 'talk' && chosen.target !== undefined) {
      if (distance(hero, chosen.target) <= TALK_RANGE) commands.push({ t: 'talk', actor: hero.id, target: chosen.target.id })
      else commands.push({ t: 'move', actor: hero.id, x, y })
      return commands
    }
    if (from !== route.tile) commands.push({ t: 'move', actor: hero.id, x, y })
    return commands
  }

  /** Pick whatever the map's own skill table says fits the moment. */
  private skill(hero: Entity, goal: Goal, entities: readonly Entity[]): Command | null {
    const unit = this.map.units[hero.def]
    if (unit === undefined) return null
    const target = goal.kind === 'kill' ? goal.target : undefined
    for (const id of unit.skills) {
      const skill = this.map.skills[id]
      if (skill === undefined || (hero.cooldowns[id] ?? 0) > 0) continue
      const heals = skill.effects.some(effect => effect.kind === 'heal')
      const hurts = skill.effects.some(effect => effect.kind === 'damage')
      if (skill.target === 'self') {
        if (heals && hero.hp * 5 < hero.maxHp * 3) return { t: 'cast', actor: hero.id, skill: id }
        continue
      }
      if (!hurts || target === undefined) continue
      const reach = skill.range * TILE + TILE / 2
      if (distance(hero, target) > reach) continue
      if (skill.target === 'unit') return { t: 'cast', actor: hero.id, skill: id, target: target.id }
      const radius = (skill.radius ?? 0) * TILE
      const caught = entities.filter(entity => entity.alive && entity.faction === 'hostile'
        && entity.kind !== 'item' && Math.hypot(entity.x - target.x, entity.y - target.y) <= radius)
      if (caught.length < 2) continue
      return {
        t: 'cast', actor: hero.id, skill: id,
        x: Math.floor(target.x / TILE), y: Math.floor(target.y / TILE),
      }
    }
    return null
  }

  /** Answer the open dialogue, preferring the option that gets something done. */
  private answer(hero: Entity, id: string, node: string): Command {
    const options = this.map.dialogues[id]?.nodes[node]?.options ?? []
    if (options.length === 0) return { t: 'choose', actor: hero.id }
    let pick = 0
    for (const [index, option] of options.entries()) {
      if ((option.actions ?? []).length > 0) {
        pick = index
        break
      }
    }
    return { t: 'choose', actor: hero.id, option: pick }
  }
}

/** Play one whole run of `map` without a screen and report how it went. */
export function playtest(map: LoadedMap, options: PlaytestOptions = {}): PlaytestReport {
  return new Bot(new Simulation(map), options).run()
}
