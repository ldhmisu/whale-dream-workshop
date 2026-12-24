/**
 * Digests of what a snapshot shows. The room hashes what it sends and every
 * peer hashes what it rebuilt, so a stream that lost or misapplied a change is
 * caught instead of quietly drifting.
 */
import type { EntityView, Snapshot } from './types.ts'

/** Everything a peer can see of one entity, in a fixed order. */
export function entityKey(view: EntityView): string {
  return [
    view.id, view.def, view.kind, view.faction, view.x, view.y, view.hp, view.maxHp,
    view.alive ? 1 : 0, view.level, view.buffs.join('+'),
    view.cooldowns === undefined ? '' : JSON.stringify(view.cooldowns),
    view.inventory === undefined ? '' : JSON.stringify(view.inventory),
    view.count ?? '', view.dialogue ?? '',
  ].join(',')
}

/** A 32-bit FNV-1a digest of the entities a snapshot lists, ordered by id. */
export function snapshotHash(snapshot: Pick<Snapshot, 'tick' | 'status' | 'entities'>): number {
  let hash = 0x811c9dc5
  const mix = (text: string): void => {
    for (let index = 0; index < text.length; index++) {
      hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
    }
  }
  mix(`${snapshot.tick};${snapshot.status};`)
  const ordered = [...snapshot.entities].sort((a, b) => a.id - b.id)
  for (const view of ordered) mix(`${entityKey(view)};`)
  return hash >>> 0
}
