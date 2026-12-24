import { canStep, type WalkGrid } from '@wdw/mapkit'
import { TILE } from './constants.ts'

export type Grid = WalkGrid

const STRAIGHT = TILE
const DIAGONAL = 362
/** Neighbour offsets in a fixed order, so equal-cost paths always resolve the same way. */
const NEIGHBOURS: readonly (readonly [number, number, number])[] = [
  [0, -1, STRAIGHT], [1, 0, STRAIGHT], [0, 1, STRAIGHT], [-1, 0, STRAIGHT],
  [-1, -1, DIAGONAL], [1, -1, DIAGONAL], [1, 1, DIAGONAL], [-1, 1, DIAGONAL],
]

/**
 * The tiles to walk through from `from` to `to`, nearest first, without `from` itself.
 * Returns null when the goal is blocked or no walkable route reaches it.
 */
export function findPath(grid: Grid, from: number, to: number): number[] | null {
  if (from === to) return []
  if (to < 0 || to >= grid.w * grid.h || grid.block[to] !== 0) return null

  const size = grid.w * grid.h
  const cost = new Int32Array(size).fill(-1)
  const came = new Int32Array(size).fill(-1)
  const closed = new Uint8Array(size)
  const goalX = to % grid.w
  const goalY = (to - goalX) / grid.w
  const estimate = (tile: number): number => {
    const x = tile % grid.w
    const y = (tile - x) / grid.w
    const dx = Math.abs(x - goalX)
    const dy = Math.abs(y - goalY)
    return STRAIGHT * Math.max(dx, dy) + (DIAGONAL - STRAIGHT) * Math.min(dx, dy)
  }

  const open: number[] = [from]
  cost[from] = 0
  while (open.length > 0) {
    let best = 0
    for (let i = 1; i < open.length; i++) {
      const a = open[i]!
      const b = open[best]!
      const fa = cost[a]! + estimate(a)
      const fb = cost[b]! + estimate(b)
      if (fa < fb || (fa === fb && (estimate(a) < estimate(b) || (estimate(a) === estimate(b) && a < b)))) best = i
    }
    const current = open[best]!
    open.splice(best, 1)
    if (current === to) break
    closed[current] = 1

    const x = current % grid.w
    const y = (current - x) / grid.w
    for (const [dx, dy, step] of NEIGHBOURS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue
      const next = ny * grid.w + nx
      if (closed[next] === 1 || !canStep(grid, current, next, dx !== 0 && dy !== 0)) continue
      const candidate = cost[current]! + step
      if (cost[next] !== -1 && cost[next]! <= candidate) continue
      cost[next] = candidate
      came[next] = current
      if (!open.includes(next)) open.push(next)
    }
  }

  if (cost[to] === -1) return null
  const path: number[] = []
  for (let tile = to; tile !== from; tile = came[tile]!) path.unshift(tile)
  return path
}
