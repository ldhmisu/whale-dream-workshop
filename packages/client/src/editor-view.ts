/**
 * The editor's picture of a map. It is drawn straight from the files, so a map
 * that does not validate yet can still be looked at while it is being fixed.
 */
import { factionOf, tileColor, type MapFiles, type Rect } from '@wdw/mapkit'

const MIN_TILE = 8
const MAX_TILE = 32

const COLORS = {
  unknown: '#202020',
  grid: 'rgba(30, 40, 60, 0.14)',
  block: 'rgba(40, 50, 70, 0.42)',
  outline: '#4a5a78',
  party: '#7cc4ff',
  hostile: '#ff9aa2',
  neutral: '#d5dbe8',
  structure: '#e6ecf7',
  item: '#ffd166',
  spawn: '#ff8fab',
  region: 'rgba(255, 143, 171, 0.16)',
  label: '#2b3445',
  hover: '#ffffff',
}

/** What a palette swatch shows for each kind of thing on the map. */
export const MARK_COLORS = {
  party: COLORS.party,
  hostile: COLORS.hostile,
  neutral: COLORS.neutral,
  structure: COLORS.structure,
  item: COLORS.item,
} as const

export interface EditorTile {
  x: number
  y: number
}

export type StrokePhase = 'start' | 'move' | 'end'

export interface EditorViewOptions {
  /** The tile under the pointer, or null when the pointer is off the map. */
  onHover?: (tile: EditorTile | null) => void
  /** A press on the map, every tile it is dragged over, and the release. */
  onStroke?: (phase: StrokePhase, tile: EditorTile | null) => void
}

export interface EditorView {
  /** Draw these files, or nothing at all for a map without a usable size. */
  draw(files: MapFiles | null): void
  /** Outline a rectangle of tiles, for a region that is being dragged out. */
  setDraft(rect: Rect | null): void
  /** Outline one tile, for the entity that is selected. */
  setMark(tile: EditorTile | null): void
  destroy(): void
}

export function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`
}

function sizeOf(files: MapFiles): { w: number; h: number } | null {
  const size = files.map?.size as { w?: unknown; h?: unknown } | undefined
  const w = size?.w
  const h = size?.h
  if (typeof w !== 'number' || typeof h !== 'number') return null
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 512 || h > 512) return null
  return { w, h }
}

function dot(context: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
}

export function createEditorView(canvas: HTMLCanvasElement, options: EditorViewOptions = {}): EditorView {
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('this page cannot draw on a canvas')
  let files: MapFiles | null = null
  let size: { w: number; h: number } | null = null
  let tile = MIN_TILE
  let fitted = -1
  let hovered: EditorTile | null = null
  let draft: Rect | null = null
  let mark: EditorTile | null = null
  let stroking = false

  const fit = (): void => {
    if (size === null) return
    const room = canvas.parentElement?.clientWidth ?? 0
    fitted = room
    tile = Math.max(MIN_TILE, Math.min(MAX_TILE, Math.floor((room > 0 ? room : size.w * MIN_TILE) / size.w)))
    const ratio = window.devicePixelRatio || 1
    canvas.width = Math.round(size.w * tile * ratio)
    canvas.height = Math.round(size.h * tile * ratio)
    canvas.style.width = `${size.w * tile}px`
    canvas.style.height = `${size.h * tile}px`
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
  }

  const paint = (): void => {
    if (files === null || size === null) return
    const { w, h } = size
    const legend = files.terrain?.legend ?? {}
    const ground = files.terrain?.ground ?? []
    const height = files.terrain?.height ?? []
    const block = files.terrain?.block ?? []
    const deco = files.terrain?.deco ?? []
    context.clearRect(0, 0, w * tile, h * tile)

    for (let y = 0; y < h; y++) {
      const groundRow = ground[y] ?? ''
      const heightRow = height[y] ?? ''
      const blockRow = block[y] ?? ''
      const decoRow = deco[y]
      for (let x = 0; x < w; x++) {
        const left = x * tile
        const top = y * tile
        const name = legend[groundRow[x] ?? '']
        context.fillStyle = name === undefined ? COLORS.unknown : hex(tileColor(name))
        context.fillRect(left, top, tile, tile)
        const level = Number(heightRow[x] ?? '0')
        if (level > 0) {
          context.fillStyle = `rgba(255, 255, 255, ${0.09 * level})`
          context.fillRect(left, top, tile, tile)
        }
        const decoration = decoRow === undefined ? undefined : legend[decoRow[x] ?? '']
        if (decoration !== undefined) {
          context.fillStyle = hex(tileColor(decoration))
          context.globalAlpha = 0.6
          context.fillRect(left + tile * 0.25, top + tile * 0.25, tile * 0.5, tile * 0.5)
          context.globalAlpha = 1
        }
        if (blockRow[x] === '1') {
          context.fillStyle = COLORS.block
          context.fillRect(left + tile * 0.14, top + tile * 0.14, tile * 0.72, tile * 0.72)
        }
      }
    }

    if (tile >= 12) {
      context.strokeStyle = COLORS.grid
      context.lineWidth = 1
      context.beginPath()
      for (let x = 1; x < w; x++) {
        context.moveTo(x * tile + 0.5, 0)
        context.lineTo(x * tile + 0.5, h * tile)
      }
      for (let y = 1; y < h; y++) {
        context.moveTo(0, y * tile + 0.5)
        context.lineTo(w * tile, y * tile + 0.5)
      }
      context.stroke()
    }

    for (const [id, region] of Object.entries(files.entities?.regions ?? {})) {
      const rect = region?.rect
      if (!Array.isArray(rect) || rect.length !== 4 || rect.some(value => typeof value !== 'number')) continue
      const [x0, y0, x1, y1] = rect as Rect
      const left = Math.max(0, Math.min(x0, x1)) * tile
      const top = Math.max(0, Math.min(y0, y1)) * tile
      const right = Math.min(w, Math.max(x0, x1) + 1) * tile
      const bottom = Math.min(h, Math.max(y0, y1) + 1) * tile
      if (right <= left || bottom <= top) continue
      context.fillStyle = COLORS.region
      context.fillRect(left, top, right - left, bottom - top)
      context.strokeStyle = COLORS.spawn
      context.lineWidth = 1.5
      context.setLineDash([5, 4])
      context.strokeRect(left + 1, top + 1, right - left - 2, bottom - top - 2)
      context.setLineDash([])
      if (tile >= 12) {
        context.fillStyle = COLORS.label
        context.font = '11px sans-serif'
        context.fillText(id, left + 5, top + 14)
      }
    }

    const inside = (x: number, y: number): boolean => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < w && y < h
    const middle = (x: number, y: number): [number, number] => [x * tile + tile / 2, y * tile + tile / 2]

    context.lineWidth = 1.5
    context.strokeStyle = COLORS.outline
    for (const spawn of files.map?.spawns ?? []) {
      if (!inside(spawn?.x, spawn?.y)) continue
      const [x, y] = middle(spawn.x, spawn.y)
      context.strokeStyle = COLORS.spawn
      dot(context, x, y, tile * 0.38)
      context.stroke()
      dot(context, x, y, Math.max(1.5, tile * 0.1))
      context.fillStyle = COLORS.spawn
      context.fill()
    }

    for (const structure of Object.values(files.entities?.structures ?? {})) {
      if (!inside(structure?.x, structure?.y)) continue
      const [x, y] = middle(structure.x, structure.y)
      const half = tile * 0.32
      context.fillStyle = COLORS.structure
      context.strokeStyle = COLORS.outline
      context.fillRect(x - half, y - half, half * 2, half * 2)
      context.strokeRect(x - half, y - half, half * 2, half * 2)
    }

    for (const unit of Object.values(files.entities?.units ?? {})) {
      if (!inside(unit?.x, unit?.y)) continue
      const [x, y] = middle(unit.x, unit.y)
      context.fillStyle = COLORS[factionOf(files.defs?.units ?? {}, unit.def)]
      context.strokeStyle = COLORS.outline
      context.setLineDash(unit.dormant === true ? [3, 2] : [])
      dot(context, x, y, tile * 0.32)
      context.fill()
      context.stroke()
      context.setLineDash([])
    }

    for (const item of Object.values(files.entities?.items ?? {})) {
      if (!inside(item?.x, item?.y)) continue
      const [x, y] = middle(item.x, item.y)
      const reach = tile * 0.28
      context.fillStyle = COLORS.item
      context.strokeStyle = COLORS.outline
      context.beginPath()
      context.moveTo(x, y - reach)
      context.lineTo(x + reach, y)
      context.lineTo(x, y + reach)
      context.lineTo(x - reach, y)
      context.closePath()
      context.fill()
      context.stroke()
    }

    if (hovered !== null) {
      context.strokeStyle = COLORS.hover
      context.lineWidth = 2
      context.strokeRect(hovered.x * tile + 1, hovered.y * tile + 1, tile - 2, tile - 2)
    }

    if (draft !== null) {
      const [x0, y0, x1, y1] = draft
      context.strokeStyle = COLORS.spawn
      context.lineWidth = 2
      context.setLineDash([6, 4])
      context.strokeRect(
        Math.min(x0, x1) * tile + 1,
        Math.min(y0, y1) * tile + 1,
        (Math.abs(x1 - x0) + 1) * tile - 2,
        (Math.abs(y1 - y0) + 1) * tile - 2,
      )
      context.setLineDash([])
    }

    if (mark !== null) {
      context.strokeStyle = COLORS.hover
      context.lineWidth = 2
      context.strokeRect(mark.x * tile - 1, mark.y * tile - 1, tile + 2, tile + 2)
    }
  }

  const draw = (next: MapFiles | null): void => {
    files = next
    size = next === null ? null : sizeOf(next)
    if (size === null) {
      canvas.width = 0
      canvas.height = 0
      canvas.style.width = '0px'
      canvas.style.height = '0px'
      return
    }
    if (hovered !== null && (hovered.x >= size.w || hovered.y >= size.h)) {
      hovered = null
      options.onHover?.(null)
    }
    fit()
    paint()
  }

  const tileAt = (event: MouseEvent): EditorTile | null => {
    if (size === null) return null
    const box = canvas.getBoundingClientRect()
    if (box.width <= 0 || box.height <= 0) return null
    const x = Math.floor(((event.clientX - box.left) / box.width) * size.w)
    const y = Math.floor(((event.clientY - box.top) / box.height) * size.h)
    return x >= 0 && y >= 0 && x < size.w && y < size.h ? { x, y } : null
  }

  const onMove = (event: MouseEvent): void => {
    const next = tileAt(event)
    if (next?.x === hovered?.x && next?.y === hovered?.y) return
    hovered = next
    paint()
    options.onHover?.(next)
  }

  const onLeave = (): void => {
    if (hovered === null) return
    hovered = null
    paint()
    options.onHover?.(null)
  }

  const onDown = (event: MouseEvent): void => {
    if (event.button !== 0) return
    const at = tileAt(event)
    if (at === null) return
    event.preventDefault()
    stroking = true
    options.onStroke?.('start', at)
  }

  const onDrag = (event: MouseEvent): void => {
    if (stroking) options.onStroke?.('move', tileAt(event))
  }

  const onUp = (event: MouseEvent): void => {
    if (!stroking) return
    stroking = false
    options.onStroke?.('end', tileAt(event))
  }

  const observer = new ResizeObserver(() => {
    if ((canvas.parentElement?.clientWidth ?? 0) === fitted) return
    fit()
    paint()
  })
  observer.observe(canvas.parentElement ?? canvas)
  canvas.addEventListener('mousemove', onMove)
  canvas.addEventListener('mouseleave', onLeave)
  canvas.addEventListener('mousedown', onDown)
  window.addEventListener('mousemove', onDrag)
  window.addEventListener('mouseup', onUp)

  return {
    draw,
    setDraft: (rect: Rect | null): void => {
      draft = rect
      paint()
    },
    setMark: (next: EditorTile | null): void => {
      mark = next
      paint()
    },
    destroy: () => {
      observer.disconnect()
      canvas.removeEventListener('mousemove', onMove)
      canvas.removeEventListener('mouseleave', onLeave)
      canvas.removeEventListener('mousedown', onDown)
      window.removeEventListener('mousemove', onDrag)
      window.removeEventListener('mouseup', onUp)
    },
  }
}
