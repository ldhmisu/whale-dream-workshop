/**
 * Structured edits to the JSON of a map. The agent tools and the editor both
 * go through this one implementation, so a change means the same thing however
 * it was asked for.
 */
import type { MapFiles } from './types.ts'

export type PatchOp =
  | { op: 'set'; path: string; value: unknown }
  | { op: 'remove'; path: string }

/** The files a path may address, by its first segment. */
export const FILE_KEYS = ['map', 'terrain', 'entities', 'defs', 'triggers', 'quests', 'dialogues'] as const
export type FileKey = (typeof FILE_KEYS)[number]

/** Paths a story edit may touch. */
export const STORY_KEYS = ['triggers', 'quests', 'dialogues'] as const

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype'])

/** A patch that cannot be applied. The map on disk is left alone. */
export class PatchError extends Error {}

type Node = Record<string, unknown> | unknown[]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null
}

function parsePath(path: string): string[] {
  if (typeof path !== 'string' || path === '') throw new PatchError('a patch needs a path')
  const parts: string[] = []
  let index = 0
  while (index < path.length) {
    let segment: string
    if (path[index] === '"') {
      // Map keys carry dots of their own ("unit.guard"), so a segment in double quotes is taken whole.
      const end = path.indexOf('"', index + 1)
      if (end === -1) throw new PatchError(`"${path}" has a quote that is never closed`)
      segment = path.slice(index + 1, end)
      index = end + 1
      if (index < path.length && path[index] !== '.') {
        throw new PatchError(`"${path}" mixes a quoted key with the rest of a segment`)
      }
    } else {
      const end = path.indexOf('.', index)
      segment = end === -1 ? path.slice(index) : path.slice(index, end)
      if (segment.includes('"')) throw new PatchError(`"${path}" has a quote in the middle of a segment`)
      index = end === -1 ? path.length : end
    }
    if (segment === '') throw new PatchError(`"${path}" has an empty segment`)
    if (FORBIDDEN.has(segment)) throw new PatchError(`"${path}" names a key that cannot be written`)
    parts.push(segment)
    if (index < path.length) {
      index += 1
      if (index === path.length) throw new PatchError(`"${path}" ends with a dot`)
    }
  }
  if (parts.length === 0) throw new PatchError(`"${path}" has no segments`)
  if (!(FILE_KEYS as readonly string[]).includes(parts[0]!)) {
    throw new PatchError(`"${path}" does not start with one of ${FILE_KEYS.join(', ')}`)
  }
  return parts
}

/** The empty form of a story file, for a map that has none yet. */
export function emptyFile(key: FileKey): unknown {
  switch (key) {
    case 'triggers': return { schema: 'wdw-triggers@1', triggers: [] }
    case 'quests': return { schema: 'wdw-quests@1', quests: {} }
    case 'dialogues': return { schema: 'wdw-dialogues@1', dialogues: {} }
    default: throw new PatchError(`"${key}" is not a file a patch may create`)
  }
}

function root(files: MapFiles, key: string, path: string, create: boolean): unknown {
  const value = (files as unknown as Record<string, unknown>)[key]
  if (value !== undefined) return value
  if (!create) throw new PatchError(`this map has no "${key}" file, so "${path}" cannot be read`)
  const fresh = emptyFile(key as FileKey)
  ;(files as unknown as Record<string, unknown>)[key] = fresh
  return fresh
}

function step(node: unknown, key: string, path: string): Node {
  if (Array.isArray(node)) {
    const index = Number(key)
    if (!Number.isInteger(index) || index < 0 || index >= node.length) {
      throw new PatchError(`"${path}" has no item ${key}`)
    }
    const value = node[index]
    if (!isNode(value)) throw new PatchError(`"${path}" does not lead to an object or an array`)
    return value
  }
  if (isRecord(node)) {
    const value = node[key]
    if (value === undefined) throw new PatchError(`"${path}" has no "${key}"`)
    if (!isNode(value)) throw new PatchError(`"${path}" does not lead to an object or an array`)
    return value
  }
  throw new PatchError(`"${path}" does not lead to an object or an array`)
}

/** The value a path points at. */
export function readPath(files: MapFiles, path: string): unknown {
  const parts = parsePath(path)
  let node: unknown = root(files, parts[0]!, path, false)
  for (const [index, key] of parts.slice(1).entries()) {
    if (index === parts.length - 2) {
      if (Array.isArray(node)) {
        const position = Number(key)
        if (!Number.isInteger(position) || position < 0 || position >= node.length) {
          throw new PatchError(`"${path}" has no item ${key}`)
        }
        return node[position]
      }
      if (!isRecord(node) || node[key] === undefined) throw new PatchError(`"${path}" has no "${key}"`)
      return node[key]
    }
    node = step(node, key, path)
  }
  return node
}

function applyOne(files: MapFiles, op: PatchOp): void {
  if (!isRecord(op) || (op.op !== 'set' && op.op !== 'remove')) {
    throw new PatchError('every patch operation is { op: "set", path, value } or { op: "remove", path }')
  }
  const parts = parsePath(op.path)
  const head = parts[0]!
  if (parts.length === 1) {
    if (op.op === 'remove') throw new PatchError(`"${op.path}" names a whole file, which a patch never removes`)
    if (head === 'map' || head === 'terrain' || head === 'entities' || head === 'defs') {
      throw new PatchError(`"${op.path}" names a whole file; patch the fields inside it`)
    }
    ;(files as unknown as Record<string, unknown>)[head] = op.value
    return
  }

  const parentPath = parts.slice(0, -1).join('.')
  let node: unknown = root(files, head, op.path, op.op === 'set')
  for (const key of parts.slice(1, -1)) node = step(node, key, parentPath)
  const key = parts[parts.length - 1]!

  if (Array.isArray(node)) {
    const index = Number(key)
    if (!Number.isInteger(index) || index < 0 || index > node.length) {
      throw new PatchError(`"${op.path}" has no item ${key}, and an array only takes one more at its end`)
    }
    if (op.op === 'remove') {
      if (index === node.length) throw new PatchError(`"${op.path}" has no item ${key}`)
      node.splice(index, 1)
      return
    }
    node[index] = op.value
    return
  }
  if (!isRecord(node)) throw new PatchError(`"${parentPath}" is not an object or an array`)
  if (op.op === 'remove') {
    if (node[key] === undefined) throw new PatchError(`"${op.path}" has no "${key}" to remove`)
    delete node[key]
    return
  }
  node[key] = op.value
}

/**
 * Apply every operation to a copy of the files. Throws on the first operation
 * that cannot be applied, so a caller never writes half a patch.
 */
export function applyPatch(files: MapFiles, ops: readonly PatchOp[]): MapFiles {
  const next = structuredClone(files) as MapFiles
  for (const op of ops) applyOne(next, op)
  return next
}
