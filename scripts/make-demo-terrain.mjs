// One-off authoring aid: composes the demo terrain rows and writes terrain.json.
import { writeFileSync } from 'node:fs'

const W = 32
const water = '~'.repeat(W)
const inner = (text) => {
  if (text.length !== 28) throw new Error(`inner row has ${text.length} tiles: ${text}`)
  return `~${','}${text}${','}${'~'}`
}
const full = (text) => {
  if (text.length !== W) throw new Error(`row has ${text.length} tiles: ${text}`)
  return text
}

const ground = [
  water,
  water,
  `~~~${','.repeat(26)}~~~`,
  `~~,${'.'.repeat(26)},~~`,
  `~,${'.'.repeat(28)},~`,
  inner('............................'),
  inner('.....####...................'),
  inner('.............::::::.........'),
  inner('.............::::::.........'),
  inner('.............::::::.........'),
  inner('............................'),
  inner('............................'),
  inner('.....####...................'),
  inner('............................'),
  `~,${'.'.repeat(28)},~`,
  `~~,${'.'.repeat(26)},~~`,
  `~~~${','.repeat(26)}~~~`,
  water,
  water,
  water,
].map(full)

/** A cliff wall that seals the lighthouse off, with one gap for the gate structure to stand in. */
const WALL_X = 21
const GATE_Y = 9
for (let y = 2; y <= 16; y++) {
  if (y === GATE_Y) continue
  ground[y] = `${ground[y].slice(0, WALL_X)}#${ground[y].slice(WALL_X + 1)}`
}

const heightInner = (text) => {
  if (text.length !== 28) throw new Error(`height inner row has ${text.length} tiles: ${text}`)
  return `00${text}00`
}
const flat = '0'.repeat(W)
const height = [
  flat,
  flat,
  flat,
  flat,
  flat,
  heightInner('0000000000000000000000111111'),
  heightInner('0000033330000000000000222222'),
  heightInner('0000000000000000000000111111'),
  heightInner('0000000000000000000000111111'),
  heightInner('0000000000000000000000000000'),
  heightInner('0000000000000000000000000000'),
  heightInner('0000000000000000000000000000'),
  heightInner('0000033330000000000000000000'),
  heightInner('0000000000000000000000000000'),
  flat,
  flat,
  flat,
  flat,
  flat,
  flat,
].map(full)

const block = ground.map(row => [...row].map(char => (char === '~' || char === '#' ? '1' : '0')).join(''))

const terrain = {
  schema: 'wdw-terrain@1',
  legend: { '.': 'grass', ',': 'sand', ':': 'path', '~': 'water', '#': 'cliff' },
  ground,
  height,
  block,
  deco: [],
}

const out = new URL('../packages/plugin/maps/demo-lighthouse/terrain.json', import.meta.url)
writeFileSync(out, `${JSON.stringify(terrain, null, 2)}\n`)
console.log(`wrote ${out.pathname} (${ground.length} rows x ${W})`)
