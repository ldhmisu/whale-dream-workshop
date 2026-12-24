/**
 * Headless check of the page's own room session: the client code that joins a
 * room and rebuilds what the room sends. Run with `node scripts/lan-client.mjs`.
 */
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readMapFiles } from './map-files.mjs'

const root = new URL('..', import.meta.url).pathname
const out = `${root}.cache/smoke/client.mjs`
await build({
  absWorkingDir: root,
  stdin: {
    contents: "export * from './packages/client/src/net-session.ts'\nexport * from './packages/server/src/index.ts'\nexport * from './packages/protocol/src/index.ts'\n",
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
const { createNetSession, LanRoom, RoomSession } = await import(pathToFileURL(out).href)

const MAP_ID = 'demo-lighthouse'
const files = await readMapFiles(MAP_ID)

const session = new RoomSession({
  version: 'test',
  maxPeers: 4,
  source: {
    read: async id => (id === MAP_ID ? files : null),
    list: async () => [{ id: MAP_ID, name: files.map.name, source: 'bundled', w: files.map.size.w, h: files.map.size.h }],
  },
  onChange: () => {},
})
const room = new LanRoom({ host: '127.0.0.1', port: 0, maxPeers: 4, session, onChange: () => {} })
const started = await room.start()
const url = `ws://127.0.0.1:${started.port}/wdw/room?code=${started.code}`

/** Wait until a page session reports what the test is looking for. */
function until(page, done, what, timeout = 3000) {
  return new Promise((resolve, reject) => {
    if (done()) return resolve()
    const timer = setTimeout(() => {
      off()
      reject(new Error(`timed out waiting for ${what}; this page is ${page.status()}`))
    }, timeout)
    const off = page.subscribe(() => {
      if (!done()) return
      clearTimeout(timer)
      off()
      resolve()
    })
  })
}

// The page's own socket reaches the room on loopback, so no Host relay is needed.
const link = {}

// 1. Two pages join; the first one hosts.
const host = createNetSession(link, url, 'host')
await until(host, () => host.status() === 'lobby', 'the host to reach the lobby')
assert.equal(host.host(), true)
const guest = createNetSession(link, url, 'guest')
await until(guest, () => guest.status() === 'lobby', 'the guest to reach the lobby')
assert.equal(guest.host(), false)
assert.equal(guest.lobby().peers.length, 2)
assert.equal(guest.transport(), 'direct')

// 2. Chat goes both ways.
host.say('hello')
await until(guest, () => guest.chat().length === 1, 'the message to arrive')
assert.deepEqual(
  { name: guest.chat()[0].name, mine: guest.chat()[0].mine, text: guest.chat()[0].text },
  { name: 'host', mine: false, text: 'hello' },
)

// 3. The host may only start once the guest is ready, and then both pages play.
host.start()
await sleep(150)
assert.equal(host.status(), 'lobby', 'the game waits for the guest')
guest.setReady(true)
await until(host, () => host.lobby().peers.every(peer => peer.host || peer.ready), 'the guest to be ready')
host.start()
await until(guest, () => guest.status() === 'playing', 'the guest to start playing')
await until(host, () => host.snapshot() !== null, 'the host to see the world')
await until(guest, () => guest.snapshot() !== null, 'the guest to see the world')
assert.equal(host.map().id, MAP_ID)
assert.equal(guest.map().id, MAP_ID)

const hero = host.snapshot().hero
assert.ok(hero > 0, 'the host commands a hero')
assert.equal(guest.snapshot().hero, guest.lobby().peers.find(peer => peer.id === guest.peerId()).heroId)
const before = host.snapshot().entities.find(entity => entity.id === hero)
host.send({ t: 'move', actor: hero, x: 6, y: 10 })
await until(host, () => {
  const now = host.snapshot().entities.find(entity => entity.id === hero)
  return now.x !== before.x || now.y !== before.y
}, 'the hero to walk')

// 4. Neither page ever rebuilt a world the room does not see.
await sleep(600)
assert.equal(host.failure(), null, 'the host rebuilt every snapshot exactly')
assert.equal(guest.failure(), null, 'the guest rebuilt every snapshot exactly')
assert.equal(host.status(), 'playing')
assert.deepEqual(
  host.snapshot().entities.map(entity => entity.id).sort(),
  guest.snapshot().entities.map(entity => entity.id).sort(),
)

// 5. The host ends the game and both pages are back in the lobby.
host.stop()
await until(guest, () => guest.status() === 'lobby', 'the guest to be back in the lobby')
assert.equal(guest.map(), null)
assert.equal(guest.snapshot(), null)

host.leave()
guest.leave()
await room.stop()
console.log('lan-client: ok')

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
