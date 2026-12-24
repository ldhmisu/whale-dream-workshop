/**
 * Measures the floor the map-design workflow stands on: ten different briefs go
 * through the same three steps an agent runs (create, validate, playtest), and
 * the script reports how many come out valid and winnable.
 *
 * Usage: node scripts/m3-eval.mjs
 */
import { checkMap, scaffoldMap } from '@wdw/mapkit'
import { playtest } from '@wdw/sim'

const BRIEFS = [
  { id: 'eval-meadow', name: { zh: '草甸试炼', en: 'Meadow Trial' }, theme: 'meadow', areas: 3, bosses: 1, difficulty: 'easy', seed: 11 },
  { id: 'eval-desert', name: { zh: '沙海遗迹', en: 'Dune Ruins' }, theme: 'desert', areas: 4, bosses: 1, difficulty: 'normal', seed: 12 },
  { id: 'eval-harbor', name: { zh: '雾港', en: 'Fog Harbor' }, theme: 'harbor', areas: 2, bosses: 2, difficulty: 'normal', seed: 13 },
  { id: 'eval-ruins', name: { zh: '沉没回廊', en: 'Sunken Cloister' }, theme: 'ruins', areas: 5, bosses: 2, difficulty: 'normal', seed: 14 },
  { id: 'eval-snow', name: { zh: '雪原哨站', en: 'Snowfield Outpost' }, theme: 'snow', areas: 3, bosses: 3, difficulty: 'normal', seed: 15 },
  { id: 'eval-long', name: { zh: '长夜远征', en: 'The Long Night' }, theme: 'ruins', areas: 6, bosses: 3, difficulty: 'hard', seed: 16 },
  { id: 'eval-short', name: { zh: '灯下小径', en: 'Lantern Path' }, theme: 'meadow', areas: 2, bosses: 1, difficulty: 'easy', seed: 17 },
  { id: 'eval-hard', name: { zh: '铁闸', en: 'Iron Gates' }, theme: 'desert', areas: 4, bosses: 2, difficulty: 'hard', seed: 18 },
  { id: 'eval-default', name: { zh: '默认地图', en: 'Default Map' } },
  { id: 'eval-odd', name: { zh: '边角料', en: 'Odd Corners' }, theme: 'harbor', areas: 6, bosses: 1, difficulty: 'easy', seed: 99,
    hero: { zh: '老船长', en: 'The Old Captain' }, goal: { zh: '夺回灯油', en: 'Take Back the Oil' } },
]

/** The acceptance bar of the milestone: at least eight of ten. */
const BAR = 8

let passed = 0
for (const brief of BRIEFS) {
  const { map, problems } = checkMap(scaffoldMap(brief))
  if (map === null) {
    console.log(`FAIL ${brief.id}: ${problems.join('; ')}`)
    continue
  }
  const report = playtest(map)
  if (!report.winnable) {
    console.log(`FAIL ${brief.id}: ${report.status} after ${report.seconds}s, stuck at ${JSON.stringify(report.stuck)}`)
    continue
  }
  passed++
  console.log(`ok   ${brief.id}: ${map.w}x${map.h}, won in ${report.seconds}s, ${report.kills.length} kills, hero ${report.hero.hp}/${report.hero.maxHp}`)
}

console.log(`${passed}/${BRIEFS.length} valid and winnable`)
process.exit(passed >= BAR ? 0 : 1)
