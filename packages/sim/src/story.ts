/**
 * The story layer: quests, dialogues and the triggers that tie them to the map.
 *
 * Nothing here knows any particular map. Everything it does comes from the
 * map's own trigger, quest and dialogue files.
 */
import { eventKey, type LoadedMap, type Objective, type PlacedUnit, type QuestState, type TriggerAction, type TriggerCondition, type TriggerEvent } from '@wdw/mapkit'
import { TILE } from './constants.ts'
import type { Entity, QuestProgress, SimEvent, StoryState, StoryView } from './types.ts'

/** What the story layer needs from the simulation it drives. */
export interface StoryWorld {
  readonly map: LoadedMap
  list(): readonly Entity[]
  /** Put a dormant placement onto the map. */
  spawn(placed: PlacedUnit): void
  /** Take every living thing carrying `tag` off the map; the dead stay as evidence. */
  removeTag(tag: string): void
  /** Put an item into the first living hero's bag. */
  give(item: string, count: number): void
  emit(event: SimEvent): void
}

/** A signal is a trigger event that happened. */
type Signal = TriggerEvent

/** How many signals one tick may set off before the map is called runaway. */
const MAX_SIGNALS = 64

export class Story {
  private readonly quests = new Map<string, QuestProgress>()
  private readonly flags = new Map<string, boolean>()
  private readonly talked = new Set<string>()
  private readonly spawned = new Set<string>()
  private open: { id: string; node: string } | null = null
  private readonly queue: Signal[] = []
  /** Which heroes stood in which watched region last tick. */
  private readonly inside = new Map<string, Set<number>>()
  private readonly watched: string[]
  private readonly world: StoryWorld

  constructor(world: StoryWorld, saved?: StoryState) {
    this.world = world
    const { map } = world
    for (const [id, quest] of Object.entries(map.quests)) {
      this.quests.set(id, { state: 'locked', objectives: quest.objectives.map(() => false) })
    }
    const regions = new Set<string>()
    for (const trigger of map.triggers) {
      if (trigger.event.kind === 'reach') regions.add(trigger.event.region)
    }
    for (const quest of Object.values(map.quests)) {
      for (const objective of quest.objectives) {
        if (objective.kind === 'reach') regions.add(objective.region)
      }
    }
    this.watched = [...regions].filter(region => map.placements.regions[region] !== undefined)

    if (saved === undefined) return
    for (const [id, progress] of Object.entries(saved.quests)) {
      const quest = map.quests[id]
      if (quest === undefined) continue
      this.quests.set(id, {
        state: progress.state,
        objectives: quest.objectives.map((_, index) => progress.objectives[index] === true),
      })
    }
    for (const [flag, value] of Object.entries(saved.flags)) this.flags.set(flag, value)
    for (const id of saved.talked) this.talked.add(id)
    for (const id of saved.spawned) this.spawned.add(id)
    this.open = saved.dialogue === null ? null : { ...saved.dialogue }
    this.trackRegions(false)
  }

  /** The map has just been populated: wake the triggers that listen for the start. */
  begin(): void {
    this.queue.push({ kind: 'start' })
  }

  signal(signal: Signal): void {
    this.queue.push(signal)
  }

  /** Whether everything carrying `tag` has been killed; false while nothing carries it. */
  dead(tag: string): boolean {
    let seen = false
    for (const entity of this.world.list()) {
      if (!entity.tags.includes(tag)) continue
      seen = true
      if (entity.alive) return false
    }
    return seen
  }

  /** Once per tick: notice what the heroes walked into, settle quests, then run the triggers. */
  update(): void {
    this.trackRegions(true)
    this.checkObjectives()
    this.drain()
  }

  view(): StoryView {
    return {
      quests: [...this.quests].map(([id, progress]) => ({
        id, state: progress.state, objectives: [...progress.objectives],
      })),
      dialogue: this.open === null ? null : { ...this.open },
    }
  }

  state(): StoryState {
    return {
      quests: Object.fromEntries([...this.quests].map(([id, progress]) => [
        id, { state: progress.state, objectives: [...progress.objectives] },
      ])),
      flags: Object.fromEntries(this.flags),
      talked: [...this.talked],
      spawned: [...this.spawned],
      dialogue: this.open === null ? null : { ...this.open },
    }
  }

  /** Open a dialogue at its first node. Fails while another one is open. */
  openDialogue(id: string): boolean {
    if (this.open !== null) return false
    const dialogue = this.world.map.dialogues[id]
    if (dialogue === undefined) return false
    const node = dialogue.start ?? 'start'
    if (dialogue.nodes[node] === undefined) return false
    this.open = { id, node }
    this.world.emit({ t: 'dialogue', dialogue: id, node })
    this.enter(id, node)
    return true
  }

  /** Answer the open dialogue; returns false when there is nothing to answer that way. */
  choose(option: number | undefined): boolean {
    const open = this.open
    if (open === null) return false
    const dialogue = this.world.map.dialogues[open.id]!
    const node = dialogue.nodes[open.node]
    if (node === undefined) {
      this.close()
      return true
    }
    const options = node.options ?? []
    if (options.length === 0) {
      if (option !== undefined) return false
      this.close()
      return true
    }
    if (option === undefined || !Number.isInteger(option) || option < 0 || option >= options.length) return false
    const chosen = options[option]!
    for (const action of chosen.actions ?? []) this.run(action)
    if (chosen.next === undefined || dialogue.nodes[chosen.next] === undefined) {
      this.close()
      return true
    }
    this.open = { id: open.id, node: chosen.next }
    this.world.emit({ t: 'dialogue', dialogue: open.id, node: chosen.next })
    this.enter(open.id, chosen.next)
    return true
  }

  private close(): void {
    const open = this.open
    if (open === null) return
    this.open = null
    this.talked.add(open.id)
    this.world.emit({ t: 'dialogue-end', dialogue: open.id })
  }

  private enter(id: string, node: string): void {
    for (const action of this.world.map.dialogues[id]!.nodes[node]?.actions ?? []) this.run(action)
  }

  private trackRegions(announce: boolean): void {
    for (const region of this.watched) {
      const [x0, y0, x1, y1] = this.world.map.placements.regions[region]!
      const now = new Set<number>()
      for (const entity of this.world.list()) {
        if (!entity.alive || entity.kind !== 'hero') continue
        const x = Math.floor(entity.x / TILE)
        const y = Math.floor(entity.y / TILE)
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) now.add(entity.id)
      }
      const before = this.inside.get(region) ?? new Set<number>()
      if (announce) {
        for (const id of now) {
          if (!before.has(id)) this.queue.push({ kind: 'reach', region })
        }
      }
      this.inside.set(region, now)
    }
  }

  private checkObjectives(): void {
    for (const [id, progress] of this.quests) {
      if (progress.state !== 'active') continue
      const quest = this.world.map.quests[id]!
      quest.objectives.forEach((objective, index) => {
        if (progress.objectives[index] === true || !this.met(objective)) return
        progress.objectives[index] = true
        this.world.emit({ t: 'objective', quest: id, index })
      })
      if (progress.objectives.every(done => done)) this.setQuest(id, 'done')
    }
  }

  private met(objective: Objective): boolean {
    switch (objective.kind) {
      case 'kill':
        return this.dead(objective.tag)
      case 'reach':
        return this.heroesIn(objective.region)
      case 'pickup':
        return this.world.list().some(entity => entity.alive && entity.kind === 'hero'
          && entity.inventory.some(entry => entry.def === objective.item))
      case 'talk':
        return this.talked.has(objective.dialogue)
    }
  }

  private heroesIn(region: string): boolean {
    const rect = this.world.map.placements.regions[region]
    if (rect === undefined) return false
    const [x0, y0, x1, y1] = rect
    return this.world.list().some(entity => {
      if (!entity.alive || entity.kind !== 'hero') return false
      const x = Math.floor(entity.x / TILE)
      const y = Math.floor(entity.y / TILE)
      return x >= x0 && x <= x1 && y >= y0 && y <= y1
    })
  }

  private setQuest(id: string, state: 'active' | 'done'): void {
    const progress = this.quests.get(id)
    const quest = this.world.map.quests[id]
    if (progress === undefined || quest === undefined) return
    if (state === 'active') {
      if (progress.state !== 'locked') return
      if (!(quest.requires ?? []).every(need => this.quests.get(need)?.state === 'done')) return
      progress.state = 'active'
      this.announce(id, 'active')
      return
    }
    if (progress.state === 'done') return
    progress.state = 'done'
    progress.objectives = progress.objectives.map(() => true)
    for (const reward of quest.rewards ?? []) this.world.give(reward.item, reward.count ?? 1)
    this.announce(id, 'done')
  }

  private announce(quest: string, state: QuestState): void {
    this.world.emit({ t: 'quest', quest, state })
    this.queue.push({ kind: 'quest', quest, state })
  }

  private run(action: TriggerAction): void {
    switch (action.kind) {
      case 'spawn':
        for (const placed of this.world.map.placements.units) {
          if (!placed.dormant || !placed.tags.includes(action.tag) || this.spawned.has(placed.id)) continue
          this.spawned.add(placed.id)
          this.world.spawn(placed)
        }
        return
      case 'remove':
        this.world.removeTag(action.tag)
        return
      case 'flag':
        this.flags.set(action.flag, action.value)
        return
      case 'quest':
        this.setQuest(action.quest, action.state)
        return
      case 'dialogue':
        this.openDialogue(action.dialogue)
        return
      case 'give':
        this.world.give(action.item, action.count ?? 1)
        return
    }
  }

  private holds(condition: TriggerCondition): boolean {
    switch (condition.kind) {
      case 'quest':
        return this.quests.get(condition.quest)?.state === condition.state
      case 'flag':
        return (this.flags.get(condition.flag) ?? false) === (condition.value ?? true)
      case 'dead':
        return this.dead(condition.tag)
      case 'alive':
        return this.world.list().some(entity => entity.alive && entity.tags.includes(condition.tag))
    }
  }

  private drain(): void {
    let processed = 0
    while (this.queue.length > 0) {
      if (++processed > MAX_SIGNALS) {
        throw new Error(`the triggers of map "${this.world.map.id}" did not settle within ${MAX_SIGNALS} signals`)
      }
      const signal = this.queue.shift()!
      const key = eventKey(signal)
      for (const trigger of this.world.map.triggers) {
        if (eventKey(trigger.event) !== key) continue
        if (!(trigger.when ?? []).every(condition => this.holds(condition))) continue
        for (const action of trigger.actions) this.run(action)
      }
    }
  }
}
