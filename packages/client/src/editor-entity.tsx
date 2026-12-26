/**
 * 实体属性: the panel for the unit, item or structure picked on the map, down
 * to the numbers its definition hands to every placement of it.
 */
import * as React from 'react'
import type {
  Facing, Faction, ItemPlacement, LocalizedText, MapFiles, PatchOp, Stats, StructurePlacement, UnitDef,
  UnitPlacement,
} from '@wdw/mapkit'
import { NumberField, OptionalNumberField, TextField } from './editor-fields.tsx'
import { MARK_COLORS } from './editor-view.ts'
import { nameOf, type Key, type T } from './i18n.ts'

export type EntityKind = 'unit' | 'item' | 'structure'

export interface Selected {
  kind: EntityKind
  id: string
}

type Placement = UnitPlacement | ItemPlacement | StructurePlacement

const RECORD: Record<EntityKind, 'units' | 'items' | 'structures'> = {
  unit: 'units', item: 'items', structure: 'structures',
}

const FILE: Record<EntityKind, string> = {
  unit: 'entities.units', item: 'entities.items', structure: 'entities.structures',
}

const NEW_ID: Record<EntityKind, string> = { unit: 'u.new', item: 'i.new', structure: 's.new' }

const STATS: { key: keyof Stats; label: Key }[] = [
  { key: 'hp', label: 'statHp' },
  { key: 'atk', label: 'statAtk' },
  { key: 'def', label: 'statDef' },
  { key: 'speed', label: 'statSpeed' },
  { key: 'range', label: 'statRange' },
  { key: 'attackInterval', label: 'statAttackInterval' },
]

const FACINGS: Facing[] = ['n', 's', 'e', 'w']

/** The entity standing on a tile, if any. A structure wins over a unit, a unit over an item. */
export function entityAt(files: MapFiles, x: number, y: number): Selected | null {
  const entities = files.entities
  if (entities === undefined) return null
  const kinds: [EntityKind, Record<string, { x: number; y: number }> | undefined][] = [
    ['structure', entities.structures],
    ['unit', entities.units],
    ['item', entities.items],
  ]
  for (const [kind, record] of kinds) {
    for (const [id, placed] of Object.entries(record ?? {})) {
      if (placed?.x === x && placed?.y === y) return { kind, id }
    }
  }
  return null
}

export function placementOf(files: MapFiles, selected: Selected): Placement | null {
  const record = files.entities?.[RECORD[selected.kind]] as Record<string, Placement> | undefined
  return record?.[selected.id] ?? null
}

/** The patch path of a placement; the id is quoted so the dots in it stay part of it. */
export function placementPath(kind: EntityKind, id: string): string {
  return `${FILE[kind]}."${id}"`
}

/** An id no placement of this kind uses yet. */
export function freshId(files: MapFiles, kind: EntityKind): string {
  const record = files.entities?.[RECORD[kind]] ?? {}
  let index = 1
  while ((record as Record<string, unknown>)[`${NEW_ID[kind]}-${index}`] !== undefined) index++
  return `${NEW_ID[kind]}-${index}`
}

export interface ResolvedDef {
  name: LocalizedText
  stats: Partial<Stats>
  structure: boolean
  faction: Faction
}

/** A unit def with everything it inherits from its bases filled in. */
export function resolveDef(defs: Record<string, UnitDef> | undefined, id: string): ResolvedDef {
  let name: LocalizedText = {}
  let stats: Partial<Stats> = {}
  let structure = false
  let faction: Faction = 'neutral'
  const seen = new Set<string>()
  let key: string | undefined = id
  while (key !== undefined && !seen.has(key)) {
    seen.add(key)
    const def: UnitDef | undefined = defs?.[key]
    if (def === undefined) break
    name = { ...def.name, ...name }
    stats = { ...def.stats, ...stats }
    if (def.structure !== undefined) structure = def.structure
    if (def.faction !== undefined) faction = def.faction
    key = def.base
  }
  return { name, stats, structure, faction }
}

export interface DefChoice {
  id: string
  label: string
  color: string
}

/** What a placement tool may put down, in a stable order. */
export function defChoices(files: MapFiles, kind: EntityKind): DefChoice[] {
  if (kind === 'item') {
    const items = files.defs?.items ?? {}
    return Object.keys(items).sort().map(id => ({ id, label: nameOf(items[id]?.name, id), color: MARK_COLORS.item }))
  }
  const defs = files.defs?.units ?? {}
  return Object.keys(defs).sort()
    .map(id => ({ id, def: resolveDef(defs, id) }))
    .filter(entry => entry.def.structure === (kind === 'structure'))
    .map(entry => ({
      id: entry.id,
      label: nameOf(entry.def.name, entry.id),
      color: kind === 'structure' ? MARK_COLORS.structure : MARK_COLORS[entry.def.faction],
    }))
}

function splitTags(text: string): string[] {
  return text.split(',').map(tag => tag.trim()).filter(tag => tag !== '')
}

export interface EntityPanelProps {
  t: T
  files: MapFiles
  readOnly: boolean
  save: (ops: PatchOp[]) => void
  selected: Selected | null
  onClose: () => void
}

export function EntityPanel({ t, files, readOnly, save, selected, onClose }: EntityPanelProps): React.ReactElement {
  const placed = selected === null ? null : placementOf(files, selected)
  if (selected === null || placed === null) {
    return (
      <section className="wdw-card">
        <div className="wdw-card-head"><h2 className="wdw-card-title">{t('entityTitle')}</h2></div>
        <p className="wdw-muted">{t('entityNone')}</p>
      </section>
    )
  }

  const kind = selected.kind
  const base = placementPath(kind, selected.id)
  const set = (field: string, value: unknown): void => { save([{ op: 'set', path: `${base}.${field}`, value }]) }
  const drop = (field: string, present: boolean): void => {
    if (present) save([{ op: 'remove', path: `${base}.${field}` }])
  }

  const unit = kind === 'unit' ? placed as UnitPlacement : null
  const item = kind === 'item' ? placed as ItemPlacement : null
  const tagged = kind === 'item' ? null : placed as UnitPlacement | StructurePlacement
  const unitDef = kind === 'item' ? undefined : files.defs?.units?.[placed.def]
  const itemDef = kind === 'item' ? files.defs?.items?.[placed.def] : undefined
  const resolved = kind === 'item' ? null : resolveDef(files.defs?.units, placed.def)
  const unitDialogue = unit?.dialogue
  const unitFacing = unit?.facing
  const unitDormant = unit?.dormant === true

  const choices = defChoices(files, kind)
  const options = choices.some(choice => choice.id === placed.def)
    ? choices
    : [{ id: placed.def, label: placed.def, color: MARK_COLORS.neutral }, ...choices]
  const dialogueIds = Object.keys(files.dialogues?.dialogues ?? {}).sort()
  const dialogueOptions = unitDialogue !== undefined && !dialogueIds.includes(unitDialogue)
    ? [unitDialogue, ...dialogueIds]
    : dialogueIds

  const commitTags = (text: string): void => {
    const tags = splitTags(text)
    if (tags.length === 0) {
      if (tagged?.tag !== undefined) save([{ op: 'remove', path: `${base}.tag` }])
      return
    }
    save([{ op: 'set', path: `${base}.tag`, value: tags }])
  }

  const commitMod = (key: keyof Stats, value: number | undefined): void => {
    const mods = unit?.mods
    const path = `${base}.mods`
    if (value === undefined) {
      if (mods?.[key] !== undefined) save([{ op: 'remove', path: `${path}.${key}` }])
      return
    }
    save(mods === undefined
      ? [{ op: 'set', path, value: { [key]: value } }]
      : [{ op: 'set', path: `${path}.${key}`, value }])
  }

  const commitDefStat = (key: keyof Stats, value: number | undefined): void => {
    const raw = unitDef?.stats
    const path = `defs.units."${placed.def}".stats`
    if (value === undefined) {
      if (raw?.[key] !== undefined) save([{ op: 'remove', path: `${path}.${key}` }])
      return
    }
    save(raw === undefined
      ? [{ op: 'set', path, value: { [key]: value } }]
      : [{ op: 'set', path: `${path}.${key}`, value }])
  }

  const commitEquip = (key: keyof Stats, value: number | undefined): void => {
    const equip = itemDef?.equip
    const path = `defs.items."${placed.def}".equip`
    if (value === undefined) {
      if (equip?.[key] !== undefined) save([{ op: 'remove', path: `${path}.${key}` }])
      return
    }
    save(equip === undefined
      ? [{ op: 'set', path, value: { [key]: value } }]
      : [{ op: 'set', path: `${path}.${key}`, value }])
  }

  return (
    <section className="wdw-card">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">
          {t('entityTitle')} · {t(kind === 'unit' ? 'toolUnit' : kind === 'item' ? 'toolItem' : 'toolStructure')} {selected.id}
        </h2>
        <div className="wdw-row">
          <button type="button" className="wdw-button" onClick={onClose}>{t('entityDeselect')}</button>
        </div>
      </div>
      <fieldset className="wdw-props" disabled={readOnly}>
        <div className="wdw-props-grid">
          <label className="wdw-field">
            {t('entityDef')}
            <select className="wdw-input" value={placed.def} onChange={event => set('def', event.target.value)}>
              {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <NumberField label="x" value={placed.x} onCommit={value => set('x', value)} />
          <NumberField label="y" value={placed.y} onCommit={value => set('y', value)} />
          {unit !== null && (
            <NumberField label={t('entityLevel')} value={unit.level ?? 1} onCommit={value => set('level', value)} />
          )}
          {item !== null && (
            <NumberField label={t('entityCount')} value={item.count ?? 1} onCommit={value => set('count', value)} />
          )}
        </div>

        {tagged !== null && (
          <div className="wdw-props-grid">
            <TextField
              label={t('entityTags')}
              value={(tagged.tag ?? []).join(', ')}
              onCommit={commitTags}
            />
            {unit !== null && (
              <>
                <label className="wdw-field">
                  {t('entityDialogue')}
                  <select
                    className="wdw-input"
                    value={unitDialogue ?? ''}
                    onChange={event => {
                      const next = event.target.value
                      if (next === '') drop('dialogue', unitDialogue !== undefined)
                      else set('dialogue', next)
                    }}
                  >
                    <option value="">{t('entityNoneOption')}</option>
                    {dialogueOptions.map(id => <option key={id} value={id}>{id}</option>)}
                  </select>
                </label>
                <label className="wdw-field">
                  {t('entityFacing')}
                  <select
                    className="wdw-input"
                    value={unitFacing ?? ''}
                    onChange={event => {
                      const next = event.target.value
                      if (next === '') drop('facing', unitFacing !== undefined)
                      else set('facing', next)
                    }}
                  >
                    <option value="">{t('entityNoneOption')}</option>
                    {FACINGS.map(facing => <option key={facing} value={facing}>{facing}</option>)}
                  </select>
                </label>
                <label className="wdw-field wdw-prop-check">
                  <input
                    type="checkbox"
                    checked={unitDormant}
                    onChange={event => set('dormant', event.target.checked)}
                  />
                  {t('entityDormant')}
                </label>
              </>
            )}
          </div>
        )}

        {unit !== null && (
          <>
            <h3>{t('entityMods')}</h3>
            <div className="wdw-props-grid">
              {STATS.map(stat => (
                <OptionalNumberField
                  key={stat.key}
                  label={t(stat.label)}
                  value={unit.mods?.[stat.key]}
                  placeholder={resolved === null ? undefined : String(resolved.stats[stat.key] ?? '')}
                  onCommit={value => commitMod(stat.key, value)}
                />
              ))}
            </div>
          </>
        )}

        {kind !== 'item' && unitDef !== undefined && (
          <>
            <h3>{t('entityDefStats')}</h3>
            <div className="wdw-props-grid">
              {STATS.map(stat => (
                <OptionalNumberField
                  key={stat.key}
                  label={t(stat.label)}
                  value={unitDef.stats?.[stat.key]}
                  placeholder={String(resolved?.stats[stat.key] ?? '')}
                  onCommit={value => commitDefStat(stat.key, value)}
                />
              ))}
            </div>
          </>
        )}

        {item !== null && itemDef !== undefined && (
          <>
            <h3>{t('entityEquip')}</h3>
            <div className="wdw-props-grid">
              {STATS.map(stat => (
                <OptionalNumberField
                  key={stat.key}
                  label={t(stat.label)}
                  value={itemDef.equip?.[stat.key]}
                  onCommit={value => commitEquip(stat.key, value)}
                />
              ))}
            </div>
          </>
        )}

        <div className="wdw-row">
          <button
            type="button"
            className="wdw-button"
            onClick={() => {
              save([{ op: 'remove', path: base }])
              onClose()
            }}
          >
            {t('entityDelete')}
          </button>
        </div>
      </fieldset>
    </section>
  )
}
