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
      + "export * from './src/host/service.ts'\n",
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

const { LanRoom, PageChannel, RoomSession, PAGE_PATH, MapService, MapStore, pageEditor, userMapsDir } = await import(pathToFileURL(out).href)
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

// 6. The page hears about a map that changes on disk, whoever wrote it.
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

// 7. The headless run plays the map to the end.
const played = await ask({ t: 'playtest', map: 'editor-map', maxMinutes: 10 })
assert.equal(played.error, undefined, played.error)
assert.equal(played.report.winnable, true)

// 8. Stopping the watch stops the notices.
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
