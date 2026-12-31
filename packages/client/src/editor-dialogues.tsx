/**
 * 对话树: the graph of a dialogue's nodes, and the form for the node picked in
 * it. Every change leaves as a patch, the same one an agent would send.
 */
import * as React from 'react'
import type {
  DialogueDef, DialogueNode, DialogueOption, MapFiles, PatchOp,
} from '@wdw/mapkit'
import { TextField } from './editor-fields.tsx'
import { ActionList, refsOf } from './editor-triggers.tsx'
import { nameOf, type T } from './i18n.ts'

const NODE_W = 220
const NODE_H = 84
const GAP_X = 56
const GAP_Y = 16
/** Room above the first row for the arcs of edges that lead back. */
const TOP = 40

interface Placed {
  id: string
  x: number
  y: number
  /** No path of options leads here from the start node. */
  unreached: boolean
}

interface Edge {
  key: string
  from: Placed
  to: Placed
  /** Which option of the node it comes from, and how many options that node has. */
  slot: number
  total: number
}

interface Layout {
  nodes: Placed[]
  edges: Edge[]
  width: number
  height: number
}

/** Lay the nodes out in columns, one per step away from the start node. */
function layoutOf(dialogue: DialogueDef): Layout {
  const nodes = dialogue.nodes ?? {}
  const ids = Object.keys(nodes)
  const startId = dialogue.start ?? 'start'
  const depth = new Map<string, number>()
  const queue: string[] = []
  if (nodes[startId] !== undefined) {
    depth.set(startId, 0)
    queue.push(startId)
  }
  while (queue.length > 0) {
    const id = queue.shift()!
    const current = depth.get(id)!
    for (const option of nodes[id]?.options ?? []) {
      const next = option.next
      if (next === undefined || nodes[next] === undefined || depth.has(next)) continue
      depth.set(next, current + 1)
      queue.push(next)
    }
  }
  const deepest = Math.max(-1, ...depth.values())
  const columns = new Map<number, string[]>()
  for (const id of ids) {
    const column = depth.get(id) ?? deepest + 1
    columns.set(column, [...(columns.get(column) ?? []), id])
  }
  const placed = new Map<string, Placed>()
  for (const [column, members] of columns) {
    members.forEach((id, row) => {
      placed.set(id, {
        id,
        x: column * (NODE_W + GAP_X),
        y: TOP + row * (NODE_H + GAP_Y),
        unreached: !depth.has(id),
      })
    })
  }
  const edges: Edge[] = []
  for (const id of ids) {
    const from = placed.get(id)!
    const options = nodes[id]?.options ?? []
    options.forEach((option, slot) => {
      const to = option.next === undefined ? undefined : placed.get(option.next)
      if (to !== undefined) edges.push({ key: `${id}.${slot}`, from, to, slot, total: options.length })
    })
  }
  const width = (columns.size === 0 ? 0 : Math.max(...columns.keys()) + 1) * (NODE_W + GAP_X) - GAP_X
  const rows = Math.max(1, ...[...columns.values()].map(members => members.length))
  return { nodes: [...placed.values()], edges, width, height: TOP + rows * (NODE_H + GAP_Y) - GAP_Y }
}

function edgePath(edge: Edge): string {
  const { from, to, slot, total } = edge
  const offset = (slot - (total - 1) / 2) * 10
  if (to.x > from.x) {
    const sx = from.x + NODE_W
    const sy = from.y + NODE_H / 2 + offset
    const tx = to.x
    const ty = to.y + NODE_H / 2
    const bend = Math.max(24, (tx - sx) / 2)
    return `M ${sx} ${sy} C ${sx + bend} ${sy}, ${tx - bend} ${ty}, ${tx} ${ty}`
  }
  // An edge that leads back or sideways leaves and lands on node tops: the
  // canvas has no room beside its first and last columns for an arrowhead.
  const sx = from.x + NODE_W / 2 + offset
  const tx = to.x + NODE_W / 2
  const top = Math.min(from.y, to.y) - TOP / 2
  return `M ${sx} ${from.y} C ${sx} ${top}, ${tx} ${top}, ${tx} ${to.y}`
}

export interface DialoguePanelProps {
  t: T
  files: MapFiles
  readOnly: boolean
  save: (ops: PatchOp[]) => void
}

export function DialoguePanel({ t, files, readOnly, save }: DialoguePanelProps): React.ReactElement {
  const dialogues = files.dialogues?.dialogues ?? {}
  const ids = Object.keys(dialogues).sort()
  const [pick, setPick] = React.useState('')
  const [node, setNode] = React.useState('')
  const [newId, setNewId] = React.useState('')
  const currentId = pick !== '' && dialogues[pick] !== undefined ? pick : ids[0] ?? ''
  const dialogue: DialogueDef | null = currentId === '' ? null : dialogues[currentId] ?? null
  const nodes = dialogue?.nodes ?? {}
  const nodeIds = Object.keys(nodes)
  const currentNode = node !== '' && nodes[node] !== undefined ? node : nodeIds[0] ?? ''
  const picked: DialogueNode | null = nodes[currentNode] ?? null
  const options = picked?.options ?? []
  const refs = refsOf(files)
  const units = Object.keys(files.entities?.units ?? {}).sort()
  const layout = React.useMemo(() => (dialogue === null ? null : layoutOf(dialogue)), [dialogue])
  const base = `dialogues.dialogues."${currentId}"`
  const nodePath = `dialogues.dialogues."${currentId}".nodes."${currentNode}"`
  const optionPath = (at: number): string => `${nodePath}.options.${at}`
  const startId = dialogue?.start ?? 'start'

  const addDialogue = (): void => {
    const id = newId.trim()
    if (id === '' || id.includes('"') || dialogues[id] !== undefined) return
    const fresh: DialogueDef = { nodes: { start: { text: {} } } }
    save([{ op: 'set', path: `dialogues.dialogues."${id}"`, value: fresh }])
    setNewId('')
    setPick(id)
    setNode('start')
  }

  const pendingId = newId.trim()
  const idTaken = pendingId !== '' && (dialogues[pendingId] !== undefined || pendingId.includes('"'))

  const setStart = (value: string): void => {
    if (value === '') {
      if (dialogue?.start !== undefined) save([{ op: 'remove', path: `${base}.start` }])
      return
    }
    save([{ op: 'set', path: `${base}.start`, value }])
  }

  const addNode = (): void => {
    let index = 1
    while (nodes[`n${index}`] !== undefined) index++
    // A dialogue whose start node is missing gets one it can start from.
    const id = nodes[startId] === undefined ? 'start' : `n${index}`
    save([{ op: 'set', path: `${base}.nodes."${id}"`, value: { text: {} } }])
    setNode(id)
  }

  const deleteNode = (id: string): void => {
    const ops: PatchOp[] = []
    // Options that led here end the conversation instead of pointing at nothing.
    for (const [otherId, other] of Object.entries(nodes)) {
      ;(other.options ?? []).forEach((option, at) => {
        if (option.next === id) ops.push({ op: 'remove', path: `${base}.nodes."${otherId}".options.${at}.next` })
      })
    }
    const rest = nodeIds.filter(other => other !== id)
    if (dialogue?.start === id) {
      ops.push(rest.includes('start') || rest.length === 0
        ? { op: 'remove', path: `${base}.start` }
        : { op: 'set', path: `${base}.start`, value: rest[0] })
    } else if (startId === id && rest.length > 0 && !rest.includes('start')) {
      ops.push({ op: 'set', path: `${base}.start`, value: rest[0] })
    }
    ops.push({ op: 'remove', path: `${base}.nodes."${id}"` })
    save(ops)
    setNode('')
  }

  const setSpeaker = (value: string): void => {
    if (value === '') {
      if (picked?.speaker !== undefined) save([{ op: 'remove', path: `${nodePath}.speaker` }])
      return
    }
    save([{ op: 'set', path: `${nodePath}.speaker`, value }])
  }

  const setText = (language: 'zh' | 'en', value: string): void => {
    save([{ op: 'set', path: `${nodePath}.text`, value: { ...picked?.text, [language]: value } }])
  }

  const addOption = (): void => {
    const fresh: DialogueOption = { text: {} }
    save(picked?.options === undefined
      ? [{ op: 'set', path: `${nodePath}.options`, value: [fresh] }]
      : [{ op: 'set', path: `${nodePath}.options.${options.length}`, value: fresh }])
  }

  const dropOption = (at: number): void => {
    if (options.length === 0) return
    save(options.length === 1
      ? [{ op: 'remove', path: `${nodePath}.options` }]
      : [{ op: 'remove', path: optionPath(at) }])
  }

  const setOptionText = (at: number, language: 'zh' | 'en', value: string): void => {
    save([{ op: 'set', path: `${optionPath(at)}.text`, value: { ...options[at]?.text, [language]: value } }])
  }

  const setOptionNext = (at: number, value: string): void => {
    if (value === '') {
      if (options[at]?.next !== undefined) save([{ op: 'remove', path: `${optionPath(at)}.next` }])
      return
    }
    save([{ op: 'set', path: `${optionPath(at)}.next`, value }])
  }

  const speakerChoices = picked?.speaker !== undefined && !units.includes(picked.speaker)
    ? [picked.speaker, ...units]
    : units
  const nodeChoices = (current: string | undefined): string[] => (
    current !== undefined && current !== '' && !nodeIds.includes(current) ? [current, ...nodeIds] : nodeIds
  )

  return (
    <section className="wdw-card">
      <div className="wdw-card-head"><h2 className="wdw-card-title">{t('dialogueTitle')}</h2></div>
      <p className="wdw-muted">{t('dialogueHint')}</p>
      {ids.length === 0 && <p className="wdw-muted">{t('dialogueNone')}</p>}
      {dialogue !== null && (
        <label className="wdw-field">
          {t('dialoguePick')}
          <select className="wdw-input" value={currentId} onChange={event => setPick(event.target.value)}>
            {ids.map(id => <option key={id} value={id}>{id}</option>)}
          </select>
        </label>
      )}
      {dialogue !== null && layout !== null && nodeIds.length > 0 && (
        <>
          <div className="wdw-dialogue-graph">
            <div className="wdw-dialogue-canvas" style={{ width: layout.width, height: layout.height }}>
              <svg className="wdw-graph-edges" width={layout.width} height={layout.height}>
                <defs>
                  <marker
                    id="wdw-graph-arrow"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" />
                  </marker>
                </defs>
                {layout.edges.map(edge => (
                  <path key={edge.key} d={edgePath(edge)} markerEnd="url(#wdw-graph-arrow)" />
                ))}
              </svg>
              {layout.nodes.map(placed => (
                <button
                  key={placed.id}
                  type="button"
                  className="wdw-graph-node"
                  data-selected={placed.id === currentNode ? 'yes' : undefined}
                  data-unreached={placed.unreached ? 'yes' : undefined}
                  style={{ left: placed.x, top: placed.y, width: NODE_W, height: NODE_H }}
                  onClick={() => setNode(placed.id)}
                >
                  <b>{placed.id === startId ? `${placed.id} · ${t('dialogueStartTag')}` : placed.id}</b>
                  <span>{nodes[placed.id]?.speaker ?? t('dialogueSpeakerNone')}</span>
                  <span>{nameOf(nodes[placed.id]?.text, '')}</span>
                </button>
              ))}
            </div>
          </div>
          {layout.nodes.some(placed => placed.unreached) && (
            <p className="wdw-muted">{t('dialogueUnreached')}</p>
          )}
        </>
      )}

      <fieldset className="wdw-props" disabled={readOnly}>
        <div className="wdw-row">
          <input
            className="wdw-input"
            value={newId}
            placeholder="d.intro"
            aria-label={t('dialogueNewId')}
            onChange={event => setNewId(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addDialogue() } }}
          />
          <button type="button" className="wdw-button" disabled={pendingId === '' || idTaken} onClick={addDialogue}>
            {t('dialogueAdd')}
          </button>
        </div>
        {idTaken && <p className="wdw-muted">{t('dialogueIdTaken')}</p>}

        {dialogue !== null && (
          <div className="wdw-trigger-line">
            <label className="wdw-field">
              {t('dialogueStart')}
              <select
                className="wdw-input"
                value={dialogue.start ?? ''}
                onChange={event => setStart(event.target.value)}
              >
                <option value="">{t('dialogueStartDefault')}</option>
                {nodeChoices(dialogue.start).map(id => <option key={id} value={id}>{id}</option>)}
              </select>
            </label>
            <button type="button" className="wdw-button" onClick={() => save([{ op: 'remove', path: base }])}>
              {t('dialogueDelete')}
            </button>
          </div>
        )}

        {dialogue !== null && picked === null && <p className="wdw-muted">{t('dialogueNodeNone')}</p>}
        {dialogue !== null && picked !== null && (
          <div className="wdw-dialogue-node">
            <div className="wdw-trigger-line">
              <span className="wdw-dialogue-node-id">{t('dialogueNode')} {currentNode}</span>
              <button type="button" className="wdw-button" onClick={() => deleteNode(currentNode)}>
                {t('dialogueDeleteNode')}
              </button>
            </div>
            <div className="wdw-props-grid">
              <label className="wdw-field">
                {t('dialogueSpeaker')}
                <select
                  className="wdw-input"
                  value={picked.speaker ?? ''}
                  onChange={event => setSpeaker(event.target.value)}
                >
                  <option value="">{t('dialogueSpeakerNone')}</option>
                  {speakerChoices.map(id => <option key={id} value={id}>{id}</option>)}
                </select>
              </label>
              <TextField label={t('dialogueTextZh')} value={picked.text?.zh ?? ''} onCommit={value => setText('zh', value)} />
              <TextField label={t('dialogueTextEn')} value={picked.text?.en ?? ''} onCommit={value => setText('en', value)} />
            </div>

            <h3>{t('dialogueNodeActions')}</h3>
            <ActionList t={t} refs={refs} actions={picked.actions} path={`${nodePath}.actions`} save={save} />

            <h3>{t('dialogueOptions')}</h3>
            {options.length === 0 ? <p className="wdw-muted">{t('dialogueOptionNone')}</p> : (
              <ul className="wdw-dialogue-options">
                {options.map((option, at) => (
                  <li key={at} className="wdw-dialogue-option">
                    <div className="wdw-props-grid">
                      <TextField
                        label={t('dialogueOptionTextZh')}
                        value={option.text?.zh ?? ''}
                        onCommit={value => setOptionText(at, 'zh', value)}
                      />
                      <TextField
                        label={t('dialogueOptionTextEn')}
                        value={option.text?.en ?? ''}
                        onCommit={value => setOptionText(at, 'en', value)}
                      />
                      <label className="wdw-field">
                        {t('dialogueOptionNext')}
                        <select
                          className="wdw-input"
                          value={option.next ?? ''}
                          onChange={event => setOptionNext(at, event.target.value)}
                        >
                          <option value="">{t('dialogueOptionEnd')}</option>
                          {nodeChoices(option.next).map(id => <option key={id} value={id}>{id}</option>)}
                        </select>
                      </label>
                    </div>
                    <h3>{t('dialogueOptionActions')}</h3>
                    <ActionList
                      t={t}
                      refs={refs}
                      actions={option.actions}
                      path={`${optionPath(at)}.actions`}
                      save={save}
                    />
                    <div className="wdw-row">
                      <button type="button" className="wdw-button" onClick={() => dropOption(at)}>
                        {t('dialogueDeleteOption')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="wdw-row">
              <button type="button" className="wdw-button" onClick={addOption}>{t('dialogueOptionAdd')}</button>
            </div>
          </div>
        )}
        {dialogue !== null && (
          <div className="wdw-row">
            <button type="button" className="wdw-button" onClick={addNode}>{t('dialogueAddNode')}</button>
          </div>
        )}
      </fieldset>
    </section>
  )
}
