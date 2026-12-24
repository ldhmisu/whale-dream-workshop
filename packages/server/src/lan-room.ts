/**
 * The LAN room listener: a port that speaks only the game protocol.
 *
 * DSH's own web server binds loopback and requires its session cookie, so
 * other machines cannot reach it and must not. This listener is separate,
 * exposes no DSH route, and admits a peer only with the room code. What an
 * admitted peer may do is the session's business.
 */
import { createServer, type Server } from 'node:http'
import { randomInt, timingSafeEqual } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { WebSocketServer, type WebSocket } from 'ws'
import { decode, encode, type LanState, type PeerToRoom } from '@wdw/protocol'
import type { RoomPeer, RoomSession } from './session.ts'

export const ROOM_PATH = '/wdw/room'
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export interface LanRoomOptions {
  host: string
  port: number
  maxPeers: number
  onChange: () => void
  session: RoomSession
}

function makeCode(): string {
  let code = ''
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return code
}

function sameCode(given: string | null, expected: string): boolean {
  if (given === null) return false
  const a = Buffer.from(given.toUpperCase())
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** IPv4 addresses other machines on the local network can use to reach this one. */
export function lanAddresses(): string[] {
  const found: string[] = []
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family === 'IPv4' && !item.internal) found.push(item.address)
    }
  }
  return found
}

export class LanRoom {
  private server: Server | undefined
  private sockets: WebSocketServer | undefined
  private code: string | null = null
  private port: number | null = null
  private error: string | null = null

  constructor(private readonly options: LanRoomOptions) {}

  state(): LanState {
    return {
      running: this.server !== undefined && this.port !== null,
      port: this.port,
      code: this.code,
      addresses: this.port === null ? [] : lanAddresses(),
      peers: this.options.session.connected(),
      error: this.error,
    }
  }

  async start(): Promise<LanState> {
    if (this.server !== undefined) return this.state()
    const code = makeCode()
    const server = createServer((_request, response) => {
      // No HTTP surface: anything that is not the room upgrade is refused.
      response.writeHead(404, { 'cache-control': 'no-store' })
      response.end()
    })
    const sockets = new WebSocketServer({
      server,
      path: ROOM_PATH,
      maxPayload: 64 * 1024,
      verifyClient: (info: { req: { url?: string } }, done: (ok: boolean, status?: number, message?: string) => void) => {
        const url = new URL(info.req.url ?? '/', 'http://room')
        if (!sameCode(url.searchParams.get('code'), code)) return done(false, 403, 'wrong room code')
        if (this.options.session.connected() >= this.options.maxPeers) return done(false, 503, 'room is full')
        done(true)
      },
    })
    sockets.on('connection', socket => this.accept(socket))
    // Without a listener an 'error' on the WebSocketServer would be thrown.
    sockets.on('error', () => {})
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(this.options.port, this.options.host, () => {
          server.off('error', reject)
          resolve()
        })
      })
    } catch (cause) {
      sockets.close()
      server.close()
      const failure = cause as NodeJS.ErrnoException
      this.error = failure.code === 'EADDRINUSE'
        ? `port ${this.options.port} is already in use`
        : failure.message
      this.options.onChange()
      return this.state()
    }
    const address = server.address()
    this.server = server
    this.sockets = sockets
    this.code = code
    this.port = typeof address === 'object' && address !== null ? address.port : this.options.port
    this.error = null
    this.options.onChange()
    return this.state()
  }

  private accept(socket: WebSocket): void {
    const peer: RoomPeer = {
      send: message => {
        if (socket.readyState === socket.OPEN) socket.send(encode(message))
      },
      close: () => { socket.close() },
    }
    this.options.session.connect(peer)
    socket.on('message', (data, isBinary) => {
      const message = isBinary ? null : decode<PeerToRoom>(data.toString())
      if (message === null) {
        if (socket.readyState === socket.OPEN) {
          socket.send(encode({ t: 'error', code: 'bad-message', message: 'expected a JSON text frame' }))
        }
        return
      }
      this.options.session.message(peer, message)
    })
    socket.on('error', () => {})
    socket.on('close', () => {
      this.options.session.disconnect(peer)
      this.options.onChange()
    })
  }

  /** Close every peer, end the game and release the port. Resolves once the listener is closed. */
  async stop(): Promise<LanState> {
    const server = this.server
    const sockets = this.sockets
    this.server = undefined
    this.sockets = undefined
    this.code = null
    this.port = null
    this.error = null
    if (server !== undefined && sockets !== undefined) {
      for (const client of sockets.clients) client.terminate()
      await new Promise<void>(resolve => sockets.close(() => resolve()))
      await new Promise<void>(resolve => server.close(() => resolve()))
      server.closeAllConnections()
    }
    this.options.session.close()
    this.options.onChange()
    return this.state()
  }
}
