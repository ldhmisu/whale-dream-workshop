/** Page-side networking: the channel to this machine's Host, and room connections. */
import type { MapBrief, MapFiles, PatchOp } from '@wdw/mapkit'
import { decode, encode, type HostToPage, type LanState, type MapEntry, type PageToHost, type PeerToRoom, type RoomToPeer } from '@wdw/protocol'
import type { PlaytestReport } from '@wdw/sim'

export type LinkStatus = 'connecting' | 'open' | 'closed'

const EMPTY_LAN: LanState = { running: false, port: null, code: null, addresses: [], peers: 0, error: null }
/** How long to wait before reopening a channel the Host dropped. */
const RECONNECT_MS = 1000
/** How long a request waits for the channel to open before it gives up. */
const READY_MS = 8000

/** What the Host wrote, and what the validator says about it. */
export interface Saved {
  files: MapFiles
  problems: string[]
}

function filesOf(message: HostToPage | Error): MapFiles | Error {
  if (message instanceof Error) return message
  if (message.t !== 'map') return new Error('unexpected answer')
  return message.files !== undefined ? message.files : new Error(message.error ?? 'no such map')
}

function listOf(message: HostToPage | Error): MapEntry[] | Error {
  if (message instanceof Error) return message
  if (message.t !== 'maps') return new Error('unexpected answer')
  return message.maps !== undefined ? message.maps : new Error(message.error ?? 'no map list')
}

function savedOf(message: HostToPage | Error): Saved | Error {
  if (message instanceof Error) return message
  if (message.t !== 'saved') return new Error('unexpected answer')
  if (message.files === undefined) return new Error(message.error ?? 'the Host could not save the map')
  return { files: message.files, problems: message.problems ?? [] }
}

function problemsOf(message: HostToPage | Error): string[] | Error {
  if (message instanceof Error) return message
  if (message.t !== 'checked') return new Error('unexpected answer')
  return message.problems ?? new Error(message.error ?? 'the Host could not check the map')
}

function reportOf(message: HostToPage | Error): PlaytestReport | Error {
  if (message instanceof Error) return message
  if (message.t !== 'playtested') return new Error('unexpected answer')
  return message.report ?? new Error(message.error ?? 'the Host could not playtest the map')
}

/** HTTP URL of a Host route, for both the Web page and the Desktop shell. */
export function hostHttpUrl(path: string): string {
  // Desktop serves the page from its own scheme and publishes the Host's HTTP origin here.
  const transport = (globalThis as { __DSH_TRANSPORT__?: { streamBaseUrl?: string } }).__DSH_TRANSPORT__
  const base = transport?.streamBaseUrl ?? document.baseURI
  return new URL(path.replace(/^\/+/, ''), base.endsWith('/') ? base : `${base}/`).href
}

/** WebSocket URL of a Host route, for both the Web page and the Desktop shell. */
export function hostSocketUrl(path: string): string {
  const url = new URL(hostHttpUrl(path))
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
  private readonly pending = new Map<number, (message: HostToPage | Error) => void>()
  private relay: ((message: HostToPage) => void) | undefined
  private watching: { map: string; listener: (map: string) => void } | undefined
  private announced = false
  private nextPing = 1
  private nextRequest = 1
  private version = 0
  private retry: ReturnType<typeof setTimeout> | undefined
  private stopped = true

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
    this.stopped = false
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
    this.announced = false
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
      if (message.t === 'hello') {
        this.announced = true
        // A reconnect gives the Host a fresh socket, which watches nothing until told.
        if (this.watching !== undefined) this.send({ t: 'watch', map: this.watching.map })
        this.changed()
      } else if (message.t === 'lan') {
        this.lan = message.state
        this.changed()
      } else if (message.t === 'pong') {
        this.pings.get(message.id)?.(0)
      } else if (message.t === 'changed') {
        if (this.watching?.map === message.map) this.watching.listener(message.map)
      } else if (message.t === 'map' || message.t === 'maps' || message.t === 'saved' || message.t === 'checked' || message.t === 'playtested') {
        this.pending.get(message.id)?.(message)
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
      for (const answer of this.pending.values()) answer(new Error('local channel closed'))
      this.pending.clear()
      this.changed()
      // The Host drops every page socket when the plugin is reloaded; keep the panel usable.
      if (!this.stopped && this.retry === undefined) {
        this.retry = setTimeout(() => {
          this.retry = undefined
          this.connect()
        }, RECONNECT_MS)
      }
    }
  }

  close(): void {
    this.stopped = true
    if (this.retry !== undefined) {
      clearTimeout(this.retry)
      this.retry = undefined
    }
    const socket = this.socket
    this.socket = undefined
    this.status = 'closed'
    this.relay = undefined
    this.watching = undefined
    for (const answer of this.pending.values()) answer(new Error('local channel closed'))
    this.pending.clear()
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

  /** Wait until the channel is open and this Host has announced the current build. */
  private async ready(timeoutMs: number): Promise<void> {
    if (this.status !== 'open') {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          off()
          reject(new Error('the local channel is not connected'))
        }, timeoutMs)
        const off = this.subscribe(() => {
          if (this.status !== 'open') return
          clearTimeout(timer)
          off()
          resolve()
        })
      })
    }
    if (!this.announced) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          off()
          reject(new Error('this Host is running an older build of the plugin; restart the app to load the new one'))
        }, 1500)
        const off = this.subscribe(() => {
          if (!this.announced) return
          clearTimeout(timer)
          off()
          resolve()
        })
      })
    }
  }

  /** Send one request to the Host and wait for the answer `read` makes sense of. */
  private async ask<T>(
    build: (id: number) => PageToHost,
    read: (message: HostToPage | Error) => T | Error,
    timeoutMs: number,
  ): Promise<T> {
    await this.ready(Math.min(timeoutMs, READY_MS))
    const id = this.nextRequest++
    return await new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('timeout'))
      }, timeoutMs)
      this.pending.set(id, message => {
        clearTimeout(timer)
        this.pending.delete(id)
        const result = read(message)
        if (result instanceof Error) reject(result)
        else resolve(result)
      })
      if (!this.send(build(id))) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(new Error('the local channel is not connected'))
      }
    })
  }

  /** Ask the Host for the files of a map, waiting for the channel to open first. */
  async map(name: string, timeoutMs = 8000): Promise<MapFiles> {
    return await this.ask(id => ({ t: 'map', id, map: name }), filesOf, timeoutMs)
  }

  /** Ask the Host which maps this machine has. */
  async maps(timeoutMs = 8000): Promise<MapEntry[]> {
    return await this.ask(id => ({ t: 'maps', id }), listOf, timeoutMs)
  }

  /** Apply operations to a map; the Host saves them and answers with the new files and the validator's verdict. */
  async edit(map: string, ops: readonly PatchOp[], timeoutMs = 8000): Promise<Saved> {
    return await this.ask(id => ({ t: 'edit', id, map, ops: [...ops] }), savedOf, timeoutMs)
  }

  /** Build a new map from a brief. */
  async create(brief: MapBrief, timeoutMs = 8000): Promise<Saved> {
    return await this.ask(id => ({ t: 'create', id, brief }), savedOf, timeoutMs)
  }

  /** Validate a map without saving anything. */
  async check(map: string, timeoutMs = 8000): Promise<string[]> {
    return await this.ask(id => ({ t: 'check', id, map }), problemsOf, timeoutMs)
  }

  /** Play a map headlessly on the Host and get its report. */
  async playtest(map: string, options: { maxMinutes?: number; patienceSeconds?: number } = {}, timeoutMs = 120000): Promise<PlaytestReport> {
    return await this.ask(id => ({ t: 'playtest', id, map, ...options }), reportOf, timeoutMs)
  }

  /** Ask the Host to say when the files of a map change, whoever writes them. */
  watch(map: string, listener: (map: string) => void): void {
    this.watching = { map, listener }
    this.send({ t: 'watch', map })
  }

  unwatch(): void {
    this.watching = undefined
    this.send({ t: 'unwatch' })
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
