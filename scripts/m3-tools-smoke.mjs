/**
 * Drives the three agent tools outside DSH. The real `defineTool` of a DSH
 * installation compiles the parameter schemas and validates the arguments, and
 * the tools run against a throwaway DSH_HOME, so this covers everything the
 * Host half does except being registered in a live session.
 *
 * Usage: DSH_ROOT=/path/to/dsh node scripts/m3-tools-smoke.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const dshRoot = process.env.DSH_ROOT ?? '/tmp/dsh-asar/dsh'
const root = new URL('..', import.meta.url).pathname
const out = `${root}.cache/smoke/tools.mjs`
process.env.DSH_HOME = await mkdtemp(join(tmpdir(), 'wdw-tools-'))

await build({
  absWorkingDir: root,
  stdin: {
    contents: "export * from './packages/plugin/src/host/maps.ts'\n"
      + "export * from './packages/plugin/src/host/service.ts'\n"
      + "export * from './packages/plugin/src/host/tools.ts'\n",
    resolveDir: root,
    loader: 'ts',
  },
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  // The real DSH package stays outside the bundle, so its own dependencies
  // resolve inside that installation.
  plugins: [{
    name: 'dsh-tools',
    setup(build) {
      build.onResolve({ filter: /^@deepseek-ai\/dsh-tools$/ }, () => ({
        path: pathToFileURL(join(dshRoot, 'node_modules/@deepseek-ai/dsh-tools/lib/index.js')).href,
        external: true,
      }))
    },
  }],
  logLevel: 'silent',
})

const { MapService, MapStore, mapTool, playtestTool, storyTool, userMapsDir } = await import(pathToFileURL(out).href)
const service = new MapService(new MapStore(`${root}packages/plugin/maps`, userMapsDir()))
const map = mapTool(service)
const story = storyTool(service)
const play = playtestTool(service)

/** Run a tool the way the pipeline does, and keep its value lossless. */
async function call(tool, args) {
  const value = await tool.execute(args, {})
  assert.deepEqual(JSON.parse(JSON.stringify(value)), value, `${tool.name} returned a value that is not plain JSON`)
  const text = tool.output.render(args, value).map(block => block.text).join('\n')
  const meta = tool.output.presentationMeta?.(args, value)
  return { value, text, meta }
}

assert.deepEqual([map.name, story.name, play.name], ['wdw_map', 'wdw_story', 'wdw_playtest'])

// The argument schema is enforced before a tool runs.
await assert.rejects(() => map.execute({ action: 'explode' }, {}), /invalid arguments/)
await assert.rejects(() => map.execute({ action: 'create', map_id: 'x', brief: { name: { zh: 'x' }, theme: 'lava' } }, {}), /invalid arguments/)

// 1. The shipped map is listed and cannot be written.
const listed = await call(map, { action: 'list' })
assert.ok(listed.value.maps.some(entry => entry.id === 'demo-lighthouse' && entry.source === 'bundled'))
const refused = await call(map, { action: 'patch', map_id: 'demo-lighthouse', ops: [{ op: 'set', path: 'map.name.zh', value: '改' }] })
assert.equal(refused.value.ok, false)
assert.match(refused.value.error, /ships with the plugin/)

// 2. A brief becomes a valid map on disk.
const created = await call(map, {
  action: 'create',
  map_id: 'smoke-map',
  brief: { name: { zh: '冒烟地图', en: 'Smoke Map' }, theme: 'harbor', areas: 3, bosses: 2, difficulty: 'normal', seed: 7 },
})
assert.equal(created.value.ok, true, created.text)
assert.deepEqual(created.value.problems, [])
assert.equal(created.value.valid, true)
assert.equal(created.meta.kind, 'wdw-map-card')
assert.equal(created.meta.preview.w, created.value.files.map.size.w)
assert.match(created.text, /saved/)

// 3. The same id cannot be created twice, and the list now shows it.
const again = await call(map, { action: 'create', map_id: 'smoke-map', brief: { name: { zh: 'x' } } })
assert.equal(again.value.ok, false)
assert.match(again.value.error, /already exists/)
const listedAfter = await call(map, { action: 'list' })
assert.ok(listedAfter.value.maps.some(entry => entry.id === 'smoke-map' && entry.source === 'user'))

// 4. Edits go through patch, and a bad path leaves the map alone.
const patched = await call(map, { action: 'patch', map_id: 'smoke-map', ops: [{ op: 'set', path: 'defs.units."unit.guard".stats.hp', value: 80 }] })
assert.equal(patched.value.ok, true, patched.text)
const read = await call(map, { action: 'read', map_id: 'smoke-map' })
assert.equal(read.value.files.defs.units['unit.guard'].stats.hp, 80)
const broken = await call(map, { action: 'patch', map_id: 'smoke-map', ops: [{ op: 'set', path: 'entities.units.nobody.x', value: 1 }] })
assert.equal(broken.value.ok, false)
const afterBroken = await call(map, { action: 'read', map_id: 'smoke-map' })
assert.equal(afterBroken.value.files.defs.units['unit.guard'].stats.hp, 80)

// 5. Story edits are the same patch, scoped to the story files.
const storyPatch = await call(story, {
  map_id: 'smoke-map',
  action: 'patch',
  ops: [{ op: 'set', path: 'quests.quests."q.area-0".name.zh', value: '第一区' }],
})
assert.equal(storyPatch.value.ok, true, storyPatch.text)
const storyRead = await call(story, { map_id: 'smoke-map', action: 'read', part: 'quests' })
assert.equal(storyRead.value.story.quests.quests['q.area-0'].name.zh, '第一区')
const outOfScope = await call(story, { map_id: 'smoke-map', action: 'patch', ops: [{ op: 'set', path: 'entities.units."u.guide".x', value: 1 }] })
assert.equal(outOfScope.value.ok, false)
assert.match(outOfScope.value.error, /not a story path/)

// 6. The headless run plays the map to the end.
const played = await call(play, { map_id: 'smoke-map', max_minutes: 10 })
assert.equal(played.value.ok, true, played.text)
assert.equal(played.value.report.winnable, true, played.text)
assert.equal(played.meta.winnable, true)

// 7. Validate and preview agree with the files on disk.
const validated = await call(map, { action: 'validate', map_id: 'smoke-map' })
assert.equal(validated.value.valid, true)
const preview = await call(map, { action: 'render_preview', map_id: 'smoke-map' })
assert.equal(preview.value.preview.ground.length, preview.value.preview.w * preview.value.preview.h)

await rm(process.env.DSH_HOME, { recursive: true, force: true })
console.log(`m3-tools-smoke: ok (won in ${played.value.report.seconds}s, ${played.value.report.kills.length} kills)`)
