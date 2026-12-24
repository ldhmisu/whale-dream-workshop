/**
 * Soak test of a room with four peers: half an hour of play through a wire that
 * adds latency to everything and makes a share of it arrive late, the way a
 * lossy network does to a TCP stream. Every peer must rebuild exactly what the
 * room sees, tick for tick, and replaying the room's own command log must land
 * on the state it sent.
 *
 * Run with `node scripts/lan-soak.mjs`. WDW_SOAK_SECONDS shortens the run,
 * WDW_SOAK_LATENCY_MS is the delay of one direction (the round trip is twice
 * that) and WDW_SOAK_LOSS the share of what arrives late.
 */
import { build } from 'esbuild'
import { connect, createServer } from 'node:net'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readMapFiles } from './map-files.mjs'

const root = new URL('..', import.meta.url).pathname
const out = `${root}.cache/smoke/soak.mjs`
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

const SECONDS = Number(process.env.WDW_SOAK_SECONDS ?? 1800)
const LATENCY_MS = Number(process.env.WDW_SOAK_LATENCY_MS ?? 50)
const LOSS = Number(process.env.WDW_SOAK_LOSS ?? 0.02)
/** How much later a lost packet comes back than one that arrived. */
const RETRANSMIT_MS = 200
const PEERS = 4
const MAP_ID = 'demo-lighthouse'

const files = await readMapFiles(MAP_ID)
const { map } = checkMap(files)
assert.ok(map !== null, 'the demo map passes validation')

/** Every command the room stepped the simulation with, by tick. */
const log = []
/** The hash the room sent for each tick. */
const sent = new Map()

const session = new RoomSession({
  version: 'test',
  maxPeers: PEERS,
  source: {
    read: async id => (id === MAP_ID ? files : null),
    list: async () => [{ id: MAP_ID, name: files.map.name, source: 'bundled', w: files.map.size.w, h: files.map.size.h }],
  },
  onTick: (tick, commands) => { log.push({ tick, commands: [...commands] }) },
  onChange: () => {},
})
const room = new LanRoom({ host: '127.0.0.1', port: 0, maxPeers: PEERS, session, onChange: () => {} })
const started = await room.start()
assert.equal(started.running, true)

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * A wire to the room that delays everything and makes a share of it arrive
 * late. Nothing is dropped: a TCP stream has no gaps, it only waits. What
 * comes out comes out in the order it went in, which one timer per chunk
 * would not promise.
 */
function makeWire(targetPort) {
  const stats = { chunks: 0, dropped: 0, closes: 0, errors: 0 }
  const server = createServer(client => {
    const upstream = connect(targetPort, '127.0.0.1')
    const pipe = (from, to) => {
      const queue = []
      let timer = null
      let ended = false
      const flush = () => {
        timer = null
        const now = Date.now()
        while (queue.length > 0 && queue[0].at <= now) {
          const item = queue.shift()
          if (to.destroyed) stats.dropped++
          else to.write(item.chunk)
        }
        if (queue.length > 0) timer = setTimeout(flush, Math.max(1, queue[0].at - now))
        else if (ended) to.end()
      }
      from.on('data', chunk => {
        stats.chunks++
        const now = Date.now()
        const late = Math.random() < LOSS ? RETRANSMIT_MS : 0
        const last = queue.length > 0 ? queue[queue.length - 1].at : 0
        queue.push({ chunk, at: Math.max(last, now + LATENCY_MS + late) })
        if (timer === null) timer = setTimeout(flush, Math.max(1, queue[0].at - now))
      })
      from.on('end', () => {
        ended = true
        if (timer === null && queue.length === 0) to.end()
      })
      from.on('error', () => { stats.errors++; to.destroy() })
    }
    pipe(client, upstream)
    pipe(upstream, client)
    client.on('close', () => { stats.closes++; upstream.destroy() })
    upstream.on('close', () => { stats.closes++; client.destroy() })
  })
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({
      port: server.address().port,
      stats,
      close: () => new Promise(done => { server.close(() => done()) }),
    }))
  })
}

/** A peer that rebuilds what the room tells it, the way a page does. */
function open(address, name) {
  const state = {
    name,
    socket: null,
    token: null,
    peerId: null,
    heroId: 0,
    view: new Map(),
    story: { quests: [], dialogue: null },
    status: 'lobby',
    tick: 0,
    expected: null,
    snaps: 0,
    fulls: 0,
    mismatches: 0,
    gaps: 0,
    gapLog: [],
    reconnects: 0,
    lastSnapAt: 0,
    maxGapMs: 0,
    pending: [],
    latencies: [],
    inbox: [],
    waiters: [],
    counter: 0,
    seen: [],
    seq: 0,
    closed: false,
  }

  const receive = (message) => {
    message.seq = ++state.counter
    if (state.seen.length > 40) state.seen.shift()
    state.seen.push(message.t === 'error' ? `error:${message.code}` : message.t)
    if (message.t === 'welcome') {
      state.peerId = message.peerId
      state.token = message.token
    } else if (message.t === 'start') {
      // A page that took its seat back starts from the whole picture again.
      state.view = new Map()
      state.story = { quests: [], dialogue: null }
      state.expected = null
      state.pending = []
      state.heroId = message.party.find(seat => seat.peerId === state.peerId)?.heroId ?? 0
    } else if (message.t === 'snap') {
      const now = Date.now()
      if (state.lastSnapAt > 0) state.maxGapMs = Math.max(state.maxGapMs, now - state.lastSnapAt)
      state.lastSnapAt = now
      if (message.full !== undefined) {
        state.view = new Map(message.full.map(view => [view.id, view]))
        state.fulls++
      } else {
        for (const view of message.changed ?? []) state.view.set(view.id, view)
        for (const id of message.removed ?? []) state.view.delete(id)
      }
      if (message.story !== undefined) state.story = message.story
      if (state.expected !== null && message.tick !== state.expected) {
        state.gaps++
        if (state.gapLog.length < 5) state.gapLog.push(`wanted ${state.expected}, got ${message.tick}`)
      }
      state.expected = message.tick + 1
      state.tick = message.tick
      state.status = message.status
      state.snaps++
      const snapshot = {
        tick: message.tick,
        status: message.status,
        hero: state.heroId,
        entities: [...state.view.values()],
        events: message.events,
        story: state.story,
      }
      if (snapshotHash(snapshot) !== message.hash) state.mismatches++
      if (!sent.has(message.tick)) sent.set(message.tick, message.hash)
      while (state.pending.length > 0 && state.pending[0].seq <= message.ack) {
        state.latencies.push(now - state.pending.shift().sentAt)
      }
    }
    const index = state.waiters.findIndex(waiter => waiter.match(message))
    if (index !== -1) state.waiters.splice(index, 1)[0].resolve(message)
    // Half an hour of snapshots is not worth keeping; only what a caller may still ask for is.
    else if (message.t !== 'snap') state.inbox.push(message)
  }

  const connectOnce = () => new Promise(resolve => {
    const socket = new WebSocket(address)
    state.socket = socket
    socket.on('message', (data) => { receive(JSON.parse(data.toString())) })
    socket.on('close', () => {
      if (state.closed) return
      state.reconnects++
      setTimeout(() => { void connectOnce() }, 1000)
    })
    socket.on('error', () => { /* the close handler takes it from here */ })
    socket.once('open', () => {
      state.send({ t: 'hello', v: PROTOCOL_VERSION, name, ...(state.token === null ? {} : { token: state.token }) })
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })

  state.send = (message) => {
    if (state.socket !== null && state.socket.readyState === 1) state.socket.send(JSON.stringify(message))
  }
  state.command = (command) => {
    const seq = ++state.seq
    state.pending.push({ seq, sentAt: Date.now() })
    state.send({ t: 'cmd', seq, command })
  }
  /** The next unread message that matches, or a failure after the timeout. */
  state.next = (match, timeout = 5000) => new Promise((resolve, reject) => {
    const index = state.inbox.findIndex(message => match(message))
    if (index !== -1) return resolve(state.inbox.splice(index, 1)[0])
    const timer = setTimeout(() => reject(new Error(`${name} timed out waiting; it saw ${state.seen.slice(-12).join(' ')}`)), timeout)
    state.waiters.push({ match, resolve: (message) => { clearTimeout(timer); resolve(message) } })
  })
  state.stop = () => {
    state.closed = true
    state.socket?.terminate()
  }
  state.joined = (async () => {
    const opened = await connectOnce()
    assert.ok(opened, `${name} could not reach the room`)
    await state.next(message => message.t === 'welcome')
    return state
  })()
  return state
}

// 1. Four peers join through wires of their own; the first one hosts.
const wires = []
const peers = []
for (let index = 0; index < PEERS; index++) {
  const wire = await makeWire(started.port)
  wires.push(wire)
  const peer = open(`ws://127.0.0.1:${wire.port}/wdw/room?code=${started.code}`, `peer${index}`)
  peers.push(peer)
  await peer.joined
}
assert.equal(peers[0].peerId !== null, true)
for (const peer of peers.slice(1)) peer.send({ t: 'ready', ready: true })
await peers[0].next(message => message.t === 'lobby'
  && message.lobby.peers.length === PEERS
  && message.lobby.peers.filter(other => other.ready).length === PEERS - 1)
peers[0].send({ t: 'start' })
for (const peer of peers) await peer.next(message => message.t === 'start')
assert.equal(new Set(peers.map(peer => peer.heroId)).size, PEERS, 'every peer commands a hero of its own')

// 2. Half an hour of play: walking a patch of the map, mending, talking, and
//    fighting off whatever comes close. The party starts within sight of the
//    slimes, so a hero that never fought back would be dead before long and
//    the game would end before the clock does.
const spawn = map.spawns[0]
const walkable = []
for (let y = spawn.y - 2; y <= spawn.y + 2; y++) {
  for (let x = spawn.x - 3; x <= spawn.x - 1; x++) {
    if (map.block[y * map.w + x] === 0) walkable.push({ x, y })
  }
}
assert.ok(walkable.length > 0, 'there is ground to walk on')
/** The nearest hostile unit within eight tiles of this peer's hero, if any. */
const threat = (peer) => {
  const hero = peer.view.get(peer.heroId)
  if (hero === undefined) return null
  let best = null
  let bestDistance = 8 * 256
  for (const view of peer.view.values()) {
    if (!view.alive || view.faction !== 'hostile') continue
    const distance = Math.hypot(view.x - hero.x, view.y - hero.y)
    if (distance <= bestDistance) { best = view; bestDistance = distance }
  }
  return best
}
const timers = []
peers.forEach((peer, index) => {
  timers.push(setInterval(() => {
    const target = threat(peer)
    if (target !== null) peer.command({ t: 'attack', actor: peer.heroId, target: target.id })
    else {
      const tile = walkable[Math.floor(Math.random() * walkable.length)]
      peer.command({ t: 'move', actor: peer.heroId, x: tile.x, y: tile.y })
    }
  }, 200 + index * 37))
  timers.push(setInterval(() => { peer.command({ t: 'cast', actor: peer.heroId, skill: 'skill.mend' }) }, 5000 + index * 300))
  timers.push(setInterval(() => { peer.send({ t: 'say', text: `${peer.name} at ${Math.round(process.uptime())}s` }) }, 10000 + index * 700))
})

const began = Date.now()
const progress = setInterval(() => {
  const elapsed = Math.round((Date.now() - began) / 1000)
  console.log(`lan-soak: ${elapsed}s of ${SECONDS}s, tick ${peers[0].tick}, ${peers[0].snaps} snapshots, ${peers[0].mismatches} mismatches`)
}, 60000)
await sleep(SECONDS * 1000)
clearInterval(progress)
for (const timer of timers) clearInterval(timer)
await sleep(1500)

// 3. Every peer saw every tick, and rebuilt exactly what the room sent.
const roomTick = (log.at(-1)?.tick ?? -1) + 1
const wires_ = wires.map(wire => JSON.stringify(wire.stats)).join(' ')
for (const peer of peers) {
  const hero = peer.view.get(peer.heroId)
  assert.equal(peer.mismatches, 0, `${peer.name} disagreed with the room ${peer.mismatches} times (wires: ${wires_})`)
  assert.equal(peer.gaps, 0, `${peer.name} missed ${peer.gaps} ticks (${peer.gapLog.join('; ')}; ${peer.snaps} snapshots, ${peer.reconnects} reconnects; wires: ${wires_})`)
  assert.equal(peer.status, 'playing', `${peer.name} is still in a running game`)
  assert.ok(peer.tick <= roomTick && peer.tick > roomTick - 10, `${peer.name} is within a few ticks of the room (${peer.tick} of ${roomTick})`)
  assert.equal(hero?.alive, true, `${peer.name} still has its hero`)
}
assert.equal(peers[0].view.size > 1, true, 'the world is still there')
const sorted = (values) => [...values].sort((a, b) => a - b)
const latencies = sorted(peers.flatMap(peer => peer.latencies))
assert.ok(latencies.length > 0, 'commands were acknowledged')
const at = (share) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * share))]
const p50 = at(0.5)
const p95 = at(0.95)
const worst = latencies.at(-1)
assert.ok(p95 < 1500, `commands are still answered in time (p95 ${p95} ms)`)

// 4. Replaying the room's own command log lands on the state it sent.
const party = Array.from({ length: PEERS }, (_, index) => map.heroes[index % map.heroes.length])
const replica = new Simulation(map, { party })
let compared = 0
for (const entry of log) {
  assert.equal(replica.tick, entry.tick, 'the replay is on the same tick')
  replica.step(entry.commands)
  const expected = sent.get(replica.tick)
  if (expected === undefined) continue
  assert.equal(snapshotHash(replica.snapshot()), expected, `tick ${replica.tick} replays to what the room sent`)
  compared++
}
assert.ok(compared > roomTick * 0.9, `the replay was compared against the room (${compared} of ${roomTick} ticks)`)

for (const peer of peers) peer.stop()
await room.stop()
for (const wire of wires) await wire.close()
console.log(`lan-soak: ok (${PEERS} peers, ${SECONDS}s, ${roomTick} ticks, ${peers[0].snaps} snapshots each, ${peers[0].fulls} of them full, `
  + `${peers.reduce((sum, peer) => sum + peer.reconnects, 0)} reconnects, `
  + `command answered in ${p50} ms at the median, ${p95} ms at the 95th percentile, ${worst} ms at worst, `
  + `longest wait between snapshots ${Math.max(...peers.map(peer => peer.maxGapMs))} ms, ${compared} ticks replayed)`)
