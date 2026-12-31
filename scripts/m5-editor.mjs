/**
 * Headless check of the editor's channel to the Host: the same map service the
 * agent tools use, reached over /wdw/ws the way the 工坊 panel reaches it.
 * Run with `node scripts/m5-editor.mjs`.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const root = new URL('..', import.meta.url).pathname
const out = `${root}.cache/smoke/editor.mjs`
process.env.DSH_HOME = await mkdtemp(join(tmpdir(), 'wdw-editor-'))

await build({
  absWorkingDir: root,
  stdin: {
    contents: "export * from './packages/server/src/index.ts'\n"
      + "export * from './packages/protocol/src/index.ts'\n"
      + "export * from './src/host/maps.ts'\n"
      + "export * from './src/host/service.ts'\n"
      + "export { reachableFrom } from './packages/mapkit/src/index.ts'\n",
    resolveDir: root,
    loader: 'ts',
  },
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  banner: { js: "import { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);" },
  logLevel: 'silent',
})

const { LanRoom, PageChannel, RoomSession, PAGE_PATH, MapService, MapStore, pageEditor, userMapsDir, reachableFrom } = await import(pathToFileURL(out).href)
const { WebSocket } = await import('ws')

const store = new MapStore(`${root}maps`, userMapsDir())
const service = new MapService(store)
const session = new RoomSession({ version: 'test', maxPeers: 2, source: { read: async () => null, list: async () => [] }, onChange: () => {} })
const room = new LanRoom({ host: '127.0.0.1', port: 0, maxPeers: 2, session, onChange: () => {} })
const channel = new PageChannel(room, { read: id => store.read(id), list: () => store.list() }, pageEditor(store, service))

const hostServer = createServer()
hostServer.on('upgrade', (request, socket, head) => {
  if (new URL(request.url, 'http://host').pathname === PAGE_PATH) channel.upgrade(request, socket, head)
  else socket.destroy()
})
await new Promise(resolve => hostServer.listen(0, '127.0.0.1', resolve))

/** Open a page socket and collect its JSON messages. */
function open(url) {
  const socket = new WebSocket(url)
  const inbox = []
  const waiters = []
  const seen = []
  socket.on('message', (data) => {
    const message = JSON.parse(data.toString())
    seen.push(message.t)
    const index = waiters.findIndex(waiter => waiter.match(message))
    if (index === -1) inbox.push(message)
    else waiters.splice(index, 1)[0].resolve(message)
  })
  const next = (match, timeout = 5000) => new Promise((resolve, reject) => {
    const index = inbox.findIndex(match)
    if (index !== -1) return resolve(inbox.splice(index, 1)[0])
    const timer = setTimeout(() => reject(new Error(`timed out waiting for a message; this socket saw ${seen.join(' ')}`)), timeout)
    waiters.push({ match, resolve: (message) => { clearTimeout(timer); resolve(message) } })
  })
  const opened = new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  return { socket, inbox, next, opened, seen }
}

const page = open(`ws://127.0.0.1:${hostServer.address().port}${PAGE_PATH}`)
await page.opened
await page.next(message => message.t === 'hello')

let id = 1
const ask = async (message) => {
  const sent = { id: id++, ...message }
  page.socket.send(JSON.stringify(sent))
  return await page.next(answer => answer.id === sent.id, message.t === 'playtest' ? 60000 : 5000)
}

// 1. The dream book lists what this machine has, and a map can be read.
const listed = await ask({ t: 'maps' })
assert.ok(listed.maps.some(entry => entry.id === 'demo-lighthouse' && entry.source === 'bundled'))
const shipped = await ask({ t: 'map', map: 'demo-lighthouse' })
assert.equal(shipped.files.map.id, 'demo-lighthouse')
assert.match((await ask({ t: 'map', map: 'no-such-map' })).error, /no such map/)

// 2. A shipped map cannot be edited through the page either.
const refused = await ask({ t: 'edit', map: 'demo-lighthouse', ops: [{ op: 'set', path: 'map.name.zh', value: '改' }] })
assert.equal(refused.files, undefined)
assert.match(refused.error, /ships with the plugin/)

// 3. A brief becomes a valid map, and the answer carries the validator's verdict.
const created = await ask({ t: 'create', brief: { id: 'editor-map', name: { zh: '编辑器地图', en: 'Editor map' }, theme: 'harbor', difficulty: 'easy' } })
assert.equal(created.error, undefined, created.error)
assert.deepEqual(created.problems, [])
assert.equal(created.files.map.id, 'editor-map')
assert.deepEqual((await ask({ t: 'check', map: 'editor-map' })).problems, [])
const twice = await ask({ t: 'create', brief: { id: 'editor-map', name: { zh: 'again' } } })
assert.match(twice.error, /already exists/)
assert.match((await ask({ t: 'create', brief: { name: { zh: 'no id' } } })).error, /cannot build a map/)

// 4. Edits are applied and saved; a bad one leaves the files alone.
const edited = await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'set', path: 'map.name.zh', value: '改名' }, { op: 'set', path: 'defs.units."unit.guard".stats.hp', value: 80 }] })
assert.equal(edited.error, undefined, edited.error)
assert.equal(edited.files.map.name.zh, '改名')
const broken = await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'set', path: 'entities.units.nobody.x', value: 1 }] })
assert.equal(broken.files, undefined)
assert.ok(broken.error.length > 0)
const reread = await ask({ t: 'map', map: 'editor-map' })
assert.equal(reread.files.map.name.zh, '改名')
assert.equal(reread.files.defs.units['unit.guard'].stats.hp, 80)
assert.match((await ask({ t: 'edit', map: 'editor-map', ops: 'nonsense' })).error, /cannot edit maps/)
assert.match((await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'move', path: 'map.name.zh', value: 1 }] })).error, /cannot edit maps/)
assert.equal((await ask({ t: 'map', map: 'editor-map' })).files.defs.units['unit.guard'].stats.hp, 80)

// 5. The brush and property edits the panel sends: whole terrain rows, spawns, regions, rules.
const fresh = (await ask({ t: 'map', map: 'editor-map' })).files
const { w, h } = fresh.map.size
const walls = []
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fresh.terrain.block[y][x] === '1') walls.push([x, y])
assert.ok(walls.length >= 2, 'the scaffold has walls to paint')
const cell = (rows, y, x, value) => rows[y].slice(0, x) + value + rows[y].slice(x + 1)
const [[hx, hy], [bx, by]] = walls
const char = Object.keys(fresh.terrain.legend).sort()[0]
const painted = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'set', path: 'terrain.ground.0', value: cell(fresh.terrain.ground, 0, 0, char) },
    { op: 'set', path: `terrain.height.${hy}`, value: cell(fresh.terrain.height, hy, hx, '9') },
    { op: 'set', path: `terrain.block.${by}`, value: cell(fresh.terrain.block, by, bx, '0') },
  ],
})
assert.equal(painted.error, undefined, painted.error)
assert.deepEqual(painted.problems, [])
assert.equal(painted.files.terrain.ground[0][0], char)
assert.equal(painted.files.terrain.height[hy][hx], '9')
assert.equal(painted.files.terrain.block[by][bx], '0')

const start = fresh.map.spawns[0]
const taken = new Set([
  ...Object.values(fresh.entities.units), ...Object.values(fresh.entities.items), ...Object.values(fresh.entities.structures),
].map(placed => `${placed.x},${placed.y}`))
const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  .map(([dx, dy]) => [start.x + dx, start.y + dy])
  .find(([x, y]) => x >= 0 && y >= 0 && x < w && y < h
    && painted.files.terrain.block[y][x] === '0'
    && !taken.has(`${x},${y}`)
    && Math.abs(Number(painted.files.terrain.height[y][x]) - Number(painted.files.terrain.height[start.y][start.x])) <= 1)
assert.ok(beside, 'the spawn has a free tile beside it')
const spawned = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'map.spawns', value: [...fresh.map.spawns, { id: 'spawn-2', x: beside[0], y: beside[1] }] }],
})
assert.equal(spawned.error, undefined, spawned.error)
assert.deepEqual(spawned.problems, [])
assert.equal(spawned.files.map.spawns.length, 2)

const regioned = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'entities.regions', value: { ...fresh.entities.regions, 'r.test': { rect: [0, 0, 1, 1] } } }],
})
assert.equal(regioned.error, undefined, regioned.error)
assert.deepEqual(regioned.problems, [])
assert.deepEqual(regioned.files.entities.regions['r.test'].rect, [0, 0, 1, 1])

const ruled = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'map.rules.win', value: { kind: 'kill', tag: 'boss-1' } }],
})
assert.equal(ruled.error, undefined, ruled.error)
assert.deepEqual(ruled.problems, [])
assert.equal(ruled.files.map.rules.win.kind, 'kill')

// 6. Placing, moving and tuning entities: the paths the entity panel sends.
/** Tags a trigger removes, so their structures do not count as walls, as the validator judges it. */
const removedTags = files => new Set((files.triggers?.triggers ?? [])
  .flatMap(trigger => trigger.actions.filter(action => action.kind === 'remove').map(action => action.tag)))

const gridOf = (files, extra) => {
  const { w, h } = files.map.size
  const block = Uint8Array.from([...files.terrain.block].flatMap(row => [...row].map(char => (char === '1' ? 1 : 0))))
  const height = Uint8Array.from([...files.terrain.height].flatMap(row => [...row].map(Number)))
  const removed = removedTags(files)
  for (const structure of Object.values(files.entities.structures)) {
    if (structure.tag?.some(tag => removed.has(tag))) continue
    block[structure.y * w + structure.x] = 1
  }
  if (extra !== undefined) block[extra.y * w + extra.x] = 1
  return { w, h, block, height }
}

const reachOf = (files, extra) => {
  const { w } = files.map.size
  const first = files.map.spawns[0]
  return reachableFrom(gridOf(files, extra), first.y * w + first.x)
}

const touchesAt = (seen, x, y, w, h) => {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      if (seen[ny * w + nx] === 1) return true
    }
  }
  return false
}

/** Whether a structure standing here walls nothing off. */
const keepsReachable = (files, at) => {
  const { w, h } = files.map.size
  const seen = reachOf(files, at)
  for (const spawn of files.map.spawns) if (seen[spawn.y * w + spawn.x] !== 1) return false
  for (const unit of Object.values(files.entities.units)) if (!touchesAt(seen, unit.x, unit.y, w, h)) return false
  for (const item of Object.values(files.entities.items)) if (!touchesAt(seen, item.x, item.y, w, h)) return false
  for (const region of Object.values(files.entities.regions)) {
    const [x0, y0, x1, y1] = region.rect
    let hit = false
    for (let y = y0; y <= y1 && !hit; y++) {
      for (let x = x0; x <= x1; x++) if (seen[y * w + x] === 1) { hit = true; break }
    }
    if (!hit) return false
  }
  return true
}

/** Open floor the party can walk to and nothing stands on yet. */
const freeSpots = files => {
  const { w, h } = files.map.size
  const seen = reachOf(files)
  const occupied = new Set([
    ...files.map.spawns, ...Object.values(files.entities.units),
    ...Object.values(files.entities.items), ...Object.values(files.entities.structures),
  ].map(entry => entry.y * w + entry.x))
  const spots = []
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (seen[y * w + x] !== 1 || occupied.has(y * w + x)) continue
      let clear = true
      for (let dy = -1; dy <= 1 && clear; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue
          if (files.terrain.block[y + dy][x + dx] === '1') { clear = false; break }
        }
      }
      if (clear) spots.push([x, y])
    }
  }
  return spots
}

const before = (await ask({ t: 'map', map: 'editor-map' })).files
const [unitAt, itemAt] = freeSpots(before)
assert.ok(unitAt && itemAt, 'the scaffold has open floor to build on')
const added = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'set', path: 'entities.units."u.new-1"', value: { def: 'unit.apprentice', x: unitAt[0], y: unitAt[1] } },
    { op: 'set', path: 'entities.items."i.new-1"', value: { def: 'item.potion', x: itemAt[0], y: itemAt[1], count: 2 } },
  ],
})
assert.equal(added.error, undefined, added.error)
assert.deepEqual(added.problems, [])
assert.equal(added.files.entities.units['u.new-1'].def, 'unit.apprentice')
assert.equal(added.files.entities.items['i.new-1'].count, 2)

const after = (await ask({ t: 'map', map: 'editor-map' })).files
const gateAt = freeSpots(after).find(([x, y]) => keepsReachable(after, { x, y }))
assert.ok(gateAt, 'there is a tile where a gate walls nothing off')
const gated = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'entities.structures."s.new-1"', value: { def: 'struct.gate', x: gateAt[0], y: gateAt[1] } }],
})
assert.equal(gated.error, undefined, gated.error)
assert.deepEqual(gated.problems, [])
assert.equal(gated.files.entities.structures['s.new-1'].def, 'struct.gate')

const moveTo = freeSpots(gated.files).find(([x, y]) => x !== unitAt[0] || y !== unitAt[1])
const tuned = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'set', path: 'entities.units."u.new-1".x', value: moveTo[0] },
    { op: 'set', path: 'entities.units."u.new-1".y', value: moveTo[1] },
    { op: 'set', path: 'entities.units."u.new-1".level', value: 3 },
    { op: 'set', path: 'entities.units."u.new-1".mods', value: { hp: 40 } },
    { op: 'set', path: 'entities.units."u.new-1".tag', value: ['guide-2'] },
    { op: 'set', path: 'entities.units."u.new-1".facing', value: 'n' },
    { op: 'set', path: 'entities.units."u.new-1".dialogue', value: 'd.intro' },
    { op: 'set', path: 'entities.units."u.new-1".dormant', value: true },
    { op: 'set', path: 'defs.units."unit.apprentice".stats.hp', value: 70 },
    { op: 'set', path: 'defs.items."item.blade".equip.atk', value: 6 },
  ],
})
assert.equal(tuned.error, undefined, tuned.error)
assert.deepEqual(tuned.problems, [])
const tunedUnit = tuned.files.entities.units['u.new-1']
assert.deepEqual([tunedUnit.x, tunedUnit.y], moveTo)
assert.equal(tunedUnit.level, 3)
assert.equal(tunedUnit.mods.hp, 40)
assert.deepEqual(tunedUnit.tag, ['guide-2'])
assert.equal(tunedUnit.dormant, true)
assert.equal(tuned.files.defs.units['unit.apprentice'].stats.hp, 70)
assert.equal(tuned.files.defs.items['item.blade'].equip.atk, 6)

// Removing what is not there fails, and leaves the files alone.
const missing = await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'remove', path: 'entities.units."u.new-1".mods.def' }] })
assert.equal(missing.files, undefined)
assert.ok(missing.error.length > 0)

// A unit on a wall is a problem the panel shows, not a patch that is refused.
const walledAt = []
for (let y = 0; y < tuned.files.map.size.h && walledAt.length === 0; y++) {
  for (let x = 0; x < tuned.files.map.size.w; x++) {
    if (tuned.files.terrain.block[y][x] === '1') { walledAt.push([x, y]); break }
  }
}
const walled = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'entities.units."u.new-2"', value: { def: 'unit.slime', x: walledAt[0][0], y: walledAt[0][1] } }],
})
assert.equal(walled.error, undefined, walled.error)
assert.ok(walled.problems.some(problem => /cannot stand on/.test(problem)), walled.problems.join('; '))
const healed = await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'remove', path: 'entities.units."u.new-2"' }] })
assert.equal(healed.error, undefined, healed.error)
assert.deepEqual(healed.problems, [])

const dropped = await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'remove', path: 'entities.items."i.new-1"' }] })
assert.equal(dropped.error, undefined, dropped.error)
assert.deepEqual(dropped.problems, [])
assert.equal(dropped.files.entities.items['i.new-1'], undefined)

// 7. The trigger form's paths: append a trigger, then edit its id, event, conditions and actions.
const story = (await ask({ t: 'map', map: 'editor-map' })).files
const triggerAt = story.triggers.triggers.length
const appended = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{
    op: 'set',
    path: `triggers.triggers.${triggerAt}`,
    value: { id: 't.new-1', event: { kind: 'start' }, actions: [{ kind: 'flag', flag: '', value: true }] },
  }],
})
assert.equal(appended.error, undefined, appended.error)
assert.equal(appended.files.triggers.triggers.length, triggerAt + 1)
assert.ok(appended.problems.some(problem => /sets a flag without a name/.test(problem)), appended.problems.join('; '))

const filled = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'set', path: `triggers.triggers.${triggerAt}.id`, value: 't.met' },
    { op: 'set', path: `triggers.triggers.${triggerAt}.event`, value: { kind: 'kill', tag: 'a0-guard' } },
    { op: 'set', path: `triggers.triggers.${triggerAt}.actions.0`, value: { kind: 'flag', flag: 'met', value: true } },
    { op: 'set', path: `triggers.triggers.${triggerAt}.when`, value: [{ kind: 'flag', flag: 'met' }] },
  ],
})
assert.equal(filled.error, undefined, filled.error)
assert.deepEqual(filled.problems, [])
assert.equal(filled.files.triggers.triggers[triggerAt].id, 't.met')
assert.equal(filled.files.triggers.triggers[triggerAt].event.tag, 'a0-guard')

const grown = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'set', path: `triggers.triggers.${triggerAt}.when.1`, value: { kind: 'dead', tag: 'boss-1' } },
    { op: 'set', path: `triggers.triggers.${triggerAt}.actions.1`, value: { kind: 'give', item: 'item.potion', count: 2 } },
  ],
})
assert.equal(grown.error, undefined, grown.error)
assert.deepEqual(grown.problems, [])
assert.equal(grown.files.triggers.triggers[triggerAt].when.length, 2)
assert.equal(grown.files.triggers.triggers[triggerAt].actions[1].count, 2)

const thinned = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'remove', path: `triggers.triggers.${triggerAt}.when.0` },
    { op: 'remove', path: `triggers.triggers.${triggerAt}.actions.1` },
  ],
})
assert.equal(thinned.error, undefined, thinned.error)
assert.deepEqual(thinned.problems, [])
assert.equal(thinned.files.triggers.triggers[triggerAt].when.length, 1)
assert.equal(thinned.files.triggers.triggers[triggerAt].actions.length, 1)

const bare = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'remove', path: `triggers.triggers.${triggerAt}.when` }],
})
assert.equal(bare.error, undefined, bare.error)
assert.deepEqual(bare.problems, [])
assert.equal(bare.files.triggers.triggers[triggerAt].when, undefined)

// A trigger that can wake itself is a problem the panel shows, not a patch that is refused.
const looped = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{
    op: 'set',
    path: `triggers.triggers.${triggerAt}`,
    value: {
      id: 't.loop',
      event: { kind: 'quest', quest: 'q.area-0', state: 'active' },
      actions: [{ kind: 'quest', quest: 'q.area-0', state: 'active' }],
    },
  }],
})
assert.equal(looped.error, undefined, looped.error)
assert.ok(looped.problems.some(problem => /can loop forever/.test(problem)), looped.problems.join('; '))

const untriggered = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'remove', path: `triggers.triggers.${triggerAt}` }],
})
assert.equal(untriggered.error, undefined, untriggered.error)
assert.deepEqual(untriggered.problems, [])
assert.equal(untriggered.files.triggers.triggers.length, triggerAt)

// 8. The dialogue form's paths: a dialogue, its nodes, and their options and actions.
const opened = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'dialogues.dialogues."d.test"', value: { nodes: { start: { text: {} } } } }],
})
assert.equal(opened.error, undefined, opened.error)
assert.deepEqual(opened.problems, [])

const spoken = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'set', path: 'dialogues.dialogues."d.test".nodes."start".text', value: { zh: '你好', en: 'Hello' } },
    { op: 'set', path: 'dialogues.dialogues."d.test".nodes."start".speaker', value: 'u.guide' },
    { op: 'set', path: 'dialogues.dialogues."d.test".nodes."n1"', value: { text: { zh: '再见' } } },
    { op: 'set', path: 'dialogues.dialogues."d.test".nodes."start".options', value: [{ text: { zh: '走' }, next: 'n1' }] },
    { op: 'set', path: 'dialogues.dialogues."d.test".nodes."start".options.0.actions', value: [{ kind: 'give', item: 'item.potion', count: 1 }] },
    { op: 'set', path: 'dialogues.dialogues."d.test".nodes."n1".actions', value: [{ kind: 'flag', flag: 'talked', value: true }] },
  ],
})
assert.equal(spoken.error, undefined, spoken.error)
assert.deepEqual(spoken.problems, [])
assert.equal(spoken.files.dialogues.dialogues['d.test'].nodes.start.text.zh, '你好')
assert.equal(spoken.files.dialogues.dialogues['d.test'].nodes.start.options[0].actions[0].count, 1)

const second = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'dialogues.dialogues."d.test".nodes."start".options.1', value: { text: { zh: '留' } } }],
})
assert.equal(second.error, undefined, second.error)
assert.deepEqual(second.problems, [])
assert.equal(second.files.dialogues.dialogues['d.test'].nodes.start.options.length, 2)

// An option that leads nowhere is a problem the panel shows, not a patch that is refused.
const dangling = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'set', path: 'dialogues.dialogues."d.test".nodes."start".options.1.next', value: 'n9' }],
})
assert.equal(dangling.error, undefined, dangling.error)
assert.ok(dangling.problems.some(problem => /leads to unknown node/.test(problem)), dangling.problems.join('; '))
const mended = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'remove', path: 'dialogues.dialogues."d.test".nodes."start".options.1.next' }],
})
assert.equal(mended.error, undefined, mended.error)
assert.deepEqual(mended.problems, [])

// Deleting the start node moves the start to a node that is left.
const unstarted = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [
    { op: 'remove', path: 'dialogues.dialogues."d.test".nodes."start".options.0.next' },
    { op: 'set', path: 'dialogues.dialogues."d.test".start', value: 'n1' },
    { op: 'remove', path: 'dialogues.dialogues."d.test".nodes."start"' },
  ],
})
assert.equal(unstarted.error, undefined, unstarted.error)
assert.deepEqual(unstarted.problems, [])
assert.equal(unstarted.files.dialogues.dialogues['d.test'].start, 'n1')

const closed = await ask({
  t: 'edit',
  map: 'editor-map',
  ops: [{ op: 'remove', path: 'dialogues.dialogues."d.test"' }],
})
assert.equal(closed.error, undefined, closed.error)
assert.deepEqual(closed.problems, [])
assert.equal(closed.files.dialogues.dialogues['d.test'], undefined)

// 9. The page hears about a map that changes on disk, whoever wrote it.
page.socket.send(JSON.stringify({ t: 'watch', map: 'editor-map' }))
await new Promise(resolve => setTimeout(resolve, 200))
const mapFile = join(userMapsDir(), 'editor-map', 'map.json')
const onDisk = JSON.parse(await readFile(mapFile, 'utf8'))
onDisk.name.zh = '磁盘上改的'
await writeFile(mapFile, `${JSON.stringify(onDisk, null, 2)}\n`, 'utf8')
assert.equal((await page.next(message => message.t === 'changed')).map, 'editor-map')
await ask({ t: 'edit', map: 'editor-map', ops: [{ op: 'set', path: 'map.name.zh', value: '通道上改的' }] })
await page.next(message => message.t === 'changed')
assert.equal((await ask({ t: 'map', map: 'editor-map' })).files.map.name.zh, '通道上改的')

// 10. The headless run plays the map to the end.
const played = await ask({ t: 'playtest', map: 'editor-map', maxMinutes: 10 })
assert.equal(played.error, undefined, played.error)
assert.equal(played.report.winnable, true)

// 11. Stopping the watch stops the notices.
page.socket.send(JSON.stringify({ t: 'unwatch' }))
await new Promise(resolve => setTimeout(resolve, 200))
page.inbox.length = 0
onDisk.name.zh = '没人听'
await writeFile(mapFile, `${JSON.stringify(onDisk, null, 2)}\n`, 'utf8')
await new Promise(resolve => setTimeout(resolve, 400))
assert.deepEqual(page.inbox.filter(message => message.t === 'changed'), [])

await channel.close()
await new Promise(resolve => hostServer.close(resolve))
await rm(process.env.DSH_HOME, { recursive: true, force: true })
console.log(`m5-editor: ok (won in ${played.report.seconds}s, ${played.report.kills.length} kills)`)
