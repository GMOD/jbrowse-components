// What launching the built app and speaking to its MCP bridge takes, shared by
// the conformance suite and the agent eval: the renderer served from build/,
// the electron main from build/electron.js, and a stdio client on the bridge
// socket that answers each call by id.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import net from 'node:net'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

import { BRIDGE_TIMEOUT_MS } from '../electron/mcp/budgets.ts'
import { defaultSocketPath } from '../electron/mcp/socketPath.ts'

import type { ChildProcess } from 'node:child_process'

export const desktopRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
)
export const repoRoot = path.resolve(desktopRoot, '../..')
export const volvoxConfig = path.join(repoRoot, 'test_data/volvox/config.json')

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}

export function serveRendererBuild() {
  const buildDir = path.join(desktopRoot, 'build')
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    const file = path.join(buildDir, rel)
    if (file.startsWith(buildDir) && fs.existsSync(file)) {
      res.setHeader(
        'content-type',
        MIME[path.extname(file)] ?? 'application/octet-stream',
      )
      fs.createReadStream(file).pipe(res)
    } else {
      res.statusCode = 404
      res.end()
    }
  })
  return new Promise<{ port: number; close: () => void }>(resolve => {
    server.listen(0, () => {
      const address = server.address()
      resolve({
        port: typeof address === 'object' && address ? address.port : 0,
        close: () => {
          server.close()
        },
      })
    })
  })
}

async function bridgeAnswers() {
  const socketPath = defaultSocketPath()
  return new Promise<boolean>(resolve => {
    const s = net.createConnection(socketPath, () => {
      s.destroy()
      resolve(true)
    })
    s.on('error', () => {
      resolve(false)
    })
  })
}

// best effort, for the refusal message: ss knows which process holds the socket
function socketHolder() {
  try {
    const listing = execFileSync('ss', ['-xlp'], { encoding: 'utf8' })
    const line = listing.split('\n').find(l => l.includes(defaultSocketPath()))
    return /pid=(\d+)/.exec(line ?? '')?.[1]
  } catch {
    return undefined
  }
}

export async function waitForBridge(timeoutMs: number) {
  const socketPath = defaultSocketPath()
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await bridgeAnswers()) {
      return
    }
    if (Date.now() > deadline) {
      throw new Error(`bridge socket ${socketPath} never came up`)
    }
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
}

// The app that wins the single-instance lock is the one that serves the
// socket, so a Desktop already running makes every later launch quit on the
// spot and hands the harness that other app — whose renderer server may have
// died with the run that started it, leaving `open` painting a white page.
async function refuseIfBridgeIsTaken() {
  if (!(await bridgeAnswers())) {
    return
  }
  const pid = socketHolder()
  throw new Error(
    `a JBrowse Desktop${pid ? ` (pid ${pid})` : ''} is already serving ${defaultSocketPath()}. Close it, or pass --attach to drive that one instead of launching another.`,
  )
}

// No config in argv: the app comes up on the start screen, so the first
// `open` runs the cold path — a page load rather than an in-place session
// swap, which is the route an agent's first call always takes.
//
// Its own process group, because electron spawns helpers: SIGTERM to the pid
// leaves them, and a harness killed by `timeout` then leaks a whole app that
// holds the socket against the next run.
//
// The app turns off occluded-window backgrounding and, once a client connects,
// timer throttling itself; a run's window covered by others still stopped
// getting frames, its views left `initializing`, so the renderer's own
// backgrounding is off too.
export function launchApp(rendererPort: number): ChildProcess {
  const require = createRequire(import.meta.url)
  return spawn(
    require('electron') as unknown as string,
    ['.', '--no-sandbox', '--disable-renderer-backgrounding'],
    {
      cwd: desktopRoot,
      detached: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        DEV_SERVER_URL: `http://localhost:${rendererPort}`,
      },
    },
  )
}

export function killGroup(app?: ChildProcess) {
  if (!app?.pid) {
    return
  }
  try {
    process.kill(-app.pid, 'SIGKILL')
  } catch {
    app.kill('SIGKILL')
  }
}

export interface ToolContent {
  type: string
  text?: string
  data?: string
}
export interface JsonRpcResponse {
  id: number
  result?: { content?: ToolContent[]; isError?: boolean }
  error?: { message: string }
}

// past the stdio server's own wait on the bridge, so this fires only for an
// answer that is never coming
const RPC_CEILING_MS = BRIDGE_TIMEOUT_MS + 30_000

export function startMcpClient() {
  const child = spawn('node', [path.join(desktopRoot, 'build/mcpServer.js')], {
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  // matched by id, not in order: a cancelled request is answered by nobody, and
  // a queue would then hand its slot to the next call's answer
  const waiters = new Map<
    number,
    { resolve: (r: JsonRpcResponse) => void; reject: (e: Error) => void }
  >()
  readline.createInterface({ input: child.stdout! }).on('line', line => {
    const response = JSON.parse(line) as JsonRpcResponse
    waiters.get(response.id)?.resolve(response)
    waiters.delete(response.id)
  })
  // a server that died answers nothing, and the job would otherwise sit out
  // its whole CI timeout
  child.on('exit', code => {
    for (const [id, waiter] of waiters) {
      waiter.reject(
        new Error(`mcpServer exited (${code}) with call ${id} pending`),
      )
    }
    waiters.clear()
  })
  let nextId = 0
  function send(method: string, params: Record<string, unknown>) {
    const id = ++nextId
    child.stdin!.write(
      `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`,
    )
    return id
  }
  function notify(method: string, params: Record<string, unknown>) {
    child.stdin!.write(
      `${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`,
    )
  }
  async function rpc(method: string, params: Record<string, unknown>) {
    const id = send(method, params)
    return new Promise<JsonRpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(id)
        reject(
          new Error(`${method} ${id} got no answer in ${RPC_CEILING_MS}ms`),
        )
      }, RPC_CEILING_MS)
      waiters.set(id, {
        resolve: r => {
          clearTimeout(timer)
          resolve(r)
        },
        reject: e => {
          clearTimeout(timer)
          reject(e)
        },
      })
    })
  }
  async function callAll(name: string, args: Record<string, unknown> = {}) {
    const response = await rpc('tools/call', { name, arguments: args })
    const content = response.result?.content ?? []
    if (response.error ?? response.result?.isError) {
      throw new Error(
        `${name}: ${response.error?.message ?? content[0]?.text ?? 'tool error'}`,
      )
    }
    return content
  }
  async function call(name: string, args: Record<string, unknown> = {}) {
    return (await callAll(name, args))[0]
  }
  async function callJson(name: string, args: Record<string, unknown> = {}) {
    return JSON.parse((await call(name, args))?.text ?? 'null') as Record<
      string,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      any
    >
  }
  return {
    rpc,
    send,
    notify,
    call,
    callAll,
    callJson,
    stop: () => {
      child.stdin!.end()
    },
  }
}

export type McpClient = ReturnType<typeof startMcpClient>

/**
 * The app up and a client on its bridge, with the volvox config opened from
 * the start screen. `attach` skips the launch and takes whatever Desktop is
 * already serving the socket.
 */
export async function openVolvox(attach: boolean) {
  if (!attach) {
    await refuseIfBridgeIsTaken()
  }
  const rendererServer = attach ? undefined : await serveRendererBuild()
  const app = rendererServer ? launchApp(rendererServer.port) : undefined
  await waitForBridge(attach ? 5000 : 90_000)
  const client = startMcpClient()
  await client.rpc('initialize', { protocolVersion: '2025-06-18' })
  // the bridge listens from app-ready, before the window exists, so the first
  // open may arrive before there is anything to navigate
  const openDeadline = Date.now() + 120_000
  let cold
  for (;;) {
    try {
      cold = await client.callJson('open', { target: volvoxConfig })
      break
    } catch (e) {
      if (Date.now() > openDeadline) {
        throw e
      }
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }
  let stopped = false
  const stop = () => {
    if (stopped) {
      return
    }
    stopped = true
    client.stop()
    killGroup(app)
    rendererServer?.close()
  }
  // a `timeout`-killed or crashed harness still takes its app down: an orphan
  // holds the socket and the next run attaches to it
  process.on('exit', stop)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => {
      stop()
      process.exit(1)
    })
  }
  return { client, cold, stop }
}
