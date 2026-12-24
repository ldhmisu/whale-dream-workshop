/**
 * Where the local hero is before the room has seen its commands.
 *
 * The room is the only place a game changes, so nothing here decides anything:
 * it walks the hero the way the room walks it, and every snapshot from the
 * room pulls it back in line when the two disagree.
 */
import type { LoadedMap } from '@wdw/mapkit'
import { TILE, TICKS_PER_SECOND, findPath, type Command, type EntityView, type Grid, type SimStatus } from '@wdw/sim'

/** How far ahead of the room the predicted hero may get before the room is believed instead. */
const MAX_DRIFT = 2 * TILE
/** Close enough to call the two in step. */
const CLOSE = TILE / 4
/** How long the room's hero may stand still at the end of a predicted walk before the walk is dropped. */
const STILL_SNAPS = TICKS_PER_SECOND
/** What a diagonal step costs, as the room pays it: 181 subunits of each axis out of 256. */
const DIAGONAL = 181 / 256

interface Walk {
  x: number
  y: number
  /** The tiles still to walk through, nearest first. */
  path: number[]
  speed: number
}

export interface HeroPrediction {
  /** The player sent a command; `seq` is what the room settles it with. */
  sent(seq: number, command: Command): void
  /** A snapshot from the room, with the last command sequence it settled. */
  settle(ack: number, status: SimStatus, hero: EntityView | undefined, entities: readonly EntityView[]): void
  /** Walk forward by `ms`, and say where the hero is drawn, or null when the room's own view is the truth. */
  step(ms: number): EntityView | null
}

export function createHeroPrediction(map: LoadedMap): HeroPrediction {
  const { w, h } = map
  const grid: Grid = { w, h, block: new Uint8Array(w * h), height: map.height }
  const pending: { seq: number; tile: number }[] = []
  let walk: Walk | null = null
  let hero: EntityView | null = null
  let still = 0
  let lastX = 0
  let lastY = 0

  const tileX = (tile: number): number => (tile % w) * TILE + TILE / 2
  const tileY = (tile: number): number => Math.floor(tile / w) * TILE + TILE / 2
  const tileOf = (x: number, y: number): number => Math.floor(y / TILE) * w + Math.floor(x / TILE)

  /** How far the hero walks in one tick, worked out the way the room works it out. */
  const speedOf = (view: EntityView): number => {
    const perTick = (tiles: number): number => (tiles <= 0 ? 0 : Math.max(1, Math.floor(tiles * TILE / TICKS_PER_SECOND)))
    let speed = perTick(map.units[view.def]?.stats.speed ?? 0)
    for (const entry of view.inventory ?? []) {
      const bonus = map.items[entry.def]?.equip?.speed
      if (bonus !== undefined) speed += perTick(bonus) * entry.count
    }
    return view.buffs.includes('slow') ? Math.max(1, speed >> 1) : speed
  }

  /** Walk towards `tile` from wherever the hero is drawn now; the room refuses a walk it has no way for. */
  const start = (tile: number): void => {
    const from = walk ?? (hero === null ? null : { x: hero.x, y: hero.y })
    walk = null
    if (hero === null || from === null) return
    const speed = speedOf(hero)
    if (speed === 0) return
    const path = findPath(grid, tileOf(from.x, from.y), tile)
    if (path === null) return
    walk = { x: from.x, y: from.y, path, speed }
    still = 0
  }

  /** Structures block tiles, and which structures stand changes as the game goes. */
  const refresh = (entities: readonly EntityView[]): void => {
    grid.block.set(map.block)
    for (const view of entities) {
      if (view.kind === 'structure') grid.block[tileOf(view.x, view.y)] = 1
    }
  }

  return {
    sent(seq, command) {
      if (command.t === 'move') {
        if (command.x < 0 || command.y < 0 || command.x >= w || command.y >= h) return
        pending.push({ seq, tile: command.y * w + command.x })
        start(command.y * w + command.x)
        return
      }
      if (command.t === 'attack' || command.t === 'cast') {
        // The room turns the hero towards its target, so there is no walk left to predict.
        walk = null
        pending.length = 0
      }
    },

    settle(ack, status, next, entities) {
      while (pending.length > 0 && pending[0]!.seq <= ack) pending.shift()
      hero = next ?? null
      if (hero === null || status !== 'playing') {
        walk = null
        pending.length = 0
        return
      }
      refresh(entities)
      const moved = hero.x !== lastX || hero.y !== lastY
      lastX = hero.x
      lastY = hero.y
      if (walk === null) return

      const gap = Math.hypot(walk.x - hero.x, walk.y - hero.y)
      if (gap > MAX_DRIFT) {
        // The room is somewhere else entirely. Believe it, and walk on only for a command it has not seen yet.
        walk = null
        const goal = pending.length > 0 ? pending[pending.length - 1]!.tile : -1
        if (goal >= 0) start(goal)
        return
      }
      if (walk.path.length > 0) return
      if (moved) {
        // The room's hero is still on its way; drawing it would step back from where the walk already is.
        still = 0
        return
      }
      if (gap <= CLOSE) {
        walk = null
        return
      }
      // The walk is over and the room's hero is neither here nor coming.
      still += 1
      if (still >= STILL_SNAPS) {
        walk = null
        pending.length = 0
      }
    },

    step(ms) {
      if (walk === null || hero === null) return null
      let ticks = ms * TICKS_PER_SECOND / 1000
      while (ticks > 0 && walk.path.length > 0) {
        const next = walk.path[0]!
        const cx = tileX(next)
        const cy = tileY(next)
        const dx = cx - walk.x
        const dy = cy - walk.y
        if (dx === 0 && dy === 0) {
          walk.path.shift()
          continue
        }
        // The room spends a whole tick on a step even when it lands short of the tile centre.
        const length = (dx !== 0 && dy !== 0 ? Math.max(1, Math.floor(walk.speed * DIAGONAL)) : walk.speed) * Math.min(1, ticks)
        walk.x = Math.abs(dx) <= length ? cx : walk.x + Math.sign(dx) * length
        walk.y = Math.abs(dy) <= length ? cy : walk.y + Math.sign(dy) * length
        ticks -= Math.min(1, ticks)
      }
      return { ...hero, x: walk.x, y: walk.y }
    },
  }
}
