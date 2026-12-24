/**
 * Checks every map the plugin ships and proves the validator catches the four mistakes
 * the design calls out: places the party can never reach, quests that name units
 * that do not exist, triggers that can loop forever, and numbers outside the
 * balance bands.
 *
 * Usage: node scripts/validate.mjs
 */
import { readdir } from 'node:fs/promises'
import { checkMap } from '@wdw/mapkit'
import { readMapFiles } from './map-files.mjs'

let failed = false

const ids = (await readdir(new URL('../packages/plugin/maps/', import.meta.url), { withFileTypes: true }))
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort()

for (const id of ids) {
  const { map, problems } = checkMap(await readMapFiles(id))
  if (map === null) {
    failed = true
    console.log(`${id}: ${problems.length} problem(s)`)
    for (const problem of problems) console.log(`  - ${problem}`)
    continue
  }
  console.log(`${id}: ok (${map.w}x${map.h}, ${map.triggers.length} triggers, ${Object.keys(map.quests).length} quests, ${Object.keys(map.dialogues).length} dialogues)`)
}

const base = await readMapFiles('demo-lighthouse')
const clone = () => JSON.parse(JSON.stringify(base))

/** A broken map must be rejected with a problem that says what is wrong. */
function expectProblem(label, files, fragment) {
  const { map, problems } = checkMap(files)
  if (map !== null || !problems.some(problem => problem.includes(fragment))) {
    failed = true
    console.log(`FAIL: ${label} — expected a problem mentioning "${fragment}", got ${JSON.stringify(problems)}`)
    return
  }
  console.log(`caught: ${label}`)
}

{
  const files = clone()
  files.map.spawns.push({ id: 'island', x: 2, y: 3 })
  const rows = files.terrain.block.map(row => [...row])
  for (let y = 2; y <= 4; y++) {
    for (let x = 1; x <= 3; x++) {
      if (x === 2 && y === 3) continue
      rows[y][x] = '1'
    }
  }
  files.terrain.block = rows.map(row => row.join(''))
  expectProblem('a spawn nobody can walk to', files, 'spawn "island" cannot be reached')
}

{
  const files = clone()
  files.quests.quests['q.gate'].giver = 'u.nobody'
  expectProblem('a quest given by a unit that is not on the map', files, 'is given by unknown unit "u.nobody"')
}

{
  const files = clone()
  files.triggers.triggers.push(
    { id: 't.loop-a', event: { kind: 'quest', quest: 'q.captain', state: 'active' }, actions: [{ kind: 'quest', quest: 'q.gate', state: 'done' }] },
    { id: 't.loop-b', event: { kind: 'quest', quest: 'q.gate', state: 'done' }, actions: [{ kind: 'quest', quest: 'q.captain', state: 'active' }] },
  )
  expectProblem('two triggers that wake each other', files, 'can loop forever')
}

{
  const files = clone()
  files.defs.units['unit.hero.guardian'].stats.hp = 99999
  expectProblem('a hero with more hit points than the balance allows', files, 'hp 99999, outside the allowed 1..5000')
}

{
  const files = clone()
  files.triggers.triggers.push({
    id: 't.ghost',
    event: { kind: 'start' },
    actions: [{ kind: 'spawn', tag: 'ghost' }],
  })
  expectProblem('a trigger that spawns nothing', files, 'spawns tag "ghost", which no dormant unit carries')
}

if (failed) {
  console.log('validate: FAILED')
  process.exit(1)
}
console.log('validate: ok')
