/**
 * The page channel: one WebSocket between a DSH page and this machine's Host.
 *
 * It carries LAN room control and, when the page cannot reach another machine
 * directly, a relay to that machine's room.
 */
import { WebSocket, WebSocketServer } from 'ws'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { decode, encode, type HostToPage, type PageToHost } from '../shared/protocol.ts'
import { ROOM_PATH, type LanRoom } from './lan-room.ts'

export const PAGE_PATH = '/wdw/ws'
const RELAY_CONNECT_TIMEOUT_MS = 5000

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

  constructor(private readonly room: LanRoom) {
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
    send({ t: 'lan', state: this.room.state() })
    page.on('message', (data, isBinary) => {
      const message = isBinary ? null : decode<PageToHost>(data.toString())
      if (message === null) return
      switch (message.t) {
        case 'ping':
          return send({ t: 'pong', id: message.id })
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

  private openRelay(page: WebSocket, raw: string, send: (message: HostToPage) => void): void {
    this.closeRelay(page)
    const url = typeof raw === 'string' ? parseRoomUrl(raw) : null
    if (url === null) return send({ t: 'relay-closed', reason: 'invalid room address' })
    const relay = new WebSocket(url, { handshakeTimeout: RELAY_CONNECT_TIMEOUT_MS, maxPayload: 64 * 1024 })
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
