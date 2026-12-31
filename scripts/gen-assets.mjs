#!/usr/bin/env node
/**
 * 生成 packages/assets 下的全部美术资产。
 *
 * 风格基线（从参考图提取，见工作区根目录「国风扁平插画风格提示词.md」）：
 *   扁平矢量块面 · 硬边几何 · 祥云与回纹 · 金线镶嵌 · 颗粒噪点 · 青绿靛蓝配鎏金
 *
 * 统一规则：
 *   - 描边固定用 --wdw-ink，粗细按画布尺寸给定，不随缩放变化；
 *   - 颜色一律走 CSS 变量（带 fallback），换色只改变量，不改图形；
 *   - 角色用 c1/c2/c3/c4 四个角色位，对接 defs/units.json 里的 art.palette；
 *   - 地块用 t-grass/t-sand/t-path/t-water/t-cliff，对接 map.json 里的 env.palette；
 *   - 每个文件的 id 都带资产前缀，多个 SVG 内联进同一页面时不会撞 id。
 *
 * 用法：node scripts/gen-assets.mjs
 */
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'packages', 'assets')

/* ------------------------------------------------------------------ 色板 */

const HEX = {
  ink: '#1B1B22',
  deep: '#1F3B8C',
  night: '#16224F',
  cobalt: '#3A5FC8',
  teal: '#5CC9C4',
  jade: '#3E8F7C',
  gold: '#E2A63C',
  orange: '#E8742C',
  ivory: '#F4F1E6',
  mist: '#CDEEEA',
  pale: '#F6D97A',
  lamp: '#FFF2B0',
  skin: '#FBE9D7',
  blush: '#F7A8A0',
  dark: '#2A3350',
  tGrass: '#9AD6BE',
  tSand: '#F1E3BE',
  tPath: '#DCD6C2',
  tWater: '#7FC4E8',
  tCliff: '#2E4A7A',
}

/** 角色位 → 默认色。单位美术只引用角色位，换色时只覆盖这四个变量。 */
const ROLE = { c1: 'jade', c2: 'teal', c3: 'gold', c4: 'ivory' }

const f = (name) => `var(--wdw-${name},${HEX[ROLE[name] ?? name] ?? '#000000'})`
const st = (w = 3, name = 'ink') =>
  `style="stroke:${f(name)};stroke-width:${w};stroke-linejoin:round;stroke-linecap:round"`
const fill = (name) => `style="fill:${f(name)}"`

/* ------------------------------------------------------------ 通用图元 */

const shadow = (cx, cy, rx, ry) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" style="fill:${f('ink')}" opacity="0.18"/>`

const sparkle = (x, y, s = 1, name = 'lamp') =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-9Q1.2-1.2 9 0 1.2 1.2 0 9-1.2 1.2-9 0-1.2-1.2 0-9Z" ${fill(name)}/>`

/** 祥云：如意云头 + 内旋线。(x, y) 是 100×56 基准框缩放后的左上角。 */
const cloud = (x, y, s, { fillName = 'ivory', strokeName = 'deep', sw = 2.5, curl = true, opacity = 1 } = {}) => `
<g transform="translate(${x} ${y}) scale(${s})" opacity="${opacity}">
<path d="M12 46C2 46 0 34 10 30 6 18 20 10 30 17 34 4 58 2 62 16 74 8 90 18 86 32 98 34 98 48 86 48Z" style="fill:${f(fillName)};stroke:${f(strokeName)};stroke-width:${sw / s};stroke-linejoin:round"/>
${curl ? `<path d="M34 38q-10-1-10-10 0-10 11-10 10 0 10 10 0 7-7 8" style="fill:none;stroke:${f(strokeName)};stroke-width:${sw / s};stroke-linecap:round"/>` : ''}
</g>`

/** 回纹。 */
const huiPattern = (id, color = 'c3') => `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">
<path d="M2 14V2h12v12H6V6h6v6" style="fill:none;stroke:${f(color)};stroke-width:1.6;stroke-linecap:square"/>
</pattern>`

/** 菱形纹。 */
const diaPattern = (id, color = 'c3') => `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">
<path d="M8 1l7 7-7 7-7-7z" style="fill:none;stroke:${f(color)};stroke-width:1.4"/>
<path d="M8 5l3 3-3 3-3-3z" ${fill(color)}/>
</pattern>`

/** 颗粒：把噪点裁到图形内部，叠在原图上，不污染透明区域。 */
const grainGroupFilter = (id, alpha = 0.2) => `<filter id="${id}" x="-4%" y="-4%" width="108%" height="108%">
<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.11 0 0 0 0 0.11 0 0 0 0 0.14 0 0 0 ${alpha} 0" result="g"/>
<feComposite in="g" in2="SourceGraphic" operator="in" result="gc"/>
<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="gc"/></feMerge>
</filter>`

/** 颗粒：整幅铺满，用于不透明的背景和地块。 */
const grainRectFilter = (id, alpha = 0.22) => `<filter id="${id}" x="0" y="0" width="100%" height="100%">
<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11"/>
<feColorMatrix type="matrix" values="0 0 0 0 0.11 0 0 0 0 0.11 0 0 0 0 0.14 0 0 0 ${alpha} 0"/>
<feComposite in2="SourceGraphic" operator="in"/>
</filter>`

const vGradient = (id, from, to) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" style="stop-color:${f(from)}"/>
<stop offset="1" style="stop-color:${f(to)}"/>
</linearGradient>`

const hGradient = (id, from, to) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" style="stop-color:${f(from)}"/>
<stop offset="1" style="stop-color:${f(to)}"/>
</linearGradient>`

const glow = (id, color = 'lamp', inner = 0.95) => `<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5">
<stop offset="0" style="stop-color:${f(color)};stop-opacity:${inner}"/>
<stop offset="1" style="stop-color:${f(color)};stop-opacity:0"/>
</radialGradient>`

/* ------------------------------------------------------------------ 角色 */

const heroKeeper = {
  id: 'hero-keeper', category: 'units', w: 128, h: 128, anchor: [64, 116], palette: 'keeper',
  name: { zh: '守灯人', en: 'The Keeper' }, mapsTo: 'unit.hero.guardian',
  defs: `${vGradient('k-robe', 'c2', 'c1')}
${vGradient('k-hair', 'deep', 'night')}
${glow('k-glow')}
${huiPattern('k-hui')}`,
  body: `
${shadow(64, 114, 26, 7)}
<path d="M101 112V44" style="stroke:${f('ink')};stroke-width:5;stroke-linecap:round" fill="none"/>
<circle cx="101" cy="30" r="19" fill="url(#k-glow)"/>
<path d="M101 16l10 14-10 14-10-14z" style="fill:${f('lamp')}" ${st(2.5)}/>
<path d="M101 16v28M91 30h20" style="stroke:${f('c3')};stroke-width:1.6" fill="none"/>
<path d="M46 70h36l14 42H32z" fill="url(#k-robe)" ${st(3)}/>
<path d="M35 103h58l3 9H32z" ${fill('c3')}/>
<path d="M35 103h58l3 9H32z" fill="url(#k-hui)" opacity="0.55"/>
<path d="M57 70h14l4 42H53z" ${fill('c4')}/>
<rect x="46" y="79" width="36" height="7" rx="2" ${fill('c3')} ${st(2)}/>
<path d="M82 72l19 10-4 10-19-8z" fill="url(#k-robe)" ${st(3)}/>
<path d="M52 70l12 10 12-10z" ${fill('c3')} ${st(2.5)}/>
<circle cx="64" cy="48" r="23" ${fill('skin')} ${st(3)}/>
<path d="M40 52C36 26 54 17 64 17s28 9 24 35c-3-10-9-14-15-10-4-6-16-6-20 0-6-4-12 0-13 10z" fill="url(#k-hair)" ${st(3)}/>
<path d="M41 46q-8 16-3 28 8-6 8-18z" fill="url(#k-hair)" ${st(2.5)}/>
<path d="M87 46q8 16 3 28-8-6-8-18z" fill="url(#k-hair)" ${st(2.5)}/>
<circle cx="64" cy="15" r="8" fill="url(#k-hair)" ${st(3)}/>
<path d="M52 12h24" style="stroke:${f('c3')};stroke-width:3;stroke-linecap:round"/>
<ellipse cx="55" cy="54" rx="3.4" ry="4.4" ${fill('ink')}/>
<ellipse cx="73" cy="54" rx="3.4" ry="4.4" ${fill('ink')}/>
<circle cx="56.2" cy="52.4" r="1.3" ${fill('ivory')}/>
<circle cx="74.2" cy="52.4" r="1.3" ${fill('ivory')}/>
<ellipse cx="48" cy="62" rx="4.5" ry="2.6" ${fill('blush')} opacity="0.75"/>
<ellipse cx="80" cy="62" rx="4.5" ry="2.6" ${fill('blush')} opacity="0.75"/>
<path d="M61 64q3 2.6 6 0" style="fill:none;stroke:${f('ink')};stroke-width:2;stroke-linecap:round"/>
${sparkle(113, 17, 0.9)}
${sparkle(88, 9, 0.5)}`,
}

const npcApprentice = {
  id: 'npc-apprentice', category: 'units', w: 128, h: 128, anchor: [64, 116], palette: 'apprentice',
  name: { zh: '灯塔学徒', en: 'Lighthouse Apprentice' }, mapsTo: 'unit.apprentice',
  defs: `${vGradient('a-cape', 'c2', 'c1')}`,
  body: `
${shadow(64, 114, 22, 6)}
<path d="M48 80h32l10 32H38z" fill="url(#a-cape)" ${st(3)}/>
<path d="M38 62C34 34 50 24 64 24s30 10 26 38c-6 8-16 12-26 12s-20-4-26-12z" fill="url(#a-cape)" ${st(3)}/>
<circle cx="64" cy="60" r="18" ${fill('skin')} ${st(3)}/>
<circle cx="56" cy="62" r="5.6" style="fill:${f('ivory')};stroke:${f('c3')};stroke-width:2.2"/>
<circle cx="72" cy="62" r="5.6" style="fill:${f('ivory')};stroke:${f('c3')};stroke-width:2.2"/>
<path d="M61.6 62h4.8" style="stroke:${f('c3')};stroke-width:2.2" fill="none"/>
<ellipse cx="56" cy="62" rx="2.2" ry="2.8" ${fill('ink')}/>
<ellipse cx="72" cy="62" rx="2.2" ry="2.8" ${fill('ink')}/>
<path d="M61 71q3 2.4 6 0" style="fill:none;stroke:${f('ink')};stroke-width:2;stroke-linecap:round"/>
<rect x="52" y="84" width="24" height="17" rx="2" ${fill('c4')} ${st(2.5)}/>
<path d="M64 84v17" style="stroke:${f('ink')};stroke-width:2"/>
<rect x="60" y="89" width="8" height="6" rx="1" ${fill('c3')}/>
<path d="M94 112V88" style="stroke:${f('ink')};stroke-width:4;stroke-linecap:round"/>
<path d="M94 78l7 10-7 10-7-10z" ${fill('lamp')} ${st(2.2)}/>`,
}

/* ------------------------------------------------------------------ 敌人 */

const enemyOoze = {
  id: 'enemy-ooze', category: 'units', w: 128, h: 128, anchor: [64, 116], palette: 'ooze',
  name: { zh: '潮泥', en: 'Tide Ooze' }, mapsTo: 'unit.slime',
  defs: `${vGradient('o-body', 'c2', 'c1')}
${glow('o-glow', 'c3', 0.7)}`,
  body: `
<ellipse cx="64" cy="114" rx="38" ry="10" style="fill:none;stroke:${f('c2')};stroke-width:2.5" opacity="0.6"/>
${shadow(64, 113, 28, 7)}
<path d="M64 22C86 46 102 66 102 86c0 18-16 27-38 27s-38-9-38-27c0-20 16-40 38-64z" fill="url(#o-body)" ${st(3)}/>
${cloud(34, 62, 0.6, { fillName: 'c2', strokeName: 'c4', sw: 2, opacity: 0.6 })}
<circle cx="64" cy="90" r="20" fill="url(#o-glow)"/>
<path d="M64 78l9 12-9 12-9-12z" ${fill('c3')} ${st(2.2)}/>
<ellipse cx="50" cy="72" rx="4" ry="6" ${fill('ink')}/>
<ellipse cx="78" cy="72" rx="4" ry="6" ${fill('ink')}/>
<circle cx="51.4" cy="70" r="1.5" ${fill('ivory')}/>
<circle cx="79.4" cy="70" r="1.5" ${fill('ivory')}/>
<path d="M64 6c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" ${fill('c2')} ${st(2.5)}/>`,
}

const enemyGuard = {
  id: 'enemy-guard', category: 'units', w: 128, h: 128, anchor: [64, 116], palette: 'rust',
  name: { zh: '失落守卫', en: 'Lost Guard' }, mapsTo: 'unit.guard',
  defs: `${vGradient('g-head', 'c2', 'c1')}
${vGradient('g-body', 'c1', 'ink')}
${glow('g-glow', 'c3', 0.75)}
${huiPattern('g-hui')}`,
  body: `
${shadow(64, 114, 26, 7)}
<rect x="44" y="92" width="14" height="20" rx="2" ${fill('c1')} ${st(3)}/>
<rect x="70" y="92" width="14" height="20" rx="2" ${fill('c1')} ${st(3)}/>
<path d="M40 60h48l-4 36H44z" fill="url(#g-body)" ${st(3)}/>
<path d="M40 60h48l-4 36H44z" fill="url(#g-hui)" opacity="0.28"/>
<rect x="24" y="74" width="12" height="22" rx="3" ${fill('c1')} ${st(3)}/>
<rect x="92" y="74" width="12" height="22" rx="3" ${fill('c1')} ${st(3)}/>
<path d="M22 54l20-6v22l-18 6z" ${fill('c2')} ${st(3)}/>
<path d="M106 54l-20-6v22l18 6z" ${fill('c2')} ${st(3)}/>
<path d="M64 6l22 22v32H42V28z" fill="url(#g-head)" ${st(3)}/>
<path d="M64 16l13 13v22H51V29z" style="fill:none;stroke:${f('c3')};stroke-width:2.2;stroke-linejoin:round"/>
<circle cx="64" cy="38" r="16" fill="url(#g-glow)"/>
<path d="M64 30l6 8-6 8-6-8z" ${fill('c3')} ${st(2)}/>
<path d="M50 64l6 8-4 6" style="fill:none;stroke:${f('ink')};stroke-width:1.6;stroke-linecap:round"/>`,
}

const bossCaptain = {
  id: 'boss-captain', category: 'units', w: 160, h: 160, anchor: [80, 148], palette: 'captain',
  name: { zh: '熄灯船长', en: 'The Captain Who Put Out the Light' }, mapsTo: 'unit.captain',
  defs: `${vGradient('b-cloak', 'c1', 'ink')}
${vGradient('b-armor', 'c2', 'c1')}
${glow('b-glow', 'c4', 0.8)}
${huiPattern('b-hui')}
${diaPattern('b-dia')}`,
  body: `
${shadow(80, 146, 40, 9)}
<path d="M132 146L116 30" style="stroke:${f('ink')};stroke-width:6;stroke-linecap:round" fill="none"/>
<path d="M116 30l16 6-4 22-16-8z" ${fill('c4')} ${st(3)}/>
<path d="M134 64l10 4-3 12-10-4z" ${fill('dark')} ${st(2.5)}/>
<path d="M52 76h56l18 70H34z" fill="url(#b-cloak)" ${st(3)}/>
<path d="M36 134h88l3 12H33z" ${fill('c3')}/>
<path d="M36 134h88l3 12H33z" fill="url(#b-hui)" opacity="0.55"/>
<path d="M60 76h40l-4 44H64z" fill="url(#b-armor)" ${st(3)}/>
<path d="M40 72l22-8v22l-20 8z" ${fill('c3')} ${st(3)}/>
<path d="M120 72l-22-8v22l20 8z" ${fill('c3')} ${st(3)}/>
<path d="M40 72l22-8v22l-20 8z" fill="url(#b-dia)" opacity="0.6"/>
<path d="M120 72l-22-8v22l20 8z" fill="url(#b-dia)" opacity="0.6"/>
<circle cx="80" cy="54" r="19" ${fill('skin')} ${st(3)}/>
<path d="M52 46c6-24 50-24 56 0-10-5-46-5-56 0z" ${fill('c1')} ${st(3)}/>
<path d="M46 46h68l-5 8H51z" ${fill('c1')} ${st(3)}/>
<path d="M58 41h44" style="stroke:${f('c3')};stroke-width:3;stroke-linecap:round"/>
<path d="M80 10l8 10-8 10-8-10z" ${fill('dark')} ${st(2.2)}/>
<circle cx="72" cy="58" r="9" fill="url(#b-glow)"/>
<circle cx="88" cy="58" r="9" fill="url(#b-glow)"/>
<path d="M67 56h10l-2 4h-7z" ${fill('c4')}/>
<path d="M83 56h10l-2 4h-7z" ${fill('c4')}/>
<path d="M74 68h12" style="stroke:${f('ink')};stroke-width:2.2;stroke-linecap:round" fill="none"/>`,
}

/* ------------------------------------------------------------------ 建筑 */

const structLighthouse = {
  id: 'struct-lighthouse', category: 'structures', w: 160, h: 224, anchor: [80, 212], palette: 'stone',
  name: { zh: '灯塔', en: 'Lighthouse' }, mapsTo: 'struct.lighthouse',
  defs: `${vGradient('l-body', 'c4', 'mist')}
${vGradient('l-roof', 'c2', 'c1')}
${glow('l-glow', 'cobalt', 0.7)}
${huiPattern('l-hui')}`,
  body: `
${shadow(80, 208, 52, 10)}
<path d="M26 208l14-26 22 10 14-18 20 14 16-10 22 30z" ${fill('c1')} ${st(3)}/>
<path d="M58 196l6-116h32l6 116z" fill="url(#l-body)" ${st(3)}/>
<path d="M60.4 150h39.2l.8 16H59.6z" ${fill('c2')}/>
<path d="M62.4 110h35.2l.7 14H61.7z" ${fill('c2')}/>
<path d="M72 196v-22a8 8 0 0 1 16 0v22z" ${fill('c1')} ${st(2.5)}/>
<path d="M72 196v-22a8 8 0 0 1 16 0v22z" fill="url(#l-hui)" opacity="0.6"/>
<path d="M74 96V84a6 6 0 0 1 12 0v12z" ${fill('c1')} ${st(2.5)}/>
<rect x="52" y="70" width="56" height="10" rx="2" ${fill('c3')} ${st(3)}/>
<circle cx="80" cy="54" r="30" fill="url(#l-glow)"/>
<rect x="64" y="38" width="32" height="32" ${fill('dark')} ${st(3)}/>
<path d="M80 38v32M64 54h32" style="stroke:${f('c3')};stroke-width:1.8" fill="none"/>
<path d="M58 38L80 8l22 30z" fill="url(#l-roof)" ${st(3)}/>
<circle cx="80" cy="5" r="3.5" ${fill('c3')} ${st(1.8)}/>
${cloud(6, 176, 0.5, { fillName: 'ivory', strokeName: 'deep', sw: 2, opacity: 0.9 })}
${cloud(112, 182, 0.45, { fillName: 'ivory', strokeName: 'deep', sw: 2, opacity: 0.9 })}`,
}

const structGate = {
  id: 'struct-gate', category: 'structures', w: 192, h: 192, anchor: [96, 184], palette: 'gate',
  name: { zh: '闸门', en: 'Gate' }, mapsTo: 'struct.gate',
  defs: `${vGradient('gt-pillar', 'c2', 'c1')}
${huiPattern('gt-hui')}
${diaPattern('gt-dia')}`,
  body: `
${shadow(96, 178, 80, 10)}
<path d="M56 60h80v116H56z" ${fill('night')} opacity="0.92"/>
<path d="M68 60v116M80 60v116M96 60v116M112 60v116M124 60v116" style="stroke:${f('ink')};stroke-width:5" fill="none"/>
<path d="M56 96h80M56 140h80" style="stroke:${f('ink')};stroke-width:4" fill="none"/>
<path d="M28 176V56h28v120z" fill="url(#gt-pillar)" ${st(3)}/>
<path d="M136 176V56h28v120z" fill="url(#gt-pillar)" ${st(3)}/>
<path d="M35 66h14v102H35z" style="fill:none;stroke:${f('c3')};stroke-width:2"/>
<path d="M143 66h14v102h-14z" style="fill:none;stroke:${f('c3')};stroke-width:2"/>
<path d="M20 36h152v24H20z" ${fill('c1')} ${st(3)}/>
<path d="M20 36h152v24H20z" fill="url(#gt-hui)" opacity="0.6"/>
<path d="M96 6l12 15-12 15-12-15z" ${fill('dark')} ${st(2.5)}/>
<path d="M20 176h152v8H20z" ${fill('c4')} ${st(3)}/>`,
}

/* ------------------------------------------------------------------ 道具 */

const itemPotion = {
  id: 'item-potion', category: 'items', w: 64, h: 64, anchor: [32, 40], palette: 'keeper',
  name: { zh: '灯油药剂', en: 'Lamp-oil Tonic' }, mapsTo: 'item.potion',
  defs: `${glow('p-glow', 'pale', 0.85)}
${vGradient('p-glass', 'c2', 'mist')}`,
  body: `
<ellipse cx="32" cy="57" rx="14" ry="3.5" style="fill:${f('ink')}" opacity="0.18"/>
<circle cx="32" cy="40" r="24" fill="url(#p-glow)"/>
<path d="M26 14h12v12H26z" ${fill('c2')} ${st(2.5)}/>
<circle cx="32" cy="40" r="17" fill="url(#p-glass)" ${st(2.5)}/>
<path d="M16.5 42a15.5 15.5 0 0 0 31 0z" ${fill('c3')}/>
<path d="M22 34h20" style="stroke:${f('ivory')};stroke-width:2;stroke-linecap:round" opacity="0.75"/>
<rect x="24" y="9" width="16" height="6" rx="2" ${fill('c3')} ${st(2.2)}/>
${sparkle(49, 16, 0.7)}`,
}

const itemBlade = {
  id: 'item-blade', category: 'items', w: 64, h: 64, anchor: [32, 32], palette: 'keeper',
  name: { zh: '守灯人的旧剑', en: "The Keeper's Old Blade" }, mapsTo: 'item.blade',
  defs: `${hGradient('bl-blade', 'c2', 'c4')}`,
  body: `
<ellipse cx="32" cy="57" rx="14" ry="3.5" style="fill:${f('ink')}" opacity="0.18"/>
<g transform="rotate(-45 32 32)">
<path d="M32 6l6 8v28H26V14z" fill="url(#bl-blade)" ${st(2.5)}/>
<path d="M32 11v29" style="stroke:${f('c4')};stroke-width:1.6" fill="none"/>
<rect x="20" y="42" width="24" height="6" rx="2" ${fill('c3')} ${st(2.2)}/>
<rect x="29" y="48" width="6" height="10" ${fill('c1')} ${st(2.2)}/>
<circle cx="32" cy="60" r="3.5" ${fill('c3')} ${st(2.2)}/>
</g>`,
}

const itemOil = {
  id: 'item-oil', category: 'items', w: 64, h: 64, anchor: [32, 40], palette: 'keeper',
  name: { zh: '灯油', en: 'Lamp Oil' }, mapsTo: 'item.oil',
  defs: `${vGradient('oi-jar', 'c2', 'c1')}`,
  body: `
<ellipse cx="32" cy="58" rx="15" ry="3.5" style="fill:${f('ink')}" opacity="0.18"/>
<path d="M22 20h20l-3 6c8 4 12 10 12 17 0 8-8 13-19 13s-19-5-19-13c0-7 4-13 12-17z" fill="url(#oi-jar)" ${st(2.5)}/>
<path d="M18 31h28" style="stroke:${f('c4')};stroke-width:3" fill="none"/>
<path d="M32 35c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" ${fill('c3')} ${st(2)}/>
<rect x="21" y="14" width="22" height="7" rx="2" ${fill('c3')} ${st(2.2)}/>`,
}

/* ------------------------------------------------------------------ 技能 */

const skillSlash = {
  id: 'skill-slash', category: 'skills', w: 192, h: 192, anchor: [96, 96], grain: 'group',
  name: { zh: '重斩', en: 'Heavy Slash' }, mapsTo: 'skill.slash',
  defs: `${hGradient('sl-arc', 'c3', 'ivory')}
${glow('sl-glow', 'pale', 0.55)}
${huiPattern('sl-hui')}`,
  body: `
<circle cx="96" cy="96" r="90" fill="url(#sl-glow)"/>
<path d="M30 162C14 96 56 30 162 22 112 48 78 96 76 166z" fill="url(#sl-arc)" ${st(3)}/>
<path d="M30 162C14 96 56 30 162 22 112 48 78 96 76 166z" fill="url(#sl-hui)" opacity="0.35"/>
<path d="M46 150C40 100 72 50 140 34" style="fill:none;stroke:${f('c3')};stroke-width:2.5;stroke-dasharray:10 6;stroke-linecap:round"/>
<path d="M126 62l16-8-8 16z" ${fill('c3')} ${st(2)}/>
<path d="M148 96l12-4-4 12z" ${fill('c4')} ${st(2)}/>
<path d="M104 140l10-6-4 12z" ${fill('c4')} ${st(2)}/>
${sparkle(150, 52, 1.1)}
${sparkle(60, 60, 0.7, 'ivory')}
${sparkle(96, 168, 0.6, 'ivory')}`,
}

const skillMend = {
  id: 'skill-mend', category: 'skills', w: 192, h: 192, anchor: [96, 96], grain: 'group',
  name: { zh: '自我修复', en: 'Mend' }, mapsTo: 'skill.mend',
  defs: `${glow('m-glow', 'c2', 0.5)}
${vGradient('m-petal', 'ivory', 'c2')}`,
  body: `
<circle cx="96" cy="96" r="90" fill="url(#m-glow)"/>
<circle cx="96" cy="96" r="72" style="fill:none;stroke:${f('c2')};stroke-width:4"/>
<circle cx="96" cy="96" r="56" style="fill:none;stroke:${f('c3')};stroke-width:2.5;stroke-dasharray:6 8"/>
<circle cx="96" cy="96" r="40" style="fill:none;stroke:${f('c4')};stroke-width:3"/>
${[0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a} 96 96)" d="M96 96C84 76 88 58 96 46 104 58 108 76 96 96z" fill="url(#m-petal)" ${st(2.2, 'c1')}/>`).join('\n')}
<circle cx="96" cy="96" r="10" ${fill('c3')} ${st(2.5)}/>
<path d="M40 62h12M46 56v12" style="stroke:${f('c4')};stroke-width:4;stroke-linecap:round" fill="none"/>
<path d="M140 132h12M146 126v12" style="stroke:${f('c4')};stroke-width:4;stroke-linecap:round" fill="none"/>
<circle cx="52" cy="130" r="4" ${fill('c4')}/>
<circle cx="140" cy="60" r="4" ${fill('c4')}/>
${sparkle(30, 100, 0.7)}
${sparkle(162, 96, 0.7)}
${sparkle(96, 22, 0.8)}`,
}

const skillShockwave = {
  id: 'skill-shockwave', category: 'skills', w: 192, h: 192, anchor: [96, 96], grain: 'group',
  name: { zh: '震荡波', en: 'Shockwave' }, mapsTo: 'skill.shockwave',
  defs: `${glow('sw-glow', 'c3', 0.5)}
${diaPattern('sw-dia')}`,
  body: `
<circle cx="96" cy="96" r="90" fill="url(#sw-glow)"/>
<circle cx="96" cy="96" r="76" style="fill:none;stroke:${f('c1')};stroke-width:6;stroke-dasharray:60 18"/>
<circle cx="96" cy="96" r="54" style="fill:none;stroke:${f('c3')};stroke-width:4;stroke-dasharray:40 14"/>
<circle cx="96" cy="96" r="32" style="fill:none;stroke:${f('c4')};stroke-width:4"/>
${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path transform="rotate(${a} 96 96)" d="M96 10l8 16h-16z" ${fill('c2')} ${st(2.2)}/>`).join('\n')}
<path d="M96 74l22 22-22 22-22-22z" ${fill('c3')} ${st(3)}/>
<path d="M96 74l22 22-22 22-22-22z" fill="url(#sw-dia)" opacity="0.6"/>
${cloud(14, 132, 0.5, { fillName: 'ivory', strokeName: 'c1', sw: 2.2 })}
${cloud(128, 20, 0.45, { fillName: 'ivory', strokeName: 'c1', sw: 2.2 })}`,
}

/* ------------------------------------------------------------------ 地块 */

const tileGrass = {
  id: 'tile-grass', category: 'tiles', w: 64, h: 64, grain: 'rect', tile: 'grass',
  name: { zh: '草甸', en: 'Grass' },
  body: `
<rect width="64" height="64" style="fill:var(--wdw-t-grass,${HEX.tGrass})"/>
<path d="M14 22l3-6 3 6M44 40l3-6 3 6" style="fill:none;stroke:${f('jade')};stroke-width:2;stroke-linecap:round;stroke-linejoin:round" opacity="0.45"/>
<path d="M8 56h10M44 58h12" style="stroke:${f('mist')};stroke-width:2;stroke-linecap:round" opacity="0.55"/>
<circle cx="26" cy="50" r="2" ${fill('ivory')} opacity="0.9"/>`,
}

const tileSand = {
  id: 'tile-sand', category: 'tiles', w: 64, h: 64, grain: 'rect', tile: 'sand',
  name: { zh: '沙地', en: 'Sand' },
  body: `
<rect width="64" height="64" style="fill:var(--wdw-t-sand,${HEX.tSand})"/>
<path d="M6 18c8-4 14 4 22 0s14 4 22 0" style="fill:none;stroke:${f('gold')};stroke-width:1.8;stroke-linecap:round" opacity="0.55"/>
<path d="M14 40c8-4 14 4 22 0s14 4 22 0" style="fill:none;stroke:${f('gold')};stroke-width:1.8;stroke-linecap:round" opacity="0.45"/>
<circle cx="52" cy="52" r="1.6" ${fill('gold')} opacity="0.6"/>
<circle cx="10" cy="54" r="1.4" ${fill('gold')} opacity="0.6"/>
<circle cx="30" cy="28" r="1.2" ${fill('ivory')} opacity="0.9"/>`,
}

const tilePath = {
  id: 'tile-path', category: 'tiles', w: 64, h: 64, grain: 'rect', tile: 'path',
  name: { zh: '石径', en: 'Path' },
  body: `
<rect width="64" height="64" style="fill:var(--wdw-t-path,${HEX.tPath})"/>
${[[3, 3], [35, 3], [3, 35], [35, 35]].map(([x, y]) => `<rect x="${x}" y="${y}" width="26" height="26" rx="4" style="fill:#E7E0CC;stroke:#B9B29A;stroke-width:1.6"/>
<path d="M${x + 7} ${y + 13}h12" style="stroke:${f('gold')};stroke-width:1.6;stroke-linecap:round"/>`).join('\n')}`,
}

const tileWater = {
  id: 'tile-water', category: 'tiles', w: 64, h: 64, grain: 'rect', tile: 'water',
  name: { zh: '水域', en: 'Water' },
  body: `
<rect width="64" height="64" style="fill:var(--wdw-t-water,${HEX.tWater})"/>
<path d="M0 20q8-5 16 0t16 0 16 0 16 0" style="fill:none;stroke:${f('ivory')};stroke-width:2;stroke-linecap:round" opacity="0.7"/>
<path d="M-16 44q8-5 16 0t16 0 16 0 16 0 16 0" style="fill:none;stroke:${f('ivory')};stroke-width:2;stroke-linecap:round" opacity="0.55"/>
<circle cx="48" cy="32" r="1.8" ${fill('ivory')} opacity="0.85"/>
<circle cx="14" cy="54" r="1.5" ${fill('ivory')} opacity="0.7"/>`,
}

const tileCliff = {
  id: 'tile-cliff', category: 'tiles', w: 64, h: 64, grain: 'rect', tile: 'cliff',
  name: { zh: '崖壁', en: 'Cliff' },
  body: `
<rect width="64" height="64" style="fill:var(--wdw-t-cliff,${HEX.tCliff})"/>
<path d="M0 22L14 10l16 10L46 8l18 14v42H0z" style="fill:${f('cobalt')};stroke:${f('ink')};stroke-width:2;stroke-linejoin:round" opacity="0.75"/>
<path d="M0 44l18-8 16 10 16-12 14 10v20H0z" style="fill:${f('night')};stroke:${f('ink')};stroke-width:2;stroke-linejoin:round" opacity="0.55"/>
<path d="M0 22L14 10l16 10L46 8l18 14" style="fill:none;stroke:${f('gold')};stroke-width:1.6;stroke-linejoin:round"/>`,
}

/* ------------------------------------------------------------------ 装饰 */

const decoFlower = {
  id: 'deco-flower', category: 'deco', w: 64, h: 64, anchor: [32, 58],
  name: { zh: '琉璃花丛', en: 'Glass Lily Cluster' },
  defs: `${vGradient('df-petal', 'ivory', 'c2')}`,
  body: `
<path d="M32 58C24 48 14 44 6 44M32 58c8-10 18-14 26-14" style="fill:none;stroke:${f('c1')};stroke-width:2.5;stroke-linecap:round"/>
${[[20, 34, 1], [44, 30, 0.9], [32, 20, 1.1]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">
${[0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a})" d="M0 0C-5-8-4-16 0-20 4-16 5-8 0 0z" fill="url(#df-petal)" ${st(1.6, 'c1')}/>`).join('')}
<circle r="3" ${fill('c3')} ${st(1.4)}/>
</g>`).join('\n')}`,
}

const decoGinkgo = {
  id: 'deco-ginkgo', category: 'deco', w: 96, h: 128, anchor: [48, 122],
  name: { zh: '银杏', en: 'Ginkgo' },
  defs: `${vGradient('dg-leaf', 'pale', 'gold')}`,
  body: `
${shadow(48, 122, 24, 6)}
<path d="M48 122V74" style="stroke:${f('ink')};stroke-width:6;stroke-linecap:round" fill="none"/>
<path d="M48 94L30 76M48 88l18-14" style="stroke:${f('ink')};stroke-width:4.5;stroke-linecap:round" fill="none"/>
<ellipse cx="48" cy="46" rx="34" ry="26" fill="url(#dg-leaf)" ${st(3)}/>
${[-170, -140, -110, -80, -50, -20, 15, 40, 140].map((a) => {
    const rad = (a * Math.PI) / 180
    const x = (48 + 30 * Math.cos(rad)).toFixed(1)
    const y = (46 + 22 * Math.sin(rad)).toFixed(1)
    return `<path transform="translate(${x} ${y}) rotate(${a + 90})" d="M0 0L-11-15a16 16 0 0 1 22 0z" fill="url(#dg-leaf)" ${st(2)}/>`
  }).join('\n')}
<path d="M48 46l-8-10M48 46l10-8M48 46l0 14" style="stroke:${f('c3')};stroke-width:2;stroke-linecap:round" fill="none" opacity="0.8"/>
<path transform="translate(74 104) rotate(140)" d="M0 0L-8-11a12 12 0 0 1 16 0z" fill="url(#dg-leaf)" ${st(2)}/>`,
}

const decoStele = {
  id: 'deco-stele', category: 'deco', w: 64, h: 96, anchor: [32, 90],
  name: { zh: '古碑', en: 'Old Stele' },
  defs: `${vGradient('ds-stone', 'c2', 'c1')}
${huiPattern('ds-hui')}`,
  body: `
${shadow(32, 90, 20, 5)}
<path d="M32 8l18 18v62H14V26z" fill="url(#ds-stone)" ${st(3)}/>
<path d="M32 18l10 10v46H22V28z" style="fill:none;stroke:${f('c3')};stroke-width:2;stroke-linejoin:round"/>
<path d="M32 32l6 8-6 8-6-8z" ${fill('c3')} ${st(1.8)}/>
<path d="M14 78h36v10H14z" fill="url(#ds-hui)" opacity="0.55"/>`,
}

const decoLamp = {
  id: 'deco-lamp', category: 'deco', w: 64, h: 96, anchor: [32, 90],
  name: { zh: '灯柱', en: 'Lamp Post' },
  defs: `${glow('dl-glow', 'lamp', 0.9)}`,
  body: `
${shadow(32, 90, 14, 4)}
<circle cx="32" cy="26" r="24" fill="url(#dl-glow)"/>
<path d="M32 90V42" style="stroke:${f('ink')};stroke-width:5;stroke-linecap:round"/>
<path d="M24 90h16" style="stroke:${f('ink')};stroke-width:5;stroke-linecap:round"/>
<path d="M32 12l11 14-11 14-11-14z" ${fill('lamp')} ${st(2.5)}/>
<path d="M32 12v28M21 26h22" style="stroke:${f('c3')};stroke-width:1.6" fill="none"/>`,
}

const decoRipple = {
  id: 'deco-ripple', category: 'deco', w: 64, h: 64, anchor: [32, 32],
  name: { zh: '水纹', en: 'Ripple' },
  body: `
<ellipse cx="32" cy="34" rx="26" ry="10" style="fill:none;stroke:${f('ivory')};stroke-width:2.2" opacity="0.85"/>
<ellipse cx="32" cy="34" rx="16" ry="6" style="fill:none;stroke:${f('ivory')};stroke-width:2" opacity="0.7"/>
<ellipse cx="32" cy="34" rx="6" ry="2.4" ${fill('ivory')} opacity="0.85"/>`,
}

/* ------------------------------------------------------------------ 远景 */

const backdropLighthouse = {
  id: 'backdrop-lighthouse', category: 'backdrop', w: 1024, h: 640, grain: 'rect',
  name: { zh: '灯塔梦境远景', en: 'Lighthouse Dream Backdrop' },
  defs: `<linearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" style="stop-color:${f('night')}"/>
<stop offset="0.45" style="stop-color:${f('cobalt')}"/>
<stop offset="0.78" style="stop-color:${f('teal')}"/>
<stop offset="1" style="stop-color:${f('pale')}"/>
</linearGradient>
${vGradient('bd-hill1', 'c2', 'c1')}
${vGradient('bd-hill2', 'c1', 'deep')}
${hGradient('bd-river', 'ivory', 'mist')}
${vGradient('bd-tower', 'ivory', 'mist')}
${glow('bd-glow', 'lamp', 0.85)}
${vGradient('bd-flower', 'ivory', 'c2')}`,
  body: `
<rect width="1024" height="640" fill="url(#bd-sky)"/>
${sparkle(140, 90, 1.4)}
${sparkle(320, 60, 0.9)}
${sparkle(560, 110, 1.1)}
${sparkle(880, 70, 1.3)}
${sparkle(960, 180, 0.8)}
${sparkle(60, 210, 0.8)}
<circle cx="760" cy="150" r="90" fill="url(#bd-glow)"/>
<path d="M0 420C120 360 220 380 320 420s200-40 320-20 260-60 384 0v240H0z" fill="url(#bd-hill1)"/>
<path d="M0 470c140-40 260-10 380 10s240-40 380-10 200-30 264-10v180H0z" fill="url(#bd-hill2)"/>
<path d="M380 640c40-80 140-100 220-120s160-50 260-60h164v180z" fill="url(#bd-river)"/>
<g transform="translate(742 216)">
<path d="M10 190l4-110h22l4 110z" fill="url(#bd-tower)" ${st(2.5)}/>
<path d="M11.5 146h27l.6 12h-28.2z" ${fill('c2')}/>
<rect x="4" y="70" width="42" height="8" rx="2" ${fill('c3')} ${st(2.5)}/>
<rect x="13" y="44" width="24" height="26" ${fill('lamp')} ${st(2.5)}/>
<path d="M8 44L25 18l17 26z" ${fill('c1')} ${st(2.5)}/>
</g>
${[[70, 300, 1], [150, 340, 0.8], [230, 310, 0.65]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M40 0l24 24v110H16V24z" fill="url(#bd-hill1)" ${st(3)}/>
<path d="M40 14l13 13v84H27V27z" style="fill:none;stroke:${f('c3')};stroke-width:2.2"/>
<path d="M40 40l7 9-7 9-7-9z" ${fill('c3')}/>
</g>`).join('\n')}
${cloud(-70, -36, 3.0, { fillName: 'mist', strokeName: 'deep', sw: 3 })}
${cloud(250, -44, 2.6, { fillName: 'ivory', strokeName: 'deep', sw: 3 })}
${cloud(610, -26, 2.8, { fillName: 'mist', strokeName: 'deep', sw: 3 })}
${cloud(900, 30, 1.1, { fillName: 'ivory', strokeName: 'deep', sw: 2.5, opacity: 0.95 })}
${cloud(120, 168, 0.9, { fillName: 'ivory', strokeName: 'cobalt', sw: 2.2, opacity: 0.85 })}
${cloud(470, 190, 0.8, { fillName: 'mist', strokeName: 'cobalt', sw: 2.2, opacity: 0.85 })}
${cloud(900, 250, 0.7, { fillName: 'ivory', strokeName: 'cobalt', sw: 2.2, opacity: 0.8 })}
${[[760, 560, 1.6], [840, 590, 1.3], [690, 600, 1.2], [920, 540, 1.1]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">
${[0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a})" d="M0 0C-5-8-4-16 0-20 4-16 5-8 0 0z" fill="url(#bd-flower)" ${st(1.4, 'c1')}/>`).join('')}
<circle r="3" ${fill('c3')} ${st(1.2)}/>
</g>`).join('\n')}
<path d="M640 640c20-40 60-60 100-70M760 640c10-30 40-50 80-60M860 640c10-20 30-40 60-46" style="fill:none;stroke:${f('c1')};stroke-width:4;stroke-linecap:round"/>`,
}

/* ---------------------------------------------------------------- 汇总 */

const ASSETS = [
  heroKeeper, npcApprentice,
  enemyOoze, enemyGuard, bossCaptain,
  structLighthouse, structGate,
  itemPotion, itemBlade, itemOil,
  skillSlash, skillMend, skillShockwave,
  tileGrass, tileSand, tilePath, tileWater, tileCliff,
  decoFlower, decoGinkgo, decoStele, decoLamp, decoRipple,
  backdropLighthouse,
]

/** 合并同一个元素上重复的 style 属性。XML 不允许重复属性，浏览器会整份拒收。 */
function mergeStyles(markup) {
  return markup.replace(/<[a-zA-Z][^>]*>/g, (tag) => {
    const styles = [...tag.matchAll(/\sstyle="([^"]*)"/g)].map((match) => match[1])
    if (styles.length < 2) return tag
    const bare = tag.replace(/\sstyle="[^"]*"/g, '')
    return bare.replace(/(\/?>)$/, ` style="${styles.join(';')}"$1`)
  })
}

/** 包装成独立 SVG 文件。grain: group（裁到图形内）/ rect（整幅铺满）/ none。 */
function render(asset) {
  const grain = asset.grain ?? 'group'
  const filterId = `${asset.id}-grain`
  const defs = [
    grain === 'group' ? grainGroupFilter(filterId) : '',
    grain === 'rect' ? grainRectFilter(filterId) : '',
    asset.defs ?? '',
  ].filter(Boolean).join('\n')
  const body = grain === 'group' ? `<g filter="url(#${filterId})">${asset.body}\n</g>` : asset.body
  const overlay = grain === 'rect'
    ? `\n<rect width="${asset.w}" height="${asset.h}" filter="url(#${filterId})" style="mix-blend-mode:multiply;pointer-events:none"/>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${asset.w} ${asset.h}" width="${asset.w}" height="${asset.h}" role="img" aria-label="${asset.name.en}">
<title>${asset.name.zh} / ${asset.name.en}</title>
<defs>
${defs}
</defs>
${mergeStyles(body)}${overlay}
</svg>
`
}

/* -------------------------------------------------------------- 色板表 */

const PALETTES = {
  roles: {
    c1: '主色（默认翡翠绿）',
    c2: '辅色（默认青绿）',
    c3: '点缀（默认鎏金）',
    c4: '亮部（默认象牙白）',
    deep: '暗部（默认靛蓝）',
    ink: '描边（默认墨黑）',
  },
  units: {
    keeper: { c1: '#3E8F7C', c2: '#5CC9C4', c3: '#E2A63C', c4: '#F4F1E6' },
    apprentice: { c1: '#4FA79B', c2: '#8FE0D8', c3: '#E2A63C', c4: '#F4F1E6' },
    ooze: { c1: '#2E9E9A', c2: '#7FE0D6', c3: '#F6D97A', c4: '#EAFBF7' },
    rust: { c1: '#7A6A5A', c2: '#C98A4B', c3: '#E8742C', c4: '#F1E3BE' },
    captain: { c1: '#16224F', c2: '#3A5FC8', c3: '#E2A63C', c4: '#E8742C' },
    stone: { c1: '#3E8F7C', c2: '#5CC9C4', c3: '#E2A63C', c4: '#F4F1E6' },
    gate: { c1: '#2E4A7A', c2: '#5CC9C4', c3: '#E2A63C', c4: '#F4F1E6' },
  },
  env: {
    dawn: { 't-grass': '#9AD6BE', 't-sand': '#F1E3BE', 't-path': '#DCD6C2', 't-water': '#7FC4E8', 't-cliff': '#2E4A7A' },
    meadow: { 't-grass': '#A6DDA8', 't-sand': '#F1E3BE', 't-path': '#E3D9BE', 't-water': '#86CDE6', 't-cliff': '#3A5A8C' },
    desert: { 't-grass': '#D8CF9A', 't-sand': '#F3DFA8', 't-path': '#E6CFA0', 't-water': '#7FC4E8', 't-cliff': '#8A5A3C' },
    harbor: { 't-grass': '#9AD6BE', 't-sand': '#F1E3BE', 't-path': '#CFCAB8', 't-water': '#5CA8DC', 't-cliff': '#2E4A7A' },
    ruins: { 't-grass': '#8FC7B4', 't-sand': '#DCD6C2', 't-path': '#C8C4B4', 't-water': '#6FA8C8', 't-cliff': '#3A4A6A' },
    snow: { 't-grass': '#DCEBF0', 't-sand': '#F4F7FA', 't-path': '#C8D4DC', 't-water': '#8FC4E0', 't-cliff': '#3E5A86' },
  },
}

/* -------------------------------------------------------------- 预览页 */

function previewHtml(assets, files) {
  const card = (a, svg) => `<figure class="card" data-palette="${a.palette ?? ''}">
${svg}
<figcaption><b>${a.name.zh}</b><span>${a.id}</span>${a.mapsTo ? `<em>${a.mapsTo}</em>` : ''}</figcaption>
</figure>`
  const tiles = assets.filter((a) => a.category === 'tiles')
  const section = (title, note, list) => `<section>
<h2>${title}</h2>
<p class="note">${note}</p>
<div class="grid">${list.join('\n')}</div>
</section>`
  const tileCards = tiles.map((a) => {
    const cells = Array.from({ length: 16 }, () => files.get(a.id)).join('')
    return `<figure class="card" data-palette="">
<div class="tilemap">${cells}</div>
<figcaption><b>${a.name.zh}</b><span>${a.id}</span><em>4×4 平铺</em></figcaption>
</figure>`
  })
  const backdrop = assets.filter((a) => a.category === 'backdrop').map((a) => card(a, files.get(a.id)))
  const paletteButtons = [
    ...Object.keys(PALETTES.units).map((k) => `<button data-kind="units" data-name="${k}">${k}</button>`),
    ...Object.keys(PALETTES.env).map((k) => `<button data-kind="env" data-name="${k}">${k}</button>`),
  ].join('')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>鲸梦工坊 · 美术资产预览</title>
<style>
:root { color-scheme: dark light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px 24px 64px; background: #16224F; color: #F4F1E6;
  font: 14px/1.6 -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
header { max-width: 1180px; margin: 0 auto 28px; }
h1 { font-size: 22px; font-weight: 600; margin: 0 0 6px; }
h2 { font-size: 15px; font-weight: 600; margin: 0 0 4px; }
.note { margin: 0 0 14px; color: #CDEEEA; opacity: .8; font-size: 13px; }
section { max-width: 1180px; margin: 0 auto 34px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
.card { margin: 0; background: #1F3B8C; border: 1px solid #3A5FC8; border-radius: 12px; padding: 14px;
  display: flex; flex-direction: column; align-items: center; gap: 10px; }
.card svg { max-width: 100%; height: auto; }
.card.wide { grid-column: 1 / -1; }
.card.wide svg { width: 100%; border-radius: 8px; }
figcaption { text-align: center; font-size: 12px; line-height: 1.5; }
figcaption b { display: block; font-size: 13px; font-weight: 600; }
figcaption span { display: block; color: #CDEEEA; font-family: ui-monospace, Menlo, monospace; font-size: 11px; }
figcaption em { display: block; color: #F6D97A; font-style: normal; font-size: 11px; }
.tilemap { display: grid; grid-template-columns: repeat(4, 44px); border-radius: 6px; overflow: hidden; }
.tilemap svg { width: 44px; height: 44px; display: block; }
.toolbar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
button { font: inherit; font-size: 12px; padding: 5px 11px; border-radius: 999px; cursor: pointer;
  border: 1px solid #5CC9C4; background: transparent; color: #F4F1E6; }
button:hover { background: #3A5FC8; }
button.on { background: #5CC9C4; color: #16224F; }
</style>
</head>
<body>
<header>
<h1>鲸梦工坊 · 美术资产预览</h1>
<p class="note">风格：扁平矢量块面 · 祥云回纹 · 金线镶嵌 · 颗粒质感 · 青绿靛蓝配鎏金。全部颜色走 CSS 变量，点下面的色板名可以整体换色。</p>
<div class="toolbar">
<button class="on" data-kind="reset">默认色</button>
${paletteButtons}
</div>
</header>
${section('角色', '对接 units.json 的 art.palette，c1–c4 四个角色位可整体换色。', assets.filter((a) => ['hero-keeper', 'npc-apprentice'].includes(a.id)).map((a) => card(a, files.get(a.id))))}
${section('敌人', '潮泥 / 失落守卫 / 熄灯船长，体型逐级放大。', assets.filter((a) => ['enemy-ooze', 'enemy-guard', 'boss-captain'].includes(a.id)).map((a) => card(a, files.get(a.id))))}
${section('建筑', '灯塔与闸门，锚点在底边中点。', assets.filter((a) => a.category === 'structures').map((a) => card(a, files.get(a.id))))}
${section('道具', '地面掉落物，锚点在中心。', assets.filter((a) => a.category === 'items').map((a) => card(a, files.get(a.id))))}
${section('技能', '单帧特效图，实际播放时由引擎做缩放和淡出。', assets.filter((a) => a.category === 'skills').map((a) => card(a, files.get(a.id))))}
${section('地块', '32px 网格用，4×4 平铺检查接缝；颜色由 map.json 的 env.palette 决定。', tileCards)}
${section('装饰', '叠在地块上的独立图层。', assets.filter((a) => a.category === 'deco').map((a) => card(a, files.get(a.id))))}
${section('远景', '整张地图的背景层，地图边缘外侧也用它铺底。', backdrop.map((s) => s.replace('class="card"', 'class="card wide"')))}
<script>
const PALETTES = ${JSON.stringify(PALETTES)}
const ALL = ['c1', 'c2', 'c3', 'c4', 'deep', 'ink', 't-grass', 't-sand', 't-path', 't-water', 't-cliff']
function clear(el) { for (const name of ALL) el.style.removeProperty('--wdw-' + name) }
document.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === button))
    const kind = button.dataset.kind
    const name = button.dataset.name
    const set = kind === 'units' ? PALETTES.units[name] : kind === 'env' ? PALETTES.env[name] : null
    document.querySelectorAll('.card').forEach((card) => {
      clear(card)
      if (!set) return
      const isTile = card.querySelector('.tilemap') !== null
      if (kind === 'env' ? !isTile : card.dataset.palette !== name) return
      for (const [key, value] of Object.entries(set)) card.style.setProperty('--wdw-' + key, value)
    })
  })
})
</script>
</body>
</html>
`
}

/** 各资产在游戏里的显示高度（像素）。地块固定等于网格边长。 */
const DISPLAY = {
  'hero-keeper': 48, 'npc-apprentice': 46,
  'enemy-ooze': 42, 'enemy-guard': 50, 'boss-captain': 66,
  'struct-lighthouse': 112, 'struct-gate': 74,
  'item-potion': 32, 'item-blade': 32, 'item-oil': 32,
  'skill-slash': 64, 'skill-mend': 64, 'skill-shockwave': 64,
  'tile-grass': 32, 'tile-sand': 32, 'tile-path': 32, 'tile-water': 32, 'tile-cliff': 32,
  'deco-flower': 36, 'deco-ginkgo': 56, 'deco-stele': 40, 'deco-lamp': 44, 'deco-ripple': 32,
  'backdrop-lighthouse': 640,
}

/** 生成 sources.ts：把每个 SVG 作为文本静态引入，客户端打包后可直接光栅化成纹理。 */
function sourcesTs(assets) {
  const imports = assets.map((a, i) => `import svg${i} from './svg/${a.category}/${a.id}.svg'`).join('\n')
  const entries = assets.map((a) => ({
    id: a.id,
    category: a.category,
    file: `svg/${a.category}/${a.id}.svg`,
    size: [a.w, a.h],
    anchor: a.anchor ?? [Math.round(a.w / 2), Math.round(a.h / 2)],
    display: DISPLAY[a.id] ?? a.h,
    grain: a.grain ?? 'group',
    palette: a.palette ?? null,
    tile: a.tile ?? null,
    name: a.name,
    mapsTo: a.mapsTo ?? null,
  }))
  const table = assets.map((a, i) => `  ${JSON.stringify(a.id)}: svg${i},`).join('\n')
  return `/* 由 scripts/gen-assets.mjs 生成，请勿手改。改资产请改生成脚本后重新运行。 */

${imports}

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

export const ASSETS: AssetEntry[] = ${JSON.stringify(entries, null, 2)}

export const SVG_SOURCES: Record<string, string> = {
${table}
}

export const UNIT_PALETTES: Record<string, Record<string, string>> = ${JSON.stringify(PALETTES.units, null, 2)}

export const ENV_PALETTES: Record<string, Record<string, string>> = ${JSON.stringify(PALETTES.env, null, 2)}
`
}

/* ------------------------------------------------------------------ 写盘 */

const files = new Map()
for (const asset of ASSETS) files.set(asset.id, render(asset))

await rm(join(OUT, 'svg'), { recursive: true, force: true })
for (const asset of ASSETS) {
  const dir = join(OUT, 'svg', asset.category)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, `${asset.id}.svg`), files.get(asset.id), 'utf8')
}

const manifest = {
  version: 1,
  style: '国风扁平插画（扁平矢量块面 · 祥云回纹 · 金线镶嵌 · 颗粒质感 · 青绿靛蓝配鎏金）',
  variables: '--wdw-c1/c2/c3/c4 角色位，--wdw-deep 暗部，--wdw-ink 描边，--wdw-t-* 地块色',
  assets: ASSETS.map((a) => ({
    id: a.id,
    category: a.category,
    file: `svg/${a.category}/${a.id}.svg`,
    size: [a.w, a.h],
    anchor: a.anchor ?? [Math.round(a.w / 2), Math.round(a.h / 2)],
    display: DISPLAY[a.id] ?? a.h,
    grain: a.grain ?? 'group',
    palette: a.palette ?? null,
    tile: a.tile ?? null,
    name: a.name,
    mapsTo: a.mapsTo ?? null,
  })),
}
await writeFile(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
await writeFile(join(OUT, 'palettes.json'), `${JSON.stringify(PALETTES, null, 2)}\n`, 'utf8')
await writeFile(join(OUT, 'sources.ts'), sourcesTs(ASSETS), 'utf8')
await writeFile(join(OUT, 'preview.html'), previewHtml(ASSETS, files), 'utf8')

console.log(`已生成 ${ASSETS.length} 个资产 → ${OUT}`)
for (const category of [...new Set(ASSETS.map((a) => a.category))]) {
  const list = ASSETS.filter((a) => a.category === category).map((a) => a.id)
  console.log(`  ${category.padEnd(11)} ${list.length}  ${list.join(', ')}`)
}
