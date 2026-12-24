/**
 * 地图属性: the fields of a map that are not tiles. Every change leaves as a
 * patch, the same one an agent would send.
 */
import * as React from 'react'
import type { MapFiles, PatchOp, Rect, Rule } from '@wdw/mapkit'
import type { Key, T } from './i18n.ts'

export interface MapPropertiesProps {
  t: T
  files: MapFiles
  readOnly: boolean
  save: (ops: PatchOp[]) => void
  /** The spawn the 出生点 tool moves, and the one that picks it. */
  spawnId: string
  onSpawn: (id: string) => void
  /** The region the 区域 tool drags out, and the one that picks it. */
  regionId: string
  onRegion: (id: string) => void
}

const RULE_KINDS: { id: Rule['kind']; key: Key }[] = [
  { id: 'kill', key: 'ruleKill' },
  { id: 'reach', key: 'ruleReach' },
  { id: 'party-wiped', key: 'rulePartyWiped' },
  { id: 'all-of', key: 'ruleAllOf' },
  { id: 'any-of', key: 'ruleAnyOf' },
]

const REGION_ID = /^[A-Za-z0-9._-]+$/
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

interface TextFieldProps {
  label: string
  value: string
  onCommit: (value: string) => void
  className?: string
}

/** A text input that sends its value when the field is left, not on every key. */
function TextField({ label, value, onCommit, className }: TextFieldProps): React.ReactElement {
  const [draft, setDraft] = React.useState(value)
  React.useEffect(() => { setDraft(value) }, [value])
  return (
    <label className={className === undefined ? 'wdw-field' : `wdw-field ${className}`}>
      {label}
      <input
        className="wdw-input"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => { if (draft !== value) onCommit(draft) }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
    </label>
  )
}

interface NumberFieldProps {
  label: string
  value: number
  onCommit: (value: number) => void
}

function NumberField({ label, value, onCommit }: NumberFieldProps): React.ReactElement {
  const [draft, setDraft] = React.useState(String(value))
  React.useEffect(() => { setDraft(String(value)) }, [value])
  return (
    <label className="wdw-field wdw-prop-number">
      {label}
      <input
        className="wdw-input"
        inputMode="numeric"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => {
          const next = Number(draft)
          if (draft.trim() !== '' && Number.isInteger(next) && next !== value) onCommit(next)
          else setDraft(String(value))
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
    </label>
  )
}

/** The same rule in another shape, keeping what it already said. */
function ruleOf(kind: Rule['kind'], previous: Rule): Rule {
  if (kind === 'kill') return { kind, tag: previous.kind === 'kill' ? previous.tag : '' }
  if (kind === 'reach') return { kind, region: previous.kind === 'reach' ? previous.region : '' }
  if (kind === 'party-wiped') return { kind }
  return { kind, of: [previous] }
}

interface RuleEditorProps {
  t: T
  rule: Rule
  onChange: (next: Rule) => void
}

function RuleEditor({ t, rule, onChange }: RuleEditorProps): React.ReactElement {
  const group = rule.kind === 'all-of' || rule.kind === 'any-of' ? rule : null
  return (
    <div className="wdw-rule">
      <div className="wdw-row">
        <select
          className="wdw-input"
          value={rule.kind}
          onChange={event => onChange(ruleOf(event.target.value as Rule['kind'], rule))}
        >
          {RULE_KINDS.map(item => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
        </select>
        {rule.kind === 'kill' && (
          <TextField label={t('ruleTag')} value={rule.tag} onCommit={tag => onChange({ kind: 'kill', tag })} />
        )}
        {rule.kind === 'reach' && (
          <TextField label={t('ruleRegion')} value={rule.region} onCommit={region => onChange({ kind: 'reach', region })} />
        )}
      </div>
      {group !== null && (
        <div className="wdw-rule-children">
          {group.of.map((child, index) => (
            <div className="wdw-rule-child" key={index}>
              <RuleEditor
                t={t}
                rule={child}
                onChange={next => onChange({ kind: group.kind, of: group.of.map((item, at) => (at === index ? next : item)) })}
              />
              <button
                type="button"
                className="wdw-button"
                onClick={() => onChange({ kind: group.kind, of: group.of.filter((_, at) => at !== index) })}
              >
                {t('propsRemove')}
              </button>
            </div>
          ))}
          <div className="wdw-row">
            <button
              type="button"
              className="wdw-button"
              onClick={() => onChange({ kind: group.kind, of: [...group.of, { kind: 'kill', tag: '' }] })}
            >
              {t('ruleAddChild')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A tile nothing stands on and nothing blocks, for a new spawn. */
function freeTile(files: MapFiles): { x: number; y: number } | null {
  const { w, h } = files.map.size ?? {}
  if (typeof w !== 'number' || typeof h !== 'number') return null
  const block = files.terrain?.block ?? []
  const taken = new Set<number>()
  const claim = (placed: { x?: unknown; y?: unknown } | undefined): void => {
    if (typeof placed?.x === 'number' && typeof placed?.y === 'number') taken.add(placed.y * w + placed.x)
  }
  for (const spawn of files.map.spawns ?? []) claim(spawn)
  for (const unit of Object.values(files.entities?.units ?? {})) claim(unit)
  for (const item of Object.values(files.entities?.items ?? {})) claim(item)
  for (const structure of Object.values(files.entities?.structures ?? {})) claim(structure)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (block[y]?.[x] !== '1' && !taken.has(y * w + x)) return { x, y }
    }
  }
  return null
}

export function MapProperties({ t, files, readOnly, save, spawnId, onSpawn, regionId, onRegion }: MapPropertiesProps): React.ReactElement {
  const [newRegion, setNewRegion] = React.useState('')
  const map = files.map
  const spawns = map.spawns ?? []
  const regions = files.entities?.regions ?? {}
  const regionIds = Object.keys(regions).sort()
  const rules = map.rules ?? { win: { kind: 'party-wiped' } as Rule, lose: { kind: 'party-wiped' } as Rule }

  const setName = (language: 'zh' | 'en', value: string): void => {
    save(map.name === undefined
      ? [{ op: 'set', path: 'map.name', value: { [language]: value } }]
      : [{ op: 'set', path: `map.name.${language}`, value }])
  }

  const setRule = (side: 'win' | 'lose', next: Rule): void => {
    save(map.rules === undefined
      ? [{
          op: 'set',
          path: 'map.rules',
          value: {
            win: side === 'win' ? next : { kind: 'party-wiped' },
            lose: side === 'lose' ? next : { kind: 'party-wiped' },
          },
        }]
      : [{ op: 'set', path: `map.rules.${side}`, value: next }])
  }

  const setSpawn = (id: string, change: { x: number; y: number }): void => {
    save([{ op: 'set', path: 'map.spawns', value: spawns.map(spawn => (spawn.id === id ? { ...spawn, ...change } : spawn)) }])
  }

  const addSpawn = (): void => {
    const at = freeTile(files)
    if (at === null) return
    let index = spawns.length + 1
    while (spawns.some(spawn => spawn.id === `spawn-${index}`)) index++
    const id = `spawn-${index}`
    save([{ op: 'set', path: 'map.spawns', value: [...spawns, { id, x: at.x, y: at.y }] }])
    onSpawn(id)
  }

  const setRect = (id: string, rect: Rect): void => {
    save([{ op: 'set', path: 'entities.regions', value: { ...regions, [id]: { rect } } }])
  }

  const addRegion = (): void => {
    const id = newRegion.trim()
    const { w, h } = map.size ?? {}
    if (id === '' || !REGION_ID.test(id) || UNSAFE_KEYS.has(id) || id in regions) return
    if (typeof w !== 'number' || typeof h !== 'number') return
    const x = Math.floor(w / 2)
    const y = Math.floor(h / 2)
    setRect(id, [x, y, Math.min(w - 1, x + 2), Math.min(h - 1, y + 2)])
    setNewRegion('')
    onRegion(id)
  }

  const pendingRegion = newRegion.trim()
  const regionTaken = pendingRegion !== '' && (
    !REGION_ID.test(pendingRegion) || UNSAFE_KEYS.has(pendingRegion) || pendingRegion in regions
  )

  return (
    <section className="wdw-card">
      <div className="wdw-card-head"><h2 className="wdw-card-title">{t('propsTitle')}</h2></div>
      <fieldset className="wdw-props" disabled={readOnly}>
        <div className="wdw-props-grid">
          <TextField label={t('propsNameZh')} value={map.name?.zh ?? ''} onCommit={value => setName('zh', value)} />
          <TextField label={t('propsNameEn')} value={map.name?.en ?? ''} onCommit={value => setName('en', value)} />
        </div>

        <h3>{t('propsSpawns')}</h3>
        <ul className="wdw-prop-list">
          {spawns.map(spawn => (
            <li key={spawn.id} data-selected={spawn.id === spawnId ? 'yes' : undefined}>
              <button
                type="button"
                className="wdw-button"
                aria-pressed={spawn.id === spawnId}
                onClick={() => onSpawn(spawn.id)}
              >
                {spawn.id}
              </button>
              <NumberField label="x" value={spawn.x} onCommit={x => setSpawn(spawn.id, { x, y: spawn.y })} />
              <NumberField label="y" value={spawn.y} onCommit={y => setSpawn(spawn.id, { x: spawn.x, y })} />
              <button
                type="button"
                className="wdw-button"
                disabled={spawns.length <= 1}
                onClick={() => {
                  save([{ op: 'set', path: 'map.spawns', value: spawns.filter(item => item.id !== spawn.id) }])
                }}
              >
                {t('propsRemove')}
              </button>
            </li>
          ))}
        </ul>
        <div className="wdw-row">
          <button type="button" className="wdw-button" onClick={addSpawn}>{t('propsAddSpawn')}</button>
        </div>

        <h3>{t('propsRegions')}</h3>
        <ul className="wdw-prop-list">
          {regionIds.map(id => {
            const rect = regions[id]?.rect ?? [0, 0, 0, 0]
            return (
              <li key={id} data-selected={id === regionId ? 'yes' : undefined}>
                <button
                  type="button"
                  className="wdw-button"
                  aria-pressed={id === regionId}
                  onClick={() => onRegion(id)}
                >
                  {id}
                </button>
                {(['x0', 'y0', 'x1', 'y1'] as const).map((label, index) => (
                  <NumberField
                    key={label}
                    label={label}
                    value={rect[index]}
                    onCommit={value => {
                      const next = [...rect] as Rect
                      next[index] = value
                      setRect(id, next)
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="wdw-button"
                  onClick={() => {
                    const rest = { ...regions }
                    delete rest[id]
                    save([{ op: 'set', path: 'entities.regions', value: rest }])
                  }}
                >
                  {t('propsRemove')}
                </button>
              </li>
            )
          })}
          {regionIds.length === 0 && <li className="wdw-muted">{t('propsNoRegions')}</li>}
        </ul>
        <div className="wdw-row">
          <input
            className="wdw-input"
            value={newRegion}
            placeholder="r.goal"
            onChange={event => setNewRegion(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addRegion() } }}
          />
          <button type="button" className="wdw-button" disabled={regionTaken} onClick={addRegion}>{t('propsAddRegion')}</button>
        </div>
        <p className="wdw-muted">{t('propsNewRegionHint')}</p>

        <h3>{t('propsRules')}</h3>
        <div className="wdw-props-rules">
          <div>
            <p className="wdw-muted">{t('propsWin')}</p>
            <RuleEditor t={t} rule={rules.win} onChange={next => setRule('win', next)} />
          </div>
          <div>
            <p className="wdw-muted">{t('propsLose')}</p>
            <RuleEditor t={t} rule={rules.lose} onChange={next => setRule('lose', next)} />
          </div>
        </div>
      </fieldset>
    </section>
  )
}
