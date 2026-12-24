/** Whale Dream Workshop, Host half: the page channel, the LAN room, the map files and the agent tools. */
import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { LanRoom, PAGE_PATH, PageChannel, RoomSession } from '@wdw/server'
import { MapStore, userMapsDir } from './maps.ts'
import { MapService, pageEditor } from './service.ts'
import { mapTool, playtestTool, storyTool } from './tools.ts'

export const name = 'whale-dream-workshop'
export const inject = ['webServer', 'tools', 'skills']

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
  skills: {
    register(skill: { name: string; description: string; whenToUse?: string; content: string; source: string }): () => void
  }
  effect(callback: () => (() => void | Promise<void>) | void, label?: string): unknown
}

interface LanArgs {
  action: 'status' | 'start' | 'stop'
}

/** Maps and the design skill ship inside the package: `lib/index.js` sits one directory above them. */
const MAPS_DIR = fileURLToPath(new URL('../maps', import.meta.url))
const SKILL_FILE = fileURLToPath(new URL('../skills/wdw-map-design/SKILL.md', import.meta.url))

export function apply(ctx: HostContext, config: Config): void {
  ctx.effect(() => {
    let channel: PageChannel | undefined
    const store = new MapStore(MAPS_DIR, userMapsDir())
    const service = new MapService(store)
    const session = new RoomSession({
      version: __WDW_VERSION__,
      maxPeers: config.maxPeers,
      source: { read: id => store.read(id), list: () => store.list() },
      onChange: () => channel?.publish(),
    })
    const room = new LanRoom({
      host: config.lanHost,
      port: config.lanPort,
      maxPeers: config.maxPeers,
      session,
      onChange: () => channel?.publish(),
    })
    // The page edits maps through the same service the agent tools use.
    channel = new PageChannel(room, { read: id => store.read(id), list: () => store.list() }, pageEditor(store, service))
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
      ctx.tools.register(defineTool<LanArgs, string>({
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
      // Map authoring: one service behind all three tools.
      ctx.tools.register(mapTool(service)),
      ctx.tools.register(storyTool(service)),
      ctx.tools.register(playtestTool(service)),
      ctx.skills.register({
        name: 'wdw-map-design',
        description: 'Design a Whale Dream Workshop map from a one-line brief: build it from the template, validate it, playtest it headlessly, and fix what the run finds.',
        whenToUse: 'The user asks for a new map, a longer or harder map, a themed map, or a change to quests, dialogues or numbers in an existing map.',
        content: readFileSync(SKILL_FILE, 'utf8'),
        source: 'bundled',
      }),
    ]

    return async () => {
      for (const dispose of disposers) dispose()
      await live.close()
      await room.stop()
    }
  }, 'whale-dream-workshop: page channel, LAN room and map tools')
}
