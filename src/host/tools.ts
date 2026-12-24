/**
 * The three agent tools. Every one of them is a thin shell over MapService:
 * the map files, the checks and the headless run live there, so a tool call and
 * the editor change a map in exactly the same way.
 */
import { defineTool, type ParameterSpec, type TextBlock } from '@deepseek-ai/dsh-tools'
import { STORY_KEYS, type MapBrief, type MapFiles, type MapPreview, type PatchOp } from '@wdw/mapkit'
import { TICKS_PER_SECOND, type PlaytestOptions, type PlaytestReport } from '@wdw/sim'
import type { MapEntry } from './maps.ts'
import { MapServiceError, type MapService } from './service.ts'

const LOCALIZED: ParameterSpec = {
  type: 'object',
  additionalProperties: false,
  properties: {
    zh: { type: 'string', description: 'Chinese text.' },
    en: { type: 'string', description: 'English text.' },
  },
}

const BRIEF: ParameterSpec = {
  type: 'object',
  additionalProperties: false,
  description: 'What the map should be; only "name" is required. The template fills in everything else.',
  properties: {
    name: { ...LOCALIZED, required: true, description: 'Map name shown in the map list.' },
    theme: { type: 'string', enum: ['meadow', 'desert', 'harbor', 'ruins', 'snow'], description: 'Ground theme of the rooms.' },
    areas: { type: 'integer', description: 'Rooms between the start and the bosses, 2 to 6 (default 3).' },
    bosses: { type: 'integer', description: 'Bosses waiting in the last room, 1 to 3 (default 1).' },
    difficulty: { type: 'string', enum: ['easy', 'normal', 'hard'], description: 'Enemy and supply numbers (default normal).' },
    seed: { type: 'integer', description: 'The same brief and seed always build the same map.' },
    hero: { ...LOCALIZED, description: 'Name of the hero the party plays.' },
    guide: { ...LOCALIZED, description: 'Name of the unit that gives the first quest.' },
    boss: { ...LOCALIZED, description: 'Name of the boss unit.' },
    intro: { ...LOCALIZED, description: 'The first line the guide says.' },
    goal: { ...LOCALIZED, description: 'Name of the last quest.' },
  },
}

const OP: ParameterSpec = {
  type: 'object',
  additionalProperties: false,
  properties: {
    op: { type: 'string', enum: ['set', 'remove'], required: true, description: '"set" writes a value, "remove" deletes the key or item.' },
    path: {
      type: 'string',
      required: true,
      description: 'Dotted path that starts with a file name, such as map.name.zh or terrain.legend. Array items are addressed by index. '
        + 'A key that contains a dot goes in double quotes: entities.units."u.a1.guard-1".level, quests.quests."q.area-0".name.',
    },
    value: { type: 'json', description: 'The value to write; required for "set".' },
  },
}

interface OpArg {
  op: 'set' | 'remove'
  path: string
  value?: unknown
}

interface BriefArg {
  name: { zh?: string; en?: string }
  theme?: MapBrief['theme']
  areas?: number
  bosses?: number
  difficulty?: MapBrief['difficulty']
  seed?: number
  hero?: { zh?: string; en?: string }
  guide?: { zh?: string; en?: string }
  boss?: { zh?: string; en?: string }
  intro?: { zh?: string; en?: string }
  goal?: { zh?: string; en?: string }
}

interface MapArgs {
  action: 'list' | 'create' | 'read' | 'patch' | 'validate' | 'render_preview'
  map_id?: string
  brief?: BriefArg
  ops?: OpArg[]
}

interface StoryArgs {
  map_id: string
  action: 'read' | 'patch'
  part?: 'quests' | 'dialogues' | 'triggers'
  ops?: OpArg[]
}

interface PlaytestArgs {
  map_id: string
  max_minutes?: number
  patience_seconds?: number
}

/** What a chat card needs to draw a tool result: the picture, and what to offer. */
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

interface MapValue {
  ok: boolean
  action: string
  id: string | null
  valid?: boolean
  error?: string
  maps?: MapEntry[]
  files?: MapFiles
  problems?: string[]
  preview?: MapPreview
}

interface StoryValue {
  ok: boolean
  action: string
  id: string
  valid?: boolean
  error?: string
  story?: { quests?: unknown; dialogues?: unknown; triggers?: unknown }
  problems?: string[]
  preview?: MapPreview
}

interface PlaytestValue {
  ok: boolean
  id: string
  error?: string
  report?: PlaytestReport
  preview?: MapPreview
}

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function blocks(lines: string[]): TextBlock[] {
  return [{ type: 'text', text: lines.join('\n') }]
}

function requireId(id: string | undefined, action: string): string {
  if (id === undefined || id === '') throw new MapServiceError(`"${action}" needs a map_id`)
  return id
}

function opsOf(ops: OpArg[] | undefined, action: string): PatchOp[] {
  if (ops === undefined || ops.length === 0) throw new MapServiceError(`"${action}" needs at least one operation in "ops"`)
  return ops.map(op => {
    if (op.op === 'remove') return { op: 'remove', path: op.path }
    if (op.value === undefined) throw new MapServiceError(`the "set" of "${op.path}" has no value`)
    return { op: 'set', path: op.path, value: op.value }
  })
}

function briefOf(id: string, brief: BriefArg | undefined): MapBrief {
  if (brief === undefined) throw new MapServiceError('"create" needs a "brief" with at least a name')
  if (brief.name?.zh === undefined && brief.name?.en === undefined) {
    throw new MapServiceError('the brief needs a name in zh or en')
  }
  const { name, ...rest } = brief
  return { ...rest, id, name }
}

/** What a saved map looks like in one line, plus every problem the validator found. */
function describeFiles(files: MapFiles, problems: string[]): string[] {
  const quests = Object.keys(files.quests?.quests ?? {}).length
  const lines = [
    `${files.map.size.w}x${files.map.size.h}, ${Object.keys(files.entities.units).length} units, `
    + `${Object.keys(files.entities.items).length} items, ${Object.keys(files.entities.structures).length} structures, `
    + `${quests} quests`,
  ]
  if (problems.length === 0) lines.push('valid: yes')
  else {
    lines.push(`valid: no, ${problems.length} problem(s)`)
    for (const problem of problems) lines.push(`- ${problem}`)
  }
  return lines
}

function card(value: { action: string; id: string | null; problems?: string[]; preview?: MapPreview }, tool: CardMeta['tool']): CardMeta {
  return {
    kind: 'wdw-map-card',
    tool,
    action: value.action,
    id: value.id,
    ...(value.problems === undefined ? {} : { problems: value.problems }),
    ...(value.preview === undefined ? {} : { preview: value.preview }),
  }
}

export function mapTool(service: MapService): unknown {
  return defineTool<MapArgs, MapValue>({
    name: 'wdw_map',
    description: 'Whale Dream Workshop maps. "create" builds a complete, playable map from a short brief (name, theme, rooms, bosses, difficulty); '
      + '"patch" edits one map with a list of set/remove operations on its JSON; "read" returns the files; "validate" reports every problem the '
      + 'validator finds; "render_preview" returns the thumbnail; "list" shows the maps on this machine. A map that ships with the plugin cannot '
      + 'be changed. Paths are dotted and start with a file name: map, terrain, entities, defs, triggers, quests or dialogues; a key that '
      + 'contains a dot goes in double quotes, as in defs.units."unit.guard".stats.hp.',
    parameters: {
      action: { type: 'string', enum: ['list', 'create', 'read', 'patch', 'validate', 'render_preview'], required: true, description: 'What to do.' },
      map_id: { type: 'string', description: 'Map id: lower-case letters, digits and dashes. Needed by every action but "list"; for "create" it is the id of the new map.' },
      brief: { ...BRIEF, description: 'The map to build; only for "create".' },
      ops: { type: 'array', items: OP, description: 'The edits to apply, in order; only for "patch".' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => {
        if (!value.ok) return blocks([`wdw_map ${value.action} failed: ${value.error ?? 'unknown error'}`])
        switch (value.action) {
          case 'list':
            return blocks((value.maps ?? []).map(entry => `${entry.id} (${entry.source}, ${entry.w}x${entry.h}) ${entry.name.zh ?? entry.name.en ?? ''}`))
          case 'read':
            return blocks([JSON.stringify(value.files)])
          case 'validate':
            return blocks([
              `map "${value.id}": ${value.valid === true ? 'valid' : 'not valid'}`,
              ...(value.problems ?? []).map(problem => `- ${problem}`),
            ])
          case 'render_preview':
            return blocks([`map "${value.id}": preview ready (${value.preview?.w ?? 0}x${value.preview?.h ?? 0})`])
          default:
            return blocks([
              `map "${value.id}" saved`,
              ...(value.files === undefined ? [] : describeFiles(value.files, value.problems ?? [])),
            ])
        }
      },
      presentationMeta: (_args, value) => card(value, 'map'),
    },
    isConcurrencySafe: args => args.action !== 'create' && args.action !== 'patch',
    async execute(args) {
      const { action } = args
      try {
        switch (action) {
          case 'list':
            return { ok: true, action, id: null, maps: await service.list() }
          case 'create': {
            const id = requireId(args.map_id, action)
            const files = await service.create(briefOf(id, args.brief))
            const { problems } = await service.check(id)
            return { ok: true, action, id, valid: problems.length === 0, files, problems, preview: await service.preview(id) }
          }
          case 'read': {
            const id = requireId(args.map_id, action)
            return { ok: true, action, id, files: await service.files(id) }
          }
          case 'patch': {
            const id = requireId(args.map_id, action)
            const files = await service.patch(id, opsOf(args.ops, action))
            const { problems } = await service.check(id)
            return { ok: true, action, id, valid: problems.length === 0, files, problems, preview: await service.preview(id) }
          }
          case 'validate': {
            const id = requireId(args.map_id, action)
            const { map, problems } = await service.check(id)
            return {
              ok: true,
              action,
              id,
              valid: map !== null,
              problems,
              ...(map === null ? {} : { preview: await service.preview(id) }),
            }
          }
          case 'render_preview': {
            const id = requireId(args.map_id, action)
            return { ok: true, action, id, preview: await service.preview(id) }
          }
          default:
            throw new MapServiceError(`unknown action "${String(action)}"`)
        }
      } catch (cause) {
        return { ok: false, action, id: args.map_id ?? null, error: message(cause) }
      }
    },
  })
}

export function storyTool(service: MapService): unknown {
  return defineTool<StoryArgs, StoryValue>({
    name: 'wdw_story',
    description: 'Whale Dream Workshop story: the quest chain, the dialogue trees and the triggers of one map. "read" returns them, '
      + '"patch" edits them with a list of set/remove operations whose paths start with "quests", "dialogues" or "triggers". '
      + 'Use wdw_map for everything else in the map, then wdw_playtest to see whether the story can still be finished.',
    parameters: {
      map_id: { type: 'string', required: true, description: 'Map id.' },
      action: { type: 'string', enum: ['read', 'patch'], required: true, description: 'What to do.' },
      part: { type: 'string', enum: ['quests', 'dialogues', 'triggers'], description: 'Read only this part; omit for all three.' },
      ops: { type: 'array', items: OP, description: 'The edits to apply, in order; only for "patch".' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => {
        if (!value.ok) return blocks([`wdw_story ${value.action} failed: ${value.error ?? 'unknown error'}`])
        if (value.action === 'read') {
          const missing = STORY_KEYS.filter(key => value.story?.[key] === undefined)
          return blocks([
            JSON.stringify(value.story),
            ...(missing.length === 0 ? [] : [`this map has no ${missing.join(', ')} file yet`]),
          ])
        }
        return blocks([
          `story of "${value.id}" saved`,
          `valid: ${value.valid === true ? 'yes' : 'no'}`,
          ...(value.problems ?? []).map(problem => `- ${problem}`),
        ])
      },
      presentationMeta: (_args, value) => card(value, 'story'),
    },
    isConcurrencySafe: args => args.action === 'read',
    async execute(args) {
      const { action, map_id: id } = args
      try {
        if (action === 'read') {
          const files = await service.files(id)
          const story: StoryValue['story'] = {}
          for (const key of STORY_KEYS) {
            if (args.part !== undefined && args.part !== key) continue
            const file = files[key]
            if (file !== undefined) story[key] = file
          }
          return { ok: true, action, id, story }
        }
        const ops = opsOf(args.ops, action)
        for (const op of ops) {
          const head = op.path.split('.')[0]
          if (!(STORY_KEYS as readonly string[]).includes(head!)) {
            throw new MapServiceError(`"${op.path}" is not a story path; wdw_story only edits ${STORY_KEYS.join(', ')}`)
          }
        }
        await service.patch(id, ops)
        const { problems } = await service.check(id)
        return { ok: true, action, id, valid: problems.length === 0, problems, preview: await service.preview(id) }
      } catch (cause) {
        return { ok: false, action, id, error: message(cause) }
      }
    },
  })
}

export function playtestTool(service: MapService): unknown {
  return defineTool<PlaytestArgs, PlaytestValue>({
    name: 'wdw_playtest',
    description: 'Whale Dream Workshop headless playtest: a bot plays one map from the spawn point to the end without a screen, and reports '
      + 'whether it can be won, how long it took, and where it got stuck. Run this after every change that touches layout, numbers or story.',
    parameters: {
      map_id: { type: 'string', required: true, description: 'Map id.' },
      max_minutes: { type: 'number', description: 'Give up after this much game time (default 30).' },
      patience_seconds: { type: 'number', description: 'Call it stuck after this long without progress (default 30).' },
    },
    timeoutMs: 180_000,
    output: {
      schema: { type: 'json' },
      render: (_args, value) => {
        if (!value.ok || value.report === undefined) return blocks([`wdw_playtest failed: ${value.error ?? 'unknown error'}`])
        const { report } = value
        const lines = [`map "${value.id}": ${report.winnable ? 'winnable' : 'NOT winnable'} (${report.status}) after ${report.seconds}s, ${report.kills.length} kills`]
        if (report.hero !== null) lines.push(`hero ${report.hero.hp}/${report.hero.maxHp} hp, level ${report.hero.level}`)
        if (report.stuck !== null) lines.push(`stuck: ${report.stuck.reason} at tile (${report.stuck.x},${report.stuck.y})`)
        for (const quest of report.quests) lines.push(`quest ${quest.id}: ${quest.state}`)
        return blocks(lines.concat(report.log.slice(-12)))
      },
      presentationMeta: (_args, value) => ({
        ...card({ action: 'playtest', id: value.id, preview: value.preview }, 'playtest'),
        ...(value.report === undefined ? {} : {
          winnable: value.report.winnable,
          seconds: value.report.seconds,
          ...(value.report.stuck === null ? {} : { stuck: value.report.stuck.reason }),
        }),
      }),
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      try {
        const options: PlaytestOptions = {}
        if (args.max_minutes !== undefined) {
          if (!(args.max_minutes > 0)) throw new MapServiceError('max_minutes must be greater than zero')
          options.maxTicks = Math.round(args.max_minutes * 60 * TICKS_PER_SECOND)
        }
        if (args.patience_seconds !== undefined) {
          if (!(args.patience_seconds > 0)) throw new MapServiceError('patience_seconds must be greater than zero')
          options.patience = Math.round(args.patience_seconds * TICKS_PER_SECOND)
        }
        const report = await service.playtest(args.map_id, options)
        return { ok: true, id: args.map_id, report, preview: await service.preview(args.map_id) }
      } catch (cause) {
        return { ok: false, id: args.map_id, error: message(cause) }
      }
    },
  })
}
