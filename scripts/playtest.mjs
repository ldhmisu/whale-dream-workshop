/**
 * Headless playtest of the demo map: a small bot plays it from the spawn point to
 * the end, then the same run is repeated from a mid-game save. Both must agree.
 * A third run reads the map's dialogue and checks the quest it starts.
 *
 * Usage: node scripts/playtest.mjs [map-id]
 */
import { loadMap, reachableFrom } from '@wdw/mapkit'
import { Simulation, TALK_RANGE, TILE, TICKS_PER_SECOND } from '@wdw/sim'
import { readMapFiles } from './map-files.mjs'

const mapId = process.argv[2] ?? 'demo-lighthouse'
const map = loadMap(await readMapFiles(mapId))
console.log(`map ${map.id}: ${map.w}x${map.h}, ${map.placements.units.length} units, ${map.placements.items.length} items, ${map.triggers.length} triggers, ${Object.keys(map.quests).length} quests`)

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const tileOf = (entity) => Math.floor(entity.y / TILE) * map.w + Math.floor(entity.x / TILE)

/** The walkable tiles as the simulation sees them right now, structures included. */
function walkGrid(sim) {
  const block = Uint8Array.from(map.block)
  for (const entity of sim.list()) {
    if (entity.alive && entity.kind === 'structure') block[tileOf(entity)] = 1
  }
  return { w: map.w, h: map.h, block, height: map.height }
}

/** Where to walk to satisfy an objective, or undefined when nothing can be done about it. */
function objectiveCommand(sim, hero, objective) {
  const move = (x, y) => ({ t: 'move', actor: hero.id, x, y })
  if (objective.kind === 'reach') {
    const [x0, y0, x1, y1] = map.placements.regions[objective.region]
    const seen = reachableFrom(walkGrid(sim), tileOf(hero))
    let best
    let bestDistance = Number.MAX_SAFE_INTEGER
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (seen[y * map.w + x] !== 1) continue
        const d = Math.hypot(x * TILE + TILE / 2 - hero.x, y * TILE + TILE / 2 - hero.y)
        if (d < bestDistance) { bestDistance = d; best = { x, y } }
      }
    }
    return best === undefined ? undefined : move(best.x, best.y)
  }
  if (objective.kind === 'pickup') {
    const item = sim.list().find(entity => entity.alive && entity.kind === 'item' && entity.def === objective.item)
    return item === undefined ? undefined : move(Math.floor(item.x / TILE), Math.floor(item.y / TILE))
  }
  if (objective.kind === 'talk') {
    const speaker = sim.list().find(entity => entity.alive && entity.dialogue === objective.dialogue)
    if (speaker === undefined) return undefined
    if (distance(hero, speaker) <= TALK_RANGE) return { t: 'talk', actor: hero.id, target: speaker.id }
    return move(Math.floor(speaker.x / TILE), Math.floor(speaker.y / TILE))
  }
  return undefined
}

/** One tick of bot play: answer dialogues, heal when hurt, fight, then follow the quests. */
function decide(sim, talked) {
  const hero = sim.list().find(entity => entity.kind === 'hero')
  if (hero === undefined || !hero.alive) return []
  const story = sim.storyView()

  const open = story.dialogue
  if (open !== null) {
    const node = map.dialogues[open.id].nodes[open.node]
    const options = node.options ?? []
    return [{ t: 'choose', actor: hero.id, ...(options.length > 0 ? { option: 0 } : {}) }]
  }

  const hostiles = sim.list().filter(entity => entity.alive && entity.faction === 'hostile')
  if (hostiles.length > 0) {
    const nearest = hostiles.reduce((best, entity) => (distance(hero, entity) < distance(hero, best) ? entity : best))
    const close = hostiles.filter(entity => distance(hero, entity) <= 2.5 * TILE)
    const commands = []

    // Grab anything close by while nothing is pressing.
    const loot = sim.list().find(entity => entity.alive && entity.kind === 'item' && distance(hero, entity) <= 4 * TILE)
    if (loot !== undefined && hero.hp * 100 >= hero.maxHp * 60 && distance(hero, nearest) > 2 * TILE) {
      return [{ t: 'move', actor: hero.id, x: Math.floor(loot.x / TILE), y: Math.floor(loot.y / TILE) }]
    }

    const potion = hero.inventory.find(entry => entry.def.startsWith('item.potion'))
    if (hero.hp * 100 < hero.maxHp * 45 && potion !== undefined) commands.push({ t: 'use', actor: hero.id, item: potion.def })
    if (hero.hp * 100 < hero.maxHp * 60 && (hero.cooldowns['skill.mend'] ?? 0) === 0) {
      commands.push({ t: 'cast', actor: hero.id, skill: 'skill.mend' })
    }
    if (close.length >= 2 && (hero.cooldowns['skill.shockwave'] ?? 0) === 0) {
      commands.push({ t: 'cast', actor: hero.id, skill: 'skill.shockwave' })
    }
    if (distance(hero, nearest) <= 1.6 * TILE && (hero.cooldowns['skill.slash'] ?? 0) === 0) {
      commands.push({ t: 'cast', actor: hero.id, skill: 'skill.slash', target: nearest.id })
    }

    const last = commands[commands.length - 1]
    if (last === undefined || last.t === 'use' || last.skill === 'skill.mend') {
      if (distance(hero, nearest) <= 1.5 * TILE) commands.push({ t: 'attack', actor: hero.id, target: nearest.id })
      else commands.push({ t: 'move', actor: hero.id, x: Math.floor(nearest.x / TILE), y: Math.floor(nearest.y / TILE) })
    }
    return commands
  }

  for (const quest of story.quests) {
    if (quest.state !== 'active') continue
    const def = map.quests[quest.id]
    for (const [index, objective] of def.objectives.entries()) {
      if (quest.objectives[index]) continue
      const command = objectiveCommand(sim, hero, objective)
      if (command !== undefined) return [command]
    }
  }

  // Nothing left to do but chat with whoever has not been talked to yet.
  const speaker = sim.list().find(entity => entity.alive && entity.dialogue !== null && !talked.has(entity.id))
  if (speaker !== undefined) {
    talked.add(speaker.id)
    if (distance(hero, speaker) <= TALK_RANGE) return [{ t: 'talk', actor: hero.id, target: speaker.id }]
    return [{ t: 'move', actor: hero.id, x: Math.floor(speaker.x / TILE), y: Math.floor(speaker.y / TILE) }]
  }
  return []
}

const pickups = []
const questLog = []

function play(sim, limit, talked = new Set()) {
  while (sim.status === 'playing' && sim.tick < limit) {
    sim.step(decide(sim, talked))
    for (const event of sim.snapshot().events) {
      if (event.t === 'pickup') pickups.push(`${event.item} x${event.count} at tick ${sim.tick}`)
      if (event.t === 'quest') questLog.push(`${event.quest} ${event.state} at tick ${sim.tick}`)
    }
  }
  return sim
}

const limit = TICKS_PER_SECOND * 600
const first = play(new Simulation(map), limit)
const hero = first.list().find(entity => entity.kind === 'hero')
console.log(`run 1: ${first.status} after ${first.tick} ticks (${(first.tick / TICKS_PER_SECOND).toFixed(1)} s), hero hp ${hero?.hp ?? 0}/${hero?.maxHp ?? 0}`)
console.log(`  attack ${hero?.atk ?? 0}, armour ${hero?.armor ?? 0}`)
console.log(`  inventory: ${JSON.stringify(hero?.inventory ?? [])}`)
console.log(`  picked up: ${pickups.join(', ') || 'nothing'}`)
console.log(`  quests: ${questLog.join(', ') || 'none'}`)
console.log(`  fallen: ${first.list().filter(entity => !entity.alive && entity.kind === 'unit').map(entity => entity.def).join(', ') || 'none'}`)
if (first.status !== 'won') {
  console.log('FAIL: the demo map cannot be finished')
  process.exit(1)
}
if (!questLog.some(entry => entry.startsWith('q.light done'))) {
  console.log('FAIL: the quest chain never reached its last quest')
  process.exit(1)
}

// The same run again, resuming from a save taken a third of the way in.
const resumedFrom = Math.floor(first.tick / 3)
const partial = play(new Simulation(map), resumedFrom)
const save = partial.save()
const second = play(new Simulation(map, { save }), limit)
console.log(`run 2 (resumed at tick ${save.tick}): ${second.status} after ${second.tick} ticks`)
if (second.status !== first.status || second.tick !== first.tick) {
  console.log('FAIL: a resumed save does not replay the same run')
  process.exit(1)
}

// A third run reads the whole dialogue, takes the option that hands out an item, and finishes the quest it starts.
const third = new Simulation(map)
const speaker = third.list().find(entity => entity.dialogue === 'd.intro')
const thirdHero = third.list().find(entity => entity.kind === 'hero')
let guard = 0
while (third.storyView().dialogue === null && guard++ < limit) {
  third.step(distance(thirdHero, speaker) <= TALK_RANGE
    ? [{ t: 'talk', actor: thirdHero.id, target: speaker.id }]
    : [{ t: 'move', actor: thirdHero.id, x: Math.floor(speaker.x / TILE), y: Math.floor(speaker.y / TILE) }])
}
const nodes = []
let gave = false
guard = 0
while (third.storyView().dialogue !== null && guard++ < 20) {
  const open = third.storyView().dialogue
  const node = map.dialogues[open.id].nodes[open.node]
  nodes.push(open.node)
  const option = (node.options ?? []).length - 1
  if (option >= 0 && (node.options[option].actions ?? []).some(action => action.kind === 'give')) gave = true
  third.step([{ t: 'choose', actor: thirdHero.id, ...(option >= 0 ? { option } : {}) }])
}
const oilStarted = third.storyView().quests.find(quest => quest.id === 'q.oil')?.state === 'active'
const oil = third.list().find(entity => entity.kind === 'item' && entity.def === 'item.oil')
guard = 0
while (third.storyView().quests.find(quest => quest.id === 'q.oil')?.state !== 'done' && guard++ < limit) {
  third.step([{ t: 'move', actor: thirdHero.id, x: Math.floor(oil.x / TILE), y: Math.floor(oil.y / TILE) }])
}
console.log(`run 3 (dialogue): read ${nodes.join(' -> ')}, quest q.oil ${third.storyView().quests.find(quest => quest.id === 'q.oil')?.state}`)
if (!oilStarted || third.storyView().quests.find(quest => quest.id === 'q.oil')?.state !== 'done') {
  console.log('FAIL: talking to the apprentice did not start and finish the lamp oil quest')
  process.exit(1)
}
if (!gave || !thirdHero.inventory.some(entry => entry.def === 'item.potion')) {
  console.log('FAIL: the dialogue option that gives a potion did not put one in the bag')
  process.exit(1)
}
console.log('playtest: ok')
