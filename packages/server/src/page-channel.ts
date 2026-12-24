/**
 * The page channel: one WebSocket between a DSH page and this machine's Host.
 *
 * It carries map files, map editing, LAN room control and, when the page cannot
 * reach another machine directly, a relay to that machine's room.
 */
import { WebSocket, WebSocketServer } from 'ws'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import type { MapBrief, MapFiles, PatchOp } from '@wdw/mapkit'
import { decode, encode, PROTOCOL_VERSION, type HostToPage, type MapEntry, type PageToHost } from '@wdw/protocol'
import { TICKS_PER_SECOND, type PlaytestOptions, type PlaytestReport } from '@wdw/sim'
import { ROOM_PATH, type LanRoom } from './lan-room.ts'

export const PAGE_PATH = '/wdw/ws'
const RELAY_CONNECT_TIMEOUT_MS = 5000

/** The maps this Host serves to its own page. */
export interface PageMaps {
  read(id: string): Promise<MapFiles | null>
  list(): Promise<MapEntry[]>
}

/** The map editing this Host does for its own page: the service the agent tools use. */
export interface PageEditor {
  patch(id: string, ops: readonly PatchOp[]): Promise<MapFiles>
  check(id: string): Promise<string[]>
  create(brief: MapBrief): Promise<MapFiles>
  playtest(id: string, options?: PlaytestOptions): Promise<PlaytestReport>
  /** Tell `listener` when the files of a map change, whoever wrote them. */
  watch(id: string, listener: () => void): () => void
}

/** Accept only a room URL: ws or wss, the room path, nothing else. */
export function parseRoomUrl(raw: string): URL | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return null
  if (url.pathname !== ROOM_PATH || url.username !== '' || url.password !== '') return null
  return url
}

/** Read the operations of an edit message, or null when they are not operations. */
function readOps(ops: unknown): PatchOp[] | null {
  if (!Array.isArray(ops)) return null
  const read: PatchOp[] = []
  for (const op of ops) {
    if (typeof op !== 'object' || op === null) return null
    const raw = op as { op?: unknown; path?: unknown; value?: unknown }
    if (typeof raw.path !== 'string') return null
    if (raw.op === 'set' && 'value' in raw) read.push({ op: 'set', path: raw.path, value: raw.value })
    else if (raw.op === 'remove') read.push({ op: 'remove', path: raw.path })
    else return null
  }
  return read
}

/** Read the brief of a create message, or null when it could not build a map. */
function readBrief(brief: unknown): MapBrief | null {
  if (typeof brief !== 'object' || brief === null) return null
  const raw = brief as { id?: unknown; name?: { zh?: unknown; en?: unknown } }
  if (typeof raw.id !== 'string' || raw.id === '') return null
  if (typeof raw.name !== 'object' || raw.name === null) return null
  if (typeof raw.name.zh !== 'string' && typeof raw.name.en !== 'string') return null
  return brief as MapBrief
}

function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export class PageChannel {
  private readonly sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 })
  private readonly relays = new Map<WebSocket, WebSocket>()
  private readonly watchers = new Map<WebSocket, () => void>()

  constructor(
    private readonly room: LanRoom,
    private readonly maps?: PageMaps,
    private readonly editor?: PageEditor,
  ) {
    this.sockets.on('connection', page => this.accept(page))
  }

  /** Take over an upgrade the DSH web server has already admitted. */
  upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    this.sockets.handleUpgrade(request, socket, head, page => this.sockets.emit('connection', page, request))
  }

  /** Push the current LAN room state to every open page. */
  publish(): void {
    const frame = encode({ t: 'lan', state: this.room.state() } satisfies HostToPage)
    for (const page of this.sockets.clients) {
      if (page.readyState === page.OPEN) page.send(frame)
    }
  }

  private accept(page: WebSocket): void {
    const send = (message: HostToPage): void => {
      if (page.readyState === page.OPEN) page.send(encode(message))
    }
    send({ t: 'hello', v: PROTOCOL_VERSION })
    send({ t: 'lan', state: this.room.state() })
    page.on('message', (data, isBinary) => {
      const message = isBinary ? null : decode<PageToHost>(data.toString())
      if (message === null) return
      switch (message.t) {
        case 'ping':
          return send({ t: 'pong', id: message.id })
        case 'map':
          return void this.answerMap(message.id, message.map, send)
        case 'maps':
          return void this.answerMaps(message.id, send)
        case 'edit':
          return void this.answerEdit(message, send)
        case 'check':
          return void this.answerCheck(message, send)
        case 'create':
          return void this.answerCreate(message, send)
        case 'playtest':
          return void this.answerPlaytest(message, send)
        case 'watch':
          return this.watch(page, message.map, send)
        case 'unwatch':
          return this.unwatch(page)
        case 'lan-start':
          return void this.room.start()
        case 'lan-stop':
          return void this.room.stop()
        case 'relay-open':
          return this.openRelay(page, message.url, send)
        case 'relay-send': {
          const relay = this.relays.get(page)
          if (relay?.readyState === relay?.OPEN && typeof message.data === 'string') relay?.send(message.data)
          return
        }
        case 'relay-close':
          return this.closeRelay(page)
      }
    })
    page.on('error', () => {})
    page.on('close', () => {
      this.closeRelay(page)
      this.unwatch(page)
    })
  }

  private async answerMap(id: number, name: unknown, send: (message: HostToPage) => void): Promise<void> {
    if (typeof name !== 'string') return send({ t: 'map', id, error: 'invalid map name' })
    try {
      const files = await this.maps?.read(name) ?? null
      send(files === null ? { t: 'map', id, error: `no such map "${name}"` } : { t: 'map', id, files })
    } catch (cause) {
      send({ t: 'map', id, error: reasonOf(cause) })
    }
  }

  private async answerMaps(id: number, send: (message: HostToPage) => void): Promise<void> {
    try {
      send({ t: 'maps', id, maps: await this.maps?.list() ?? [] })
    } catch (cause) {
      send({ t: 'maps', id, error: reasonOf(cause) })
    }
  }

  /** Apply edits and answer with what was written and what the validator says about it. */
  private async answerEdit(
    message: Extract<PageToHost, { t: 'edit' }>, send: (message: HostToPage) => void,
  ): Promise<void> {
    const ops = readOps(message.ops)
    if (this.editor === undefined || ops === null || typeof message.map !== 'string') {
      return send({ t: 'saved', id: message.id, error: 'this Host cannot edit maps' })
    }
    try {
      const files = await this.editor.patch(message.map, ops)
      send({ t: 'saved', id: message.id, files, problems: await this.editor.check(message.map) })
    } catch (cause) {
      send({ t: 'saved', id: message.id, error: reasonOf(cause) })
    }
  }

  private async answerCheck(
    message: Extract<PageToHost, { t: 'check' }>, send: (message: HostToPage) => void,
  ): Promise<void> {
    if (this.editor === undefined || typeof message.map !== 'string') {
      return send({ t: 'checked', id: message.id, error: 'this Host cannot check maps' })
    }
    try {
      send({ t: 'checked', id: message.id, problems: await this.editor.check(message.map) })
    } catch (cause) {
      send({ t: 'checked', id: message.id, error: reasonOf(cause) })
    }
  }

  private async answerCreate(
    message: Extract<PageToHost, { t: 'create' }>, send: (message: HostToPage) => void,
  ): Promise<void> {
    const brief = readBrief(message.brief)
    if (this.editor === undefined || brief === null) {
      return send({ t: 'saved', id: message.id, error: 'this Host cannot build a map from that' })
    }
    try {
      const files = await this.editor.create(brief)
      send({ t: 'saved', id: message.id, files, problems: await this.editor.check(brief.id) })
    } catch (cause) {
      send({ t: 'saved', id: message.id, error: reasonOf(cause) })
    }
  }

  private async answerPlaytest(
    message: Extract<PageToHost, { t: 'playtest' }>, send: (message: HostToPage) => void,
  ): Promise<void> {
    if (this.editor === undefined || typeof message.map !== 'string') {
      return send({ t: 'playtested', id: message.id, error: 'this Host cannot playtest maps' })
    }
    const options: PlaytestOptions = {}
    if (typeof message.maxMinutes === 'number' && message.maxMinutes > 0) {
      options.maxTicks = Math.round(message.maxMinutes * 60 * TICKS_PER_SECOND)
    }
    if (typeof message.patienceSeconds === 'number' && message.patienceSeconds > 0) {
      options.patience = Math.round(message.patienceSeconds * TICKS_PER_SECOND)
    }
    try {
      send({ t: 'playtested', id: message.id, report: await this.editor.playtest(message.map, options) })
    } catch (cause) {
      send({ t: 'playtested', id: message.id, error: reasonOf(cause) })
    }
  }

  /** One map per page is watched; a second watch replaces the first. */
  private watch(page: WebSocket, map: unknown, send: (message: HostToPage) => void): void {
    this.unwatch(page)
    if (this.editor === undefined || typeof map !== 'string') return
    this.watchers.set(page, this.editor.watch(map, () => send({ t: 'changed', map })))
  }

  private unwatch(page: WebSocket): void {
    const stop = this.watchers.get(page)
    if (stop === undefined) return
    this.watchers.delete(page)
    stop()
  }

  private openRelay(page: WebSocket, raw: string, send: (message: HostToPage) => void): void {
    this.closeRelay(page)
    const url = typeof raw === 'string' ? parseRoomUrl(raw) : null
    if (url === null) return send({ t: 'relay-closed', reason: 'invalid room address' })
    // The room sends whole map files when a game starts, so this socket has to carry more than a chat line.
    const relay = new WebSocket(url, { handshakeTimeout: RELAY_CONNECT_TIMEOUT_MS, maxPayload: 8 * 1024 * 1024 })
    this.relays.set(page, relay)
    const current = (): boolean => this.relays.get(page) === relay
    relay.on('open', () => { if (current()) send({ t: 'relay-open' }) })
    relay.on('message', (data, isBinary) => {
      if (current() && !isBinary) send({ t: 'relay-msg', data: data.toString() })
    })
    relay.on('unexpected-response', (_request, response) => {
      if (!current()) return
      this.relays.delete(page)
      send({ t: 'relay-closed', reason: response.statusCode === 403 ? 'wrong room code' : response.statusCode === 503 ? 'room is full' : `refused (${response.statusCode})` })
      relay.terminate()
    })
    relay.on('error', (cause: NodeJS.ErrnoException) => {
      if (!current()) return
      this.relays.delete(page)
      send({ t: 'relay-closed', reason: cause.code ?? cause.message })
    })
    relay.on('close', () => {
      if (!current()) return
      this.relays.delete(page)
      send({ t: 'relay-closed', reason: 'closed' })
    })
  }

  private closeRelay(page: WebSocket): void {
    const relay = this.relays.get(page)
    if (relay === undefined) return
    this.relays.delete(page)
    relay.terminate()
  }

  /** Drop every page socket and relay. */
  async close(): Promise<void> {
    for (const stop of this.watchers.values()) stop()
    this.watchers.clear()
    for (const relay of this.relays.values()) relay.terminate()
    this.relays.clear()
    for (const page of this.sockets.clients) page.terminate()
    await new Promise<void>(resolve => this.sockets.close(() => resolve()))
  }
}
