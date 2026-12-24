/** Whale Dream Workshop, Host half: the page channel, the LAN room, and the map files. */
import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { fileURLToPath } from 'node:url'
import type { MapFiles } from '@wdw/mapkit'
import { LanRoom, PAGE_PATH, PageChannel } from '@wdw/server'

export const name = 'whale-dream-workshop'
export const inject = ['webServer', 'tools']

export interface Config {
  lanPort: number
  lanHost: string
  maxPeers: number
}

export const Config: Schema<Config> = Schema.object({
  lanPort: Schema.natural().max(65535).default(27015).description('Port of the LAN room listener. 0 lets the system choose.'),
  lanHost: Schema.string().default('0.0.0.0').description('Address the LAN room listens on.'),
  maxPeers: Schema.natural().min(1).max(64).default(8).description('Most connections one LAN room accepts.'),
})

interface WebServer {
  register(route: {
    kind: 'exact'
    path: string
    handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
  }): () => void
  registerUpgrade(route: { path: string; handler: (request: IncomingMessage, socket: Duplex, head: Buffer) => void }): () => void
}

interface HostContext {
  webServer: WebServer
  tools: { register(tool: unknown): () => void }
  effect(callback: () => (() => void | Promise<void>) | void, label?: string): unknown
}

/** Maps ship inside the package: `lib/index.js` sits one directory above them. */
const MAPS_DIR = fileURLToPath(new URL('../maps', import.meta.url))
const MAP_ID = /^[a-z0-9-]+$/
const MAP_FILES = ['map.json', 'terrain.json', 'entities.json', 'defs/units.json', 'defs/skills.json', 'defs/items.json']
/** Story files a map may leave out. */
const STORY_FILES = {
  triggers: 'triggers/triggers.json',
  quests: 'story/quests.json',
  dialogues: 'story/dialogues.json',
} as const

async function readStoryFile<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw cause
  }
}

/** The files of a map directory as one document, or null when there is no such map. */
async function readMap(id: string): Promise<MapFiles | null> {
  if (!MAP_ID.test(id)) return null
  try {
    const [map, terrain, entities, units, skills, items] = await Promise.all(
      MAP_FILES.map(file => readFile(`${MAPS_DIR}/${id}/${file}`, 'utf8')),
    )
    const triggers = await readStoryFile<NonNullable<MapFiles['triggers']>>(`${MAPS_DIR}/${id}/${STORY_FILES.triggers}`)
    const quests = await readStoryFile<NonNullable<MapFiles['quests']>>(`${MAPS_DIR}/${id}/${STORY_FILES.quests}`)
    const dialogues = await readStoryFile<NonNullable<MapFiles['dialogues']>>(`${MAPS_DIR}/${id}/${STORY_FILES.dialogues}`)
    return {
      map: JSON.parse(map!) as MapFiles['map'],
      terrain: JSON.parse(terrain!) as MapFiles['terrain'],
      entities: JSON.parse(entities!) as MapFiles['entities'],
      defs: {
        units: JSON.parse(units!) as MapFiles['defs']['units'],
        skills: JSON.parse(skills!) as MapFiles['defs']['skills'],
        items: JSON.parse(items!) as MapFiles['defs']['items'],
      },
      ...(triggers === undefined ? {} : { triggers }),
      ...(quests === undefined ? {} : { quests }),
      ...(dialogues === undefined ? {} : { dialogues }),
    }
  } catch {
    return null
  }
}

export function apply(ctx: HostContext, config: Config): void {
  ctx.effect(() => {
    let channel: PageChannel | undefined
    const room = new LanRoom({
      host: config.lanHost,
      port: config.lanPort,
      maxPeers: config.maxPeers,
      version: __WDW_VERSION__,
      onChange: () => channel?.publish(),
    })
    channel = new PageChannel(room, readMap)
    const live = channel

    // Every route keeps the web server's default admission: a signed-in page of this Host only.
    const disposers = [
      ctx.webServer.register({
        kind: 'exact',
        path: '/wdw/status',
        handler: (request, response) => {
          if (request.method !== 'GET' && request.method !== 'HEAD') {
            response.writeHead(405, { allow: 'GET, HEAD' })
            response.end()
            return
          }
          const body = JSON.stringify({ name, version: __WDW_VERSION__, lan: room.state() })
          response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          response.end(request.method === 'HEAD' ? undefined : body)
        },
      }),
      ctx.webServer.registerUpgrade({
        path: PAGE_PATH,
        handler: (request, socket, head) => live.upgrade(request, socket, head),
      }),
      // The same room operations the panel's buttons run, for the agent.
      ctx.tools.register(defineTool({
        name: 'wdw_lan',
        description: 'Whale Dream Workshop LAN room on this machine. "start" opens a listener that other machines on the local network can join with the returned room code; "stop" closes it and releases the port; "status" reports the current state. Returns JSON: running, port, code, addresses, peers, error.',
        parameters: {
          action: { type: 'string', enum: ['status', 'start', 'stop'], required: true, description: 'Operation to perform.' },
        },
        output: {
          schema: { type: 'string' },
          render: (_args, value) => [{ type: 'text', text: value }],
        },
        async execute(args) {
          const state = args.action === 'start' ? await room.start() : args.action === 'stop' ? await room.stop() : room.state()
          return JSON.stringify(state)
        },
      })),
    ]

    return async () => {
      for (const dispose of disposers) dispose()
      await live.close()
      await room.stop()
    }
  }, 'whale-dream-workshop: page channel and LAN room')
}
