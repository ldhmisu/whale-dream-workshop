/** Wire messages shared by the LAN room, the page, and the Host relay. */
import type { LocalizedText, MapFiles } from '@wdw/mapkit'

export const PROTOCOL_VERSION = 3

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

/** Messages a LAN room sends to a connected peer. */
export type RoomToPeer =
  | { t: 'welcome'; v: number; peerId: string; peers: number; serverVersion: string }
  | { t: 'pong'; id: number }
  | { t: 'peers'; peers: number }
  | { t: 'say'; from: string; text: string }
  | { t: 'error'; code: string; message: string }

/** Messages a peer sends to a LAN room. */
export type PeerToRoom =
  | { t: 'ping'; id: number }
  | { t: 'say'; text: string }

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
