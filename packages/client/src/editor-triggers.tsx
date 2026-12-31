/**
 * 触发器: the form for the triggers that tie what happens on the map to what
 * the story does about it. Every change leaves as a patch, the same one an
 * agent would send.
 */
import * as React from 'react'
import type {
  MapFiles, PatchOp, QuestState, Trigger, TriggerAction, TriggerCondition, TriggerEvent,
} from '@wdw/mapkit'
import { OptionalNumberField, TextField } from './editor-fields.tsx'
import type { Key, T } from './i18n.ts'

interface KindOption {
  id: string
  key: Key
}

const EVENTS: KindOption[] = [
  { id: 'start', key: 'eventStart' },
  { id: 'kill', key: 'eventKill' },
  { id: 'reach', key: 'eventReach' },
  { id: 'pickup', key: 'eventPickup' },
  { id: 'quest', key: 'eventQuest' },
]

const CONDITIONS: KindOption[] = [
  { id: 'quest', key: 'condQuest' },
  { id: 'flag', key: 'condFlag' },
  { id: 'dead', key: 'condDead' },
  { id: 'alive', key: 'condAlive' },
]

const ACTIONS: KindOption[] = [
  { id: 'spawn', key: 'actionSpawn' },
  { id: 'remove', key: 'actionRemove' },
  { id: 'flag', key: 'actionFlag' },
  { id: 'quest', key: 'actionQuest' },
  { id: 'dialogue', key: 'actionDialogue' },
  { id: 'give', key: 'actionGive' },
]

const QUEST_STATES: { state: QuestState; key: Key }[] = [
  { state: 'locked', key: 'questLocked' },
  { state: 'active', key: 'questActive' },
  { state: 'done', key: 'questDone' },
]

/** A trigger may only move a quest to these two states. */
const ACTION_STATES = QUEST_STATES.filter(item => item.state !== 'locked')

/** What a trigger may point at, gathered from the map itself. */
export interface Refs {
  tags: string[]
  dormant: string[]
  regions: string[]
  items: string[]
  quests: string[]
  dialogues: string[]
}

export function refsOf(files: MapFiles): Refs {
  const tags = new Set<string>()
  const dormant = new Set<string>()
  for (const unit of Object.values(files.entities?.units ?? {})) {
    for (const tag of unit?.tag ?? []) {
      tags.add(tag)
      if (unit?.dormant === true) dormant.add(tag)
    }
  }
  for (const structure of Object.values(files.entities?.structures ?? {})) {
    for (const tag of structure?.tag ?? []) tags.add(tag)
  }
  const ids = (record: Record<string, unknown> | undefined): string[] => Object.keys(record ?? {}).sort()
  return {
    tags: [...tags].sort(),
    dormant: [...dormant].sort(),
    regions: ids(files.entities?.regions),
    items: ids(files.defs?.items),
    quests: ids(files.quests?.quests),
    dialogues: ids(files.dialogues?.dialogues),
  }
}

interface KindSelectProps {
  t: T
  label: string
  value: string
  options: KindOption[]
  onChange: (kind: string) => void
}

function KindSelect({ t, label, value, options, onChange }: KindSelectProps): React.ReactElement {
  return (
    <label className="wdw-field">
      {label}
      <select className="wdw-input" value={value} onChange={event => onChange(event.target.value)}>
        {options.map(option => <option key={option.id} value={option.id}>{t(option.key)}</option>)}
      </select>
    </label>
  )
}

interface RefFieldProps {
  t: T
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}

/** A name the map has to define: what it offers, plus whatever the trigger already pointed at. */
function RefField({ t, label, value, options, onChange }: RefFieldProps): React.ReactElement {
  const list = value !== '' && !options.includes(value) ? [value, ...options] : options
  return (
    <label className="wdw-field">
      {label}
      <select className="wdw-input" value={value} onChange={event => onChange(event.target.value)}>
        <option value="">{t('triggerPick')}</option>
        {list.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
}

interface StateSelectProps {
  t: T
  label: string
  value: QuestState
  states: { state: QuestState; key: Key }[]
  onChange: (state: QuestState) => void
}

function StateSelect({ t, label, value, states, onChange }: StateSelectProps): React.ReactElement {
  return (
    <label className="wdw-field">
      {label}
      <select
        className="wdw-input"
        value={value}
        onChange={event => onChange(event.target.value as QuestState)}
      >
        {states.map(item => <option key={item.state} value={item.state}>{t(item.key)}</option>)}
      </select>
    </label>
  )
}

interface FlagValueProps {
  t: T
  value: boolean | undefined
  /** Whether leaving the value out is allowed, which a condition does and an action does not. */
  any: boolean
  onChange: (value: boolean | undefined) => void
}

function FlagValueSelect({ t, value, any, onChange }: FlagValueProps): React.ReactElement {
  return (
    <label className="wdw-field">
      {t('triggerFlagValue')}
      <select
        className="wdw-input"
        value={value === undefined ? '' : String(value)}
        onChange={event => onChange(event.target.value === '' ? undefined : event.target.value === 'true')}
      >
        {any && <option value="">{t('triggerAny')}</option>}
        <option value="true">{t('triggerTrue')}</option>
        <option value="false">{t('triggerFalse')}</option>
      </select>
    </label>
  )
}

interface EventEditorProps {
  t: T
  refs: Refs
  event: TriggerEvent
  onChange: (next: TriggerEvent) => void
}

function EventEditor({ t, refs, event, onChange }: EventEditorProps): React.ReactElement {
  const kill = event.kind === 'kill' ? event.tag : null
  const reach = event.kind === 'reach' ? event.region : null
  const pickup = event.kind === 'pickup' ? event.item : null
  const quest = event.kind === 'quest' ? event : null
  return (
    <>
      <KindSelect
        t={t}
        label={t('triggerEvent')}
        value={event.kind}
        options={EVENTS}
        onChange={kind => {
          if (kind === 'kill') onChange({ kind: 'kill', tag: '' })
          else if (kind === 'reach') onChange({ kind: 'reach', region: '' })
          else if (kind === 'pickup') onChange({ kind: 'pickup', item: '' })
          else if (kind === 'quest') onChange({ kind: 'quest', quest: '', state: 'active' })
          else onChange({ kind: 'start' })
        }}
      />
      {kill !== null && (
        <RefField
          t={t}
          label={t('ruleTag')}
          value={kill ?? ''}
          options={refs.tags}
          onChange={tag => onChange({ kind: 'kill', tag })}
        />
      )}
      {reach !== null && (
        <RefField
          t={t}
          label={t('ruleRegion')}
          value={reach ?? ''}
          options={refs.regions}
          onChange={region => onChange({ kind: 'reach', region })}
        />
      )}
      {pickup !== null && (
        <RefField
          t={t}
          label={t('triggerItem')}
          value={pickup ?? ''}
          options={refs.items}
          onChange={item => onChange({ kind: 'pickup', item })}
        />
      )}
      {quest !== null && (
        <>
          <RefField
            t={t}
            label={t('triggerQuest')}
            value={quest.quest ?? ''}
            options={refs.quests}
            onChange={next => onChange({ kind: 'quest', quest: next, state: quest.state })}
          />
          <StateSelect
            t={t}
            label={t('triggerState')}
            value={quest.state}
            states={QUEST_STATES}
            onChange={state => onChange({ kind: 'quest', quest: quest.quest, state })}
          />
        </>
      )}
    </>
  )
}

interface ConditionEditorProps {
  t: T
  refs: Refs
  condition: TriggerCondition
  onChange: (next: TriggerCondition) => void
}

function ConditionEditor({ t, refs, condition, onChange }: ConditionEditorProps): React.ReactElement {
  const quest = condition.kind === 'quest' ? condition : null
  const flag = condition.kind === 'flag' ? condition : null
  const tagged = condition.kind === 'dead' || condition.kind === 'alive' ? condition : null
  return (
    <>
      <KindSelect
        t={t}
        label={t('triggerWhen')}
        value={condition.kind}
        options={CONDITIONS}
        onChange={kind => {
          if (kind === 'quest') onChange({ kind: 'quest', quest: '', state: 'active' })
          else if (kind === 'dead' || kind === 'alive') onChange({ kind, tag: '' })
          else onChange({ kind: 'flag', flag: '' })
        }}
      />
      {quest !== null && (
        <>
          <RefField
            t={t}
            label={t('triggerQuest')}
            value={quest.quest ?? ''}
            options={refs.quests}
            onChange={next => onChange({ kind: 'quest', quest: next, state: quest.state })}
          />
          <StateSelect
            t={t}
            label={t('triggerState')}
            value={quest.state}
            states={QUEST_STATES}
            onChange={state => onChange({ kind: 'quest', quest: quest.quest, state })}
          />
        </>
      )}
      {flag !== null && (
        <>
          <TextField
            label={t('triggerFlag')}
            value={flag.flag ?? ''}
            onCommit={name => onChange(flag.value === undefined
              ? { kind: 'flag', flag: name }
              : { kind: 'flag', flag: name, value: flag.value })}
          />
          <FlagValueSelect
            t={t}
            value={flag.value}
            any
            onChange={value => onChange(value === undefined
              ? { kind: 'flag', flag: flag.flag }
              : { kind: 'flag', flag: flag.flag, value })}
          />
        </>
      )}
      {tagged !== null && (
        <RefField
          t={t}
          label={t('ruleTag')}
          value={tagged.tag ?? ''}
          options={refs.tags}
          onChange={tag => onChange(tagged.kind === 'alive' ? { kind: 'alive', tag } : { kind: 'dead', tag })}
        />
      )}
    </>
  )
}

interface ActionEditorProps {
  t: T
  refs: Refs
  action: TriggerAction
  onChange: (next: TriggerAction) => void
}

function ActionEditor({ t, refs, action, onChange }: ActionEditorProps): React.ReactElement {
  const spawn = action.kind === 'spawn' ? action : null
  const removal = action.kind === 'remove' ? action : null
  const flag = action.kind === 'flag' ? action : null
  const quest = action.kind === 'quest' ? action : null
  const dialogue = action.kind === 'dialogue' ? action : null
  const give = action.kind === 'give' ? action : null
  return (
    <>
      <KindSelect
        t={t}
        label={t('triggerActions')}
        value={action.kind}
        options={ACTIONS}
        onChange={kind => {
          if (kind === 'spawn') onChange({ kind: 'spawn', tag: '' })
          else if (kind === 'remove') onChange({ kind: 'remove', tag: '' })
          else if (kind === 'quest') onChange({ kind: 'quest', quest: '', state: 'active' })
          else if (kind === 'dialogue') onChange({ kind: 'dialogue', dialogue: '' })
          else if (kind === 'give') onChange({ kind: 'give', item: '' })
          else onChange({ kind: 'flag', flag: '', value: true })
        }}
      />
      {spawn !== null && (
        <RefField
          t={t}
          label={t('ruleTag')}
          value={spawn.tag ?? ''}
          options={refs.dormant}
          onChange={tag => onChange({ kind: 'spawn', tag })}
        />
      )}
      {removal !== null && (
        <RefField
          t={t}
          label={t('ruleTag')}
          value={removal.tag ?? ''}
          options={refs.tags}
          onChange={tag => onChange({ kind: 'remove', tag })}
        />
      )}
      {flag !== null && (
        <>
          <TextField
            label={t('triggerFlag')}
            value={flag.flag ?? ''}
            onCommit={name => onChange({ kind: 'flag', flag: name, value: flag.value })}
          />
          <FlagValueSelect
            t={t}
            value={flag.value}
            any={false}
            onChange={value => onChange({ kind: 'flag', flag: flag.flag, value: value === true })}
          />
        </>
      )}
      {quest !== null && (
        <>
          <RefField
            t={t}
            label={t('triggerQuest')}
            value={quest.quest ?? ''}
            options={refs.quests}
            onChange={next => onChange({ kind: 'quest', quest: next, state: quest.state })}
          />
          <StateSelect
            t={t}
            label={t('triggerState')}
            value={quest.state}
            states={ACTION_STATES}
            onChange={state => onChange({ kind: 'quest', quest: quest.quest, state: state === 'done' ? 'done' : 'active' })}
          />
        </>
      )}
      {dialogue !== null && (
        <RefField
          t={t}
          label={t('triggerDialogue')}
          value={dialogue.dialogue ?? ''}
          options={refs.dialogues}
          onChange={next => onChange({ kind: 'dialogue', dialogue: next })}
        />
      )}
      {give !== null && (
        <>
          <RefField
            t={t}
            label={t('triggerItem')}
            value={give.item ?? ''}
            options={refs.items}
            onChange={item => onChange(give.count === undefined ? { kind: 'give', item } : { kind: 'give', item, count: give.count })}
          />
          <OptionalNumberField
            label={t('triggerCount')}
            placeholder="1"
            value={give.count}
            onCommit={count => onChange(count === undefined
              ? { kind: 'give', item: give.item }
              : { kind: 'give', item: give.item, count })}
          />
        </>
      )}
    </>
  )
}

export interface ActionListProps {
  t: T
  refs: Refs
  /** An absent list and an empty one look the same here. */
  actions: TriggerAction[] | undefined
  /** The patch path of the list. */
  path: string
  save: (ops: PatchOp[]) => void
}

/** The actions of a trigger, a dialogue node or a dialogue option, with the buttons that add and drop them. */
export function ActionList({ t, refs, actions, path, save }: ActionListProps): React.ReactElement {
  const items = actions ?? []
  const setItem = (at: number, action: TriggerAction): void => {
    save(actions === undefined
      ? [{ op: 'set', path, value: [action] }]
      : [{ op: 'set', path: `${path}.${at}`, value: action }])
  }
  const dropItem = (at: number): void => {
    if (items.length === 0) return
    // A list with nothing left says so by leaving the field out.
    save(items.length === 1
      ? [{ op: 'remove', path }]
      : [{ op: 'remove', path: `${path}.${at}` }])
  }
  return (
    <>
      {items.length === 0 ? <p className="wdw-muted">{t('triggerActionsNone')}</p> : (
        <ul className="wdw-trigger-lines">
          {items.map((action, at) => (
            <li key={at}>
              <ActionEditor t={t} refs={refs} action={action} onChange={next => setItem(at, next)} />
              <button type="button" className="wdw-button" onClick={() => dropItem(at)}>{t('propsRemove')}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="wdw-row">
        <button
          type="button"
          className="wdw-button"
          onClick={() => setItem(items.length, { kind: 'flag', flag: '', value: true })}
        >
          {t('triggerActionAdd')}
        </button>
      </div>
    </>
  )
}

export interface TriggerPanelProps {
  t: T
  files: MapFiles
  readOnly: boolean
  save: (ops: PatchOp[]) => void
}

export function TriggerPanel({ t, files, readOnly, save }: TriggerPanelProps): React.ReactElement {
  const triggers = files.triggers?.triggers ?? []
  const refs = refsOf(files)
  const list = 'triggers.triggers'

  const addTrigger = (): void => {
    let index = 1
    while (triggers.some(trigger => trigger.id === `t.new-${index}`)) index++
    const trigger: Trigger = {
      id: `t.new-${index}`,
      event: { kind: 'start' },
      actions: [{ kind: 'flag', flag: '', value: true }],
    }
    save([{ op: 'set', path: `${list}.${triggers.length}`, value: trigger }])
  }

  const removeTrigger = (index: number): void => {
    save([{ op: 'remove', path: `${list}.${index}` }])
  }

  /** Replace one condition, adding it when the trigger has none yet. */
  const setCondition = (index: number, at: number, condition: TriggerCondition): void => {
    const path = `${list}.${index}.when`
    save(triggers[index]?.when === undefined
      ? [{ op: 'set', path, value: [condition] }]
      : [{ op: 'set', path: `${path}.${at}`, value: condition }])
  }

  const addCondition = (index: number): void => {
    setCondition(index, (triggers[index]?.when ?? []).length, { kind: 'flag', flag: '' })
  }

  const dropCondition = (index: number, at: number): void => {
    const path = `${list}.${index}.when`
    const when = triggers[index]?.when ?? []
    if (when.length === 0) return
    // A trigger with no conditions left says so by leaving the field out.
    save(when.length === 1
      ? [{ op: 'remove', path }]
      : [{ op: 'remove', path: `${path}.${at}` }])
  }

  return (
    <section className="wdw-card">
      <div className="wdw-card-head"><h2 className="wdw-card-title">{t('triggerTitle')}</h2></div>
      <p className="wdw-muted">{t('triggerHint')}</p>
      <fieldset className="wdw-props" disabled={readOnly}>
        {triggers.length === 0 && <p className="wdw-muted">{t('triggerNone')}</p>}
        {triggers.map((trigger, index) => {
          const when = trigger.when ?? []
          return (
            <div className="wdw-trigger" key={index}>
              <div className="wdw-trigger-line">
                <TextField
                  label={t('triggerId')}
                  value={trigger.id ?? ''}
                  onCommit={id => save([{ op: 'set', path: `${list}.${index}.id`, value: id }])}
                />
                <button type="button" className="wdw-button" onClick={() => removeTrigger(index)}>
                  {t('triggerRemove')}
                </button>
              </div>

              <h3>{t('triggerEvent')}</h3>
              <div className="wdw-trigger-line">
                <EventEditor
                  t={t}
                  refs={refs}
                  event={trigger.event}
                  onChange={event => save([{ op: 'set', path: `${list}.${index}.event`, value: event }])}
                />
              </div>

              <h3>{t('triggerWhen')}</h3>
              {when.length === 0 ? <p className="wdw-muted">{t('triggerWhenNone')}</p> : (
                <ul className="wdw-trigger-lines">
                  {when.map((condition, at) => (
                    <li key={at}>
                      <ConditionEditor
                        t={t}
                        refs={refs}
                        condition={condition}
                        onChange={next => setCondition(index, at, next)}
                      />
                      <button type="button" className="wdw-button" onClick={() => dropCondition(index, at)}>
                        {t('propsRemove')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="wdw-row">
                <button type="button" className="wdw-button" onClick={() => addCondition(index)}>
                  {t('triggerWhenAdd')}
                </button>
              </div>

              <h3>{t('triggerActions')}</h3>
              <ActionList
                t={t}
                refs={refs}
                actions={trigger.actions}
                path={`${list}.${index}.actions`}
                save={save}
              />
            </div>
          )
        })}
        <div className="wdw-row">
          <button type="button" className="wdw-button" onClick={addTrigger}>{t('triggerAdd')}</button>
        </div>
      </fieldset>
    </section>
  )
}
