/**
 * 工坊: the map editor. Every change it makes goes through the Host's map
 * service, the same one the agent tools use, so both edit one set of files.
 */
import * as React from 'react'
import { MAP_ID, type Difficulty, type MapBrief, type MapFiles, type ThemeId } from '@wdw/mapkit'
import type { MapEntry } from '@wdw/protocol'
import { createEditorView, type EditorTile, type EditorView } from './editor-view.ts'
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
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const view = React.useRef<EditorView | null>(null)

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
    const load = async (): Promise<void> => {
      try {
        const [next, found] = await Promise.all([link.map(id), link.check(id)])
        if (!live) return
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
    const created = createEditorView(element, { onHover: setHover })
    view.current = created
    return () => {
      created.destroy()
      view.current = null
    }
  }, [])

  React.useEffect(() => { view.current?.draw(files) }, [files])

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

  const entry = maps?.find(item => item.id === id) ?? null
  const readOnly = entry?.source === 'bundled'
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
        <section className="wdw-card wdw-editor-main">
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
      </div>
    </>
  )
}
