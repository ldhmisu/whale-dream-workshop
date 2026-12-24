/** The rules a walker follows, shared by the simulation's path finder and the map validator. */

/** The tallest height difference one step may cross. */
export const MAX_STEP = 1

export interface WalkGrid {
  w: number
  h: number
  /** 1 blocks movement. */
  block: Uint8Array
  height: Uint8Array
}

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1],
]

/** Whether a walker standing on `from` may step onto the neighbouring tile `to`. */
export function canStep(grid: WalkGrid, from: number, to: number, diagonal: boolean): boolean {
  if (grid.block[to] !== 0) return false
  if (Math.abs(grid.height[from]! - grid.height[to]!) > MAX_STEP) return false
  if (!diagonal) return true
  const w = grid.w
  const fx = from % w
  const fy = (from - fx) / w
  const tx = to % w
  const ty = (to - tx) / w
  return grid.block[fy * w + tx] === 0 && grid.block[ty * w + fx] === 0
}

/** Every tile a walker can reach from `from`, which may itself be blocked. */
export function reachableFrom(grid: WalkGrid, from: number): Uint8Array {
  const seen = new Uint8Array(grid.w * grid.h)
  const queue = [from]
  seen[from] = 1
  while (queue.length > 0) {
    const current = queue.pop()!
    const x = current % grid.w
    const y = (current - x) / grid.w
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue
      const next = ny * grid.w + nx
      if (seen[next] === 1) continue
      if (!canStep(grid, current, next, dx !== 0 && dy !== 0)) continue
      seen[next] = 1
      queue.push(next)
    }
  }
  return seen
}
