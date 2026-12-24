/** Whale Dream Workshop, Client half: the game view with its HUD, and the networking tools. */
import * as React from 'react'
import { loadMap, type LoadedMap, type LocalizedText, type Objective } from '@wdw/mapkit'
import type { LanState } from '@wdw/protocol'
import { TICKS_PER_SECOND, type SaveFile, type SimEvent } from '@wdw/sim'
import { createGameView, type GameView } from './game.ts'
import { NS, en, zh, type Key } from './i18n.ts'
import {
  HostLink, connectDirect, connectRelay, connectRoom, probe, roomUrl,
  type RoomConnection, type RoomHandlers, type Transport,
} from './net.ts'
import { createSimHost, type SimHost } from './sim-host.ts'
import { css } from './styles.ts'

type T = (key: Key, params?: Record<string, unknown>) => string

/** The id shared by the sidebar entry and the main panel it selects. */
const PANEL_ID = 'wdw'
/** The one map shipped with M1. */
const MAP_ID = 'demo-lighthouse'
const SAVE_KEY = `wdw:save:${MAP_ID}`
const LANGUAGE = (navigator.language ?? 'zh').toLowerCase().startsWith('en') ? 'en' : 'zh'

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
  effect(setup: () => (() => void) | void, label?: string): unknown
}

interface PanelProps {
  t: T
  link: HostLink
}

function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function nameOf(text: LocalizedText | undefined, fallback: string): string {
  return text?.[LANGUAGE] ?? text?.zh ?? text?.en ?? fallback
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
  sim: SimHost
  view: GameView | null
}

/** Hero, skills, bag, battle log, and the save buttons under the game view. */
function Hud({ t, map, sim, view }: HudProps): React.ReactElement {
  const snapshot = React.useSyncExternalStore(sim.subscribe, sim.snapshot)
  const log = React.useSyncExternalStore(sim.subscribe, sim.log)
  const failure = React.useSyncExternalStore(sim.subscribe, sim.failure)
  const [notice, setNotice] = React.useState<string | null>(null)
  const hero = snapshot?.entities.find(entity => entity.id === snapshot.hero)
  const skills = hero === undefined ? [] : map.units[hero.def]?.skills ?? []

  const save = async (): Promise<void> => {
    try {
      const file = await sim.save()
      localStorage.setItem(SAVE_KEY, JSON.stringify(file))
      setNotice(t('gameSaved', { tick: file.tick }))
    } catch (cause) {
      setNotice(t('gameSaveFailed', { reason: reasonOf(cause) }))
    }
  }

  const load = (): void => {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw === null) {
      setNotice(t('gameNoSave'))
      return
    }
    try {
      sim.restart(JSON.parse(raw) as SaveFile)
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
        <div className="wdw-row">
          <button type="button" className="wdw-button" onClick={() => { void save() }}>{t('gameSave')}</button>
          <button type="button" className="wdw-button" onClick={load}>{t('gameLoad')}</button>
          <button type="button" className="wdw-button" onClick={() => { sim.restart(); setNotice(null) }}>
            {t('gameRestart')}
          </button>
        </div>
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
    void (async () => {
      const map = loadMap(await link.map(MAP_ID))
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
  }, [link, attempt])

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
      {session !== null && <Hud t={t} map={session.map} sim={session.sim} view={view} />}
    </>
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

interface LogEntry {
  id: number
  from: string
  mine: boolean
  text: string
}

/** Joining another machine's room, straight from the page or through this Host. */
function JoinCard({ t, link }: PanelProps): React.ReactElement {
  const [address, setAddress] = React.useState('')
  const [code, setCode] = React.useState('')
  const [draft, setDraft] = React.useState('')
  const [phase, setPhase] = React.useState<'idle' | 'connecting' | 'joined'>('idle')
  const [transport, setTransport] = React.useState<Transport | null>(null)
  const [notice, setNotice] = React.useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [peers, setPeers] = React.useState(0)
  const [log, setLog] = React.useState<LogEntry[]>([])
  const connection = React.useRef<RoomConnection | null>(null)
  const self = React.useRef<string | null>(null)
  const leaving = React.useRef(false)
  const nextId = React.useRef(1)

  React.useEffect(() => () => {
    connection.current?.close()
    connection.current = null
  }, [])

  const handlers: RoomHandlers = {
    onMessage(message) {
      if (message.t === 'welcome') {
        self.current = message.peerId
        setPeers(message.peers)
        setPhase('joined')
      } else if (message.t === 'peers') {
        setPeers(message.peers)
      } else if (message.t === 'say') {
        const mine = message.from === self.current
        setLog(entries => [...entries, { id: nextId.current++, from: message.from, mine, text: message.text }])
      } else if (message.t === 'error') {
        setNotice({ tone: 'error', text: message.message })
      }
    },
    onClose(reason) {
      connection.current = null
      setPhase('idle')
      setTransport(null)
      if (leaving.current) {
        leaving.current = false
        return
      }
      setNotice({ tone: 'error', text: t('joinFailed', { reason }) })
    },
  }

  const join = async (): Promise<void> => {
    const url = roomUrl(address, code)
    if (url === null) {
      setNotice({ tone: 'error', text: t('joinNeedInput') })
      return
    }
    if (link.status !== 'open') {
      setNotice({ tone: 'error', text: t('joinNeedHost') })
      return
    }
    setPhase('connecting')
    setNotice(null)
    setLog([])
    try {
      const opened = await connectRoom(link, url, handlers)
      connection.current = opened
      setTransport(opened.transport)
    } catch (cause) {
      setPhase('idle')
      setTransport(null)
      setNotice({ tone: 'error', text: t('joinFailed', { reason: reasonOf(cause) }) })
    }
  }

  const leave = (): void => {
    leaving.current = true
    connection.current?.close()
    connection.current = null
    setPhase('idle')
    setTransport(null)
    setNotice(null)
  }

  const say = (): void => {
    const text = draft.trim()
    const open = connection.current
    if (text === '' || open === null) return
    open.send({ t: 'say', text })
    setDraft('')
  }

  return (
    <section className="wdw-card">
      <div className="wdw-card-head">
        <h2 className="wdw-card-title">{t('joinTitle')}</h2>
        {phase === 'joined' && (
          <span className="wdw-status">
            <span className="wdw-dot" data-state="open" />
            {t('logPeers', { count: peers })}
          </span>
        )}
      </div>
      {phase === 'joined' ? (
        <>
          {transport !== null && (
            <p className="wdw-muted">{transport === 'direct' ? t('joinDirect') : t('joinRelay')}</p>
          )}
          <ul className="wdw-log">
            {log.length === 0
              ? <li>{t('logEmpty')}</li>
              : log.map(entry => (
                <li key={entry.id}>
                  <b>{entry.mine ? t('logYou') : entry.from}</b>
                  {entry.text}
                </li>
              ))}
          </ul>
          <div className="wdw-row">
            <input
              className="wdw-input"
              value={draft}
              placeholder={t('sayPlaceholder')}
              onChange={event => { setDraft(event.target.value) }}
              onKeyDown={event => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                say()
              }}
            />
            <button type="button" className="wdw-button" data-kind="primary" disabled={draft.trim() === ''} onClick={say}>
              {t('saySend')}
            </button>
          </div>
          {notice !== null && (
            <p className="wdw-notice" data-tone={notice.tone === 'error' ? 'error' : undefined}>{notice.text}</p>
          )}
          <div className="wdw-row">
            <button type="button" className="wdw-button" onClick={leave}>{t('joinLeave')}</button>
          </div>
        </>
      ) : (
        <>
          <label className="wdw-field">
            {t('joinAddress')}
            <input
              className="wdw-input"
              value={address}
              placeholder={t('joinAddressHint')}
              onChange={event => { setAddress(event.target.value) }}
            />
          </label>
          <label className="wdw-field">
            {t('joinCode')}
            <input className="wdw-input" value={code} onChange={event => { setCode(event.target.value) }} />
          </label>
          {notice !== null && (
            <p className="wdw-notice" data-tone={notice.tone === 'error' ? 'error' : undefined}>{notice.text}</p>
          )}
          <div className="wdw-row">
            <button
              type="button"
              className="wdw-button"
              data-kind="primary"
              disabled={phase === 'connecting'}
              onClick={() => { void join() }}
            >
              {phase === 'connecting' ? t('joinConnecting') : t('joinConnect')}
            </button>
          </div>
        </>
      )}
    </section>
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

function Panel({ t, link }: PanelProps): React.ReactElement {
  React.useSyncExternalStore(link.subscribe, link.snapshot)
  return (
    <div className="wdw-panel">
      <div className="wdw-inner">
        <h1 className="wdw-title">{t('title')}</h1>
        <p className="wdw-subtitle">{t('subtitle')}</p>
        <PlayView t={t} link={link} />
        <details className="wdw-more">
          <summary>{t('netSection')}</summary>
          <div className="wdw-side">
            <HostCard t={t} link={link} />
            <LanCard t={t} link={link} />
            <JoinCard t={t} link={link} />
            <CheckCard t={t} link={link} />
          </div>
        </details>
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
export const inject = ['slots', 'locale']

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
}
