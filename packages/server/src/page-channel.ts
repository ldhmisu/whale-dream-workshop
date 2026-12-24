/**
 * The page channel: one WebSocket between a DSH page and this machine's Host.
 *
 * It carries map files, LAN room control and, when the page cannot reach
 * another machine directly, a relay to that machine's room.
 */
import { WebSocket, WebSocketServer } from 'ws'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import type { MapFiles } from '@wdw/mapkit'
import { decode, encode, PROTOCOL_VERSION, type HostToPage, type MapEntry, type PageToHost } from '@wdw/protocol'
import { ROOM_PATH, type LanRoom } from './lan-room.ts'

export const PAGE_PATH = '/wdw/ws'
const RELAY_CONNECT_TIMEOUT_MS = 5000

/** The maps this Host serves to its own page. */
export interface PageMaps {
  read(id: string): Promise<MapFiles | null>
  list(): Promise<MapEntry[]>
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

export class PageChannel {
  private readonly sockets = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 })
  private readonly relays = new Map<WebSocket, WebSocket>()

  constructor(
    private readonly room: LanRoom,
    private readonly maps?: PageMaps,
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
    page.on('close', () => this.closeRelay(page))
  }

  private async answerMap(id: number, name: unknown, send: (message: HostToPage) => void): Promise<void> {
    if (typeof name !== 'string') return send({ t: 'map', id, error: 'invalid map name' })
    try {
      const files = await this.maps?.read(name) ?? null
      send(files === null ? { t: 'map', id, error: `no such map "${name}"` } : { t: 'map', id, files })
    } catch (cause) {
      send({ t: 'map', id, error: cause instanceof Error ? cause.message : String(cause) })
    }
  }

  private async answerMaps(id: number, send: (message: HostToPage) => void): Promise<void> {
    try {
      send({ t: 'maps', id, maps: await this.maps?.list() ?? [] })
    } catch (cause) {
      send({ t: 'maps', id, error: cause instanceof Error ? cause.message : String(cause) })
    }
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
    for (const relay of this.relays.values()) relay.terminate()
    this.relays.clear()
    for (const page of this.sockets.clients) page.terminate()
    await new Promise<void>(resolve => this.sockets.close(() => resolve()))
  }
}
