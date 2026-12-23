/** Whale Dream Workshop, Host half (M0): page channel and LAN room. */
import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { LanRoom } from './lan-room.ts'
import { PAGE_PATH, PageChannel } from './page-channel.ts'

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
  register(route: { kind: 'exact'; path: string; handler: (request: IncomingMessage, response: ServerResponse) => void }): () => void
  registerUpgrade(route: { path: string; handler: (request: IncomingMessage, socket: Duplex, head: Buffer) => void }): () => void
}

interface HostContext {
  webServer: WebServer
  tools: { register(tool: unknown): () => void }
  effect(callback: () => (() => void | Promise<void>) | void, label?: string): unknown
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
    channel = new PageChannel(room)
    const live = channel

    // Both routes keep the web server's default admission: a signed-in page of this Host only.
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
