/** Wire messages shared by the LAN room, the page, and the Host relay. */
import type { LocalizedText, MapBrief, MapFiles, PatchOp } from '@wdw/mapkit'
import type { Command, EntityView, PlaytestReport, SimEvent, SimStatus, StoryView } from '@wdw/sim'

export const PROTOCOL_VERSION = 4

/** One map as the picker lists it. */
export type MapSource = 'bundled' | 'user'

export interface MapEntry {
  id: string
  name: LocalizedText
  /** Where the map is read from: shipped with the plugin, or made on this machine. */
  source: MapSource
  w: number
  h: number
}

export type RoomPhase = 'lobby' | 'playing'

export interface LobbyPeer {
  id: string
  name: string
  ready: boolean
  host: boolean
  /** False while the peer is holding its seat between connections. */
  connected: boolean
  /** The hero this peer commands once a game runs. */
  heroId: number | null
}

export interface LobbyState {
  phase: RoomPhase
  mapId: string | null
  /** The maps the host offers. */
  maps: MapEntry[]
  peers: LobbyPeer[]
  maxPeers: number
}

/** Messages a peer sends to a room. The first one must be `hello`. */
export type PeerToRoom =
  | { t: 'hello'; v: number; name: string; token?: string }
  | { t: 'ping'; id: number }
  | { t: 'say'; text: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'map'; map: string }
  | { t: 'start' }
  | { t: 'stop' }
  | { t: 'cmd'; seq: number; command: unknown }

/** Messages a room sends to a connected peer. */
export type RoomToPeer =
  | { t: 'welcome'; v: number; peerId: string; token: string; host: boolean; lobby: LobbyState; serverVersion: string }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'start'; map: MapFiles; party: { peerId: string; heroId: number }[]; tick: number }
  | {
    t: 'snap'
    tick: number
    status: SimStatus
    /** Every entity, when the peer has no baseline to apply changes to. */
    full?: EntityView[]
    changed?: EntityView[]
    removed?: number[]
    events: SimEvent[]
    /** The quests and the open dialogue, when they changed. */
    story?: StoryView
    /** The last command sequence this peer sent that the room has settled. */
    ack: number
    /** What the room sees; a peer that rebuilt anything else reports a mismatch. */
    hash: number
  }
  | { t: 'pong'; id: number }
  | { t: 'say'; from: string; name: string; text: string }
  | { t: 'error'; code: string; message: string }

/** State of this machine's LAN room, as shown in the panel. */
export interface LanState {
  running: boolean
  port: number | null
  code: string | null
  addresses: string[]
  peers: number
  error: string | null
}

/** Messages the page sends to its own Host over /wdw/ws. */
export type PageToHost =
  | { t: 'ping'; id: number }
  | { t: 'map'; id: number; map: string }
  | { t: 'maps'; id: number }
  | { t: 'edit'; id: number; map: string; ops: PatchOp[] }
  | { t: 'check'; id: number; map: string }
  | { t: 'create'; id: number; brief: MapBrief }
  | { t: 'playtest'; id: number; map: string; maxMinutes?: number; patienceSeconds?: number }
  | { t: 'watch'; map: string }
  | { t: 'unwatch' }
  | { t: 'lan-start' }
  | { t: 'lan-stop' }
  | { t: 'relay-open'; url: string }
  | { t: 'relay-send'; data: string }
  | { t: 'relay-close' }

/** Messages the Host sends to its own page over /wdw/ws. */
export type HostToPage =
  | { t: 'hello'; v: number }
  | { t: 'pong'; id: number }
  | { t: 'map'; id: number; files?: MapFiles; error?: string }
  | { t: 'maps'; id: number; maps?: MapEntry[]; error?: string }
  | { t: 'saved'; id: number; files?: MapFiles; problems?: string[]; error?: string }
  | { t: 'checked'; id: number; problems?: string[]; error?: string }
  | { t: 'playtested'; id: number; report?: PlaytestReport; error?: string }
  | { t: 'changed'; map: string }
  | { t: 'lan'; state: LanState }
  | { t: 'relay-open' }
  | { t: 'relay-msg'; data: string }
  | { t: 'relay-closed'; reason: string }

export function encode(message: object): string {
  return JSON.stringify(message)
}

/** Parse one JSON text frame into a tagged message, or null when it is not one. */
export function decode<T extends { t: string }>(raw: unknown): T | null {
  if (typeof raw !== 'string') return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value === 'object' && value !== null && typeof (value as { t?: unknown }).t === 'string') return value as T
  } catch { /* not JSON */ }
  return null
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

/**
 * Read one command off the wire. Nothing here trusts the sender: a command
 * that is not exactly one of the simulation's shapes is refused, and the room
 * separately checks that the actor is the sender's own hero.
 */
export function parseCommand(value: unknown): Command | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  if (!isCount(raw.actor)) return null
  const actor = raw.actor
  switch (raw.t) {
    case 'move':
      return Number.isInteger(raw.x) && Number.isInteger(raw.y) ? { t: 'move', actor, x: raw.x as number, y: raw.y as number } : null
    case 'attack':
      return isCount(raw.target) ? { t: 'attack', actor, target: raw.target } : null
    case 'talk':
      return isCount(raw.target) ? { t: 'talk', actor, target: raw.target } : null
    case 'use':
      return typeof raw.item === 'string' && raw.item !== '' ? { t: 'use', actor, item: raw.item } : null
    case 'choose':
      if (raw.option === undefined) return { t: 'choose', actor }
      return Number.isInteger(raw.option) && (raw.option as number) >= 0 ? { t: 'choose', actor, option: raw.option as number } : null
    case 'cast': {
      if (typeof raw.skill !== 'string' || raw.skill === '') return null
      if (raw.target !== undefined && !isCount(raw.target)) return null
      if ((raw.x !== undefined || raw.y !== undefined) && (!Number.isInteger(raw.x) || !Number.isInteger(raw.y))) return null
      return {
        t: 'cast',
        actor,
        skill: raw.skill,
        ...(raw.target === undefined ? {} : { target: raw.target as number }),
        ...(raw.x === undefined ? {} : { x: raw.x as number, y: raw.y as number }),
      }
    }
    default:
      return null
  }
}
