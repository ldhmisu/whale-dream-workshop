/**
 * The M0 game view: a PixiJS scene with one placeholder character.
 *
 * Movement runs on a fixed 20 Hz step and is interpolated for drawing, the
 * same split the real simulation will use.
 */
import 'pixi.js/unsafe-eval' // keeps PixiJS working under a page policy without 'unsafe-eval'
import { Application, Container, Graphics } from 'pixi.js'

const WORLD_W = 960
const WORLD_H = 540
const TILE = 60
const STEP_MS = 50
const SPEED = 9 // world units per step
const MOVE_KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
}

const PALETTE = {
  sky: 0xdff3ff,
  grassA: 0xbfe8b0,
  grassB: 0xb3e0a4,
  pond: 0x9ad8f2,
  pondEdge: 0x7cc4e6,
  path: 0xf6e3b8,
  leaf: 0x7fcf8f,
  leafDark: 0x5fb776,
  trunk: 0xc79a6b,
  flower: [0xffb3c7, 0xffe08a, 0xc9b6ff],
  outline: 0x4a5a78,
  body: 0xfff2d6,
  cheek: 0xffb7b2,
  sprout: 0x7fcf8f,
  shadow: 0x4a5a78,
  marker: 0xff8fab,
}

export interface Stage {
  destroy(): void
}

function drawGround(): Graphics {
  const ground = new Graphics()
  for (let y = 0; y < WORLD_H / TILE; y++) {
    for (let x = 0; x < WORLD_W / TILE; x++) {
      ground.rect(x * TILE, y * TILE, TILE, TILE).fill((x + y) % 2 === 0 ? PALETTE.grassA : PALETTE.grassB)
    }
  }
  ground.roundRect(0, 300, WORLD_W, 54, 27).fill(PALETTE.path)
  ground.ellipse(760, 150, 130, 78).fill(PALETTE.pondEdge)
  ground.ellipse(760, 146, 118, 68).fill(PALETTE.pond)
  ground.ellipse(722, 128, 26, 9).fill({ color: 0xffffff, alpha: 0.55 })
  const flowers: [number, number][] = [[120, 110], [210, 440], [380, 200], [520, 460], [600, 90], [860, 420], [70, 250], [450, 380]]
  flowers.forEach(([x, y], index) => {
    const color = PALETTE.flower[index % PALETTE.flower.length]!
    for (let petal = 0; petal < 5; petal++) {
      const angle = (petal / 5) * Math.PI * 2
      ground.circle(x + Math.cos(angle) * 7, y + Math.sin(angle) * 7, 6).fill(color)
    }
    ground.circle(x, y, 5).fill(0xfffaf0)
  })
  return ground
}

function drawTree(x: number, y: number): Graphics {
  const tree = new Graphics()
  tree.ellipse(0, 6, 34, 10).fill({ color: PALETTE.shadow, alpha: 0.16 })
  tree.roundRect(-8, -34, 16, 40, 6).fill(PALETTE.trunk).stroke({ width: 3, color: PALETTE.outline })
  tree.circle(0, -62, 38).fill(PALETTE.leaf).stroke({ width: 3, color: PALETTE.outline })
  tree.circle(-14, -72, 12).fill({ color: 0xffffff, alpha: 0.28 })
  tree.circle(16, -50, 10).fill(PALETTE.leafDark)
  tree.position.set(x, y)
  return tree
}

/** An original placeholder character; the real cast arrives with the art pass. */
function drawHero(): { root: Container; body: Container } {
  const root = new Container()
  const shadow = new Graphics().ellipse(0, 4, 26, 8).fill({ color: PALETTE.shadow, alpha: 0.2 })
  const body = new Container()
  const shape = new Graphics()
  shape.ellipse(0, -24, 28, 26).fill(PALETTE.body).stroke({ width: 3, color: PALETTE.outline })
  shape.moveTo(0, -50).quadraticCurveTo(-2, -60, 0, -64).stroke({ width: 3, color: PALETTE.outline })
  shape.ellipse(-9, -66, 10, 6).fill(PALETTE.sprout).stroke({ width: 3, color: PALETTE.outline })
  shape.ellipse(9, -68, 10, 6).fill(PALETTE.sprout).stroke({ width: 3, color: PALETTE.outline })
  shape.circle(-10, -27, 3.5).fill(PALETTE.outline)
  shape.circle(10, -27, 3.5).fill(PALETTE.outline)
  shape.ellipse(-17, -19, 5, 3).fill(PALETTE.cheek)
  shape.ellipse(17, -19, 5, 3).fill(PALETTE.cheek)
  shape.moveTo(-4, -19).quadraticCurveTo(0, -15, 4, -19).stroke({ width: 2.5, color: PALETTE.outline })
  body.addChild(shape)
  root.addChild(shadow, body)
  return { root, body }
}

/** Start the view inside `host`. Rejects when PixiJS cannot create a renderer. */
export async function createStage(host: HTMLElement): Promise<Stage> {
  const app = new Application()
  await app.init({
    width: Math.max(1, host.clientWidth),
    height: Math.max(1, host.clientHeight),
    background: PALETTE.sky,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  })
  const canvas = app.canvas
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  host.appendChild(canvas)

  const world = new Container()
  const actors = new Container()
  const marker = new Graphics().circle(0, 0, 10).stroke({ width: 3, color: PALETTE.marker }).circle(0, 0, 3).fill(PALETTE.marker)
  marker.visible = false
  const hero = drawHero()
  const trees = [drawTree(150, 200), drawTree(320, 470), drawTree(560, 240), drawTree(880, 300)]
  actors.addChild(...trees, hero.root)
  world.addChild(drawGround(), marker, actors)
  app.stage.addChild(world)

  const fit = (): void => {
    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    app.renderer.resize(width, height)
    const scale = Math.min(width / WORLD_W, height / WORLD_H)
    world.scale.set(scale)
    world.position.set((width - WORLD_W * scale) / 2, (height - WORLD_H * scale) / 2)
  }
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(host)

  // Simulation state: previous and current position, stepped at a fixed rate.
  let x = 300, y = 327, lastX = x, lastY = y
  let target: { x: number; y: number } | null = null
  const held = new Set<string>()
  let facing = 1
  let moving = false

  const step = (): void => {
    lastX = x
    lastY = y
    let dx = 0, dy = 0
    for (const key of held) {
      const move = MOVE_KEYS[key]
      if (move !== undefined) { dx += move[0]; dy += move[1] }
    }
    if (dx !== 0 || dy !== 0) {
      target = null
      marker.visible = false
    } else if (target !== null) {
      dx = target.x - x
      dy = target.y - y
      if (Math.hypot(dx, dy) <= SPEED) {
        x = target.x
        y = target.y
        target = null
        marker.visible = false
        dx = dy = 0
      }
    }
    const length = Math.hypot(dx, dy)
    moving = length > 0
    if (moving) {
      x = Math.min(WORLD_W - 30, Math.max(30, x + (dx / length) * SPEED))
      y = Math.min(WORLD_H - 10, Math.max(70, y + (dy / length) * SPEED))
      if (dx !== 0) facing = dx > 0 ? 1 : -1
    }
  }

  let pending = 0
  let clock = 0
  app.ticker.add((ticker) => {
    pending = Math.min(pending + ticker.deltaMS, STEP_MS * 5)
    while (pending >= STEP_MS) {
      step()
      pending -= STEP_MS
    }
    const blend = pending / STEP_MS
    hero.root.position.set(lastX + (x - lastX) * blend, lastY + (y - lastY) * blend)
    clock += ticker.deltaMS
    const bounce = moving ? Math.abs(Math.sin(clock / 90)) * 7 : Math.sin(clock / 420) * 1.5
    hero.body.y = -bounce
    hero.body.scale.set(facing * (1 + (moving ? 0 : Math.sin(clock / 420) * 0.02)), 1 - (moving ? 0 : Math.sin(clock / 420) * 0.02))
    marker.scale.set(1 + Math.sin(clock / 160) * 0.15)
    // Draw order follows depth so the character passes behind and in front of trees.
    actors.children.sort((a, b) => a.y - b.y)
  })

  const onPointer = (event: PointerEvent): void => {
    const bounds = canvas.getBoundingClientRect()
    const scale = world.scale.x
    target = {
      x: Math.min(WORLD_W - 30, Math.max(30, (event.clientX - bounds.left - world.position.x) / scale)),
      y: Math.min(WORLD_H - 10, Math.max(70, (event.clientY - bounds.top - world.position.y) / scale)),
    }
    marker.position.set(target.x, target.y)
    marker.visible = true
    host.focus({ preventScroll: true })
  }
  const keyOf = (event: KeyboardEvent): string => (event.key.length === 1 ? event.key.toLowerCase() : event.key)
  const onKeyDown = (event: KeyboardEvent): void => {
    const key = keyOf(event)
    if (MOVE_KEYS[key] === undefined || event.metaKey || event.ctrlKey || event.altKey) return
    held.add(key)
    event.preventDefault()
  }
  const onKeyUp = (event: KeyboardEvent): void => { held.delete(keyOf(event)) }
  const onBlur = (): void => { held.clear() }
  canvas.addEventListener('pointerdown', onPointer)
  host.addEventListener('keydown', onKeyDown)
  host.addEventListener('keyup', onKeyUp)
  host.addEventListener('blur', onBlur)

  return {
    destroy() {
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onPointer)
      host.removeEventListener('keydown', onKeyDown)
      host.removeEventListener('keyup', onKeyUp)
      host.removeEventListener('blur', onBlur)
      app.destroy(true, { children: true })
    },
  }
}
