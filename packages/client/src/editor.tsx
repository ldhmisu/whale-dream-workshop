/**
 * 工坊: the map editor. Every change it makes goes through the Host's map
 * service, the same one the agent tools use, so both edit one set of files.
 */
import * as React from 'react'
import {
  MAP_ID, tileColor, type Difficulty, type MapBrief, type MapFiles, type PatchOp, type Rect, type ThemeId,
} from '@wdw/mapkit'
import type { MapEntry } from '@wdw/protocol'
import {
  EntityPanel, defChoices, entityAt, freshId, placementOf, placementPath, type EntityKind, type Selected,
} from './editor-entity.tsx'
import { MapProperties } from './editor-props.tsx'
import { DialoguePanel } from './editor-dialogues.tsx'
import { TriggerPanel } from './editor-triggers.tsx'
import { createEditorView, hex, type EditorTile, type EditorView, type StrokePhase } from './editor-view.ts'
import { nameOf, type Key, type T } from './i18n.ts'
import type { HostLink } from './net.ts'

const THEMES: { id: ThemeId; key: Key }[] = [
  { id: 'meadow', key: 'themeMeadow' },
  { id: 'desert', key: 'themeDesert' },
  { id: 'harbor', key: 'themeHarbor' },
  { id: 'ruins', key: 'themeRuins' },
  { id: 'snow', key: 'themeSnow' },
]

const DIFFICULTIES: { id: Difficulty; key: Key }[] = [
  { id: 'easy', key: 'diffEasy' },
  { id: 'normal', key: 'diffNormal' },
  { id: 'hard', key: 'diffHard' },
]

type Layer = 'ground' | 'height' | 'block'
type Tool = Layer | 'spawn' | 'region' | 'select' | EntityKind

interface ToolInfo {
  id: Tool
  key: Key
  hint: Key
  /** The first tool of a group, set apart from the one before it. */
  gap?: boolean
}

const TOOLS: ToolInfo[] = [
  { id: 'ground', key: 'toolGround', hint: 'toolHintGround' },
  { id: 'height', key: 'toolHeight', hint: 'toolHintHeight' },
  { id: 'block', key: 'toolBlock', hint: 'toolHintBlock' },
  { id: 'spawn', key: 'toolSpawn', hint: 'toolHintSpawn' },
  { id: 'region', key: 'toolRegion', hint: 'toolHintRegion' },
  { id: 'select', key: 'toolSelect', hint: 'toolHintSelect', gap: true },
  { id: 'unit', key: 'toolUnit', hint: 'toolHintUnit' },
  { id: 'item', key: 'toolItem', hint: 'toolHintItem' },
  { id: 'structure', key: 'toolStructure', hint: 'toolHintStructure' },
]

const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/** One press on the map and everything dragged over until the button comes up. */
type Stroke =
  | { kind: 'paint'; base: MapFiles; layer: Layer; value: string; rows: Map<number, string> }
  | { kind: 'region'; from: EditorTile }
  | { kind: 'move'; target: Selected }

export interface EditorPanelProps {
  t: T
  link: HostLink
  /** Play a map in the game panel. */
  play: (id: string) => void
}

function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function EditorPanel({ t, link, play }: EditorPanelProps): React.ReactElement {
  const [maps, setMaps] = React.useState<MapEntry[] | null>(null)
  const [id, setId] = React.useState<string | null>(null)
  const [files, setFiles] = React.useState<MapFiles | null>(null)
  const [problems, setProblems] = React.useState<string[]>([])
  const [hover, setHover] = React.useState<EditorTile | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [name, setName] = React.useState('')
  const [newId, setNewId] = React.useState('')
  const [theme, setTheme] = React.useState<ThemeId>('meadow')
  const [difficulty, setDifficulty] = React.useState<Difficulty>('normal')
  const [tool, setTool] = React.useState<Tool>('ground')
  const [tile, setTile] = React.useState('')
  const [level, setLevel] = React.useState(0)
  const [blocked, setBlocked] = React.useState(true)
  const [spawnId, setSpawnId] = React.useState('')
  const [regionId, setRegionId] = React.useState('')
  const [selected, setSelected] = React.useState<Selected | null>(null)
  const [defPick, setDefPick] = React.useState('')
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const view = React.useRef<EditorView | null>(null)
  const stroke = React.useRef<Stroke | null>(null)
  const strokeRef = React.useRef<(phase: StrokePhase, at: EditorTile | null) => void>(() => {})
  const queue = React.useRef<Promise<void>>(Promise.resolve())
  const editing = React.useRef(false)
  /** Bumped around every edit, so a read that started before it never wins. */
  const version = React.useRef(0)

  const refreshMaps = React.useCallback(async (): Promise<void> => {
    try {
      const list = await link.maps()
      setMaps(list)
      setId(current => (current !== null && list.some(entry => entry.id === current)
        ? current
        : list.find(entry => entry.source === 'user')?.id ?? list[0]?.id ?? null))
    } catch (cause) {
      setFailure(reasonOf(cause))
    }
  }, [link])

  React.useEffect(() => { void refreshMaps() }, [refreshMaps])

  // Whoever writes the files of the open map, this panel shows them again.
  React.useEffect(() => {
    if (id === null) {
      setFiles(null)
      setProblems([])
      return
    }
    let live = true
    setSelected(null)
    const load = async (): Promise<void> => {
      const started = version.current
      try {
        const [next, found] = await Promise.all([link.map(id), link.check(id)])
        if (!live || started !== version.current) return
        setFiles(next)
        setProblems(found)
        setFailure(null)
      } catch (cause) {
        if (live) setFailure(reasonOf(cause))
      }
    }
    void load()
    link.watch(id, () => { void load() })
    return () => {
      live = false
      link.unwatch()
    }
  }, [id, link])

  React.useEffect(() => {
    const element = canvas.current
    if (element === null) return
    const created = createEditorView(element, {
      onHover: setHover,
      onStroke: (phase, at) => { strokeRef.current(phase, at) },
    })
    view.current = created
    return () => {
      created.destroy()
      view.current = null
    }
  }, [])

  React.useEffect(() => { view.current?.draw(files) }, [files])

  const selectedAt = React.useMemo(() => {
    if (files === null || selected === null) return null
    const placed = placementOf(files, selected)
    return placed === null ? null : { x: placed.x, y: placed.y }
  }, [files, selected])

  React.useEffect(() => { view.current?.setMark(selectedAt) }, [selectedAt])

  /** Send one patch, after every patch sent before it. */
  const save = React.useCallback((ops: PatchOp[]): Promise<void> => {
    if (id === null || ops.length === 0) return Promise.resolve()
    const run = queue.current.then(async () => {
      editing.current = true
      version.current++
      setBusy(true)
      try {
        const saved = await link.edit(id, ops)
        version.current++
        setFiles(saved.files)
        setProblems(saved.problems)
        setFailure(null)
        if (ops.some(op => op.path.startsWith('map.name'))) void refreshMaps()
      } catch (cause) {
        setFailure(reasonOf(cause))
      } finally {
        editing.current = false
        setBusy(false)
      }
    })
    queue.current = run
    return run
  }, [id, link, refreshMaps])

  const entry = maps?.find(item => item.id === id) ?? null
  const readOnly = entry?.source === 'bundled'
  const legend = files?.terrain?.legend ?? {}
  /** One swatch per tile, even when the legend gives it more than one character. */
  const palette = Object.keys(legend).sort()
    .map(char => ({ char, name: legend[char] ?? char }))
    .filter((item, index, all) => all.findIndex(other => other.name === item.name) === index)
  const paintChar = palette.some(item => item.char === tile) ? tile : palette[0]?.char ?? ''
  const spawns = files?.map?.spawns ?? []
  const currentSpawn = spawns.some(spawn => spawn.id === spawnId) ? spawnId : spawns[0]?.id ?? ''
  const regions = files?.entities?.regions ?? {}
  const currentRegion = regionId in regions ? regionId : Object.keys(regions).sort()[0] ?? ''
  /** The placement tool in hand, if the tool puts entities down rather than painting. */
  const placing: EntityKind | null = tool === 'unit' || tool === 'item' || tool === 'structure' ? tool : null
  const choices = files === null || placing === null ? [] : defChoices(files, placing)
  const currentDef = choices.some(choice => choice.id === defPick) ? defPick : choices[0]?.id ?? ''

  const paintAt = (at: EditorTile): void => {
    const current = stroke.current
    if (current === null || current.kind !== 'paint') return
    const rows = current.base.terrain?.[current.layer]
    if (!Array.isArray(rows)) return
    const original = current.rows.get(at.y) ?? rows[at.y]
    if (typeof original !== 'string' || at.x >= original.length) return
    const next = original.slice(0, at.x) + current.value + original.slice(at.x + 1)
    if (next === original) return
    current.rows.set(at.y, next)
    const merged = rows.slice()
    for (const [y, row] of current.rows) merged[y] = row
    const terrain = { ...current.base.terrain }
    if (current.layer === 'ground') terrain.ground = merged
    else if (current.layer === 'height') terrain.height = merged
    else terrain.block = merged
    view.current?.draw({ ...current.base, terrain })
  }

  const handleStroke = (phase: StrokePhase, at: EditorTile | null): void => {
    if (files === null) return
    if (phase === 'start') {
      // A press that starts nothing must not leave the stroke before it waiting for its release.
      stroke.current = null
      view.current?.setDraft(null)
      if (editing.current || at === null) return
      if (tool === 'select') {
        const hit = entityAt(files, at.x, at.y)
        setSelected(hit)
        if (hit !== null && !readOnly) stroke.current = { kind: 'move', target: hit }
        return
      }
      if (readOnly) return
      if (tool === 'unit' || tool === 'item' || tool === 'structure') {
        const hit = entityAt(files, at.x, at.y)
        if (hit !== null) {
          setSelected(hit)
          return
        }
        if (currentDef === '') return
        const id = freshId(files, tool)
        void save([{ op: 'set', path: placementPath(tool, id), value: { def: currentDef, x: at.x, y: at.y } }])
        setSelected({ kind: tool, id })
        return
      }
      if (tool === 'spawn') {
        if (currentSpawn === '') return
        const moved = spawns.map(spawn => (spawn.id === currentSpawn ? { ...spawn, x: at.x, y: at.y } : spawn))
        void save([{ op: 'set', path: 'map.spawns', value: moved }])
        return
      }
      if (tool === 'region') {
        if (currentRegion === '') return
        stroke.current = { kind: 'region', from: at }
        view.current?.setDraft([at.x, at.y, at.x, at.y])
        return
      }
      const value = tool === 'ground' ? paintChar : tool === 'height' ? String(level) : blocked ? '1' : '0'
      if (value === '' || !Array.isArray(files.terrain?.[tool])) return
      stroke.current = { kind: 'paint', base: files, layer: tool, value, rows: new Map() }
      paintAt(at)
      return
    }

    const current = stroke.current
    if (current === null) return
    if (current.kind === 'region') {
      if (phase === 'move') {
        if (at !== null) view.current?.setDraft([current.from.x, current.from.y, at.x, at.y])
        return
      }
      stroke.current = null
      view.current?.setDraft(null)
      if (at === null || currentRegion === '') return
      const rect: Rect = [
        Math.min(current.from.x, at.x), Math.min(current.from.y, at.y),
        Math.max(current.from.x, at.x), Math.max(current.from.y, at.y),
      ]
      void save([{ op: 'set', path: 'entities.regions', value: { ...regions, [currentRegion]: { rect } } }])
      return
    }
    if (current.kind === 'move') {
      if (phase === 'move') {
        if (at !== null) view.current?.setMark(at)
        return
      }
      stroke.current = null
      const placed = placementOf(files, current.target)
      view.current?.setMark(placed === null ? null : { x: placed.x, y: placed.y })
      if (at === null || placed === null || (at.x === placed.x && at.y === placed.y)) return
      const path = placementPath(current.target.kind, current.target.id)
      void save([
        { op: 'set', path: `${path}.x`, value: at.x },
        { op: 'set', path: `${path}.y`, value: at.y },
      ])
      return
    }
    if (phase === 'move') {
      if (at !== null) paintAt(at)
      return
    }
    stroke.current = null
    const ops: PatchOp[] = [...current.rows].map(([y, row]) => ({
      op: 'set', path: `terrain.${current.layer}.${y}`, value: row,
    }))
    void save(ops)
  }

  React.useEffect(() => { strokeRef.current = handleStroke })

  const create = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    const title = name.trim()
    const brief: MapBrief = { id: newId.trim(), name: { zh: title, en: title }, theme, difficulty }
    if (title === '' || !MAP_ID.test(brief.id)) {
      setFailure(t('editorBriefInvalid'))
      return
    }
    setBusy(true)
    try {
      const saved = await link.create(brief)
      setFiles(saved.files)
      setProblems(saved.problems)
      setFailure(null)
      setName('')
      setNewId('')
      await refreshMaps()
      setId(brief.id)
    } catch (cause) {
      setFailure(reasonOf(cause))
    } finally {
      setBusy(false)
    }
  }

  const active = TOOLS.find(item => item.id === tool) ?? TOOLS[0]
  const toolHint = tool === 'spawn' && currentSpawn === '' ? t('toolPickSpawn')
    : tool === 'region' && currentRegion === '' ? t('toolPickRegion')
      : placing !== null && currentDef === '' ? t('toolNoDefs')
        : t(active.hint)
  const hoverText = React.useMemo(() => {
    if (files === null || hover === null) return t('editorHoverHint')
    const tile = files.terrain.legend[files.terrain.ground[hover.y]?.[hover.x] ?? ''] ?? '?'
    const level = files.terrain.height[hover.y]?.[hover.x] ?? '?'
    const blocked = files.terrain.block[hover.y]?.[hover.x] === '1'
    return t('editorTile', { x: hover.x, y: hover.y, tile, height: level, state: t(blocked ? 'editorBlocked' : 'editorFree') })
  }, [files, hover, t])

  return (
    <>
      {failure !== null && <p className="wdw-notice" data-tone="error">{t('editorFailed', { reason: failure })}</p>}
      <div className="wdw-editor">
        <aside className="wdw-editor-side">
          <section className="wdw-card">
            <div className="wdw-card-head"><h2 className="wdw-card-title">{t('editorMaps')}</h2></div>
            {maps === null ? <p className="wdw-muted">{t('editorLoading')}</p> : (
              <ul className="wdw-editor-maps">
                {maps.map(item => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="wdw-button"
                      data-kind={item.id === id ? 'primary' : undefined}
                      aria-pressed={item.id === id}
                      onClick={() => { setId(item.id) }}
                    >
                      {nameOf(item.name, item.id)} · {item.w}×{item.h} · {t(item.source === 'bundled' ? 'mapBundled' : 'mapLocal')}
                    </button>
                  </li>
                ))}
                {maps.length === 0 && <li className="wdw-muted">{t('editorNoMaps')}</li>}
              </ul>
            )}
          </section>
          <section className="wdw-card">
            <div className="wdw-card-head"><h2 className="wdw-card-title">{t('editorNew')}</h2></div>
            <form onSubmit={event => { void create(event) }}>
              <label className="wdw-field">
                {t('editorNewName')}
                <input className="wdw-input" value={name} onChange={event => setName(event.target.value)} />
              </label>
              <label className="wdw-field">
                {t('editorNewId')}
                <input className="wdw-input" value={newId} placeholder="my-map" onChange={event => setNewId(event.target.value)} />
                <span className="wdw-muted">{t('editorNewIdHint')}</span>
              </label>
              <label className="wdw-field">
                {t('editorNewTheme')}
                <select className="wdw-input" value={theme} onChange={event => setTheme(event.target.value as ThemeId)}>
                  {THEMES.map(item => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
                </select>
              </label>
              <label className="wdw-field">
                {t('editorNewDifficulty')}
                <select className="wdw-input" value={difficulty} onChange={event => setDifficulty(event.target.value as Difficulty)}>
                  {DIFFICULTIES.map(item => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
                </select>
              </label>
              <div className="wdw-row">
                <button type="submit" className="wdw-button" data-kind="primary" disabled={busy}>{t('editorCreate')}</button>
              </div>
            </form>
          </section>
        </aside>
        <div className="wdw-editor-main">
          <section className="wdw-card">
            <div className="wdw-card-head">
              <h2 className="wdw-card-title">{entry === null ? t('editorPick') : nameOf(entry.name, entry.id)}</h2>
              <div className="wdw-row">
                {problems.length > 0 && <span className="wdw-muted">{t('editorPlayBlocked')}</span>}
                <button
                  type="button"
                  className="wdw-button"
                  data-kind="primary"
                  disabled={id === null || files === null || problems.length > 0}
                  onClick={() => { if (id !== null) play(id) }}
                >
                  {t('editorPlay')}
                </button>
              </div>
            </div>
            {readOnly && <p className="wdw-notice">{t('editorReadOnly')}</p>}
            {files !== null && (
              <div className="wdw-editor-tools">
                <div className="wdw-row">
                  {TOOLS.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      className={item.gap === true ? 'wdw-button wdw-tool-gap' : 'wdw-button'}
                      data-kind={tool === item.id ? 'primary' : undefined}
                      aria-pressed={tool === item.id}
                      disabled={readOnly && item.id !== 'select'}
                      onClick={() => setTool(item.id)}
                    >
                      {t(item.key)}
                    </button>
                  ))}
                </div>
                {placing !== null && choices.length > 0 && (
                  <div className="wdw-palette">
                    {choices.map(choice => (
                      <button
                        key={choice.id}
                        type="button"
                        className="wdw-swatch"
                        aria-pressed={choice.id === currentDef}
                        disabled={readOnly}
                        onClick={() => setDefPick(choice.id)}
                      >
                        <span className="wdw-swatch-color" style={{ background: choice.color }} />
                        {choice.label}
                      </button>
                    ))}
                  </div>
                )}
                {tool === 'ground' && (
                  <div className="wdw-palette">
                    {palette.map(item => (
                      <button
                        key={item.char}
                        type="button"
                        className="wdw-swatch"
                        aria-pressed={item.char === paintChar}
                        disabled={readOnly}
                        onClick={() => setTile(item.char)}
                      >
                        <span className="wdw-swatch-color" style={{ background: hex(tileColor(item.name)) }} />
                        {item.name}
                      </button>
                    ))}
                  </div>
                )}
                {tool === 'height' && (
                  <div className="wdw-palette">
                    {LEVELS.map(value => (
                      <button
                        key={value}
                        type="button"
                        className="wdw-swatch"
                        aria-pressed={value === level}
                        disabled={readOnly}
                        onClick={() => setLevel(value)}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                )}
                {tool === 'block' && (
                  <div className="wdw-row">
                    <button
                      type="button"
                      className="wdw-swatch"
                      aria-pressed={!blocked}
                      disabled={readOnly}
                      onClick={() => setBlocked(false)}
                    >
                      {t('editorFree')}
                    </button>
                    <button
                      type="button"
                      className="wdw-swatch"
                      aria-pressed={blocked}
                      disabled={readOnly}
                      onClick={() => setBlocked(true)}
                    >
                      {t('editorBlocked')}
                    </button>
                  </div>
                )}
                <p className="wdw-muted">{toolHint}</p>
              </div>
            )}
            <div className="wdw-editor-canvas">
              <canvas ref={canvas} className="wdw-editor-view" />
            </div>
            <p className="wdw-muted">{hoverText}</p>
            {id !== null && files !== null && (problems.length > 0
              ? (
                <ul className="wdw-tool-problems">
                  {problems.map((problem, index) => <li key={index}>{problem}</li>)}
                </ul>
              )
              : <p className="wdw-muted">{t('editorValid')}</p>)}
          </section>
          {id !== null && files !== null && (
            <EntityPanel
              t={t}
              files={files}
              readOnly={readOnly}
              save={ops => { void save(ops) }}
              selected={selected}
              onClose={() => setSelected(null)}
            />
          )}
          {id !== null && files !== null && (
            <MapProperties
              t={t}
              files={files}
              readOnly={readOnly}
              save={ops => { void save(ops) }}
              spawnId={currentSpawn}
              onSpawn={setSpawnId}
              regionId={currentRegion}
              onRegion={setRegionId}
            />
          )}
          {id !== null && files !== null && (
            <TriggerPanel
              t={t}
              files={files}
              readOnly={readOnly}
              save={ops => { void save(ops) }}
            />
          )}
          {id !== null && files !== null && (
            <DialoguePanel
              key={id}
              t={t}
              files={files}
              readOnly={readOnly}
              save={ops => { void save(ops) }}
            />
          )}
        </div>
      </div>
    </>
  )
}
