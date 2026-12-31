/**
 * The game view: draws a loaded map and the snapshots the simulation sends,
 * and turns pointer and key input into commands.
 *
 * 所有图形都来自 packages/assets 的 SVG（见 ./art.ts）；某个资产加载失败时
 * 退回下面这组 Pixi 占位图形，画面不至于开天窗。
 */
import 'pixi.js/unsafe-eval' // keeps PixiJS working under a page policy without 'unsafe-eval'
import { Application, Container, Graphics, Sprite } from 'pixi.js'
import { NO_DECO, type LoadedMap } from '@wdw/mapkit'
import { TILE, TICKS_PER_SECOND, type EntityView, type SimEvent, type Snapshot } from '@wdw/sim'
import { preload, slotForAsset, slotForDeco, slotForDef, slotForTile, textureOf, type ArtSlot } from './art.ts'
import type { GameSim } from './sim-host.ts'

const TILE_PX = 32
const STEP_MS = 1000 / TICKS_PER_SECOND
const BACKDROP_ID = 'backdrop-lighthouse'
/** 技能特效从出现到消失的时长。 */
const FX_MS = 420
/** 单位消失时的淡出时长。 */
const FADE_MS = 260

const COLORS = {
  sky: 0x16224F,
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
  grass: 0x9ad6be,
  sand: 0xf1e3be,
  path: 0xdcd6c2,
  water: 0x7fc4e8,
  cliff: 0x2e4a7a,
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
  /** 血条相对锚点的纵向位置。 */
  top: number
  /** 地面物品轻微上下浮动。 */
  bob: boolean
}

interface Effect {
  node: Sprite
  age: number
  life: number
  base: number
}

interface Fading {
  node: Container
  age: number
}

function tileColor(name: string): number {
  const known = TILE_COLORS[name]
  if (known !== undefined) return known
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 0xffffff
  return hash
}

/* ------------------------------------------------------- 占位图形（兜底） */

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

/* ----------------------------------------------------------- 美术资产层 */

/** 进图前把这张图要用到的资产列出来。 */
function collectSlots(map: LoadedMap): (ArtSlot | null)[] {
  const slots: (ArtSlot | null)[] = [slotForAsset(BACKDROP_ID)]
  for (const name of map.tiles) {
    slots.push(slotForTile(name, map.env.palette), slotForDeco(name, map.env.palette))
  }
  for (const def of Object.values(map.units)) slots.push(slotForDef(def.id, def.art.sprite, def.art.palette))
  for (const [id, def] of Object.entries(map.items)) slots.push(slotForDef(id, def.art?.sprite, def.art?.palette))
  for (const [id, def] of Object.entries(map.skills)) slots.push(slotForDef(id, def.art?.sprite, def.art?.palette))
  return slots
}

/** The whole map as one drawing: ground, height shading, and decoration. */
function buildTerrain(map: LoadedMap): Container {
  const layer = new Container()
  const shading = new Graphics()
  const deco = new Container()
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const index = y * map.w + x
      const left = x * TILE_PX
      const top = y * TILE_PX
      const name = map.tiles[map.ground[index]!] ?? ''
      const tile = slotForTile(name, map.env.palette)
      const texture = textureOf(tile)
      if (texture !== null) {
        const sprite = new Sprite(texture)
        sprite.position.set(left, top)
        sprite.width = TILE_PX
        sprite.height = TILE_PX
        layer.addChild(sprite)
      } else {
        layer.addChild(new Graphics().rect(left, top, TILE_PX, TILE_PX).fill(tileColor(name)))
      }
      const height = map.height[index]!
      if (height > 0) shading.rect(left, top, TILE_PX, TILE_PX).fill({ color: 0xffffff, alpha: 0.09 * height })
      const mark = map.deco[index]!
      if (mark !== NO_DECO) {
        const decoName = map.tiles[mark] ?? ''
        const slot = slotForDeco(decoName, map.env.palette)
        const decoTexture = textureOf(slot)
        if (slot !== null && decoTexture !== null) {
          const sprite = new Sprite(decoTexture)
          sprite.anchor.set(slot.entry.anchor[0] / slot.entry.size[0], slot.entry.anchor[1] / slot.entry.size[1])
          sprite.scale.set(slot.entry.display / slot.entry.size[1])
          sprite.position.set(left + TILE_PX / 2, top + TILE_PX * 0.85)
          deco.addChild(sprite)
        } else {
          deco.addChild(new Graphics().roundRect(left + 7, top + 7, TILE_PX - 14, TILE_PX - 14, 6).fill({ color: tileColor(decoName), alpha: 0.6 }))
        }
      }
    }
  }
  layer.addChild(shading, deco)
  return layer
}

/** 一个实体画成什么：优先 SVG 资产，取不到就用占位图形。 */
function drawActor(map: LoadedMap, view: EntityView): { node: Container; top: number } {
  const slot = view.kind === 'item'
    ? slotForDef(view.def, map.items[view.def]?.art?.sprite, map.items[view.def]?.art?.palette)
    : (() => {
        const def = map.units[view.def]
        return def === undefined ? null : slotForDef(view.def, def.art.sprite, def.art.palette)
      })()
  const texture = textureOf(slot)
  if (slot !== null && texture !== null) {
    const node = new Container()
    const sprite = new Sprite(texture)
    sprite.anchor.set(slot.entry.anchor[0] / slot.entry.size[0], slot.entry.anchor[1] / slot.entry.size[1])
    sprite.scale.set(slot.entry.display / slot.entry.size[1])
    node.addChild(sprite)
    if (view.dialogue !== undefined) node.addChild(drawBubble())
    return { node, top: slot.entry.display - 4 }
  }
  const node = view.kind === 'hero' ? drawHero()
    : view.kind === 'structure' ? drawStructure()
      : view.kind === 'item' ? drawItem()
        : drawUnit(view)
  if (view.dialogue !== undefined && view.kind === 'unit') node.addChild(drawBubble())
  return { node, top: view.kind === 'structure' ? 40 : 24 }
}

/* ------------------------------------------------------------------ 视图 */

/** Start the view inside `host`. Rejects when PixiJS cannot create a renderer. */
export async function createGameView(
  host: HTMLElement, map: LoadedMap, sim: GameSim, options: GameViewOptions = {},
): Promise<GameView> {
  // 资产先全部光栅化好，后面的绘制才是同步的；失败的资产会在绘制时退回占位图形。
  await preload(collectSlots(map))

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
  const fx = new Container()
  const marker = new Graphics().circle(0, 0, 8).stroke({ width: 2, color: COLORS.marker }).circle(0, 0, 2).fill(COLORS.marker)
  marker.visible = false
  world.addChild(buildTerrain(map), marker, layer, fx)

  // 远景铺在画布最底下，地图缩放后留出的边就是这层梦境背景。
  const backdropSlot = slotForAsset(BACKDROP_ID)
  const backdropTexture = textureOf(backdropSlot)
  const backdrop = backdropTexture === null ? null : new Sprite(backdropTexture)
  if (backdrop !== null) {
    backdrop.anchor.set(0.5)
    app.stage.addChild(backdrop)
  }
  app.stage.addChild(world)

  const fit = (): void => {
    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    app.renderer.resize(width, height)
    if (backdrop !== null && backdropTexture !== null) {
      const scale = Math.max(width / backdropTexture.width, height / backdropTexture.height)
      backdrop.scale.set(scale)
      backdrop.position.set(width / 2, height / 2)
    }
    const scale = Math.min(width / worldWidth, height / worldHeight)
    world.scale.set(scale)
    world.position.set((width - worldWidth * scale) / 2, (height - worldHeight * scale) / 2)
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(host)

  const actors = new Map<number, Actor>()
  const effects: Effect[] = []
  const fading: Fading[] = []
  let latest: Snapshot | null = null
  let hero = 0
  let lastTarget = 0
  let lastTick = -1
  let receivedAt = performance.now()
  let clock = 0

  /** 实体在画布上的位置（世界像素）。 */
  const spotOf = (id: number): { x: number; y: number } | null => {
    const actor = actors.get(id)
    if (actor === undefined) return null
    return { x: (actor.drawX / TILE) * TILE_PX, y: (actor.drawY / TILE) * TILE_PX }
  }

  const castEffect = (skillId: string, at: { x: number; y: number }): void => {
    const def = map.skills[skillId]
    const slot = slotForDef(skillId, def?.art?.sprite, def?.art?.palette)
    const texture = textureOf(slot)
    if (slot === null || texture === null) return
    const node = new Sprite(texture)
    node.anchor.set(0.5)
    node.position.set(at.x, at.y - TILE_PX * 0.3)
    const base = slot.entry.display / slot.entry.size[1]
    node.scale.set(base * 0.6)
    fx.addChild(node)
    effects.push({ node, age: 0, life: FX_MS, base })
  }

  /** 把这一帧的模拟事件翻成画面上的特效。 */
  const playEvents = (events: SimEvent[]): void => {
    let cast: { skill: string; actor: number } | null = null
    const flush = (target?: number): void => {
      if (cast === null) return
      const at = spotOf(target ?? cast.actor) ?? spotOf(cast.actor)
      if (at !== null) castEffect(cast.skill, at)
      cast = null
    }
    for (const event of events) {
      if (event.t === 'cast') {
        flush()
        cast = { skill: event.skill, actor: event.actor }
        continue
      }
      // 指向单位或自己的技能：特效落点看紧随其后的命中或治疗事件。
      if (cast !== null && (event.t === 'hit' || event.t === 'heal')) flush(event.target)
    }
    flush()
  }

  const apply = (snapshot: Snapshot): void => {
    latest = snapshot
    hero = snapshot.hero
    for (const actor of actors.values()) actor.seen = false
    for (const view of snapshot.entities) {
      let actor = actors.get(view.id)
      if (actor === undefined) {
        const { node: root, top } = drawActor(map, view)
        const bar = new Graphics()
        bar.position.set(-12, -top)
        if (view.kind !== 'item') root.addChild(bar)
        layer.addChild(root)
        actor = {
          root, bar, hp: -1, maxHp: -1, top,
          fromX: view.x, fromY: view.y, toX: view.x, toY: view.y, drawX: view.x, drawY: view.y,
          seen: true,
          bob: view.kind === 'item',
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
      // 先淡出再销毁，死亡不会突兀地消失。
      fading.push({ node: actor.root, age: 0 })
      actors.delete(id)
      if (lastTarget === id) lastTarget = 0
    }
    if (snapshot.tick !== lastTick) {
      lastTick = snapshot.tick
      playEvents(snapshot.events)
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
      const bob = actor.bob ? Math.sin(clock / 420 + actor.drawX) * 1.5 : 0
      actor.root.position.set((actor.drawX / TILE) * TILE_PX, (actor.drawY / TILE) * TILE_PX + bob)
    }
    // Draw order follows depth so characters pass behind and in front of each other.
    layer.children.sort((a, b) => a.y - b.y)
    marker.scale.set(1 + Math.sin(clock / 160) * 0.15)

    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i]!
      effect.age += ticker.deltaMS
      const progress = Math.min(1, effect.age / effect.life)
      const eased = 1 - (1 - progress) * (1 - progress)
      effect.node.scale.set(effect.base * (0.62 + 0.55 * eased))
      effect.node.alpha = 1 - progress * progress
      if (progress >= 1) {
        fx.removeChild(effect.node)
        effect.node.destroy()
        effects.splice(i, 1)
      }
    }
    for (let i = fading.length - 1; i >= 0; i--) {
      const ghost = fading[i]!
      ghost.age += ticker.deltaMS
      const progress = Math.min(1, ghost.age / FADE_MS)
      ghost.node.alpha = 1 - progress
      if (progress >= 1) {
        layer.removeChild(ghost.node)
        ghost.node.destroy({ children: true })
        fading.splice(i, 1)
      }
    }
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
