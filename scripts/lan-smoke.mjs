// Smoke test of the LAN listener and the Host relay, without DSH.
// Run with `pnpm test`.
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const root = new URL('..', import.meta.url).pathname
const out = `${root}.cache/smoke/units.mjs`
await build({
  absWorkingDir: root,
  stdin: { contents: "export * from './packages/server/src/index.ts'\nexport * from './packages/protocol/src/index.ts'\n", resolveDir: root, loader: 'ts' },
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  banner: { js: "import { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);" },
  logLevel: 'silent',
})
const { LanRoom, PageChannel, RoomSession, parseRoomUrl, PAGE_PATH, PROTOCOL_VERSION } = await import(pathToFileURL(out).href)
const { WebSocket } = await import('ws')

/** Open a socket and collect its JSON messages. */
function open(url) {
  const socket = new WebSocket(url)
  const inbox = []
  const waiters = []
  const seen = []
  socket.on('message', (data) => {
    const message = JSON.parse(data.toString())
    seen.push(message.t === 'error' ? `error:${message.code}` : message.t)
    const index = waiters.findIndex(waiter => waiter.match(message))
    if (index === -1) inbox.push(message)
    else waiters.splice(index, 1)[0].resolve(message)
  })
  const next = (match) => new Promise((resolve, reject) => {
    const index = inbox.findIndex(match)
    if (index !== -1) return resolve(inbox.splice(index, 1)[0])
    const timer = setTimeout(() => reject(new Error(`timed out waiting for a message; this socket saw ${seen.join(' ')}`)), 3000)
    waiters.push({ match, resolve: (message) => { clearTimeout(timer); resolve(message) } })
  })
  const opened = new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
    socket.once('unexpected-response', (_request, response) => reject(new Error(`status ${response.statusCode}`)))
  })
  const hello = (name) => socket.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name }))
  return { socket, inbox, next, opened, hello }
}

const portFree = port => new Promise((resolve) => {
  const probe = connect(port, '127.0.0.1')
  probe.once('connect', () => { probe.destroy(); resolve(false) })
  probe.once('error', () => resolve(true))
})

let changes = 0
let channel
const source = { read: async () => null, list: async () => [] }
const session = new RoomSession({ version: 'test', maxPeers: 2, source, graceMs: 200, onChange: () => { changes++; channel?.publish() } })
const room = new LanRoom({ host: '127.0.0.1', port: 0, maxPeers: 2, session, onChange: () => { changes++; channel?.publish() } })
const started = await room.start()
assert.equal(started.running, true)
assert.match(started.code, /^[A-Z2-9]{6}$/)
const base = `ws://127.0.0.1:${started.port}/wdw/room`

// 1. The room code gates admission; nothing else is served.
await assert.rejects(open(`${base}?code=WRONG1`).opened, /status 403/)
await assert.rejects(open(base).opened, /status 403/)
assert.equal((await fetch(`http://127.0.0.1:${started.port}/`)).status, 404)

// 2. Two peers greet the room and exchange a message through it.
const a = open(`${base}?code=${started.code}`)
const b = open(`${base}?code=${started.code.toLowerCase()}`)
await Promise.all([a.opened, b.opened])
a.hello('a')
b.hello('b')
const welcome = await a.next(m => m.t === 'welcome')
assert.equal(welcome.v, PROTOCOL_VERSION)
await b.next(m => m.t === 'welcome')
a.socket.send(JSON.stringify({ t: 'ping', id: 7 }))
assert.equal((await a.next(m => m.t === 'pong')).id, 7)
a.socket.send(JSON.stringify({ t: 'say', text: 'hello' }))
const heard = await b.next(m => m.t === 'say')
assert.deepEqual({ from: heard.from, name: heard.name, text: heard.text }, { from: welcome.peerId, name: 'a', text: 'hello' })
assert.equal(room.state().peers, 2)

// 3. The room refuses peers beyond its limit, and a dropped peer frees its seat.
await assert.rejects(open(`${base}?code=${started.code}`).opened, /status 503/)
a.inbox.length = 0
b.socket.close()
await a.next(m => m.t === 'lobby' && m.lobby.peers.length === 1)

// 4. A page reaches the room through its Host's relay.
assert.equal(parseRoomUrl('http://127.0.0.1/wdw/room'), null)
assert.equal(parseRoomUrl('ws://127.0.0.1/other'), null)
channel = new PageChannel(room)
const hostServer = createServer()
hostServer.on('upgrade', (request, socket, head) => {
  if (new URL(request.url, 'http://host').pathname === PAGE_PATH) channel.upgrade(request, socket, head)
  else socket.destroy()
})
await new Promise(resolve => hostServer.listen(0, '127.0.0.1', resolve))
const page = open(`ws://127.0.0.1:${hostServer.address().port}${PAGE_PATH}`)
await page.opened
assert.equal((await page.next(m => m.t === 'lan')).state.running, true)
page.socket.send(JSON.stringify({ t: 'relay-open', url: 'ws://127.0.0.1:1/nope' }))
assert.equal((await page.next(m => m.t === 'relay-closed')).reason, 'invalid room address')
page.socket.send(JSON.stringify({ t: 'relay-open', url: `${base}?code=NOPE22` }))
assert.equal((await page.next(m => m.t === 'relay-closed')).reason, 'wrong room code')
page.socket.send(JSON.stringify({ t: 'relay-open', url: `${base}?code=${started.code}` }))
await page.next(m => m.t === 'relay-open')
page.socket.send(JSON.stringify({ t: 'relay-send', data: JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'page' }) }))
const relayed = await page.next(m => m.t === 'relay-msg')
assert.equal(JSON.parse(relayed.data).t, 'welcome')
page.socket.send(JSON.stringify({ t: 'relay-send', data: JSON.stringify({ t: 'say', text: 'via relay' }) }))
assert.equal((await a.next(m => m.t === 'say' && m.text === 'via relay')).name, 'page')

// 5. Stopping releases the port and tells the page.
const port = started.port
await room.stop()
assert.equal((await page.next(m => m.t === 'lan' && !m.state.running)).state.port, null)
assert.equal(await portFree(port), true)
assert.ok(changes > 0)
await channel.close()
await new Promise(resolve => hostServer.close(resolve))
a.socket.terminate()
page.socket.terminate()
console.log('lan-smoke: ok')
