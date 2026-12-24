/**
 * Headless check of the room session: admission, the lobby, the authoritative
 * simulation, delta snapshots, and a replay that must land on exactly the state
 * the room sent. Run with `node scripts/lan-sync.mjs`.
 */
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readMapFiles } from './map-files.mjs'

const root = new URL('..', import.meta.url).pathname
const out = `${root}.cache/smoke/session.mjs`
await build({
  absWorkingDir: root,
  stdin: {
    contents: "export * from './packages/server/src/index.ts'\nexport * from './packages/protocol/src/index.ts'\nexport * from './packages/sim/src/index.ts'\nexport * from './packages/mapkit/src/index.ts'\n",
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
const { LanRoom, RoomSession, PROTOCOL_VERSION, Simulation, checkMap, snapshotHash } = await import(pathToFileURL(out).href)
const { WebSocket } = await import('ws')

const MAP_ID = 'demo-lighthouse'
const files = await readMapFiles(MAP_ID)
const { map } = checkMap(files)
assert.ok(map !== null, 'the demo map passes validation')

/** Every command the room stepped the simulation with, by tick. */
const log = []
/** The hash the room sent for each tick. */
const sent = new Map()

let channel
const session = new RoomSession({
  version: 'test',
  maxPeers: 8,
  source: {
    read: async id => (id === MAP_ID ? files : null),
    list: async () => [{ id: MAP_ID, name: files.map.name, source: 'bundled', w: files.map.size.w, h: files.map.size.h }],
  },
  onChange: () => { channel?.publish() },
  onTick: (tick, commands) => { log.push({ tick, commands: [...commands] }) },
})
const room = new LanRoom({ host: '127.0.0.1', port: 0, maxPeers: 8, session, onChange: () => { channel?.publish() } })
const started = await room.start()
assert.equal(started.running, true)
const base = `ws://127.0.0.1:${started.port}/wdw/room`
const url = `${base}?code=${started.code}`

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

/** A peer that rebuilds what the room tells it, the way a page does. */
function open(address) {
  const socket = new WebSocket(address)
  const state = { socket, view: new Map(), tick: 0, status: 'playing', snaps: 0, fulls: 0, mismatches: 0, story: null, inbox: [], waiters: [], seen: [], counter: 0 }
  socket.on('message', (data) => {
    const message = JSON.parse(data.toString())
    // A sequence number, so a caller can wait for what comes after its own request.
    message.seq = ++state.counter
    state.seen.push(message.t === 'error' ? `error:${message.code}` : message.t)
    if (message.t === 'snap') {
      if (message.full !== undefined) {
        state.view.clear()
        for (const entity of message.full) state.view.set(entity.id, entity)
        state.fulls++
      } else {
        for (const entity of message.changed ?? []) state.view.set(entity.id, entity)
        for (const id of message.removed ?? []) state.view.delete(id)
      }
      if (message.story !== undefined) state.story = message.story
      state.tick = message.tick
      state.status = message.status
      state.snaps++
      if (snapshotHash({ tick: message.tick, status: message.status, entities: [...state.view.values()] }) !== message.hash) state.mismatches++
      if (!sent.has(message.tick)) sent.set(message.tick, message.hash)
    }
    const index = state.waiters.findIndex(waiter => waiter.match(message))
    if (index === -1) state.inbox.push(message)
    else state.waiters.splice(index, 1)[0].resolve(message)
  })
  state.opened = new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
    socket.once('unexpected-response', (_request, response) => reject(new Error(`status ${response.statusCode}`)))
  })
  state.send = (message) => socket.send(JSON.stringify(message))
  /** What `next` counts as "after now"; take it before sending the request. */
  state.mark = () => state.counter
  /** The next unread message that matches, or a failure after the timeout. */
  state.next = (match, after = 0, timeout = 3000) => new Promise((resolve, reject) => {
    const fits = message => message.seq > after && match(message)
    const index = state.inbox.findIndex(fits)
    if (index !== -1) return resolve(state.inbox.splice(index, 1)[0])
    const timer = setTimeout(() => reject(new Error(`timed out waiting for a message; this peer saw ${state.seen.join(' ')}`)), timeout)
    state.waiters.push({ match: fits, resolve: (message) => { clearTimeout(timer); resolve(message) } })
  })
  return state
}

const error = code => message => message.t === 'error' && message.code === code

// 1. The room code still gates admission, and nothing else is served.
await assert.rejects(open(`${base}?code=WRONG1`).opened, /status 403/)
await assert.rejects(open(base).opened, /status 403/)
assert.equal((await fetch(`http://127.0.0.1:${started.port}/`)).status, 404)

// 2. A peer has to say hello first, in the version the room speaks.
const rude = open(url)
await rude.opened
rude.send({ t: 'ping', id: 1 })
assert.equal((await rude.next(error('hello-first'))).code, 'hello-first')
const stale = open(url)
await stale.opened
stale.send({ t: 'hello', v: PROTOCOL_VERSION + 1, name: 'old' })
assert.equal((await stale.next(error('version'))).code, 'version')
await sleep(100)

// 3. Two peers join; the first one hosts.
const host = open(url)
await host.opened
host.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'host' })
const welcome = await host.next(message => message.t === 'welcome')
assert.equal(welcome.host, true)
assert.equal(welcome.v, PROTOCOL_VERSION)
assert.ok(welcome.token.length >= 16)
host.peerId = welcome.peerId

const guest = open(url)
await guest.opened
guest.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'guest' })
const guestWelcome = await guest.next(message => message.t === 'welcome')
assert.equal(guestWelcome.host, false)
guest.peerId = guestWelcome.peerId
assert.equal(guestWelcome.lobby.peers.length, 2)
assert.equal(guestWelcome.lobby.phase, 'lobby')
assert.equal(guestWelcome.lobby.mapId, MAP_ID)

// 4. Only the host starts, and only once everyone else is ready.
let mark = guest.mark()
guest.send({ t: 'start' })
await guest.next(error('not-host'), mark)
mark = host.mark()
host.send({ t: 'start' })
await host.next(error('not-ready'), mark)
mark = host.mark()
guest.send({ t: 'ready', ready: true })
const ready = await host.next(message => message.t === 'lobby' && message.lobby.peers.length === 2
  && message.lobby.peers.filter(peer => !peer.host).every(peer => peer.ready), mark)
assert.equal(ready.lobby.peers.length, 2)
mark = host.mark()
const guestMark = guest.mark()
host.send({ t: 'start' })

const start = await host.next(message => message.t === 'start', mark)
await guest.next(message => message.t === 'start', guestMark)
assert.equal(start.map.map.id, MAP_ID)
assert.equal(start.party.length, 2)
assert.notEqual(start.party[0].heroId, start.party[1].heroId)
const myHero = start.party.find(seat => seat.peerId === host.peerId).heroId
const otherHero = start.party.find(seat => seat.peerId === guest.peerId).heroId

// 5. The game runs, and both peers rebuild exactly what the room sees.
await host.next(message => message.t === 'snap')
await guest.next(message => message.t === 'snap')
const before = { ...host.view.get(myHero) }
host.send({ t: 'cmd', seq: 1, command: { t: 'move', actor: myHero, x: 6, y: 10 } })
guest.send({ t: 'cmd', seq: 1, command: { t: 'move', actor: otherHero, x: 5, y: 9 } })

// A peer may not command a hero that is not its own, nor send nonsense.
mark = host.mark()
host.send({ t: 'cmd', seq: 2, command: { t: 'move', actor: otherHero, x: 20, y: 3 } })
await host.next(error('not-your-hero'), mark)
mark = host.mark()
host.send({ t: 'cmd', seq: 3, command: { t: 'nonsense', actor: myHero } })
await host.next(error('bad-command'), mark)

await sleep(1500)
assert.ok(host.snaps > 10, `the room kept ticking (${host.snaps} snapshots)`)
assert.ok(host.fulls < host.snaps, 'changes were sent as deltas, not as whole pictures')
assert.equal(host.mismatches, 0, 'the host rebuilt every snapshot exactly')
assert.equal(guest.mismatches, 0, 'the guest rebuilt every snapshot exactly')
assert.equal(host.tick, guest.tick, 'both peers are on the same tick')
assert.deepEqual([...host.view.values()].map(entity => entity.id).sort(), [...guest.view.values()].map(entity => entity.id).sort())
const after = host.view.get(myHero)
assert.ok(after !== undefined && (after.x !== before.x || after.y !== before.y), 'the hero the host commands walked')

// 6. Replaying the room's own command log lands on the same state, tick for tick.
assert.ok(log.length > 10, 'the room recorded what it stepped with')
const replica = new Simulation(map, { party: [map.heroes[0], map.heroes[0]] })
let compared = 0
for (const entry of log) {
  assert.equal(replica.tick, entry.tick, 'the replay is on the same tick')
  replica.step(entry.commands)
  const expected = sent.get(replica.tick)
  if (expected === undefined) continue
  assert.equal(snapshotHash(replica.snapshot()), expected, `tick ${replica.tick} replays to what the room sent`)
  compared++
}
assert.ok(compared > 10, `the replay was compared against the room (${compared} ticks)`)

// 7. A stranger cannot walk into a game that is already running.
const stranger = open(url)
await stranger.opened
stranger.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'stranger' })
await stranger.next(error('in-progress'))

// 8. A peer that comes back with its token takes its seat and its hero back,
// and may number its commands from one again.
const back = open(url)
await back.opened
back.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'host', token: welcome.token })
const backWelcome = await back.next(message => message.t === 'welcome')
assert.equal(backWelcome.peerId, host.peerId, 'the same seat')
assert.equal(backWelcome.host, true)
const backStart = await back.next(message => message.t === 'start')
assert.equal(backStart.party.find(seat => seat.peerId === backWelcome.peerId).heroId, myHero, 'the same hero')
const firstBack = await back.next(message => message.t === 'snap')
assert.equal(firstBack.ack, 0, 'the room forgot the numbering of the page that was away')
mark = back.mark()
back.send({ t: 'cmd', seq: 1, command: { t: 'move', actor: myHero, x: 6, y: 10 } })
const settled = await back.next(message => message.t === 'snap' && message.ack === 1, mark)
assert.equal(settled.ack, 1, 'the room took a command numbered from one again')

// 9. The host ends the game and everyone is back in the lobby.
mark = guest.mark()
back.send({ t: 'stop' })
const lobby = await guest.next(message => message.t === 'lobby' && message.lobby.phase === 'lobby', mark)
assert.equal(lobby.lobby.peers.length, 2)
assert.equal(lobby.lobby.peers.every(peer => peer.heroId === null), true)

await room.stop()
for (const peer of [host, guest, stranger, rude, stale, back]) peer.socket.terminate()
console.log(`lan-sync: ok (${compared} ticks replayed, ${host.snaps} snapshots, ${host.fulls} of them full)`)
