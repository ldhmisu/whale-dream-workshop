/** Whale Dream Workshop, Client half: the game view with its HUD, and the networking tools. */
import * as React from 'react'
import { loadMap, type LoadedMap, type MapPreview, type Objective, type PreviewMark } from '@wdw/mapkit'
import type { LanState, MapEntry } from '@wdw/protocol'
import { TICKS_PER_SECOND, type SaveFile, type SimEvent } from '@wdw/sim'
import { createGameView, type GameView } from './game.ts'
import { EditorPanel } from './editor.tsx'
import { NS, en, nameOf, zh, type Key } from './i18n.ts'
import { HostLink, connectDirect, connectRelay, probe, roomUrl } from './net.ts'
import { createNetSession, type NetSession } from './net-session.ts'
import { createSimHost, type GameSim, type SimHost } from './sim-host.ts'
import { css } from './styles.ts'

type T = (key: Key, params?: Record<string, unknown>) => string

/** The id shared by the sidebar entry and the main panel it selects. */
const PANEL_ID = 'wdw'
/** The map the panel plays until a card or the picker asks for another one. */
const DEFAULT_MAP_ID = 'demo-lighthouse'
/** The agent tools whose results carry a map card. */
const CARD_TOOLS = ['wdw_map', 'wdw_story', 'wdw_playtest']

/**
 * The map the panel should play. A tool card asks for one from the chat, the
 * picker asks for one from the panel; both go through this one store so the
 * panel and the card never disagree about which map is on screen.
 */
const requestedListeners = new Set<() => void>()
let requestedId = DEFAULT_MAP_ID
let requestedVersion = 0

function requestMap(id: string): void {
  if (id === requestedId) return
  requestedId = id
  requestedVersion++
  for (const listener of [...requestedListeners]) listener()
}

function subscribeRequested(listener: () => void): () => void {
  requestedListeners.add(listener)
  return () => { requestedListeners.delete(listener) }
}

function useRequestedMap(): string {
  return React.useSyncExternalStore(subscribeRequested, () => requestedId)
}

function useRequestedVersion(): number {
  return React.useSyncExternalStore(subscribeRequested, () => requestedVersion)
}

/**
 * The room this page has joined, or null, and the address it was reached at.
 * The card that joins a room and the game area that plays it are far apart in
 * the panel, so they meet in this one store.
 */
const roomListeners = new Set<() => void>()
let roomSession: NetSession | null = null
let roomAddress = ''

function setRoom(session: NetSession | null, address = ''): void {
  roomSession = session
  roomAddress = address
  for (const listener of [...roomListeners]) listener()
}

function subscribeRoom(listener: () => void): () => void {
  roomListeners.add(listener)
  return () => { roomListeners.delete(listener) }
}

function useRoom(): NetSession | null {
  return React.useSyncExternalStore(subscribeRoom, () => roomSession)
}

function useRoomAddress(): string {
  return React.useSyncExternalStore(subscribeRoom, () => roomAddress)
}

/** Leave the room this page is in and go back to the first screen. */
function leaveRoom(session: NetSession): void {
  session.leave()
  setRoom(null)
  goHome()
}

/** The ways to play, the workshop, and the first screen that offers them. */
type Mode = 'home' | 'local' | 'lan' | 'server' | 'editor'
const modeListeners = new Set<() => void>()
let mode: Mode = 'home'
/** True once a map has been chosen for local play; until then the local screen is the map list. */
let picked = false

function changedMode(): void {
  for (const listener of [...modeListeners]) listener()
}

function subscribeMode(listener: () => void): () => void {
  modeListeners.add(listener)
  return () => { modeListeners.delete(listener) }
}

function useMode(): Mode {
  return React.useSyncExternalStore(subscribeMode, () => mode)
}

function usePicked(): boolean {
  return React.useSyncExternalStore(subscribeMode, () => picked)
}

function setMode(next: Mode): void {
  if (mode === next) return
  mode = next
  changedMode()
}

function goHome(): void {
  picked = false
  mode = 'home'
  changedMode()
}

/** Back to the map list, to play another map alone. */
function showMaps(): void {
  if (!picked) return
  picked = false
  changedMode()
}

/** Play a map alone, straight from wherever it was picked. */
function playMap(id: string): void {
  requestMap(id)
  picked = true
  mode = 'local'
  changedMode()
}

/**
 * The browser services this plugin uses. Declared locally because the host's
 * client packages are not installed as types here.
 */
interface SlotOptions {
  name: string
  id?: string
  key?: string
  order?: number
  locale?: string
  label?: () => string
  inject?: () => Record<string, unknown>
}

interface ClientContext {
  slots: {
    inject(slot: string, contribute: () => unknown): unknown
    register(options: SlotOptions, component: unknown): unknown
  }
  locale: {
    register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void
    bind(namespace: string): T
  }
  layout: {
    /** Throws when no main panel is registered under this key. */
    selectPanel(panelId: string | null): void
  }
  effect(setup: () => (() => void) | void, label?: string): unknown
}

interface PanelProps {
  t: T
  link: HostLink
}

function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** The name of a placed unit, from the id a quest or dialogue line points at. */
function speakerOf(map: LoadedMap, placement: string | undefined): string {
  if (placement === undefined) return ''
  const placed = map.placements.units.find(unit => unit.id === placement)
  return placed === undefined ? placement : nameOf(map.units[placed.def]?.name, placed.def)
}

function objectiveText(objective: Objective): string {
  if (objective.text !== undefined) return nameOf(objective.text, '')
  if (objective.kind === 'kill') return objective.tag
  if (objective.kind === 'reach') return objective.region
  if (objective.kind === 'pickup') return objective.item
  return objective.dialogue
}

/** One line of the battle log, or null for events too frequent to write down. */
function describe(t: T, map: LoadedMap, event: SimEvent): string | null {
  if (event.t === 'death') return t('logDeath', { name: nameOf(map.units[event.def]?.name, event.def) })
  if (event.t === 'pickup') return t('logPickup', { name: nameOf(map.items[event.item]?.name, event.item), count: event.count })
  if (event.t === 'cast') return t('logCast', { name: nameOf(map.skills[event.skill]?.name, event.skill) })
  if (event.t === 'status') return t(event.status === 'won' ? 'gameWon' : 'gameLost')
  if (event.t === 'quest') {
    return t(event.state === 'done' ? 'logQuestDone' : 'logQuestStart', { name: nameOf(map.quests[event.quest]?.name, event.quest) })
  }
  if (event.t === 'dialogue') {
    const node = map.dialogues[event.dialogue]?.nodes[event.node]
    return node === undefined ? null : t('logTalk', { name: speakerOf(map, node.speaker) })
  }
  return null
}

interface HudProps {
  t: T
  map: LoadedMap
  sim: GameSim
  view: GameView | null
  /** Solo only: a room game is saved and restarted by whoever hosts it. */
  solo?: { mapId: string; save: () => Promise<SaveFile>; restart: (save?: SaveFile) => void }
}

/** Hero, skills, bag, battle log, and the save buttons under the game view. */
function Hud({ t, map, sim, view, solo }: HudProps): React.ReactElement {
  const snapshot = React.useSyncExternalStore(sim.subscribe, sim.snapshot)
  const log = React.useSyncExternalStore(sim.subscribe, sim.log)
  const failure = React.useSyncExternalStore(sim.subscribe, sim.failure)
  const [notice, setNotice] = React.useState<string | null>(null)
  const hero = snapshot?.entities.find(entity => entity.id === snapshot.hero)
  const skills = hero === undefined ? [] : map.units[hero.def]?.skills ?? []
  const saveKey = `wdw:save:${solo?.mapId ?? ''}`

  const save = async (): Promise<void> => {
    if (solo === undefined) return
    try {
      const file = await solo.save()
      localStorage.setItem(saveKey, JSON.stringify(file))
      setNotice(t('gameSaved', { tick: file.tick }))
    } catch (cause) {
      setNotice(t('gameSaveFailed', { reason: reasonOf(cause) }))
    }
  }

  const load = (): void => {
    if (solo === undefined) return
    const raw = localStorage.getItem(saveKey)
    if (raw === null) {
      setNotice(t('gameNoSave'))
      return
    }
    try {
      solo.restart(JSON.parse(raw) as SaveFile)
      setNotice(null)
    } catch (cause) {
      setNotice(t('gameLoadFailed', { reason: reasonOf(cause) }))
    }
  }

  const lines = log
    .map(entry => ({ id: entry.id, text: describe(t, map, entry.event) }))
    .filter((line): line is { id: number; text: string } => line.text !== null)
    .reverse()

  const open = snapshot?.story.dialogue ?? null
  const node = open === null ? undefined : map.dialogues[open.id]?.nodes[open.node]
  const quests = (snapshot?.story.quests ?? []).filter(quest => quest.state !== 'locked')
  const choose = (option?: number): void => {
    if (hero !== undefined) sim.send({ t: 'choose', actor: hero.id, ...(option === undefined ? {} : { option }) })
  }

  return (
    <section className="wdw-card wdw-hud">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{nameOf(map.name, map.id)}</h2>
        {solo !== undefined && (
          <div className="wdw-row">
            <button type="button" className="wdw-button" onClick={() => { void save() }}>{t('gameSave')}</button>
            <button type="button" className="wdw-button" onClick={load}>{t('gameLoad')}</button>
            <button type="button" className="wdw-button" onClick={() => { solo.restart(); setNotice(null) }}>
              {t('gameRestart')}
            </button>
          </div>
        )}
      </div>
      {hero !== undefined && (
        <div className="wdw-hp">
          <span>{nameOf(map.units[hero.def]?.name, hero.def)}</span>
          <div className="wdw-bar"><span style={{ width: `${(hero.hp / hero.maxHp) * 100}%` }} /></div>
          <span className="wdw-hp-text">{hero.hp} / {hero.maxHp}</span>
        </div>
      )}
      <div className="wdw-slots">
        {skills.map((id, index) => {
          const left = hero?.cooldowns?.[id] ?? 0
          return (
            <button
              key={id}
              type="button"
              className="wdw-slot"
              disabled={view === null || left > 0}
              onClick={() => { view?.cast(id) }}
            >
              <span className="wdw-slot-key">{index + 1}</span>
              {nameOf(map.skills[id]?.name, id)}
              {left > 0 && <span className="wdw-slot-note">{t('gameCooldown', { seconds: (left / TICKS_PER_SECOND).toFixed(1) })}</span>}
            </button>
          )
        })}
        {(hero?.inventory ?? []).map(entry => (
          <button
            key={entry.def}
            type="button"
            className="wdw-slot"
            data-kind="item"
            disabled={view === null || map.items[entry.def]?.type !== 'consumable'}
            onClick={() => { view?.use(entry.def) }}
          >
            {nameOf(map.items[entry.def]?.name, entry.def)} ×{entry.count}
          </button>
        ))}
      </div>
      {node !== undefined && open !== null && (
        <div className="wdw-dialogue">
          <b>{speakerOf(map, node.speaker)}</b>
          <p>{nameOf(node.text, '')}</p>
          <div className="wdw-row">
            {(node.options ?? []).length === 0
              ? (
                <button type="button" className="wdw-button" data-kind="primary" onClick={() => { choose() }}>
                  {t('dialogueContinue')}
                </button>
              )
              : (node.options ?? []).map((option, index) => (
                <button key={index} type="button" className="wdw-button" onClick={() => { choose(index) }}>
                  {nameOf(option.text, '')}
                </button>
              ))}
          </div>
        </div>
      )}
      <div className="wdw-quests">
        <h3 className="wdw-card-title">{t('questTitle')}</h3>
        {quests.length === 0
          ? <p className="wdw-muted">{t('questEmpty')}</p>
          : (
            <ul className="wdw-quest-list">
              {quests.map(quest => {
                const def = map.quests[quest.id]
                if (def === undefined) return null
                return (
                  <li key={quest.id} data-state={quest.state}>
                    <div className="wdw-quest-head">
                      <b>{nameOf(def.name, quest.id)}</b>
                      <span>{quest.state === 'done' ? t('questDone') : t('questActive')}</span>
                    </div>
                    <ul className="wdw-objectives">
                      {def.objectives.map((objective, index) => (
                        <li key={index} data-done={quest.objectives[index] === true ? 'yes' : 'no'}>
                          {objectiveText(objective)}
                        </li>
                      ))}
                    </ul>
                  </li>
                )
              })}
            </ul>
          )}
      </div>
      {snapshot?.status === 'won' && <p className="wdw-notice" data-tone="good">{t('gameWon')}</p>}
      {snapshot?.status === 'lost' && <p className="wdw-notice" data-tone="error">{t('gameLost')}</p>}
      {failure !== null && <p className="wdw-notice" data-tone="error">{t('gameFailed', { reason: failure })}</p>}
      {notice !== null && <p className="wdw-notice">{notice}</p>}
      <ul className="wdw-log">
        {lines.length === 0
          ? <li>{t('gameLogEmpty')}</li>
          : lines.map(line => <li key={line.id}>{line.text}</li>)}
      </ul>
    </section>
  )
}

interface Session {
  map: LoadedMap
  sim: SimHost
}

/** The game: loads the map, runs the simulation in a worker, and draws it. */
function PlayView({ t, link }: { t: T; link: HostLink }): React.ReactElement {
  const stage = React.useRef<HTMLDivElement>(null)
  const mapId = useRequestedMap()
  const [session, setSession] = React.useState<Session | null>(null)
  const [view, setView] = React.useState<GameView | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  const failed = React.useRef(false)

  // A load that failed while the channel was down gets one more try per reopening.
  React.useEffect(() => {
    let last = link.status
    return link.subscribe(() => {
      const now = link.status
      if (now === last) return
      last = now
      if (now !== 'open' || !failed.current) return
      failed.current = false
      setAttempt(count => count + 1)
    })
  }, [link])

  React.useEffect(() => {
    let disposed = false
    let sim: SimHost | undefined
    setFailure(null)
    setSession(null)
    void (async () => {
      const map = loadMap(await link.map(mapId))
      if (disposed) return
      sim = createSimHost(map)
      setSession({ map, sim })
    })().catch((cause: unknown) => {
      if (disposed) return
      failed.current = true
      setFailure(reasonOf(cause))
    })
    return () => {
      disposed = true
      sim?.destroy()
    }
  }, [link, attempt, mapId])

  React.useEffect(() => {
    const element = stage.current
    if (session === null || element === null) return undefined
    let created: GameView | undefined
    let disposed = false
    void createGameView(element, session.map, session.sim).then(started => {
      if (disposed) started.destroy()
      else {
        created = started
        setView(started)
      }
    }, (cause: unknown) => {
      if (!disposed) setFailure(reasonOf(cause))
    })
    return () => {
      disposed = true
      created?.destroy()
      setView(null)
    }
  }, [session])

  return (
    <>
      <div className="wdw-stage" ref={stage} tabIndex={0} role="application" aria-label={t('stageLabel')}>
        {failure !== null
          ? <p className="wdw-stage-note">{t('gameFailed', { reason: failure })}</p>
          : session === null && <p className="wdw-stage-note">{t('gameLoading')}</p>}
      </div>
      <p className="wdw-hint">{t('gameHint')}</p>
      {session !== null && (
        <Hud
          t={t}
          map={session.map}
          sim={session.sim}
          view={view}
          solo={{
            mapId,
            save: () => session.sim.save(),
            restart: next => { session.sim.restart(next) },
          }}
        />
      )}
    </>
  )
}

/** The game a room runs: the same view and HUD, driven by what the room sends. */
function OnlineGame({ t, session, map }: { t: T; session: NetSession; map: LoadedMap }): React.ReactElement {
  const stage = React.useRef<HTMLDivElement>(null)
  const [view, setView] = React.useState<GameView | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)

  React.useEffect(() => {
    const element = stage.current
    if (element === null) return undefined
    let created: GameView | undefined
    let disposed = false
    void createGameView(element, map, session, { predict: elapsedMs => session.predict(elapsedMs) }).then(started => {
      if (disposed) started.destroy()
      else {
        created = started
        setView(started)
      }
    }, (cause: unknown) => {
      if (!disposed) setFailure(reasonOf(cause))
    })
    return () => {
      disposed = true
      created?.destroy()
      setView(null)
    }
  }, [session, map])

  return (
    <>
      <div className="wdw-stage" ref={stage} tabIndex={0} role="application" aria-label={t('stageLabel')}>
        {failure !== null
          ? <p className="wdw-stage-note">{t('gameFailed', { reason: failure })}</p>
          : session.reconnecting() && <p className="wdw-stage-note">{t('roomReconnecting')}</p>}
      </div>
      <p className="wdw-hint">{t('gameHint')}</p>
      <div className="wdw-row">
        {session.host() && (
          <button type="button" className="wdw-button" onClick={() => { session.stop() }}>
            {t('roomStop')}
          </button>
        )}
        <button
          type="button"
          className="wdw-button"
          onClick={() => { leaveRoom(session) }}
        >
          {t('joinLeave')}
        </button>
      </div>
      <Hud t={t} map={map} sim={session} view={view} />
    </>
  )
}

function RoomGame({ t, link, session }: PanelProps & { session: NetSession }): React.ReactElement {
  React.useSyncExternalStore(session.subscribe, session.version)
  const map = session.map()
  if (session.status() === 'playing' && map !== null) return <OnlineGame t={t} session={session} map={map} />
  return <Lobby t={t} link={link} session={session} />
}

/** Every map this machine has; the game starts only once one of them is chosen. */
function MapPicker({ t, link }: PanelProps): React.ReactElement {
  const selected = useRequestedMap()
  const requested = useRequestedVersion()
  const linkVersion = React.useSyncExternalStore(link.subscribe, link.snapshot)
  const [maps, setMaps] = React.useState<MapEntry[]>([])
  const [failure, setFailure] = React.useState<string | null>(null)

  // A card may have just created the map this picker is about to show.
  React.useEffect(() => {
    let disposed = false
    void link.maps().then(
      list => {
        if (disposed) return
        setMaps(list)
        setFailure(null)
      },
      (cause: unknown) => { if (!disposed) setFailure(reasonOf(cause)) },
    )
    return () => { disposed = true }
  }, [link, requested, linkVersion])

  return (
    <section className="wdw-card wdw-maps">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{t('mapTitle')}</h2>
        <span className="wdw-muted">{t('mapCount', { count: maps.length })}</span>
      </div>
      <label className="wdw-field">
        {t('mapPick')}
        <select
          className="wdw-input"
          value={selected}
          onChange={event => { requestMap(event.target.value) }}
        >
          {maps.map(entry => (
            <option key={entry.id} value={entry.id}>
              {nameOf(entry.name, entry.id)} · {entry.w}×{entry.h}{entry.source === 'bundled' ? ` · ${t('mapBundled')}` : ''}
            </option>
          ))}
          {maps.some(entry => entry.id === selected) || <option key="requested" value={selected}>{selected}</option>}
        </select>
      </label>
      {failure !== null && <p className="wdw-notice" data-tone="error">{t('mapListFailed', { reason: failure })}</p>}
      <div className="wdw-row">
        <button type="button" className="wdw-button" data-kind="primary" onClick={() => { playMap(selected) }}>
          {t('mapStart')}
        </button>
      </div>
    </section>
  )
}

/** What a map tool result carries for the chat card; the Host builds it in `presentationMeta`. */
interface CardMeta {
  kind: 'wdw-map-card'
  tool: 'map' | 'story' | 'playtest'
  action: string
  id: string | null
  problems?: string[]
  winnable?: boolean
  seconds?: number
  stuck?: string
  preview?: MapPreview
}

interface CardProps {
  t: T
  play: (id: string) => void
  toolName: string
  phase: 'preparing' | 'start' | 'result'
  block: unknown
}

const MARK_COLORS: Record<PreviewMark, string> = {
  spawn: '#1f6feb',
  party: '#2ea043',
  hostile: '#d1242f',
  neutral: '#8b949e',
  structure: '#8250df',
  item: '#bf8700',
}

function cardMeta(value: unknown): CardMeta | null {
  if (typeof value !== 'object' || value === null) return null
  const meta = value as Partial<CardMeta>
  return meta.kind === 'wdw-map-card' ? meta as CardMeta : null
}

function isPreview(value: unknown): value is MapPreview {
  if (typeof value !== 'object' || value === null) return false
  const preview = value as Partial<MapPreview>
  return typeof preview.w === 'number' && typeof preview.h === 'number'
    && Array.isArray(preview.ground) && Array.isArray(preview.marks)
}

function resultText(content: unknown): string {
  if (!Array.isArray(content)) return ''
  return content
    .map(part => (typeof part === 'object' && part !== null && (part as { type?: unknown }).type === 'text'
      ? String((part as { text?: unknown }).text ?? '')
      : ''))
    .filter(text => text !== '')
    .join('\n')
}

/** The thumbnail a tool result carries, painted once per preview. */
function Preview({ preview }: { preview: MapPreview }): React.ReactElement {
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const cell = Math.min(14, Math.max(3, Math.floor(320 / preview.w)))

  React.useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (context === null || context === undefined) return
    for (let y = 0; y < preview.h; y++) {
      for (let x = 0; x < preview.w; x++) {
        context.fillStyle = preview.ground[y * preview.w + x] ?? '#202020'
        context.fillRect(x * cell, y * cell, cell, cell)
      }
    }
    for (const mark of preview.marks) {
      context.fillStyle = MARK_COLORS[mark.kind] ?? '#000000'
      context.fillRect(mark.x * cell, mark.y * cell, cell, cell)
    }
  }, [preview, cell])

  return <canvas ref={canvas} className="wdw-preview" width={preview.w * cell} height={preview.h * cell} />
}

/** One map tool result in the chat: the thumbnail, what the run found, and a way into the game. */
function MapCard({ t, play, toolName, phase, block }: CardProps): React.ReactElement {
  if (phase !== 'result') return <p className="wdw-tool-note">{t('toolPending', { tool: toolName })}</p>
  const result = block as { content?: unknown; isError?: boolean; meta?: unknown }
  const text = resultText(result.content)
  const meta = cardMeta(result.meta)
  // A nested call settles without meta, and a call that failed has no picture to draw.
  if (meta === null || !isPreview(meta.preview)) {
    return <pre className="wdw-tool-text" data-error={result.isError === true ? 'yes' : 'no'}>{text}</pre>
  }
  const { preview, id } = meta
  const problems = meta.problems ?? []
  return (
    <div className="wdw-tool">
      <div className="wdw-card-head">
        <b>{id ?? toolName}</b>
        <span className="wdw-muted">{t('toolSize', { w: preview.w, h: preview.h })}</span>
      </div>
      <Preview preview={preview} />
      <div className="wdw-row">
        {meta.winnable !== undefined && (
          <span className="wdw-verdict" data-verdict={meta.winnable ? 'pass' : 'fail'}>
            {meta.winnable ? t('toolWinnable', { seconds: meta.seconds ?? 0 }) : t('toolStuck', { reason: meta.stuck ?? '' })}
          </span>
        )}
        {problems.length > 0 && (
          <span className="wdw-verdict" data-verdict="fail">{t('toolProblems', { count: problems.length })}</span>
        )}
        {id !== null && (
          <button type="button" className="wdw-button" data-kind="primary" onClick={() => { play(id) }}>
            {t('toolPlay')}
          </button>
        )}
      </div>
      {problems.length > 0 && (
        <ul className="wdw-tool-problems">
          {problems.slice(0, 5).map((problem, index) => <li key={index}>{problem}</li>)}
          {problems.length > 5 && <li>{t('toolMore', { count: problems.length - 5 })}</li>}
        </ul>
      )}
    </div>
  )
}

/** This page's channel to its own Host. */
function HostCard({ t, link }: PanelProps): React.ReactElement {
  const status = link.status
  return (
    <section className="wdw-card">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{t('hostTitle')}</h2>
        <span className="wdw-status">
          <span className="wdw-dot" data-state={status} />
          {status === 'open' ? t('hostOpen') : status === 'connecting' ? t('hostConnecting') : t('hostClosed')}
        </span>
      </div>
      {status === 'closed' && (
        <div className="wdw-row">
          <button type="button" className="wdw-button" onClick={() => { link.close(); link.connect() }}>
            {t('hostRetry')}
          </button>
        </div>
      )}
    </section>
  )
}

/** This machine's LAN room: opening it opens a port on the local network. */
function LanCard({ t, link }: PanelProps): React.ReactElement {
  const lan = link.lan
  return (
    <section className="wdw-card">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{t('lanTitle')}</h2>
        {lan.running && (
          <span className="wdw-status">
            <span className="wdw-dot" data-state="open" />
            {t('lanPeers')} {lan.peers}
          </span>
        )}
      </div>
      {lan.running ? (
        <>
          <p className="wdw-notice">{t('lanWarning', { port: lan.port })}</p>
          <dl className="wdw-facts">
            <dt>{t('lanAddress')}</dt>
            <dd>
              {lan.addresses.length > 0
                ? lan.addresses.map(address => `${address}:${lan.port}`).join('  ')
                : t('lanNoAddress')}
            </dd>
            <dt>{t('lanCode')}</dt>
            <dd className="wdw-code">{lan.code}</dd>
          </dl>
          <div className="wdw-row">
            <button type="button" className="wdw-button" onClick={() => { link.send({ t: 'lan-stop' }) }}>
              {t('lanStop')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="wdw-muted">{t('lanOff')}</p>
          {lan.error !== null && (
            <p className="wdw-notice" data-tone="error">{t('lanError', { reason: lan.error })}</p>
          )}
          <div className="wdw-row">
            <button type="button" className="wdw-button" data-kind="primary" onClick={() => { link.send({ t: 'lan-start' }) }}>
              {t('lanStart')}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

interface JoinCardProps extends PanelProps {
  title: string
  note: string
  addressLabel: string
  addressHint: string
  /** Whether this machine may open a room of its own from here. */
  local: boolean
}

/** Joining a room by address; on a local network this machine may open one itself. */
function JoinCard({ t, link, title, note, addressLabel, addressHint, local }: JoinCardProps): React.ReactElement {
  const [address, setAddress] = React.useState('')
  const [code, setCode] = React.useState('')
  const [name, setName] = React.useState(() => localStorage.getItem('wdw:name') ?? '')
  const [notice, setNotice] = React.useState<string | null>(null)
  const lan = link.lan

  const join = (host: string, roomCode: string): void => {
    const url = roomUrl(host, roomCode)
    if (url === null) {
      setNotice(t('joinNeedInput'))
      return
    }
    if (link.status !== 'open') {
      setNotice(t('joinNeedHost'))
      return
    }
    const typed = name.trim().slice(0, 24)
    const chosen = typed === '' ? `${t('roomGuest')}${Math.floor(Math.random() * 900 + 100)}` : typed
    localStorage.setItem('wdw:name', chosen)
    setNotice(null)
    setRoom(createNetSession(link, url, chosen), new URL(url).host)
  }

  const open = async (): Promise<void> => {
    if (link.status !== 'open') {
      setNotice(t('joinNeedHost'))
      return
    }
    setNotice(null)
    if (!lan.running) link.send({ t: 'lan-start' })
    try {
      const state = await link.waitLan(next => next.running && next.port !== null && next.code !== null)
      join(`127.0.0.1:${state.port}`, state.code as string)
    } catch {
      setNotice(t('roomOpenFailed', { reason: link.lan.error ?? 'timeout' }))
    }
  }

  return (
    <section className="wdw-card wdw-room">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{title}</h2>
      </div>
      <p className="wdw-muted">{note}</p>
      <label className="wdw-field">
        {addressLabel}
        <input
          className="wdw-input"
          value={address}
          placeholder={addressHint}
          onChange={event => { setAddress(event.target.value) }}
        />
      </label>
      <label className="wdw-field">
        {t('joinCode')}
        <input className="wdw-input" value={code} onChange={event => { setCode(event.target.value) }} />
      </label>
      <label className="wdw-field">
        {t('roomName')}
        <input
          className="wdw-input"
          value={name}
          placeholder={t('roomNameHint')}
          onChange={event => { setName(event.target.value) }}
        />
      </label>
      {notice !== null && <p className="wdw-notice" data-tone="error">{notice}</p>}
      <div className="wdw-row">
        <button type="button" className="wdw-button" data-kind="primary" onClick={() => { join(address, code) }}>
          {t('joinConnect')}
        </button>
        {local && (lan.running && lan.port !== null && lan.code !== null ? (
          <button type="button" className="wdw-button" onClick={() => { join(`127.0.0.1:${lan.port}`, lan.code as string) }}>
            {t('roomJoinLocal')}
          </button>
        ) : (
          <button type="button" className="wdw-button" onClick={() => { void open() }}>
            {t('roomOpen')}
          </button>
        ))}
      </div>
    </section>
  )
}

/** The lobby of the room this page is in: who is here, what the host may do, and the chat. */
function Lobby({ t, link, session }: PanelProps & { session: NetSession }): React.ReactElement {
  React.useSyncExternalStore(session.subscribe, session.version)
  const [draft, setDraft] = React.useState('')
  const [copied, setCopied] = React.useState(false)
  const status = session.status()
  const lobby = session.lobby()
  const me = session.peerId()
  const host = session.host()
  const notice = session.notice()
  const transport = session.transport()
  const reconnecting = session.reconnecting()
  const address = useRoomAddress()
  const lan = link.lan
  const open = status === 'lobby' || status === 'playing'
  const peers = lobby?.peers ?? []
  const playing = lobby?.phase === 'playing'
  const waiting = peers.filter(peer => !peer.host && peer.connected && !peer.ready)
  const ready = peers.find(peer => peer.id === me)?.ready === true
  const map = lobby?.maps.find(entry => entry.id === lobby.mapId)
  const empty = lobby === null ? 0 : Math.max(0, lobby.maxPeers - peers.length)
  // Only the machine that opened the room can tell others where to find it.
  const share = lan.running && lan.port !== null && lan.code !== null
    ? { addresses: lan.addresses.map(item => `${item}:${lan.port}`), code: lan.code }
    : null

  const say = (): void => {
    session.say(draft)
    setDraft('')
  }

  const copy = async (): Promise<void> => {
    if (share === null) return
    try {
      await navigator.clipboard.writeText(t('roomInvite', { address: share.addresses.join(' / '), code: share.code }))
      setCopied(true)
    } catch { /* the page may refuse the clipboard */ }
  }

  return (
    <div className="wdw-lobby">
      <section className="wdw-card">
        <div className="wdw-card-head">
          <h2 className="wdw-card-title">{t('lobbyTitle')}</h2>
          <span className="wdw-status">
            <span className="wdw-dot" data-state={reconnecting ? 'connecting' : open ? 'open' : status} />
            {lobby !== null && t('roomSeats', { count: peers.length, max: lobby.maxPeers })}
          </span>
        </div>
        {transport !== null && <p className="wdw-muted">{transport === 'direct' ? t('joinDirect') : t('joinRelay')}</p>}
        {status === 'connecting' && <p className="wdw-muted">{t('joinConnecting')}</p>}
        {reconnecting && <p className="wdw-notice">{t('roomReconnecting')}</p>}
        {status === 'closed' && (
          <p className="wdw-notice" data-tone="error">{t('joinFailed', { reason: notice ?? session.reason() ?? '' })}</p>
        )}
        {session.failure() !== null && (
          <p className="wdw-notice" data-tone="error">{t('gameFailed', { reason: session.failure() ?? '' })}</p>
        )}
        {open && <p className="wdw-muted">{t('lobbyIntro')}</p>}
        {lobby !== null && (
          <>
            <ul className="wdw-peers">
              {peers.map(peer => (
                <li key={peer.id}>
                  <b>{peer.name}</b>
                  {peer.id === me && <span>{t('roomYou')}</span>}
                  <span data-state={!peer.connected ? 'offline' : peer.host || peer.ready ? 'ready' : 'waiting'}>
                    {!peer.connected
                      ? t('roomOffline')
                      : peer.host ? t('roomHost') : peer.ready ? t('roomReady') : t('roomNotReady')}
                  </span>
                </li>
              ))}
              {Array.from({ length: empty }, (_, index) => (
                <li key={`empty-${index}`} data-empty="yes"><b>{t('roomSeatEmpty')}</b></li>
              ))}
            </ul>
            {host && lobby.maps.length > 0 ? (
              <label className="wdw-field">
                {t('roomMap')}
                <select
                  className="wdw-input"
                  value={lobby.mapId ?? ''}
                  disabled={playing || reconnecting}
                  onChange={event => { session.pickMap(event.target.value) }}
                >
                  {lobby.maps.map(entry => (
                    <option key={entry.id} value={entry.id}>{nameOf(entry.name, entry.id)} · {entry.w}×{entry.h}</option>
                  ))}
                </select>
              </label>
            ) : (
              <dl className="wdw-facts">
                <dt>{t('roomMap')}</dt>
                <dd>{map === undefined ? lobby.mapId ?? '' : `${nameOf(map.name, map.id)} · ${map.w}×${map.h}`}</dd>
              </dl>
            )}
          </>
        )}
        {share !== null ? (
          <dl className="wdw-facts">
            <dt>{t('lanAddress')}</dt>
            <dd>{share.addresses.length > 0 ? share.addresses.join('  ') : t('lanNoAddress')}</dd>
            <dt>{t('lanCode')}</dt>
            <dd className="wdw-code">{share.code}</dd>
          </dl>
        ) : address !== '' && (
          <dl className="wdw-facts">
            <dt>{t('joinAddress')}</dt>
            <dd>{address}</dd>
          </dl>
        )}
        {share !== null && share.addresses.length > 0 && (
          <div className="wdw-row">
            <button type="button" className="wdw-button" onClick={() => { void copy() }}>
              {copied ? t('roomCopied') : t('roomCopy')}
            </button>
          </div>
        )}
        {open && (
          <div className="wdw-row">
            {host ? (
              <>
                <button
                  type="button"
                  className="wdw-button"
                  data-kind="primary"
                  disabled={playing || reconnecting || waiting.length > 0}
                  onClick={() => { session.start() }}
                >
                  {t('roomStart')}
                </button>
                {!playing && (
                  <span className="wdw-muted">
                    {waiting.length > 0 ? t('roomWaiting', { count: waiting.length }) : t('roomAllReady')}
                  </span>
                )}
              </>
            ) : (
              <button
                type="button"
                className="wdw-button"
                data-kind={ready ? undefined : 'primary'}
                disabled={playing || reconnecting}
                onClick={() => { session.setReady(!ready) }}
              >
                {ready ? t('roomReadyOff') : t('roomReadyOn')}
              </button>
            )}
          </div>
        )}
        {open && notice !== null && <p className="wdw-notice" data-tone="error">{notice}</p>}
        <div className="wdw-row">
          <button
            type="button"
            className="wdw-button"
            onClick={() => { leaveRoom(session) }}
          >
            {open ? t('joinLeave') : t('roomBack')}
          </button>
        </div>
      </section>
      <section className="wdw-card">
        <div className="wdw-card-head">
          <h2 className="wdw-card-title">{t('chatTitle')}</h2>
        </div>
        <ul className="wdw-log">
          {session.chat().length === 0
            ? <li>{t('logEmpty')}</li>
            : session.chat().map(entry => (
              <li key={entry.id}>
                <b>{entry.mine ? t('logYou') : entry.name}</b>
                {entry.text}
              </li>
            ))}
        </ul>
        {open && (
          <div className="wdw-row">
            <input
              className="wdw-input"
              value={draft}
              placeholder={t('sayPlaceholder')}
              disabled={reconnecting}
              onChange={event => { setDraft(event.target.value) }}
              onKeyDown={event => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                say()
              }}
            />
            <button
              type="button"
              className="wdw-button"
              data-kind="primary"
              disabled={reconnecting || draft.trim() === ''}
              onClick={say}
            >
              {t('saySend')}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

type CheckResult = 'run' | 'pass' | 'fail' | 'skip'

interface CheckState {
  key: Key
  result: CheckResult
  ms?: number
  note?: string
}

const CHECK_KEYS: Key[] = ['checkHost', 'checkListen', 'checkLoopback', 'checkDirect', 'checkRelay']

/** The three networking unknowns of M0, checked in order against this machine. */
function CheckCard({ t, link }: PanelProps): React.ReactElement {
  const [checks, setChecks] = React.useState<CheckState[]>(() => CHECK_KEYS.map(key => ({ key, result: 'run' })))
  const [running, setRunning] = React.useState(false)

  const mark = (index: number, patch: Partial<CheckState>): void => {
    setChecks(current => current.map((check, position) => (position === index ? { ...check, ...patch } : check)))
  }
  const skipRest = (from: number): void => {
    for (let index = from; index < CHECK_KEYS.length; index++) mark(index, { result: 'skip' })
  }

  const run = async (): Promise<void> => {
    setRunning(true)
    setChecks(CHECK_KEYS.map(key => ({ key, result: 'run' })))
    try {
      try {
        mark(0, { result: 'pass', ms: await link.ping() })
      } catch (cause) {
        mark(0, { result: 'fail', note: reasonOf(cause) })
        skipRest(1)
        return
      }

      const wasRunning = link.lan.running
      let room: LanState
      try {
        if (!wasRunning) link.send({ t: 'lan-start' })
        room = await link.waitLan(candidate => candidate.running || candidate.error !== null)
        if (!room.running || room.port === null || room.code === null) throw new Error(room.error ?? 'not running')
        mark(1, { result: 'pass' })
      } catch (cause) {
        mark(1, { result: 'fail', note: reasonOf(cause) })
        skipRest(2)
        if (!wasRunning) link.send({ t: 'lan-stop' })
        return
      }

      try {
        const url = roomUrl(`127.0.0.1:${room.port}`, room.code) as string
        mark(2, { result: 'pass', ms: await probe(handlers => connectDirect(url, handlers)) })
      } catch (cause) {
        mark(2, { result: 'fail', note: reasonOf(cause) })
      }

      const address = room.addresses[0]
      if (address === undefined) {
        mark(3, { result: 'skip' })
        mark(4, { result: 'skip' })
      } else {
        const url = roomUrl(`${address}:${room.port}`, room.code) as string
        try {
          mark(3, { result: 'pass', ms: await probe(handlers => connectDirect(url, handlers)) })
        } catch (cause) {
          mark(3, { result: 'fail', note: reasonOf(cause) })
        }
        try {
          mark(4, { result: 'pass', ms: await probe(handlers => connectRelay(link, url, handlers)) })
        } catch (cause) {
          mark(4, { result: 'fail', note: reasonOf(cause) })
        }
      }

      if (!wasRunning) {
        link.send({ t: 'lan-stop' })
        await link.waitLan(candidate => !candidate.running, 4000).catch(() => undefined)
      }
    } finally {
      setRunning(false)
    }
  }

  const settled = checks.filter(check => check.result !== 'run').length

  return (
    <section className="wdw-card">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{t('checkTitle')}</h2>
      </div>
      <p className="wdw-muted">{t('checkIntro')}</p>
      <ul className="wdw-checks">
        {checks.map(check => (
          <li key={check.key}>
            <span>
              {t(check.key)}
              {check.note !== undefined && ` · ${check.note}`}
            </span>
            <span className="wdw-result" data-result={check.result}>
              {check.result === 'pass' ? t('checkPass')
                : check.result === 'fail' ? t('checkFail')
                  : check.result === 'skip' ? t('checkSkip')
                    : running ? t('checkRunning') : ''}
              {check.ms !== undefined && ` ${t('checkMs', { ms: check.ms })}`}
            </span>
          </li>
        ))}
      </ul>
      <div className="wdw-progress"><span style={{ width: `${(settled / checks.length) * 100}%` }} /></div>
      <div className="wdw-row">
        <button type="button" className="wdw-button" disabled={running} onClick={() => { void run() }}>
          {running ? t('checkRunning') : t('checkRun')}
        </button>
      </div>
    </section>
  )
}

/** A small mark for each card on the first screen. */
function ModeIcon({ kind }: { kind: Exclude<Mode, 'home'> }): React.ReactElement {
  return (
    <svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'local' && (
        <>
          <circle cx="12" cy="8" r="3.4" />
          <path d="M5.2 19.6a6.8 6.8 0 0 1 13.6 0" />
        </>
      )}
      {kind === 'lan' && (
        <>
          <rect x="3" y="4.5" width="11" height="8" rx="1.6" />
          <rect x="10" y="11.5" width="11" height="8" rx="1.6" />
        </>
      )}
      {kind === 'server' && (
        <>
          <rect x="4" y="4.5" width="16" height="6" rx="1.6" />
          <rect x="4" y="13.5" width="16" height="6" rx="1.6" />
          <path d="M8 7.5h.01M8 16.5h.01" />
        </>
      )}
      {kind === 'editor' && (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
          <path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" />
        </>
      )}
    </svg>
  )
}

/** The first screen: the ways to play, and the workshop. */
function Home({ t }: { t: T }): React.ReactElement {
  const modes: { kind: Exclude<Mode, 'home'>; title: Key; note: Key }[] = [
    { kind: 'local', title: 'modeLocal', note: 'modeLocalNote' },
    { kind: 'lan', title: 'modeLan', note: 'modeLanNote' },
    { kind: 'server', title: 'modeServer', note: 'modeServerNote' },
    { kind: 'editor', title: 'editorTitle', note: 'editorSubtitle' },
  ]
  return (
    <div className="wdw-modes">
      {modes.map(entry => (
        <button key={entry.kind} type="button" className="wdw-mode" onClick={() => { setMode(entry.kind) }}>
          <ModeIcon kind={entry.kind} />
          <b>{t(entry.title)}</b>
          <span>{t(entry.note)}</span>
        </button>
      ))}
    </div>
  )
}

/** A mode screen's head: the way back to the first screen, and what else the screen offers. */
function ModeHead({ t, title, extra }: { t: T; title: string; extra?: React.ReactNode }): React.ReactElement {
  return (
    <div className="wdw-mode-head">
      <button type="button" className="wdw-button" onClick={goHome}>{t('backHome')}</button>
      <h2 className="wdw-card-title">{title}</h2>
      {extra}
    </div>
  )
}

/** Local play: the map list until a map is chosen, the game after. */
function LocalMode({ t, link }: PanelProps): React.ReactElement {
  const chosen = usePicked()
  return (
    <>
      <ModeHead
        t={t}
        title={t('modeLocal')}
        extra={chosen ? (
          <button type="button" className="wdw-button wdw-mode-extra" onClick={showMaps}>{t('backMaps')}</button>
        ) : undefined}
      />
      {chosen ? <PlayView t={t} link={link} /> : <MapPicker t={t} link={link} />}
    </>
  )
}

/** A room on the local network: one this machine opens, or one somebody else did. */
function LanMode({ t, link }: PanelProps): React.ReactElement {
  return (
    <>
      <ModeHead t={t} title={t('modeLan')} />
      <JoinCard
        t={t}
        link={link}
        title={t('lanTitle')}
        note={t('modeLanNote')}
        addressLabel={t('joinAddress')}
        addressHint={t('joinAddressHint')}
        local
      />
    </>
  )
}

/** A room on a server somebody else runs: an address and a room code are all it takes. */
function ServerMode({ t, link }: PanelProps): React.ReactElement {
  return (
    <>
      <ModeHead t={t} title={t('modeServer')} />
      <JoinCard
        t={t}
        link={link}
        title={t('joinTitle')}
        note={t('modeServerNote')}
        addressLabel={t('serverAddress')}
        addressHint={t('serverAddressHint')}
        local={false}
      />
    </>
  )
}

/** The workshop: make a map, then play it from here. */
function EditorMode({ t, link }: PanelProps): React.ReactElement {
  return (
    <>
      <ModeHead t={t} title={t('editorTitle')} />
      <EditorPanel t={t} link={link} play={playMap} />
    </>
  )
}

/** What the panel shows while this page is in no room: the first screen, or the way to play that was chosen. */
function Entry({ t, link }: PanelProps): React.ReactElement {
  const mode = useMode()
  if (mode === 'local') return <LocalMode t={t} link={link} />
  if (mode === 'lan') return <LanMode t={t} link={link} />
  if (mode === 'server') return <ServerMode t={t} link={link} />
  if (mode === 'editor') return <EditorMode t={t} link={link} />
  return (
    <>
      <Home t={t} />
      <details className="wdw-more">
        <summary>{t('netSection')}</summary>
        <div className="wdw-side">
          <HostCard t={t} link={link} />
          <LanCard t={t} link={link} />
          <CheckCard t={t} link={link} />
        </div>
      </details>
    </>
  )
}

function Panel({ t, link }: PanelProps): React.ReactElement {
  React.useSyncExternalStore(link.subscribe, link.snapshot)
  const session = useRoom()
  return (
    <div className="wdw-panel">
      <div className="wdw-inner">
        <h1 className="wdw-title">{t('title')}</h1>
        <p className="wdw-subtitle">{t('subtitle')}</p>
        {session === null ? <Entry t={t} link={link} /> : <RoomGame t={t} link={link} session={session} />}
      </div>
    </div>
  )
}

/** Sidebar row icon; the sidebar owns the button and resolves the label from the registration. */
function PanelIcon({ size }: { size: number }): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 10.6 3.7 3.7 0 0 1 17.4 18Z" />
      <path d="M12 12.2l.8 1.7 1.8.2-1.3 1.3.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.3 1.8-.2Z" />
    </svg>
  )
}

export const name = 'whale-dream-workshop'
export const inject = ['slots', 'locale', 'layout']

export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'wdw: dictionaries')
  const t = ctx.locale.bind(NS)

  // One socket between this page and its Host, opened with the plugin and
  // closed with it, so a disabled plugin leaves nothing behind.
  const link = new HostLink()
  ctx.effect(() => {
    link.connect()
    return () => { link.close() }
  }, 'wdw: page channel')

  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = css
    document.head.append(style)
    return () => { style.remove() }
  }, 'wdw: panel styles')

  // A card asks for a map and takes the user to it, alone; a layout without
  // this panel still selects the map, so the failure is not worth reporting.
  const play = (id: string): void => {
    playMap(id)
    try {
      ctx.layout.selectPanel(PANEL_ID)
    } catch { /* no such panel in this layout */ }
  }

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
    inject: () => ({ link }),
  }, Panel))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 20,
    locale: NS,
    label: () => t('nav'),
  }, PanelIcon))
  for (const tool of CARD_TOOLS) {
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview',
      key: tool,
      inject: () => ({ t, play }),
    }, MapCard))
  }
}
