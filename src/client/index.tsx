/** Whale Dream Workshop, Client half (M0): the sidebar entry and the main panel it opens. */
import * as React from 'react'
import type { LanState } from '../shared/protocol.ts'
import { NS, en, zh, type Key } from './i18n.ts'
import {
  HostLink, connectDirect, connectRelay, connectRoom, probe, roomUrl,
  type RoomConnection, type RoomHandlers, type Transport,
} from './net.ts'
import { createStage, type Stage } from './stage.ts'
import { css } from './styles.ts'

type T = (key: Key, params?: Record<string, unknown>) => string

/** The id shared by the sidebar entry and the main panel it selects. */
const PANEL_ID = 'wdw'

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

/** The game view: a PixiJS canvas that lives as long as the panel is mounted. */
function StageView({ t }: { t: T }): React.ReactElement {
  const host = React.useRef<HTMLDivElement>(null)
  const [failure, setFailure] = React.useState<string | null>(null)

  React.useEffect(() => {
    const element = host.current
    if (element === null) return undefined
    let stage: Stage | undefined
    let disposed = false
    void createStage(element).then(created => {
      if (disposed) created.destroy()
      else stage = created
    }, (cause: unknown) => {
      if (!disposed) setFailure(reasonOf(cause))
    })
    return () => {
      disposed = true
      stage?.destroy()
    }
  }, [])

  return (
    <>
      <div className="wdw-stage" ref={host} tabIndex={0} role="application" aria-label={t('stageLabel')}>
        {failure !== null && <p className="wdw-stage-note">{t('stageFailed', { reason: failure })}</p>}
      </div>
      <p className="wdw-hint">{t('stageHint')}</p>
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
        <div className="wdw-layout">
          <div>
            <StageView t={t} />
          </div>
          <div className="wdw-side">
            <HostCard t={t} link={link} />
            <LanCard t={t} link={link} />
            <JoinCard t={t} link={link} />
            <CheckCard t={t} link={link} />
          </div>
        </div>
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
