/**
 * The page's side of a room: the lobby, and the game the room runs.
 *
 * The room owns the simulation. This keeps what it sends, hands it commands,
 * and checks that what it rebuilt is exactly what the room sees. A page that
 * loses its socket keeps its seat token and tries to take its seat back, so a
 * dropped connection costs a pause and not a place in the game.
 */
import { loadMap, type LoadedMap, type MapFiles } from '@wdw/mapkit'
import { PROTOCOL_VERSION, type LobbyState, type PeerToRoom, type RoomToPeer } from '@wdw/protocol'
import { snapshotHash, type Command, type EntityView, type Snapshot, type StoryView } from '@wdw/sim'
import { connectRoom, type HostLink, type RoomConnection, type Transport } from './net.ts'
import { createHeroPrediction, type HeroPrediction } from './predict.ts'
import type { GameSim, LogEntry } from './sim-host.ts'

export type RoomStatus = 'connecting' | 'lobby' | 'playing' | 'closed'

export interface ChatEntry {
  id: number
  from: string
  name: string
  mine: boolean
  text: string
}

export interface NetSession extends GameSim {
  /** Changes whenever anything this session reports does. */
  version(): number
  status(): RoomStatus
  transport(): Transport | null
  lobby(): LobbyState | null
  /** The map of the game being played, or null in the lobby. */
  map(): LoadedMap | null
  peerId(): string | null
  host(): boolean
  /** True while this page is trying to take its seat back after the connection dropped. */
  reconnecting(): boolean
  /** The last thing the room refused. */
  notice(): string | null
  /** Why the session is closed, once it is. */
  reason(): string | null
  chat(): readonly ChatEntry[]
  setReady(ready: boolean): void
  pickMap(id: string): void
  start(): void
  stop(): void
  say(text: string): void
  leave(): void
  /** Where the local hero is drawn while its commands are still on their way, or null to draw what the room says. */
  predict(elapsedMs: number): EntityView | null
}

const LOG_LIMIT = 40
const CHAT_LIMIT = 60
const EMPTY_STORY: StoryView = { quests: [], dialogue: null }
/** How long to wait before the next attempt to take a dropped seat back. */
const RETRY_MS = 1000
/** How many attempts to make; the room keeps a dropped seat for a minute. */
const MAX_RETRIES = 60
/** Refusals that mean the room will never take this page back. */
const FATAL = new Set(['version', 'full', 'in-progress', 'hello-first'])

function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Join a room and follow it until it ends or the player leaves. */
export function createNetSession(link: HostLink, url: string, name: string): NetSession {
  const listeners = new Set<() => void>()
  let version = 0
  let attempt = 0
  let connection: RoomConnection | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let retries = 0
  let reconnecting = false
  let refused = false
  let stopped = false
  let status: RoomStatus = 'connecting'
  let transport: Transport | null = null
  let lobby: LobbyState | null = null
  let peerId: string | null = null
  let token: string | null = null
  let notice: string | null = null
  let reason: string | null = null
  let map: LoadedMap | null = null
  let prediction: HeroPrediction | null = null
  let heroId = 0
  let views = new Map<number, EntityView>()
  let story: StoryView = EMPTY_STORY
  let current: Snapshot | null = null
  let entries: readonly LogEntry[] = []
  let chat: readonly ChatEntry[] = []
  let failure: string | null = null
  let seq = 0
  let nextId = 1
  let nextChat = 1

  const changed = (): void => {
    version++
    for (const listener of listeners) listener()
  }
  const post = (message: PeerToRoom): void => { connection?.send(message) }

  /** Forget the game that just ended, so the next one starts from nothing. */
  const clearGame = (): void => {
    map = null
    prediction = null
    heroId = 0
    views = new Map()
    story = EMPTY_STORY
    current = null
    entries = []
    failure = null
  }

  const begin = (files: MapFiles, party: readonly { peerId: string; heroId: number }[]): void => {
    // A page that took its seat back keeps the map it is already drawing.
    const keep = map !== null && map.id === files.map.id ? map : null
    clearGame()
    map = keep
    if (map === null) {
      try {
        map = loadMap(files)
      } catch (cause) {
        failure = reasonOf(cause)
        return
      }
    }
    prediction = createHeroPrediction(map)
    heroId = party.find(seat => seat.peerId === peerId)?.heroId ?? 0
    status = 'playing'
  }

  const applySnap = (message: Extract<RoomToPeer, { t: 'snap' }>): void => {
    if (message.full !== undefined) {
      views = new Map(message.full.map(view => [view.id, view]))
    } else {
      for (const view of message.changed ?? []) views.set(view.id, view)
      for (const id of message.removed ?? []) views.delete(id)
    }
    if (message.story !== undefined) story = message.story
    const snapshot: Snapshot = {
      tick: message.tick,
      status: message.status,
      hero: heroId,
      entities: [...views.values()],
      events: message.events,
      story,
    }
    if (snapshotHash(snapshot) !== message.hash) {
      // The room sends the whole picture every few seconds, so the next full
      // snapshot puts this page back in step; until then it shows nothing new.
      failure = `tick ${message.tick}: this page and the room disagree about the world`
      prediction?.settle(message.ack, message.status, undefined, [])
      return
    }
    failure = null
    current = snapshot
    prediction?.settle(message.ack, message.status, snapshot.entities.find(view => view.id === heroId), snapshot.entities)
    if (message.events.length > 0) {
      const added = message.events.map(event => ({ id: nextId++, tick: message.tick, event }))
      entries = [...entries, ...added].slice(-LOG_LIMIT)
    }
  }

  const receive = (message: RoomToPeer): void => {
    switch (message.t) {
      case 'welcome':
        peerId = message.peerId
        token = message.token
        lobby = message.lobby
        notice = null
        retries = 0
        reconnecting = false
        status = message.lobby.phase === 'playing' ? 'playing' : 'lobby'
        break
      case 'lobby':
        lobby = message.lobby
        if (message.lobby.phase === 'lobby') {
          clearGame()
          status = 'lobby'
        }
        break
      case 'start':
        begin(message.map, message.party)
        break
      case 'snap':
        applySnap(message)
        break
      case 'say':
        chat = [...chat, {
          id: nextChat++,
          from: message.from,
          name: message.name,
          mine: message.from === peerId,
          text: message.text,
        }].slice(-CHAT_LIMIT)
        break
      case 'error':
        notice = message.message
        if (FATAL.has(message.code)) refused = true
        break
      case 'pong':
        return
    }
    changed()
  }

  /**
   * The socket is gone. A page that holds a seat token tries to take its seat
   * back; one that never had a seat was turned away and has nothing to retry for.
   */
  const lost = (why: string): void => {
    if (stopped) return
    attempt += 1
    connection = null
    transport = null
    prediction = null
    if (token === null || refused || retries >= MAX_RETRIES) {
      stopped = true
      reconnecting = false
      status = 'closed'
      reason = why
      changed()
      return
    }
    retries += 1
    reconnecting = true
    timer = setTimeout(() => {
      timer = undefined
      void open()
    }, RETRY_MS)
    changed()
  }

  const open = async (): Promise<void> => {
    const mine = ++attempt
    try {
      const opened = await connectRoom(link, url, {
        onMessage: message => { if (mine === attempt) receive(message) },
        onClose: why => { if (mine === attempt) lost(why) },
      })
      if (stopped || mine !== attempt) {
        opened.close()
        return
      }
      connection = opened
      transport = opened.transport
      post({ t: 'hello', v: PROTOCOL_VERSION, name, ...(token === null ? {} : { token }) })
      changed()
    } catch (cause) {
      if (mine === attempt) lost(reasonOf(cause))
    }
  }

  void open()

  return {
    send(command) {
      // Nothing reaches the room while its socket is gone, and nothing is predicted for it either.
      if (status !== 'playing' || connection === null) return
      const next = ++seq
      post({ t: 'cmd', seq: next, command })
      prediction?.sent(next, command)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    snapshot: () => current,
    log: () => entries,
    failure: () => failure,
    version: () => version,
    status: () => status,
    transport: () => transport,
    lobby: () => lobby,
    map: () => map,
    peerId: () => peerId,
    host: () => lobby?.peers.some(peer => peer.id === peerId && peer.host) === true,
    reconnecting: () => reconnecting,
    notice: () => notice,
    reason: () => reason,
    chat: () => chat,
    setReady(ready) { post({ t: 'ready', ready }) },
    pickMap(id) { post({ t: 'map', map: id }) },
    start() { post({ t: 'start' }) },
    stop() { post({ t: 'stop' }) },
    say(text) {
      const trimmed = text.trim()
      if (trimmed !== '') post({ t: 'say', text: trimmed })
    },
    predict: elapsedMs => prediction?.step(elapsedMs) ?? null,
    leave() {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      if (stopped) return
      stopped = true
      attempt += 1
      const wasOpen = connection
      connection = null
      reconnecting = false
      wasOpen?.close()
      status = 'closed'
      changed()
    },
  }
}
