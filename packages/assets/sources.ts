/* 由 scripts/gen-assets.mjs 生成，请勿手改。改资产请改生成脚本后重新运行。 */

import svg0 from './svg/units/hero-keeper.svg'
import svg1 from './svg/units/npc-apprentice.svg'
import svg2 from './svg/units/enemy-ooze.svg'
import svg3 from './svg/units/enemy-guard.svg'
import svg4 from './svg/units/boss-captain.svg'
import svg5 from './svg/structures/struct-lighthouse.svg'
import svg6 from './svg/structures/struct-gate.svg'
import svg7 from './svg/items/item-potion.svg'
import svg8 from './svg/items/item-blade.svg'
import svg9 from './svg/items/item-oil.svg'
import svg10 from './svg/skills/skill-slash.svg'
import svg11 from './svg/skills/skill-mend.svg'
import svg12 from './svg/skills/skill-shockwave.svg'
import svg13 from './svg/tiles/tile-grass.svg'
import svg14 from './svg/tiles/tile-sand.svg'
import svg15 from './svg/tiles/tile-path.svg'
import svg16 from './svg/tiles/tile-water.svg'
import svg17 from './svg/tiles/tile-cliff.svg'
import svg18 from './svg/deco/deco-flower.svg'
import svg19 from './svg/deco/deco-ginkgo.svg'
import svg20 from './svg/deco/deco-stele.svg'
import svg21 from './svg/deco/deco-lamp.svg'
import svg22 from './svg/deco/deco-ripple.svg'
import svg23 from './svg/backdrop/backdrop-lighthouse.svg'

export interface AssetEntry {
  id: string
  category: string
  file: string
  /** 画布尺寸，顺序是 [宽, 高]。 */
  size: [number, number]
  /** 锚点在画布上的位置，单位同 size。 */
  anchor: [number, number]
  /** 游戏里的显示高度，像素。 */
  display: number
  /** 颗粒模式：group 裁到图形内，rect 整幅铺满，none 无。 */
  grain: string
  /** 单位美术的默认色板名，对应 art.palette；null 表示用 SVG 内置默认色。 */
  palette: string | null
  /** 地块对应的地形名，如 grass。 */
  tile: string | null
  name: { zh: string; en: string }
  /** 对应的单位 / 技能 / 物品 / 建筑定义 id。 */
  mapsTo: string | null
}

export const ASSETS: AssetEntry[] = [
  {
    "id": "hero-keeper",
    "category": "units",
    "file": "svg/units/hero-keeper.svg",
    "size": [
      128,
      128
    ],
    "anchor": [
      64,
      116
    ],
    "display": 48,
    "grain": "group",
    "palette": "keeper",
    "tile": null,
    "name": {
      "zh": "守灯人",
      "en": "The Keeper"
    },
    "mapsTo": "unit.hero.guardian"
  },
  {
    "id": "npc-apprentice",
    "category": "units",
    "file": "svg/units/npc-apprentice.svg",
    "size": [
      128,
      128
    ],
    "anchor": [
      64,
      116
    ],
    "display": 46,
    "grain": "group",
    "palette": "apprentice",
    "tile": null,
    "name": {
      "zh": "灯塔学徒",
      "en": "Lighthouse Apprentice"
    },
    "mapsTo": "unit.apprentice"
  },
  {
    "id": "enemy-ooze",
    "category": "units",
    "file": "svg/units/enemy-ooze.svg",
    "size": [
      128,
      128
    ],
    "anchor": [
      64,
      116
    ],
    "display": 42,
    "grain": "group",
    "palette": "ooze",
    "tile": null,
    "name": {
      "zh": "潮泥",
      "en": "Tide Ooze"
    },
    "mapsTo": "unit.slime"
  },
  {
    "id": "enemy-guard",
    "category": "units",
    "file": "svg/units/enemy-guard.svg",
    "size": [
      128,
      128
    ],
    "anchor": [
      64,
      116
    ],
    "display": 50,
    "grain": "group",
    "palette": "rust",
    "tile": null,
    "name": {
      "zh": "失落守卫",
      "en": "Lost Guard"
    },
    "mapsTo": "unit.guard"
  },
  {
    "id": "boss-captain",
    "category": "units",
    "file": "svg/units/boss-captain.svg",
    "size": [
      160,
      160
    ],
    "anchor": [
      80,
      148
    ],
    "display": 66,
    "grain": "group",
    "palette": "captain",
    "tile": null,
    "name": {
      "zh": "熄灯船长",
      "en": "The Captain Who Put Out the Light"
    },
    "mapsTo": "unit.captain"
  },
  {
    "id": "struct-lighthouse",
    "category": "structures",
    "file": "svg/structures/struct-lighthouse.svg",
    "size": [
      160,
      224
    ],
    "anchor": [
      80,
      212
    ],
    "display": 112,
    "grain": "group",
    "palette": "stone",
    "tile": null,
    "name": {
      "zh": "灯塔",
      "en": "Lighthouse"
    },
    "mapsTo": "struct.lighthouse"
  },
  {
    "id": "struct-gate",
    "category": "structures",
    "file": "svg/structures/struct-gate.svg",
    "size": [
      192,
      192
    ],
    "anchor": [
      96,
      184
    ],
    "display": 74,
    "grain": "group",
    "palette": "gate",
    "tile": null,
    "name": {
      "zh": "闸门",
      "en": "Gate"
    },
    "mapsTo": "struct.gate"
  },
  {
    "id": "item-potion",
    "category": "items",
    "file": "svg/items/item-potion.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      40
    ],
    "display": 32,
    "grain": "group",
    "palette": "keeper",
    "tile": null,
    "name": {
      "zh": "灯油药剂",
      "en": "Lamp-oil Tonic"
    },
    "mapsTo": "item.potion"
  },
  {
    "id": "item-blade",
    "category": "items",
    "file": "svg/items/item-blade.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "group",
    "palette": "keeper",
    "tile": null,
    "name": {
      "zh": "守灯人的旧剑",
      "en": "The Keeper's Old Blade"
    },
    "mapsTo": "item.blade"
  },
  {
    "id": "item-oil",
    "category": "items",
    "file": "svg/items/item-oil.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      40
    ],
    "display": 32,
    "grain": "group",
    "palette": "keeper",
    "tile": null,
    "name": {
      "zh": "灯油",
      "en": "Lamp Oil"
    },
    "mapsTo": "item.oil"
  },
  {
    "id": "skill-slash",
    "category": "skills",
    "file": "svg/skills/skill-slash.svg",
    "size": [
      192,
      192
    ],
    "anchor": [
      96,
      96
    ],
    "display": 64,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "重斩",
      "en": "Heavy Slash"
    },
    "mapsTo": "skill.slash"
  },
  {
    "id": "skill-mend",
    "category": "skills",
    "file": "svg/skills/skill-mend.svg",
    "size": [
      192,
      192
    ],
    "anchor": [
      96,
      96
    ],
    "display": 64,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "自我修复",
      "en": "Mend"
    },
    "mapsTo": "skill.mend"
  },
  {
    "id": "skill-shockwave",
    "category": "skills",
    "file": "svg/skills/skill-shockwave.svg",
    "size": [
      192,
      192
    ],
    "anchor": [
      96,
      96
    ],
    "display": 64,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "震荡波",
      "en": "Shockwave"
    },
    "mapsTo": "skill.shockwave"
  },
  {
    "id": "tile-grass",
    "category": "tiles",
    "file": "svg/tiles/tile-grass.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "rect",
    "palette": null,
    "tile": "grass",
    "name": {
      "zh": "草甸",
      "en": "Grass"
    },
    "mapsTo": null
  },
  {
    "id": "tile-sand",
    "category": "tiles",
    "file": "svg/tiles/tile-sand.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "rect",
    "palette": null,
    "tile": "sand",
    "name": {
      "zh": "沙地",
      "en": "Sand"
    },
    "mapsTo": null
  },
  {
    "id": "tile-path",
    "category": "tiles",
    "file": "svg/tiles/tile-path.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "rect",
    "palette": null,
    "tile": "path",
    "name": {
      "zh": "石径",
      "en": "Path"
    },
    "mapsTo": null
  },
  {
    "id": "tile-water",
    "category": "tiles",
    "file": "svg/tiles/tile-water.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "rect",
    "palette": null,
    "tile": "water",
    "name": {
      "zh": "水域",
      "en": "Water"
    },
    "mapsTo": null
  },
  {
    "id": "tile-cliff",
    "category": "tiles",
    "file": "svg/tiles/tile-cliff.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "rect",
    "palette": null,
    "tile": "cliff",
    "name": {
      "zh": "崖壁",
      "en": "Cliff"
    },
    "mapsTo": null
  },
  {
    "id": "deco-flower",
    "category": "deco",
    "file": "svg/deco/deco-flower.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      58
    ],
    "display": 36,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "琉璃花丛",
      "en": "Glass Lily Cluster"
    },
    "mapsTo": null
  },
  {
    "id": "deco-ginkgo",
    "category": "deco",
    "file": "svg/deco/deco-ginkgo.svg",
    "size": [
      96,
      128
    ],
    "anchor": [
      48,
      122
    ],
    "display": 56,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "银杏",
      "en": "Ginkgo"
    },
    "mapsTo": null
  },
  {
    "id": "deco-stele",
    "category": "deco",
    "file": "svg/deco/deco-stele.svg",
    "size": [
      64,
      96
    ],
    "anchor": [
      32,
      90
    ],
    "display": 40,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "古碑",
      "en": "Old Stele"
    },
    "mapsTo": null
  },
  {
    "id": "deco-lamp",
    "category": "deco",
    "file": "svg/deco/deco-lamp.svg",
    "size": [
      64,
      96
    ],
    "anchor": [
      32,
      90
    ],
    "display": 44,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "灯柱",
      "en": "Lamp Post"
    },
    "mapsTo": null
  },
  {
    "id": "deco-ripple",
    "category": "deco",
    "file": "svg/deco/deco-ripple.svg",
    "size": [
      64,
      64
    ],
    "anchor": [
      32,
      32
    ],
    "display": 32,
    "grain": "group",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "水纹",
      "en": "Ripple"
    },
    "mapsTo": null
  },
  {
    "id": "backdrop-lighthouse",
    "category": "backdrop",
    "file": "svg/backdrop/backdrop-lighthouse.svg",
    "size": [
      1024,
      640
    ],
    "anchor": [
      512,
      320
    ],
    "display": 640,
    "grain": "rect",
    "palette": null,
    "tile": null,
    "name": {
      "zh": "灯塔梦境远景",
      "en": "Lighthouse Dream Backdrop"
    },
    "mapsTo": null
  }
]

export const SVG_SOURCES: Record<string, string> = {
  "hero-keeper": svg0,
  "npc-apprentice": svg1,
  "enemy-ooze": svg2,
  "enemy-guard": svg3,
  "boss-captain": svg4,
  "struct-lighthouse": svg5,
  "struct-gate": svg6,
  "item-potion": svg7,
  "item-blade": svg8,
  "item-oil": svg9,
  "skill-slash": svg10,
  "skill-mend": svg11,
  "skill-shockwave": svg12,
  "tile-grass": svg13,
  "tile-sand": svg14,
  "tile-path": svg15,
  "tile-water": svg16,
  "tile-cliff": svg17,
  "deco-flower": svg18,
  "deco-ginkgo": svg19,
  "deco-stele": svg20,
  "deco-lamp": svg21,
  "deco-ripple": svg22,
  "backdrop-lighthouse": svg23,
}

export const UNIT_PALETTES: Record<string, Record<string, string>> = {
  "keeper": {
    "c1": "#3E8F7C",
    "c2": "#5CC9C4",
    "c3": "#E2A63C",
    "c4": "#F4F1E6"
  },
  "apprentice": {
    "c1": "#4FA79B",
    "c2": "#8FE0D8",
    "c3": "#E2A63C",
    "c4": "#F4F1E6"
  },
  "ooze": {
    "c1": "#2E9E9A",
    "c2": "#7FE0D6",
    "c3": "#F6D97A",
    "c4": "#EAFBF7"
  },
  "rust": {
    "c1": "#7A6A5A",
    "c2": "#C98A4B",
    "c3": "#E8742C",
    "c4": "#F1E3BE"
  },
  "captain": {
    "c1": "#16224F",
    "c2": "#3A5FC8",
    "c3": "#E2A63C",
    "c4": "#E8742C"
  },
  "stone": {
    "c1": "#3E8F7C",
    "c2": "#5CC9C4",
    "c3": "#E2A63C",
    "c4": "#F4F1E6"
  },
  "gate": {
    "c1": "#2E4A7A",
    "c2": "#5CC9C4",
    "c3": "#E2A63C",
    "c4": "#F4F1E6"
  }
}

export const ENV_PALETTES: Record<string, Record<string, string>> = {
  "dawn": {
    "t-grass": "#9AD6BE",
    "t-sand": "#F1E3BE",
    "t-path": "#DCD6C2",
    "t-water": "#7FC4E8",
    "t-cliff": "#2E4A7A"
  },
  "meadow": {
    "t-grass": "#A6DDA8",
    "t-sand": "#F1E3BE",
    "t-path": "#E3D9BE",
    "t-water": "#86CDE6",
    "t-cliff": "#3A5A8C"
  },
  "desert": {
    "t-grass": "#D8CF9A",
    "t-sand": "#F3DFA8",
    "t-path": "#E6CFA0",
    "t-water": "#7FC4E8",
    "t-cliff": "#8A5A3C"
  },
  "harbor": {
    "t-grass": "#9AD6BE",
    "t-sand": "#F1E3BE",
    "t-path": "#CFCAB8",
    "t-water": "#5CA8DC",
    "t-cliff": "#2E4A7A"
  },
  "ruins": {
    "t-grass": "#8FC7B4",
    "t-sand": "#DCD6C2",
    "t-path": "#C8C4B4",
    "t-water": "#6FA8C8",
    "t-cliff": "#3A4A6A"
  },
  "snow": {
    "t-grass": "#DCEBF0",
    "t-sand": "#F4F7FA",
    "t-path": "#C8D4DC",
    "t-water": "#8FC4E0",
    "t-cliff": "#3E5A86"
  }
}
