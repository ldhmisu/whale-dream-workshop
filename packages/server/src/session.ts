/**
 * What a room does once a peer is admitted: the lobby, and the authoritative
 * simulation a game runs on.
 *
 * Peers send commands, the session steps the simulation twenty times a second
 * and tells every peer what changed. A peer never runs the simulation, so the
 * room is the only place a game can diverge.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { checkMap, type MapFiles } from '@wdw/mapkit'
import {
  PROTOCOL_VERSION, parseCommand,
  type LobbyPeer, type LobbyState, type MapEntry, type PeerToRoom, type RoomToPeer,
} from '@wdw/protocol'
import { Simulation, TICKS_PER_SECOND, entityKey, snapshotHash, type Command, type Snapshot } from '@wdw/sim'

const MAX_TEXT = 200
const MAX_NAME = 24
/** Commands one peer may have waiting for the next tick. */
const MAX_QUEUE = 64
/** How often every peer is sent the whole picture, so a lost change cannot hide for long. */
const FULL_EVERY = TICKS_PER_SECOND * 5
const DEFAULT_GRACE_MS = 60_000

/** One admitted socket, as the session sees it. */
export interface RoomPeer {
  send(message: RoomToPeer): void
  close(): void
}

/** Where the room reads the maps the host offers. */
export interface GameSource {
  read(id: string): Promise<MapFiles | null>
  list(): Promise<MapEntry[]>
}

export interface SessionOptions {
  version: string
  maxPeers: number
  source: GameSource
  onChange: () => void
  /** How long a peer that dropped keeps its seat and its hero. */
  graceMs?: number
  /** Called with what the simulation was stepped with, so a run can be replayed and compared. */
  onTick?: (tick: number, commands: readonly Command[]) => void
}

interface Seat {
  id: string
  token: string
  name: string
  ready: boolean
  host: boolean
  socket: RoomPeer | null
  heroId: number | null
  /** The last command sequence the room settled for this peer. */
  ack: number
  queue: Command[]
  /** What this peer was last told about each entity, or null when it needs the whole picture. */
  sent: Map<number, string> | null
  /** The story as this peer last saw it, so it is only sent when it changes. */
  story: string | null
  gone: ReturnType<typeof setTimeout> | undefined
}

interface Connection {
  peer: RoomPeer
  seat: Seat | null
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function cleanName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME)
  return text === '' ? fallback : text
}

export class RoomSession {
  private readonly seats = new Map<string, Seat>()
  private readonly connections = new Map<RoomPeer, Connection>()
  private maps: MapEntry[] = []
  private mapId: string | null = null
  private files: MapFiles | null = null
  private sim: Simulation | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private nextSeat = 1
  private starting = false

  constructor(private readonly options: SessionOptions) {}

  /** Peers holding a socket right now. */
  connected(): number {
    return this.connections.size
  }

  /** A socket was admitted; nothing is known about who is on it until it says hello. */
  connect(peer: RoomPeer): void {
    this.connections.set(peer, { peer, seat: null })
    this.options.onChange()
    void this.refreshMaps()
  }

  message(peer: RoomPeer, message: PeerToRoom): void {
    const connection = this.connections.get(peer)
    if (connection === undefined) return
    if (connection.seat === null) {
      if (message.t !== 'hello') {
        peer.send({ t: 'error', code: 'hello-first', message: 'say hello before anything else' })
        peer.close()
        return
      }
      this.hello(connection, message)
      return
    }
    const seat = connection.seat
    switch (message.t) {
      case 'hello':
        return
      case 'ping':
        if (Number.isInteger(message.id)) this.send(seat, { t: 'pong', id: message.id })
        return
      case 'say': {
        if (typeof message.text !== 'string') return
        const text = message.text.slice(0, MAX_TEXT)
        if (text.trim() === '') return
        for (const other of this.seats.values()) this.send(other, { t: 'say', from: seat.id, name: seat.name, text })
        return
      }
      case 'ready':
        seat.ready = message.ready === true
        this.publishLobby()
        return
      case 'map':
        if (!seat.host) return this.refuse(seat, 'not-host', 'only the host picks the map')
        if (typeof message.map === 'string' && this.maps.some(entry => entry.id === message.map)) {
          this.mapId = message.map
          this.publishLobby()
        }
        return
      case 'start':
        void this.start(seat)
        return
      case 'stop':
        if (!seat.host) return this.refuse(seat, 'not-host', 'only the host can end a game')
        this.endGame()
        this.publishLobby()
        return
      case 'cmd': {
        if (this.sim === null) return this.refuse(seat, 'not-running', 'no game is running')
        if (!Number.isInteger(message.seq) || message.seq <= seat.ack) return
        const command = parseCommand(message.command)
        if (command === null) return this.refuse(seat, 'bad-command', 'that is not a command')
        if (seat.heroId === null || command.actor !== seat.heroId) {
          return this.refuse(seat, 'not-your-hero', 'that hero is not yours')
        }
        if (seat.queue.length >= MAX_QUEUE) return this.refuse(seat, 'too-many-commands', 'too many commands at once')
        seat.ack = message.seq
        seat.queue.push(command)
        return
      }
    }
  }

  /** The socket is gone; the seat stays for a while so its player can take the hero back. */
  disconnect(peer: RoomPeer): void {
    const connection = this.connections.get(peer)
    if (connection === undefined) return
    this.connections.delete(peer)
    const seat = connection.seat
    if (seat === null) {
      this.options.onChange()
      return
    }
    if (seat.socket === peer) seat.socket = null
    if (seat.gone === undefined) {
      seat.gone = setTimeout(() => { this.drop(seat) }, this.options.graceMs ?? DEFAULT_GRACE_MS)
    }
    this.publishLobby()
  }

  /** Forget every seat and stop the game. The listener closes its sockets. */
  close(): void {
    this.stopLoop()
    for (const seat of this.seats.values()) {
      if (seat.gone !== undefined) clearTimeout(seat.gone)
    }
    this.seats.clear()
    this.connections.clear()
    this.files = null
    this.sim = null
  }

  private hello(connection: Connection, message: Extract<PeerToRoom, { t: 'hello' }>): void {
    const { peer } = connection
    if (message.v !== PROTOCOL_VERSION) {
      peer.send({
        t: 'error',
        code: 'version',
        message: `this room speaks protocol ${PROTOCOL_VERSION}, the client speaks ${typeof message.v === 'number' ? message.v : 'another version'}`,
      })
      peer.close()
      return
    }
    const token = typeof message.token === 'string' ? message.token : ''
    const known = token === '' ? undefined : [...this.seats.values()].find(seat => sameSecret(token, seat.token))
    if (known === undefined) {
      if (this.sim !== null) {
        peer.send({ t: 'error', code: 'in-progress', message: 'a game is already running; rejoin with your own seat to take your hero back' })
        peer.close()
        return
      }
      if (this.seats.size >= this.options.maxPeers) {
        peer.send({ t: 'error', code: 'full', message: 'the room is full' })
        peer.close()
        return
      }
    }
    const seat = known ?? this.addSeat()
    if (seat.gone !== undefined) {
      clearTimeout(seat.gone)
      seat.gone = undefined
    }
    if (seat.socket !== null && seat.socket !== peer) {
      // The seat is taken from a socket that has not noticed yet that it is gone.
      this.connections.delete(seat.socket)
      seat.socket.close()
    }
    // Every seat may have gone while this one was away; a room without a host can never start.
    if (![...this.seats.values()].some(other => other.host)) seat.host = true
    seat.socket = peer
    seat.name = cleanName(message.name, seat.name)
    // A peer that has just come back has no baseline to apply changes to, and
    // may be a fresh page that numbers its commands from one again.
    seat.sent = null
    seat.story = null
    seat.ack = 0
    connection.seat = seat
    this.send(seat, {
      t: 'welcome',
      v: PROTOCOL_VERSION,
      peerId: seat.id,
      token: seat.token,
      host: seat.host,
      lobby: this.lobby(),
      serverVersion: this.options.version,
    })
    if (this.sim !== null) this.sendStart(seat)
    this.publishLobby()
  }

  private addSeat(): Seat {
    const id = `p${this.nextSeat++}`
    const seat: Seat = {
      id,
      token: randomBytes(16).toString('hex'),
      name: id,
      ready: false,
      host: this.seats.size === 0,
      socket: null,
      heroId: null,
      ack: 0,
      queue: [],
      sent: null,
      story: null,
      gone: undefined,
    }
    this.seats.set(id, seat)
    return seat
  }

  private drop(seat: Seat): void {
    seat.gone = undefined
    if (seat.socket !== null) return
    this.seats.delete(seat.id)
    if (seat.host) {
      const next = [...this.seats.values()].find(other => other.socket !== null)
      if (next !== undefined) next.host = true
    }
    this.publishLobby()
  }

  private async refreshMaps(): Promise<void> {
    try {
      this.maps = await this.options.source.list()
      if (this.mapId === null || !this.maps.some(entry => entry.id === this.mapId)) this.mapId = this.maps[0]?.id ?? null
      this.publishLobby()
    } catch { /* the lobby keeps the list it already has */ }
  }

  private async start(seat: Seat): Promise<void> {
    if (this.starting) return
    if (this.sim !== null && this.sim.status === 'playing') return this.refuse(seat, 'already-running', 'a game is already running')
    if (!seat.host) return this.refuse(seat, 'not-host', 'only the host can start a game')
    const waiting = [...this.seats.values()].find(other => other !== seat && other.socket !== null && !other.ready)
    if (waiting !== undefined) return this.refuse(seat, 'not-ready', `${waiting.name} is not ready yet`)
    const mapId = this.mapId ?? this.maps[0]?.id
    if (mapId === undefined) return this.refuse(seat, 'no-map', 'this machine has no map to play')

    this.starting = true
    this.endGame()
    try {
      const files = await this.options.source.read(mapId)
      if (files === null) throw new Error(`there is no map "${mapId}"`)
      const { map, problems } = checkMap(files)
      if (map === null) throw new Error(`map "${mapId}" does not pass validation: ${problems.join('; ')}`)
      const seats = [...this.seats.values()]
      if (seats.length > map.partyMax) throw new Error(`this map takes at most ${map.partyMax} players`)
      // Every seat gets a hero, so a player who dropped can take theirs back.
      const party = seats.map((_, index) => map.heroes[index % map.heroes.length]!)
      this.sim = new Simulation(map, { party })
      this.files = files
      this.mapId = mapId
      const heroes = this.sim.list().filter(entity => entity.kind === 'hero')
      seats.forEach((other, index) => {
        other.heroId = heroes[index]?.id ?? null
        other.ack = 0
        other.queue = []
        other.sent = null
        other.story = null
      })
      for (const other of seats) this.sendStart(other)
      this.timer = setInterval(() => { this.tick() }, 1000 / TICKS_PER_SECOND)
      this.publishLobby()
    } catch (cause) {
      this.sim = null
      this.files = null
      this.refuse(seat, 'start-failed', cause instanceof Error ? cause.message : String(cause))
    } finally {
      this.starting = false
    }
  }

  private tick(): void {
    const sim = this.sim
    if (sim === null) return
    // Seats are walked in a fixed order, so the same commands always land the same way.
    const commands: Command[] = []
    for (const seat of this.seats.values()) {
      if (seat.queue.length === 0) continue
      commands.push(...seat.queue)
      seat.queue = []
    }
    try {
      this.options.onTick?.(sim.tick, commands)
      sim.step(commands)
    } catch (cause) {
      this.fail(cause)
      return
    }
    const snapshot = sim.snapshot()
    const hash = snapshotHash(snapshot)
    for (const seat of this.seats.values()) {
      if (seat.socket !== null) this.sendSnap(seat, snapshot, hash)
    }
    if (snapshot.status !== 'playing') this.stopLoop()
  }

  private sendSnap(seat: Seat, snapshot: Snapshot, hash: number): void {
    const next = new Map<number, string>()
    for (const view of snapshot.entities) next.set(view.id, entityKey(view))
    const previous = seat.sent
    const full = previous === null || snapshot.tick % FULL_EVERY === 0
    seat.sent = next
    const storyKey = JSON.stringify(snapshot.story)
    const story = storyKey === seat.story ? undefined : snapshot.story
    seat.story = storyKey
    this.send(seat, {
      t: 'snap',
      tick: snapshot.tick,
      status: snapshot.status,
      ...(full
        ? { full: snapshot.entities }
        : {
          changed: snapshot.entities.filter(view => previous.get(view.id) !== next.get(view.id)),
          removed: [...previous.keys()].filter(id => !next.has(id)),
        }),
      events: snapshot.events,
      ...(story === undefined ? {} : { story }),
      ack: seat.ack,
      hash,
    })
  }

  private sendStart(seat: Seat): void {
    if (this.sim === null || this.files === null) return
    this.send(seat, {
      t: 'start',
      map: this.files,
      party: [...this.seats.values()]
        .filter(other => other.heroId !== null)
        .map(other => ({ peerId: other.id, heroId: other.heroId as number })),
      tick: this.sim.tick,
    })
  }

  private endGame(): void {
    this.stopLoop()
    this.sim = null
    this.files = null
    for (const seat of this.seats.values()) {
      seat.heroId = null
      seat.queue = []
      seat.sent = null
      seat.story = null
    }
  }

  private fail(cause: unknown): void {
    const message = cause instanceof Error ? cause.message : String(cause)
    for (const seat of this.seats.values()) this.refuse(seat, 'sim-failed', message)
    this.endGame()
    this.publishLobby()
  }

  private stopLoop(): void {
    if (this.timer !== undefined) clearInterval(this.timer)
    this.timer = undefined
  }

  private lobby(): LobbyState {
    const peers: LobbyPeer[] = [...this.seats.values()].map(seat => ({
      id: seat.id,
      name: seat.name,
      ready: seat.ready,
      host: seat.host,
      connected: seat.socket !== null,
      heroId: seat.heroId,
    }))
    return {
      phase: this.sim === null ? 'lobby' : 'playing',
      mapId: this.mapId,
      maps: this.maps,
      peers,
      maxPeers: this.options.maxPeers,
    }
  }

  private publishLobby(): void {
    const state = this.lobby()
    for (const seat of this.seats.values()) this.send(seat, { t: 'lobby', lobby: state })
    this.options.onChange()
  }

  private send(seat: Seat, message: RoomToPeer): void {
    seat.socket?.send(message)
  }

  private refuse(seat: Seat, code: string, message: string): void {
    this.send(seat, { t: 'error', code, message })
  }
}
