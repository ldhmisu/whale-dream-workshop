/**
 * Headless check of the page's own room session: the client code that joins a
 * room and rebuilds what the room sends. Run with `node scripts/lan-client.mjs`.
 */
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { connect, createServer } from 'node:net'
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
const source = {
  read: async id => (id === MAP_ID ? files : null),
  list: async () => [{ id: MAP_ID, name: files.map.name, source: 'bundled', w: files.map.size.w, h: files.map.size.h }],
}

const session = new RoomSession({
  version: 'test',
  maxPeers: 4,
  source,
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

// The page's own socket reaches the room on loopback, so no Host relay is
// needed; a relay is asked for only when a wire is cut, and there is no Host here.
const link = { claimRelay: () => {}, send: () => false }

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
const target = { x: 6 * 256 + 128, y: 10 * 256 + 128 }
// Stand in for the view, which draws the predicted hero every frame.
const drawing = setInterval(() => { host.predict(50) }, 50)
host.send({ t: 'move', actor: hero, x: 6, y: 10 })

// 4. The hero is drawn walking at once, before the room could have answered.
const drawn = host.predict(100)
assert.ok(drawn !== null, 'the walk is predicted without waiting for the room')
assert.equal(drawn.id, hero)
assert.ok(drawn.x !== before.x || drawn.y !== before.y, 'the predicted hero has already moved')

await until(host, () => {
  const now = host.snapshot().entities.find(entity => entity.id === hero)
  if (now.x === before.x && now.y === before.y) return false
  // The walk stays predicted while the room's hero is still on its way, and never behind it.
  const drawn = host.predict(0)
  assert.ok(drawn !== null, 'the walk is still predicted while the hero walks')
  assert.ok(drawn.x >= now.x, 'the predicted hero is never behind the room')
  return true
}, 'the hero to walk')

// 5. Neither page ever rebuilt a world the room does not see.
await sleep(600)
assert.equal(host.failure(), null, 'the host rebuilt every snapshot exactly')
assert.equal(guest.failure(), null, 'the guest rebuilt every snapshot exactly')
assert.equal(host.status(), 'playing')
assert.deepEqual(
  host.snapshot().entities.map(entity => entity.id).sort(),
  guest.snapshot().entities.map(entity => entity.id).sort(),
)

// 6. The prediction ends when the room's hero gets there, and a walk the room
// would refuse is never predicted.
await until(host, () => {
  const now = host.snapshot().entities.find(entity => entity.id === hero)
  return now.x === target.x && now.y === target.y
}, 'the hero to arrive')
await until(host, () => host.predict(0) === null, 'the prediction to end once the room caught up')
clearInterval(drawing)
const map = host.map()
const blocked = map.block.findIndex(value => value !== 0)
assert.ok(blocked >= 0, 'the map has a blocked tile')
host.send({ t: 'move', actor: hero, x: blocked % map.w, y: Math.floor(blocked / map.w) })
assert.equal(host.predict(100), null, 'a walk the room would refuse is not predicted')

// 7. The host ends the game and both pages are back in the lobby.
host.stop()
await until(guest, () => guest.status() === 'lobby', 'the guest to be back in the lobby')
assert.equal(guest.map(), null)
assert.equal(guest.snapshot(), null)

host.leave()
guest.leave()
await room.stop()

// 8. A page whose connection drops takes its seat back; one that never comes
// back loses it; and a stranger is turned away and not retried.
const seatSession = new RoomSession({ version: 'test', maxPeers: 4, graceMs: 1500, source, onChange: () => {} })
const seatRoom = new LanRoom({ host: '127.0.0.1', port: 0, maxPeers: 4, session: seatSession, onChange: () => {} })
const seatStarted = await seatRoom.start()
const wireA = await makeWire(seatStarted.port)
const wireB = await makeWire(seatStarted.port)
const a = createNetSession(link, roomAt(wireA.port, seatStarted.code), 'a')
const b = createNetSession(link, roomAt(wireB.port, seatStarted.code), 'b')
await until(a, () => a.status() === 'lobby', 'the first page to reach the lobby')
await until(b, () => b.status() === 'lobby', 'the second page to reach the lobby')
b.setReady(true)
await until(a, () => a.lobby().peers.every(peer => peer.host || peer.ready), 'the second page to be ready')
a.start()
await until(b, () => b.status() === 'playing', 'both pages to play')
await until(a, () => a.snapshot() !== null, 'the first page to see the world')
const seatA = a.peerId()
const seatB = b.peerId()
const heroA = a.snapshot().hero
const mapA = a.map()
const tickA = a.snapshot().tick

// The wire to the first page is cut; the room keeps its seat and its hero.
wireA.cut()
await until(a, () => a.reconnecting(), 'the first page to notice the drop')
assert.equal(a.status(), 'playing', 'the game stays on screen while the page reconnects')
assert.equal(a.predict(50), null, 'nothing is predicted while the room cannot hear the page')
await until(a, () => !a.reconnecting() && a.snapshot() !== null && a.snapshot().tick > tickA, 'the first page to take its seat back', 8000)
assert.equal(a.peerId(), seatA, 'the page is back in its own seat')
assert.equal(a.snapshot().hero, heroA, 'with its own hero')
assert.equal(a.map(), mapA, 'and the map it was already drawing')
assert.equal(a.failure(), null, 'the world it rebuilt is the world the room sees')

// The second page never comes back; once the room's grace runs out its seat is gone.
wireB.hold()
await until(a, () => !a.lobby().peers.some(peer => peer.id === seatB), 'the seat of the page that never returned to be given up', 8000)
assert.equal(a.lobby().peers.length, 1)

// A stranger cannot join a game in progress, and is not retried.
const stranger = createNetSession(link, roomAt(seatStarted.port, seatStarted.code), 'stranger')
await until(stranger, () => stranger.status() === 'closed', 'the stranger to be turned away')
assert.equal(stranger.reconnecting(), false, 'a page that never had a seat has nothing to retry for')
assert.ok(stranger.notice() !== null, 'the room says why')
await sleep(1500)
assert.equal(stranger.status(), 'closed', 'the stranger stays out')
assert.equal(a.lobby().peers.length, 1, 'and the room never admitted it')

a.leave()
b.leave()
stranger.leave()
await wireA.close()
await wireB.close()
await seatRoom.stop()
console.log('lan-client: ok')

/** A wire between one page and a room, which the test can cut and keep cut. */
async function makeWire(roomPort) {
  const wires = new Set()
  let open = true
  const cut = () => { for (const wire of [...wires]) wire.client.destroy() }
  const server = createServer(client => {
    if (!open) {
      client.destroy()
      return
    }
    const room = connect(roomPort, '127.0.0.1')
    const wire = { client, room }
    wires.add(wire)
    const end = () => {
      if (!wires.delete(wire)) return
      client.destroy()
      room.destroy()
    }
    client.on('error', end)
    room.on('error', end)
    client.on('close', end)
    room.on('close', end)
    client.pipe(room)
    room.pipe(client)
  })
  server.on('error', () => {})
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  return {
    port: address.port,
    /** Cut what is connected now; the page may still come back. */
    cut,
    /** Cut what is connected now and refuse everything after it. */
    hold() {
      open = false
      cut()
    },
    async close() {
      open = false
      cut()
      await new Promise(resolve => server.close(resolve))
    },
  }
}

function roomAt(port, code) {
  return `ws://127.0.0.1:${port}/wdw/room?code=${code}`
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
