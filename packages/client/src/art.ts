/**
 * 美术资产：把 packages/assets 里的 SVG 变成 Pixi 纹理，并按色板换色。
 *
 * 每个资产按 (资产 id, 色板名) 只光栅化一次。光栅化前先把 SVG 里的
 * `var(--wdw-c1,#3E8F7C)` 这类变量替换成色板里的具体色值——所以同一个 SVG
 * 换色不用改图形，只换变量，对应 defs 里的 art.palette 和 map 的 env.palette。
 */
import { Texture } from 'pixi.js'
import { ASSETS, ENV_PALETTES, SVG_SOURCES, UNIT_PALETTES, type AssetEntry } from '../../assets/sources.ts'

export type { AssetEntry }

export interface ArtSlot {
  entry: AssetEntry
  /** 已解析的色板名；null 表示用 SVG 里的默认色。 */
  palette: string | null
}

/** 地块名 → 叠在该地块上的装饰件。 */
const DECO_BY_TILE: Record<string, string> = {
  grass: 'deco-flower',
  water: 'deco-ripple',
  cliff: 'deco-stele',
}

const BY_ID = new Map<string, AssetEntry>(ASSETS.map((entry) => [entry.id, entry]))
const BY_DEF = new Map<string, string>(
  ASSETS.filter((entry) => entry.mapsTo !== null).map((entry) => [entry.mapsTo as string, entry.id]),
)

/** 按单位 / 技能 / 物品 / 建筑的 def id 找美术：显式 art.sprite 优先，其次按清单里的 mapsTo 对应。 */
export function slotForDef(defId: string, sprite?: string | null, palette?: string | null): ArtSlot | null {
  const explicit = sprite ? BY_ID.get(sprite) : undefined
  const mapped = BY_DEF.get(defId)
  const entry = explicit ?? (mapped === undefined ? undefined : BY_ID.get(mapped))
  if (entry === undefined) return null
  return { entry, palette: palette ?? entry.palette ?? null }
}

export function slotForTile(tileName: string, envPalette?: string | null): ArtSlot | null {
  const entry = BY_ID.get(`tile-${tileName}`)
  return entry === undefined ? null : { entry, palette: envPalette ?? null }
}

export function slotForDeco(tileName: string, envPalette?: string | null): ArtSlot | null {
  const id = DECO_BY_TILE[tileName]
  const entry = id === undefined ? undefined : BY_ID.get(id)
  return entry === undefined ? null : { entry, palette: envPalette ?? null }
}

export function slotForAsset(id: string): ArtSlot | null {
  const entry = BY_ID.get(id)
  return entry === undefined ? null : { entry, palette: entry.palette }
}

function varsOf(palette: string | null): Record<string, string> | null {
  if (palette === null) return null
  return UNIT_PALETTES[palette] ?? ENV_PALETTES[palette] ?? null
}

const keyOf = (slot: ArtSlot): string => `${slot.entry.id}|${slot.palette ?? ''}`

/** 把 CSS 变量换成具体色值；没给色板就全部落到 fallback。 */
function paint(svg: string, vars: Record<string, string> | null): string {
  return svg.replace(/var\(--wdw-([a-z0-9-]+),(#[0-9a-f]{3,8})\)/gi, (_all, name: string, fallback: string) =>
    vars?.[name] ?? fallback,
  )
}

function mountImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('无法光栅化 SVG'))
    image.src = source
  })
}

/** data URL 不行就退回 blob URL：两种都可能被页面的 CSP 挡住，留一条后路。 */
async function rasterize(svg: string): Promise<HTMLImageElement> {
  try {
    return await mountImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
  } catch {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
    try {
      return await mountImage(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

const textures = new Map<string, Texture>()
const jobs = new Map<string, Promise<Texture>>()

/** 光栅化一个资产；同一个 (id, 色板) 只做一次。 */
function load(slot: ArtSlot): Promise<Texture> {
  const key = keyOf(slot)
  const running = jobs.get(key)
  if (running !== undefined) return running
  const source = SVG_SOURCES[slot.entry.id]
  const job = rasterize(paint(source ?? '', varsOf(slot.palette)))
    .then((image) => {
      const texture = Texture.from(image)
      textures.set(key, texture)
      return texture
    })
    .catch((cause: unknown) => {
      jobs.delete(key)
      throw cause
    })
  jobs.set(key, job)
  return job
}

/** 进图前把要用到的资产一次加载完；个别失败不影响其它，绘制时会退回占位图形。 */
export async function preload(slots: (ArtSlot | null)[]): Promise<void> {
  const unique = new Set<string>()
  const todo: ArtSlot[] = []
  for (const slot of slots) {
    if (slot === null) continue
    const key = keyOf(slot)
    if (unique.has(key)) continue
    unique.add(key)
    todo.push(slot)
  }
  await Promise.all(todo.map((slot) => load(slot).catch((cause: unknown) => {
    // 单个资产坏了不影响开局，绘制时会退回占位图形；留一条日志方便排查。
    console.warn(`[wdw] 美术资产加载失败：${slot.entry.id}`, cause)
    return null
  })))
}

/** 取已加载的纹理；还没加载好或加载失败就返回 null。 */
export function textureOf(slot: ArtSlot | null): Texture | null {
  return slot === null ? null : textures.get(keyOf(slot)) ?? null
}
