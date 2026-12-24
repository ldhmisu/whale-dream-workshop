/**
 * The game view: draws a loaded map and the snapshots the simulation sends,
 * and turns pointer and key input into commands.
 */
import 'pixi.js/unsafe-eval' // keeps PixiJS working under a page policy without 'unsafe-eval'
import { Application, Container, Graphics } from 'pixi.js'
import { NO_DECO, type LoadedMap } from '@wdw/mapkit'
import { TILE, TICKS_PER_SECOND, type EntityView, type Snapshot } from '@wdw/sim'
import type { GameSim } from './sim-host.ts'

const TILE_PX = 32
const STEP_MS = 1000 / TICKS_PER_SECOND

const COLORS = {
  sky: 0xdff3ff,
  outline: 0x4a5a78,
  shadow: 0x4a5a78,
  marker: 0xff8fab,
  body: 0xfff2d6,
  cheek: 0xffb7b2,
  sprout: 0x7fcf8f,
  hostile: 0xff9aa2,
  neutral: 0xd5dbe8,
  structure: 0xe6ecf7,
  lamp: 0xffe08a,
  item: 0xffd166,
  hpBack: 0x2b3445,
  hpGood: 0x6fcf7c,
  hpLow: 0xf2707a,
}

const TILE_COLORS: Record<string, number> = {
  grass: 0xbfe8b0,
  sand: 0xf6e3b8,
  path: 0xe8d3a2,
  water: 0x9ad8f2,
  cliff: 0x8d99ae,
}

export interface GameView {
  /** Cast one of the hero's skills, on the best target the view can see. */
  cast(skill: string): void
  use(item: string): void
  destroy(): void
}

export interface GameViewOptions {
  /** Where the local hero is drawn while its own commands are still on their way to the room. */
  predict?: (elapsedMs: number) => EntityView | null
}

interface Actor {
  root: Container
  bar: Graphics
  hp: number
  maxHp: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  drawX: number
  drawY: number
  seen: boolean
}

function tileColor(name: string): number {
  const known = TILE_COLORS[name]
  if (known !== undefined) return known
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 0xffffff
  return hash
}

/** The whole map as one drawing: ground, height shading, and decoration. */
function drawTerrain(map: LoadedMap): Graphics {
  const terrain = new Graphics()
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const index = y * map.w + x
      const left = x * TILE_PX
      const top = y * TILE_PX
      terrain.rect(left, top, TILE_PX, TILE_PX).fill(tileColor(map.tiles[map.ground[index]!] ?? ''))
      const height = map.height[index]!
      if (height > 0) terrain.rect(left, top, TILE_PX, TILE_PX).fill({ color: 0xffffff, alpha: 0.09 * height })
      const deco = map.deco[index]!
      if (deco !== NO_DECO) {
        terrain.roundRect(left + 7, top + 7, TILE_PX - 14, TILE_PX - 14, 6).fill({ color: tileColor(map.tiles[deco] ?? ''), alpha: 0.6 })
      }
    }
  }
  return terrain
}

/** An original placeholder hero; the real cast arrives with the art pass. */
function drawHero(): Container {
  const root = new Container()
  root.addChild(new Graphics().ellipse(0, 4, 12, 4).fill({ color: COLORS.shadow, alpha: 0.2 }))
  const shape = new Graphics()
  shape.ellipse(0, -14, 13, 12).fill(COLORS.body).stroke({ width: 2, color: COLORS.outline })
  shape.moveTo(0, -26).quadraticCurveTo(-1, -31, 0, -33).stroke({ width: 2, color: COLORS.outline })
  shape.ellipse(-5, -34, 5, 3).fill(COLORS.sprout).stroke({ width: 2, color: COLORS.outline })
  shape.ellipse(5, -35, 5, 3).fill(COLORS.sprout).stroke({ width: 2, color: COLORS.outline })
  shape.circle(-5, -16, 1.8).fill(COLORS.outline)
  shape.circle(5, -16, 1.8).fill(COLORS.outline)
  shape.ellipse(-8, -11, 2.5, 1.5).fill(COLORS.cheek)
  shape.ellipse(8, -11, 2.5, 1.5).fill(COLORS.cheek)
  root.addChild(shape)
  return root
}

function drawUnit(view: EntityView): Container {
  const root = new Container()
  root.addChild(new Graphics().ellipse(0, 6, 11, 4).fill({ color: COLORS.shadow, alpha: 0.2 }))
  const fill = view.faction === 'hostile' ? COLORS.hostile : COLORS.neutral
  const shape = new Graphics()
  shape.ellipse(0, -6, 12, 11).fill(fill).stroke({ width: 2, color: COLORS.outline })
  shape.circle(-4, -8, 1.8).fill(COLORS.outline)
  shape.circle(4, -8, 1.8).fill(COLORS.outline)
  root.addChild(shape)
  if (view.dialogue !== undefined) root.addChild(drawBubble())
  return root
}

/** A speech bubble over anyone a hero can talk to. */
function drawBubble(): Container {
  const root = new Container()
  const shape = new Graphics()
  shape.roundRect(6, -34, 18, 12, 4).fill(0xffffff).stroke({ width: 1.5, color: COLORS.outline })
  shape.circle(12, -28, 1.4).fill(COLORS.outline)
  shape.circle(15, -28, 1.4).fill(COLORS.outline)
  shape.circle(18, -28, 1.4).fill(COLORS.outline)
  root.addChild(shape)
  return root
}

function drawStructure(): Container {
  const root = new Container()
  const shape = new Graphics()
  shape.roundRect(-12, -30, 24, 36, 5).fill(COLORS.structure).stroke({ width: 2, color: COLORS.outline })
  shape.roundRect(-7, -40, 14, 11, 4).fill(COLORS.lamp).stroke({ width: 2, color: COLORS.outline })
  root.addChild(shape)
  return root
}

function drawItem(): Container {
  const root = new Container()
  root.addChild(new Graphics().poly([0, -9, 8, 0, 0, 9, -8, 0]).fill(COLORS.item).stroke({ width: 2, color: COLORS.outline }))
  return root
}

function drawBar(bar: Graphics, hp: number, maxHp: number): void {
  bar.clear()
  if (maxHp <= 0) return
  const ratio = Math.max(0, Math.min(1, hp / maxHp))
  bar.rect(0, 0, 24, 4).fill({ color: COLORS.hpBack, alpha: 0.75 })
  bar.rect(0, 0, 24 * ratio, 4).fill(ratio > 0.35 ? COLORS.hpGood : COLORS.hpLow)
}

/** Start the view inside `host`. Rejects when PixiJS cannot create a renderer. */
export async function createGameView(
  host: HTMLElement, map: LoadedMap, sim: GameSim, options: GameViewOptions = {},
): Promise<GameView> {
  const app = new Application()
  await app.init({
    width: Math.max(1, host.clientWidth),
    height: Math.max(1, host.clientHeight),
    background: COLORS.sky,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  })
  const canvas = app.canvas
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  host.appendChild(canvas)

  const worldWidth = map.w * TILE_PX
  const worldHeight = map.h * TILE_PX
  const world = new Container()
  const layer = new Container()
  const marker = new Graphics().circle(0, 0, 8).stroke({ width: 2, color: COLORS.marker }).circle(0, 0, 2).fill(COLORS.marker)
  marker.visible = false
  world.addChild(drawTerrain(map), marker, layer)
  app.stage.addChild(world)

  const fit = (): void => {
    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    app.renderer.resize(width, height)
    const scale = Math.min(width / worldWidth, height / worldHeight)
    world.scale.set(scale)
    world.position.set((width - worldWidth * scale) / 2, (height - worldHeight * scale) / 2)
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(host)

  const actors = new Map<number, Actor>()
  let latest: Snapshot | null = null
  let hero = 0
  let lastTarget = 0
  let receivedAt = performance.now()
  let clock = 0

  const apply = (snapshot: Snapshot): void => {
    latest = snapshot
    hero = snapshot.hero
    for (const actor of actors.values()) actor.seen = false
    for (const view of snapshot.entities) {
      let actor = actors.get(view.id)
      if (actor === undefined) {
        const root = view.kind === 'hero' ? drawHero()
          : view.kind === 'structure' ? drawStructure()
            : view.kind === 'item' ? drawItem()
              : drawUnit(view)
        const bar = new Graphics()
        bar.position.set(-12, view.kind === 'hero' ? -44 : view.kind === 'structure' ? -48 : -22)
        if (view.kind !== 'item') root.addChild(bar)
        layer.addChild(root)
        actor = {
          root, bar, hp: -1, maxHp: -1,
          fromX: view.x, fromY: view.y, toX: view.x, toY: view.y, drawX: view.x, drawY: view.y,
          seen: true,
        }
        actors.set(view.id, actor)
      } else {
        actor.seen = true
        actor.fromX = actor.drawX
        actor.fromY = actor.drawY
        actor.toX = view.x
        actor.toY = view.y
      }
      if (view.hp !== actor.hp || view.maxHp !== actor.maxHp) {
        actor.hp = view.hp
        actor.maxHp = view.maxHp
        drawBar(actor.bar, view.hp, view.maxHp)
      }
    }
    for (const [id, actor] of actors) {
      if (actor.seen) continue
      layer.removeChild(actor.root)
      actor.root.destroy({ children: true })
      actors.delete(id)
      if (lastTarget === id) lastTarget = 0
    }
    receivedAt = performance.now()
  }

  app.ticker.add((ticker) => {
    const blend = Math.min(1, (performance.now() - receivedAt) / STEP_MS)
    clock += ticker.deltaMS
    for (const actor of actors.values()) {
      actor.drawX = actor.fromX + (actor.toX - actor.fromX) * blend
      actor.drawY = actor.fromY + (actor.toY - actor.fromY) * blend
    }
    // A predicted hero is drawn where it is going, not where the room last saw it.
    const predicted = options.predict?.(ticker.deltaMS) ?? null
    const mine = predicted === null ? undefined : actors.get(predicted.id)
    if (predicted !== null && mine !== undefined) {
      mine.fromX = mine.drawX = mine.toX = predicted.x
      mine.fromY = mine.drawY = mine.toY = predicted.y
    }
    for (const actor of actors.values()) {
      actor.root.position.set((actor.drawX / TILE) * TILE_PX, (actor.drawY / TILE) * TILE_PX)
    }
    // Draw order follows depth so characters pass behind and in front of each other.
    layer.children.sort((a, b) => a.y - b.y)
    marker.scale.set(1 + Math.sin(clock / 160) * 0.15)
  })

  /** The enemy under a point of the world, or anyone a hero can talk to. */
  const pickTarget = (worldX: number, worldY: number): EntityView | undefined => {
    let best: EntityView | undefined
    let bestDistance = (TILE_PX * 0.75) ** 2
    for (const view of latest?.entities ?? []) {
      if (view.kind === 'item') continue
      if (view.faction === 'party' && view.dialogue === undefined) continue
      const actor = actors.get(view.id)
      if (actor === undefined) continue
      const dx = (actor.drawX / TILE) * TILE_PX - worldX
      const dy = (actor.drawY / TILE) * TILE_PX - worldY
      const distance = dx * dx + dy * dy
      if (distance <= bestDistance) {
        best = view
        bestDistance = distance
      }
    }
    return best
  }

  /** The enemy a unit-target skill should hit: the last one attacked, else the nearest in reach. */
  const skillTarget = (me: EntityView, range: number): EntityView | undefined => {
    const reach = range * TILE + TILE / 2
    let best: EntityView | undefined
    let bestDistance = reach * reach
    for (const view of latest?.entities ?? []) {
      if (view.kind === 'item' || view.faction === me.faction) continue
      const distance = (view.x - me.x) ** 2 + (view.y - me.y) ** 2
      if (distance > bestDistance) continue
      if (view.id === lastTarget) return view
      best = view
      bestDistance = distance
    }
    return best
  }

  const cast = (skillId: string): void => {
    const skill = map.skills[skillId]
    const me = latest?.entities.find(view => view.id === hero)
    if (skill === undefined || me === undefined) return
    if (skill.target !== 'unit') {
      sim.send({ t: 'cast', actor: me.id, skill: skillId })
      return
    }
    const target = skillTarget(me, skill.range)
    if (target === undefined) return
    lastTarget = target.id
    sim.send({ t: 'cast', actor: me.id, skill: skillId, target: target.id })
  }

  const onPointerDown = (event: PointerEvent): void => {
    const me = latest?.entities.find(view => view.id === hero)
    if (me === undefined) return
    const bounds = canvas.getBoundingClientRect()
    const worldX = (event.clientX - bounds.left - world.position.x) / world.scale.x
    const worldY = (event.clientY - bounds.top - world.position.y) / world.scale.y
    const tileX = Math.floor(worldX / TILE_PX)
    const tileY = Math.floor(worldY / TILE_PX)
    if (tileX < 0 || tileY < 0 || tileX >= map.w || tileY >= map.h) return
    const target = pickTarget(worldX, worldY)
    if (target !== undefined) {
      lastTarget = target.id
      marker.visible = false
      if (target.dialogue !== undefined) sim.send({ t: 'talk', actor: me.id, target: target.id })
      else sim.send({ t: 'attack', actor: me.id, target: target.id })
    } else {
      marker.position.set((tileX + 0.5) * TILE_PX, (tileY + 0.5) * TILE_PX)
      marker.visible = true
      sim.send({ t: 'move', actor: me.id, x: tileX, y: tileY })
    }
    host.focus({ preventScroll: true })
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const me = latest?.entities.find(view => view.id === hero)
    const skills = me === undefined ? [] : map.units[me.def]?.skills ?? []
    const index = Number(event.key) - 1
    if (!Number.isInteger(index) || index < 0 || index >= skills.length) return
    event.preventDefault()
    cast(skills[index]!)
  }

  const unsubscribe = sim.subscribe(() => {
    const snapshot = sim.snapshot()
    if (snapshot !== null) apply(snapshot)
  })
  const initial = sim.snapshot()
  if (initial !== null) apply(initial)

  canvas.addEventListener('pointerdown', onPointerDown)
  host.addEventListener('keydown', onKeyDown)

  return {
    cast,
    use(item) {
      if (hero !== 0) sim.send({ t: 'use', actor: hero, item })
    },
    destroy() {
      unsubscribe()
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('keydown', onKeyDown)
      app.destroy(true, { children: true })
    },
  }
}
