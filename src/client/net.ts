/** Page-side networking: the channel to this machine's Host, and room connections. */
import { decode, encode, type HostToPage, type LanState, type PageToHost, type PeerToRoom, type RoomToPeer } from '../shared/protocol.ts'

export type LinkStatus = 'connecting' | 'open' | 'closed'

const EMPTY_LAN: LanState = { running: false, port: null, code: null, addresses: [], peers: 0, error: null }

/** WebSocket URL of a Host route, for both the Web page and the Desktop shell. */
export function hostSocketUrl(path: string): string {
  // Desktop serves the page from its own scheme and publishes the Host's HTTP origin here.
  const transport = (globalThis as { __DSH_TRANSPORT__?: { streamBaseUrl?: string } }).__DSH_TRANSPORT__
  const base = transport?.streamBaseUrl ?? document.baseURI
  const url = new URL(path.replace(/^\/+/, ''), base.endsWith('/') ? base : `${base}/`)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

/** The one socket between this page and its Host. */
export class HostLink {
  status: LinkStatus = 'closed'
  lan: LanState = EMPTY_LAN
  private socket: WebSocket | undefined
  private readonly listeners = new Set<() => void>()
  private readonly pings = new Map<number, (ms: number) => void>()
  private relay: ((message: HostToPage) => void) | undefined
  private nextPing = 1
  private version = 0

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** Changes whenever status or the LAN state does. */
  snapshot = (): number => this.version

  private changed(): void {
    this.version++
    for (const listener of this.listeners) listener()
  }

  connect(): void {
    if (this.socket !== undefined) return
    let socket: WebSocket
    try {
      socket = new WebSocket(hostSocketUrl('/wdw/ws'))
    } catch {
      this.status = 'closed'
      this.changed()
      return
    }
    this.socket = socket
    this.status = 'connecting'
    this.changed()
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.status = 'open'
      this.changed()
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      const message = decode<HostToPage>(event.data)
      if (message === null) return
      if (message.t === 'lan') {
        this.lan = message.state
        this.changed()
      } else if (message.t === 'pong') {
        this.pings.get(message.id)?.(0)
      } else {
        this.relay?.(message)
      }
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = undefined
      this.status = 'closed'
      this.lan = EMPTY_LAN
      this.relay?.({ t: 'relay-closed', reason: 'local channel closed' })
      this.changed()
    }
  }

  close(): void {
    const socket = this.socket
    this.socket = undefined
    this.status = 'closed'
    this.relay = undefined
    socket?.close()
  }

  send(message: PageToHost): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false
    this.socket.send(encode(message))
    return true
  }

  /** Round-trip time to the Host in milliseconds. */
  ping(timeoutMs = 3000): Promise<number> {
    return new Promise((resolve, reject) => {
      const id = this.nextPing++
      const started = performance.now()
      const timer = setTimeout(() => {
        this.pings.delete(id)
        reject(new Error('timeout'))
      }, timeoutMs)
      this.pings.set(id, () => {
        clearTimeout(timer)
        this.pings.delete(id)
        resolve(Math.round(performance.now() - started))
      })
      if (!this.send({ t: 'ping', id })) {
        clearTimeout(timer)
        this.pings.delete(id)
        reject(new Error('not connected'))
      }
    })
  }

  /** Wait until the LAN state satisfies a condition. */
  waitLan(done: (state: LanState) => boolean, timeoutMs = 4000): Promise<LanState> {
    return new Promise((resolve, reject) => {
      if (done(this.lan)) return resolve(this.lan)
      const timer = setTimeout(() => { off(); reject(new Error('timeout')) }, timeoutMs)
      const off = this.subscribe(() => {
        if (!done(this.lan)) return
        clearTimeout(timer)
        off()
        resolve(this.lan)
      })
    })
  }

  /** Route relay frames to one owner; the Host keeps one relay per page. */
  claimRelay(handler: ((message: HostToPage) => void) | undefined): void {
    this.relay = handler
  }
}

export type Transport = 'direct' | 'relay'

export interface RoomHandlers {
  onMessage(message: RoomToPeer): void
  onClose(reason: string): void
}

export interface RoomConnection {
  transport: Transport
  send(message: PeerToRoom): void
  close(): void
}

/** Build a room URL from what a player types: `host`, `host:port`, or a full ws URL. */
export function roomUrl(address: string, code: string, defaultPort = 27015): string | null {
  const text = address.trim()
  if (text === '' || code.trim() === '') return null
  try {
    const url = new URL(/^wss?:\/\//i.test(text) ? text : `ws://${text}`)
    if (url.port === '' && url.protocol === 'ws:') url.port = String(defaultPort)
    url.pathname = '/wdw/room'
    url.search = `?code=${encodeURIComponent(code.trim().toUpperCase())}`
    return url.href
  } catch {
    return null
  }
}

/** Connect straight from the page. Rejects when the browser or the network refuses. */
export function connectDirect(url: string, handlers: RoomHandlers, timeoutMs = 3000): Promise<RoomConnection> {
  return new Promise((resolve, reject) => {
    let socket: WebSocket
    try {
      socket = new WebSocket(url)
    } catch (cause) {
      // A secure page may not open ws:// to another machine; the constructor throws.
      return reject(new Error(cause instanceof Error ? cause.name : 'blocked'))
    }
    let opened = false
    const timer = setTimeout(() => { socket.close(); reject(new Error('timeout')) }, timeoutMs)
    socket.onopen = () => {
      opened = true
      clearTimeout(timer)
      resolve({
        transport: 'direct',
        send: message => { if (socket.readyState === WebSocket.OPEN) socket.send(encode(message)) },
        close: () => socket.close(),
      })
    }
    socket.onmessage = (event) => {
      const message = decode<RoomToPeer>(event.data)
      if (message !== null) handlers.onMessage(message)
    }
    socket.onclose = () => {
      clearTimeout(timer)
      if (opened) handlers.onClose('closed')
      else reject(new Error('refused'))
    }
  })
}

/** Connect through this machine's Host. */
export function connectRelay(link: HostLink, url: string, handlers: RoomHandlers, timeoutMs = 6000): Promise<RoomConnection> {
  return new Promise((resolve, reject) => {
    let opened = false
    const timer = setTimeout(() => {
      link.claimRelay(undefined)
      link.send({ t: 'relay-close' })
      reject(new Error('timeout'))
    }, timeoutMs)
    link.claimRelay((message) => {
      if (message.t === 'relay-open') {
        opened = true
        clearTimeout(timer)
        resolve({
          transport: 'relay',
          send: body => { link.send({ t: 'relay-send', data: encode(body) }) },
          close: () => {
            link.claimRelay(undefined)
            link.send({ t: 'relay-close' })
          },
        })
      } else if (message.t === 'relay-msg') {
        const body = decode<RoomToPeer>(message.data)
        if (body !== null) handlers.onMessage(body)
      } else if (message.t === 'relay-closed') {
        clearTimeout(timer)
        link.claimRelay(undefined)
        if (opened) handlers.onClose(message.reason)
        else reject(new Error(message.reason))
      }
    })
    if (!link.send({ t: 'relay-open', url })) {
      clearTimeout(timer)
      link.claimRelay(undefined)
      reject(new Error('not connected'))
    }
  })
}

/** Try the page's own socket first, then the Host relay. */
export async function connectRoom(link: HostLink, url: string, handlers: RoomHandlers): Promise<RoomConnection> {
  try {
    return await connectDirect(url, handlers)
  } catch {
    return connectRelay(link, url, handlers)
  }
}

/** Open a room connection, wait for its welcome, and close it again. */
export async function probe(open: (handlers: RoomHandlers) => Promise<RoomConnection>): Promise<number> {
  const started = performance.now()
  let welcomed: (() => void) | undefined
  let failed: ((cause: Error) => void) | undefined
  const welcome = new Promise<void>((resolve, reject) => { welcomed = resolve; failed = reject })
  const connection = await open({
    onMessage: (message) => { if (message.t === 'welcome') welcomed?.() },
    onClose: reason => failed?.(new Error(reason)),
  })
  const timer = setTimeout(() => failed?.(new Error('timeout')), 3000)
  try {
    await welcome
    return Math.round(performance.now() - started)
  } finally {
    clearTimeout(timer)
    connection.close()
  }
}
