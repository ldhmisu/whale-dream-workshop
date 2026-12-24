/**
 * The deterministic simulation: fixed 20 tick/s, whole-number positions, no
 * randomness and no platform APIs, so the same commands always give the same run.
 */
import { canStep, type Effect, type Faction, type LoadedMap, type PlacedUnit, type ResolvedUnitDef, type Rule, type Stats } from '@wdw/mapkit'
import {
  CHASE_AGGRO, CHASE_LEASH, GUARD_AGGRO, GUARD_LEASH, PICKUP_RANGE, PPM, TALK_RANGE, TILE, TICKS_PER_SECOND,
} from './constants.ts'
import { findPath, type Grid } from './path.ts'
import { Story, type StoryWorld } from './story.ts'
import type {
  Command, Entity, EntityKind, EntityView, SaveFile, SimEvent, SimStatus, Snapshot, StoryView,
} from './types.ts'

type Scope = 'self' | 'unit' | 'area'

/** Neighbours in a fixed order, so a party always spreads out the same way. */
const AROUND: readonly (readonly [number, number])[] = [
  [0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1],
]

export interface SimOptions {
  /** Resume from a save instead of populating the map. */
  save?: SaveFile
  /** One hero def per party member, in seat order; the map's own list by default. */
  party?: readonly string[]
}

function tileX(tile: number, w: number): number { return (tile % w) * TILE + TILE / 2 }
function tileY(tile: number, w: number): number { return Math.floor(tile / w) * TILE + TILE / 2 }
function tileOf(x: number, y: number, w: number): number { return Math.floor(y / TILE) * w + Math.floor(x / TILE) }

function distanceSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx
  const dy = ay - by
  return dx * dx + dy * dy
}

/** Every level above the first adds a tenth of the base hit points and attack. */
function statsFor(def: ResolvedUnitDef, level: number, mods: Partial<Stats>): Stats {
  const scale = 100 + 10 * (level - 1)
  const base = { ...def.stats, ...mods }
  return {
    hp: Math.floor(base.hp * scale / 100),
    atk: Math.floor(base.atk * scale / 100),
    def: base.def,
    speed: base.speed,
    range: base.range,
    attackInterval: base.attackInterval,
  }
}

function speedPerTick(tilesPerSecond: number): number {
  return tilesPerSecond <= 0 ? 0 : Math.max(1, Math.floor(tilesPerSecond * TILE / TICKS_PER_SECOND))
}

function damageOf(raw: number, target: Entity): number {
  const reduced = Math.max(1, raw - target.armor)
  return target.buffs.some(buff => buff.kind === 'fortify') ? Math.max(1, reduced >> 1) : reduced
}

export class Simulation implements StoryWorld {
  readonly map: LoadedMap
  private readonly grid: Grid
  private readonly story: Story
  private entities: Entity[] = []
  private readonly byId = new Map<number, Entity>()
  private nextId = 1
  private now = 0
  private state: SimStatus = 'playing'
  private events: SimEvent[] = []

  constructor(map: LoadedMap, options: SimOptions = {}) {
    this.map = map
    this.grid = { w: map.w, h: map.h, block: new Uint8Array(map.w * map.h), height: map.height }
    if (options.save === undefined) this.populate(options.party ?? map.heroes)
    else this.restore(options.save)
    this.story = new Story(this, options.save?.story)
    if (options.save === undefined) this.story.begin()
  }

  get tick(): number { return this.now }
  get status(): SimStatus { return this.state }
  /** Every entity the map created, in creation order. Read-only for callers. */
  list(): readonly Entity[] { return this.entities }

  /** The quests and the open dialogue, without draining the event queue. */
  storyView(): StoryView { return this.story.view() }

  /** Advance one tick, applying `commands` first. */
  step(commands: readonly Command[]): void {
    if (this.state === 'playing') {
      for (const command of commands) this.command(command)
      for (const entity of this.entities) this.update(entity)
      this.story.update()
      this.checkRules()
    }
    this.now++
  }

  /** Put a dormant placement onto the map; the story layer asks for this. */
  spawn(placed: PlacedUnit): void {
    const def = this.map.units[placed.def]
    if (def === undefined) return
    this.spawnUnit(
      placed.def, 'unit', def.faction, placed.y * this.map.w + placed.x,
      placed.level, placed.mods, placed.tags, placed.dialogue,
    )
  }

  /** Take every living thing carrying `tag` off the map, without it counting as killed. */
  removeTag(tag: string): void {
    const kept = this.entities.filter(entity => {
      if (!entity.alive || !entity.tags.includes(tag)) return true
      this.byId.delete(entity.id)
      return false
    })
    if (kept.length === this.entities.length) return
    this.entities = kept
    this.refreshBlocked()
  }

  /** Put an item into the first living hero's bag. */
  give(item: string, count: number): void {
    const hero = this.entities.find(entity => entity.alive && entity.kind === 'hero')
    if (hero === undefined || this.map.items[item] === undefined) return
    const slot = hero.inventory.find(entry => entry.def === item)
    if (slot === undefined) hero.inventory.push({ def: item, count })
    else slot.count += count
    this.equip(hero, item)
    this.events.push({ t: 'pickup', actor: hero.id, item, count })
  }

  emit(event: SimEvent): void {
    this.events.push(event)
  }

  snapshot(): Snapshot {
    const entities: EntityView[] = []
    let hero = 0
    for (const entity of this.entities) {
      if (!entity.alive) continue
      if (entity.kind === 'hero' && hero === 0) hero = entity.id
      const view: EntityView = {
        id: entity.id,
        def: entity.def,
        kind: entity.kind,
        faction: entity.faction,
        x: entity.x,
        y: entity.y,
        hp: entity.hp,
        maxHp: entity.maxHp,
        alive: entity.alive,
        level: entity.level,
        buffs: entity.buffs.map(buff => buff.kind),
      }
      if (entity.kind === 'hero') {
        view.cooldowns = { ...entity.cooldowns }
        view.inventory = entity.inventory.map(entry => ({ ...entry }))
      }
      if (entity.kind === 'item') view.count = entity.count
      if (entity.dialogue !== null) view.dialogue = entity.dialogue
      entities.push(view)
    }
    const events = this.events
    this.events = []
    return { tick: this.now, status: this.state, hero, entities, events, story: this.story.view() }
  }

  save(): SaveFile {
    return {
      v: 2,
      map: this.map.id,
      tick: this.now,
      nextId: this.nextId,
      status: this.state,
      entities: JSON.parse(JSON.stringify(this.entities)) as Entity[],
      story: this.story.state(),
    }
  }

  private restore(save: SaveFile): void {
    if (save.v !== 2 || save.map !== this.map.id) {
      throw new Error(`save file does not belong to map "${this.map.id}"`)
    }
    this.entities = JSON.parse(JSON.stringify(save.entities)) as Entity[]
    this.byId.clear()
    for (const entity of this.entities) this.byId.set(entity.id, entity)
    this.nextId = save.nextId
    this.now = save.tick
    this.state = save.status
    this.refreshBlocked()
  }

  private populate(party: readonly string[]): void {
    const { map } = this
    // Structures block movement, so the party is spread over the tiles around the
    // spawn point before anything is placed.
    this.grid.block.set(map.block)
    for (const placed of map.placements.structures) {
      this.grid.block[placed.y * map.w + placed.x] = 1
    }
    const taken = new Set<number>()
    party.forEach((def, index) => {
      const spawn = map.spawns[index % map.spawns.length]!
      const tile = this.freeTile(spawn.y * map.w + spawn.x, taken)
      taken.add(tile)
      this.spawnUnit(def, 'hero', 'party', tile, 1, {}, [], null)
    })
    for (const placed of map.placements.structures) {
      this.spawnUnit(placed.def, 'structure', map.units[placed.def]!.faction, placed.y * map.w + placed.x, 1, {}, placed.tags, null)
    }
    for (const placed of map.placements.units) {
      if (placed.dormant) continue
      const def = map.units[placed.def]!
      this.spawnUnit(placed.def, 'unit', def.faction, placed.y * map.w + placed.x, placed.level, placed.mods, placed.tags, placed.dialogue)
    }
    for (const placed of map.placements.items) {
      this.spawnItem(placed.def, placed.y * map.w + placed.x, placed.count)
    }
    this.refreshBlocked()
  }

  /** `tile` itself, or the nearest walkable tile no other party member stands on. */
  private freeTile(tile: number, taken: Set<number>): number {
    if (this.grid.block[tile] === 0 && !taken.has(tile)) return tile
    const queue = [tile]
    const seen = new Set<number>(queue)
    const { w, h } = this.map
    while (queue.length > 0) {
      const current = queue.shift()!
      const x = current % w
      const y = Math.floor(current / w)
      for (const [dx, dy] of AROUND) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const next = ny * w + nx
        if (seen.has(next)) continue
        seen.add(next)
        if (!canStep(this.grid, current, next, dx !== 0 && dy !== 0)) continue
        if (!taken.has(next)) return next
        queue.push(next)
      }
    }
    return tile
  }

  private add(entity: Omit<Entity, 'id'>): Entity {
    const created: Entity = { ...entity, id: this.nextId++ }
    this.entities.push(created)
    this.byId.set(created.id, created)
    return created
  }

  private spawnUnit(
    defId: string, kind: EntityKind, faction: Faction, tile: number,
    level: number, mods: Partial<Stats>, tags: string[], dialogue: string | null,
  ): Entity {
    const def = this.map.units[defId]!
    const stats = statsFor(def, level, mods)
    return this.add({
      def: defId,
      kind,
      faction,
      x: tileX(tile, this.map.w),
      y: tileY(tile, this.map.w),
      hp: stats.hp,
      maxHp: stats.hp,
      atk: stats.atk,
      armor: stats.def,
      speed: speedPerTick(stats.speed),
      range: stats.range * TILE,
      attackInterval: stats.attackInterval,
      attackCd: 0,
      cooldowns: {},
      buffs: [],
      path: [],
      target: null,
      order: { t: 'idle' },
      inventory: [],
      tags: [...tags],
      ai: def.ai,
      home: tile,
      level,
      alive: true,
      count: 1,
      dialogue,
    })
  }

  private spawnItem(defId: string, tile: number, count: number): Entity {
    return this.add({
      def: defId,
      kind: 'item',
      faction: 'neutral',
      x: tileX(tile, this.map.w),
      y: tileY(tile, this.map.w),
      hp: 1,
      maxHp: 1,
      atk: 0,
      armor: 0,
      speed: 0,
      range: 0,
      attackInterval: 1,
      attackCd: 0,
      cooldowns: {},
      buffs: [],
      path: [],
      target: null,
      order: { t: 'idle' },
      inventory: [],
      tags: [],
      ai: 'none',
      home: tile,
      level: 1,
      alive: true,
      count,
      dialogue: null,
    })
  }

  private refreshBlocked(): void {
    this.grid.block.set(this.map.block)
    for (const entity of this.entities) {
      if (entity.alive && entity.kind === 'structure') {
        this.grid.block[tileOf(entity.x, entity.y, this.map.w)] = 1
      }
    }
  }

  private command(command: Command): void {
    const actor = this.byId.get(command.actor)
    if (actor === undefined || !actor.alive || actor.kind !== 'hero') return
    const { w, h } = this.map

    if (command.t === 'move') {
      if (command.x < 0 || command.y < 0 || command.x >= w || command.y >= h) return
      const tile = command.y * w + command.x
      const path = findPath(this.grid, tileOf(actor.x, actor.y, w), tile)
      if (path === null) return
      actor.path = path
      actor.target = null
      actor.order = { t: 'move', tile }
      return
    }

    if (command.t === 'attack') {
      const target = this.byId.get(command.target)
      if (target === undefined || !target.alive || target.kind === 'item' || target.faction === actor.faction) return
      actor.target = target.id
      actor.order = { t: 'attack', target: target.id }
      actor.path = []
      return
    }

    if (command.t === 'cast') {
      const target = command.target === undefined ? undefined : this.byId.get(command.target)
      const skill = this.map.skills[command.skill]
      if (!this.cast(actor, command.skill, target, command.x, command.y)) return
      if (skill?.target === 'unit' && target !== undefined && target.alive) {
        actor.target = target.id
        actor.order = { t: 'attack', target: target.id }
      }
      return
    }

    if (command.t === 'talk') {
      const target = this.byId.get(command.target)
      if (target === undefined || !target.alive || target.dialogue === null) return
      if (distanceSq(actor.x, actor.y, target.x, target.y) > TALK_RANGE * TALK_RANGE) return
      this.story.openDialogue(target.dialogue)
      return
    }

    if (command.t === 'choose') {
      this.story.choose(command.option)
      return
    }

    this.use(actor, command.item)
  }

  private update(entity: Entity): void {
    if (!entity.alive || entity.kind === 'item') return
    if (entity.attackCd > 0) entity.attackCd--
    for (const skill of Object.keys(entity.cooldowns)) {
      if (entity.cooldowns[skill]! > 0) entity.cooldowns[skill]!--
    }
    if (entity.buffs.length > 0) entity.buffs = entity.buffs.filter(buff => buff.until > this.now)
    if (entity.kind === 'hero') this.pickup(entity)
    if (entity.faction === 'hostile') this.think(entity)
    this.act(entity)
  }

  /** Hostile units notice the nearest hero and give up when it leaves their leash. */
  private think(entity: Entity): void {
    if (entity.ai === 'none') return
    const aggro = entity.ai === 'chase' ? CHASE_AGGRO : GUARD_AGGRO
    const leash = entity.ai === 'chase' ? CHASE_LEASH : GUARD_LEASH
    let target = entity.target === null ? undefined : this.byId.get(entity.target)
    if (target !== undefined && (!target.alive || distanceSq(entity.x, entity.y, target.x, target.y) > leash * leash)) {
      target = undefined
      entity.target = null
      entity.path = []
      entity.order = { t: 'move', tile: entity.home }
    }
    if (target !== undefined) return
    const hero = this.nearestHero(entity.x, entity.y, aggro)
    if (hero === undefined) return
    entity.target = hero.id
    entity.order = { t: 'attack', target: hero.id }
    entity.path = []
  }

  private nearestHero(x: number, y: number, within: number): Entity | undefined {
    let best: Entity | undefined
    let bestDistance = Number.MAX_SAFE_INTEGER
    for (const entity of this.entities) {
      if (!entity.alive || entity.kind !== 'hero') continue
      const distance = distanceSq(x, y, entity.x, entity.y)
      if (distance < bestDistance) {
        best = entity
        bestDistance = distance
      }
    }
    return best !== undefined && bestDistance <= within * within ? best : undefined
  }

  private act(entity: Entity): void {
    const order = entity.order
    if (order.t === 'attack') {
      const target = this.byId.get(order.target)
      if (target === undefined || !target.alive) {
        entity.order = { t: 'idle' }
        entity.target = null
        entity.path = []
        return
      }
      const reach = entity.range + TILE / 2
      if (distanceSq(entity.x, entity.y, target.x, target.y) <= reach * reach) {
        entity.path = []
        if (entity.attackCd === 0) {
          this.hurt(target, damageOf(entity.atk, target))
          entity.attackCd = entity.attackInterval
        }
        return
      }
      this.walkTo(entity, tileOf(target.x, target.y, this.map.w))
      return
    }

    if (order.t === 'move') {
      const here = tileOf(entity.x, entity.y, this.map.w)
      const goal = entity.path.length > 0 ? entity.path[entity.path.length - 1] : -1
      if (here !== order.tile && goal !== order.tile) {
        const path = findPath(this.grid, here, order.tile)
        if (path === null) {
          entity.order = { t: 'idle' }
          entity.path = []
          return
        }
        entity.path = path
      }
      this.follow(entity)
      if (entity.path.length === 0 && tileOf(entity.x, entity.y, this.map.w) === order.tile) {
        entity.order = { t: 'idle' }
      }
    }
  }

  private walkTo(entity: Entity, tile: number): void {
    const goal = entity.path.length > 0 ? entity.path[entity.path.length - 1] : -1
    if (goal !== tile) {
      const path = findPath(this.grid, tileOf(entity.x, entity.y, this.map.w), tile)
      if (path === null) {
        entity.path = []
        return
      }
      entity.path = path
    }
    this.follow(entity)
  }

  /** Step towards the centre of the next tile on the path, in whole subunits. */
  private follow(entity: Entity): void {
    const { w } = this.map
    while (entity.path.length > 0) {
      const next = entity.path[0]!
      if (entity.x !== tileX(next, w) || entity.y !== tileY(next, w)) break
      entity.path.shift()
    }
    const next = entity.path[0]
    if (next === undefined) return
    if (entity.speed === 0) {
      entity.path = []
      return
    }
    const step = entity.buffs.some(buff => buff.kind === 'slow') ? Math.max(1, entity.speed >> 1) : entity.speed
    const cx = tileX(next, w)
    const cy = tileY(next, w)
    const dx = cx - entity.x
    const dy = cy - entity.y
    const length = dx !== 0 && dy !== 0 ? Math.max(1, Math.floor(step * 181 / 256)) : step
    entity.x = Math.abs(dx) <= length ? cx : entity.x + Math.sign(dx) * length
    entity.y = Math.abs(dy) <= length ? cy : entity.y + Math.sign(dy) * length
  }

  private hurt(target: Entity, amount: number): void {
    if (!target.alive) return
    target.hp -= amount
    this.events.push({ t: 'hit', target: target.id, amount })
    if (target.hp > 0) return
    target.hp = 0
    target.alive = false
    target.path = []
    this.events.push({ t: 'death', id: target.id, def: target.def })
    for (const tag of target.tags) {
      if (this.story.dead(tag)) this.story.signal({ kind: 'kill', tag })
    }
    if (target.kind === 'structure') this.refreshBlocked()
  }

  private cast(
    actor: Entity, skillId: string, target: Entity | undefined,
    pointX: number | undefined, pointY: number | undefined,
  ): boolean {
    const skill = this.map.skills[skillId]
    const unit = this.map.units[actor.def]
    if (skill === undefined || unit === undefined || !unit.skills.includes(skillId)) return false
    if ((actor.cooldowns[skillId] ?? 0) > 0) return false

    const reach = skill.range * TILE + TILE / 2
    let scope: Scope = 'self'
    let cx = actor.x
    let cy = actor.y
    if (skill.target === 'unit') {
      if (target === undefined || !target.alive) return false
      if (distanceSq(actor.x, actor.y, target.x, target.y) > reach * reach) return false
      scope = 'unit'
      cx = target.x
      cy = target.y
    } else if (skill.target === 'aoe') {
      if (pointX !== undefined && pointY !== undefined) {
        cx = pointX * TILE + TILE / 2
        cy = pointY * TILE + TILE / 2
        if (distanceSq(actor.x, actor.y, cx, cy) > reach * reach) return false
      }
      scope = 'area'
    }

    const radius = (skill.radius ?? 0) * TILE
    for (const effect of skill.effects) this.apply(effect, actor, scope, cx, cy, radius, target)
    actor.cooldowns[skillId] = skill.cooldown
    this.events.push({ t: 'cast', actor: actor.id, skill: skillId })
    return true
  }

  private apply(
    effect: Effect, actor: Entity, scope: Scope,
    cx: number, cy: number, radius: number, single: Entity | undefined,
  ): void {
    const friendly = effect.kind !== 'damage'
    for (const entity of this.entities) {
      if (!entity.alive || entity.kind === 'item') continue
      if (scope === 'self' && entity.id !== actor.id) continue
      if (scope === 'unit' && entity.id !== single?.id) continue
      if (friendly ? entity.faction !== actor.faction : entity.faction === actor.faction) continue
      if (scope === 'area' && distanceSq(entity.x, entity.y, cx, cy) > radius * radius) continue

      if (effect.kind === 'damage') {
        const scaled = effect.amount + Math.floor(actor.atk * (effect.scalePpm ?? 0) / PPM)
        this.hurt(entity, damageOf(scaled, entity))
        continue
      }
      if (effect.kind === 'heal') {
        const before = entity.hp
        entity.hp = Math.min(entity.maxHp, entity.hp + effect.amount)
        if (entity.hp > before) this.events.push({ t: 'heal', target: entity.id, amount: entity.hp - before })
        continue
      }
      entity.buffs = entity.buffs.filter(buff => buff.kind !== effect.buff)
      entity.buffs.push({ kind: effect.buff, until: this.now + effect.ticks })
    }
  }

  private use(actor: Entity, itemId: string): boolean {
    const item = this.map.items[itemId]
    const slot = actor.inventory.find(entry => entry.def === itemId)
    if (item === undefined || slot === undefined || item.type !== 'consumable') return false
    for (const effect of item.effects ?? []) this.apply(effect, actor, 'self', actor.x, actor.y, 0, undefined)
    slot.count -= 1
    if (slot.count <= 0) actor.inventory = actor.inventory.filter(entry => entry.count > 0)
    return true
  }

  private pickup(hero: Entity): void {
    for (const item of this.entities) {
      if (!item.alive || item.kind !== 'item') continue
      if (distanceSq(hero.x, hero.y, item.x, item.y) > PICKUP_RANGE * PICKUP_RANGE) continue
      item.alive = false
      const slot = hero.inventory.find(entry => entry.def === item.def)
      if (slot === undefined) hero.inventory.push({ def: item.def, count: item.count })
      else slot.count += item.count
      this.equip(hero, item.def)
      this.events.push({ t: 'pickup', actor: hero.id, item: item.def, count: item.count })
      this.story.signal({ kind: 'pickup', item: item.def })
    }
  }

  private equip(hero: Entity, itemId: string): void {
    const item = this.map.items[itemId]
    if (item?.type !== 'equipment' || item.equip === undefined) return
    const { hp = 0, atk = 0, def = 0, speed = 0, range = 0, attackInterval = 0 } = item.equip
    hero.maxHp += hp
    hero.hp += hp
    hero.atk += atk
    hero.armor += def
    hero.speed += speedPerTick(speed)
    hero.range += range * TILE
    hero.attackInterval = Math.max(1, hero.attackInterval + attackInterval)
  }

  private checkRules(): void {
    if (this.satisfies(this.map.rules.lose)) {
      this.finish('lost')
      return
    }
    if (this.satisfies(this.map.rules.win)) this.finish('won')
  }

  private finish(status: 'won' | 'lost'): void {
    this.state = status
    this.events.push({ t: 'status', status })
  }

  private satisfies(rule: Rule): boolean {
    switch (rule.kind) {
      case 'kill': {
        let seen = false
        for (const entity of this.entities) {
          if (!entity.tags.includes(rule.tag)) continue
          seen = true
          if (entity.alive) return false
        }
        return seen
      }
      case 'reach': {
        const [x0, y0, x1, y1] = this.map.placements.regions[rule.region]!
        for (const entity of this.entities) {
          if (!entity.alive || entity.kind !== 'hero') continue
          const x = Math.floor(entity.x / TILE)
          const y = Math.floor(entity.y / TILE)
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true
        }
        return false
      }
      case 'party-wiped':
        return !this.entities.some(entity => entity.kind === 'hero' && entity.alive)
      case 'all-of':
        return rule.of.every(child => this.satisfies(child))
      case 'any-of':
        return rule.of.some(child => this.satisfies(child))
      default:
        return false
    }
  }
}
