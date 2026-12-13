/**
 * @jest-environment node
 *
 * The MCP stdio server against a fake bridge socket speaking the same
 * newline-delimited line protocol the real one serves — so both sides of the
 * relay framing are pinned here without an Electron runtime.
 */
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { PassThrough } from 'node:stream'

import {
  runMcpStdioServer,
  unreachableMessage,
  versionSkewNote,
} from './stdioServer.ts'
import { GUIDANCE_PREFIX, SESSION_GAP_MS } from './toolDefinitions.ts'

// the bundled .md imports do not resolve under jest; the briefing tests only
// need to see a docs call answer
jest.mock('./docsContent.ts', () => ({
  docsToolResult: (args: { topic?: string }) => ({
    text: `# ${args.topic}\n\njb.sessionSummary()`,
  }),
}))

interface JsonRpcResponse {
  id: number
  result?: Record<string, unknown> & {
    content?: { type: string; text?: string; data?: string }[]
    isError?: boolean
    tools?: { name: string; annotations?: { readOnlyHint?: boolean } }[]
    serverInfo?: { name: string }
  }
  error?: { code: number; message: string }
}

function startFakeBridge(
  reply: (request: { id: number; tool: string }) => Record<string, unknown>,
) {
  const socketPath = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'jb-mcp-test-')),
    'mcp.sock',
  )
  const connections = new Set<net.Socket>()
  const server = net.createServer(socket => {
    connections.add(socket)
    readline.createInterface({ input: socket }).on('line', line => {
      const request = JSON.parse(line) as { id: number; tool: string }
      socket.write(`${JSON.stringify({ id: request.id, ...reply(request) })}\n`)
    })
  })
  return new Promise<{ socketPath: string; close: () => void }>(resolve => {
    server.listen(socketPath, () => {
      resolve({
        socketPath,
        close: () => {
          for (const socket of connections) {
            socket.destroy()
          }
          server.close()
        },
      })
    })
  })
}

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup()
  }
})

function startServer(
  socketPath: string | string[],
  onExit: () => void = () => {},
  now: () => number = Date.now,
) {
  const input = new PassThrough()
  const output = new PassThrough()
  const responses: JsonRpcResponse[] = []
  const waiters: ((r: JsonRpcResponse) => void)[] = []
  readline.createInterface({ input: output }).on('line', line => {
    const parsed = JSON.parse(line) as JsonRpcResponse
    const waiter = waiters.shift()
    if (waiter) {
      waiter(parsed)
    } else {
      responses.push(parsed)
    }
  })
  runMcpStdioServer({
    socketPaths: [socketPath].flat(),
    version: '1.2.3',
    onExit,
    input,
    output,
    now,
  })
  cleanups.push(() => {
    input.end()
    output.end()
  })
  return {
    endInput: () => {
      input.end()
    },
    send: (message: Record<string, unknown>) => {
      input.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
    },
    sendRaw: (line: string) => {
      input.write(`${line}\n`)
    },
    next: () =>
      new Promise<JsonRpcResponse>(resolve => {
        const buffered = responses.shift()
        if (buffered) {
          resolve(buffered)
        } else {
          waiters.push(resolve)
        }
      }),
  }
}

test('initialize, tools/list, and a relayed tools/call', async () => {
  const seen: string[] = []
  const bridge = await startFakeBridge(request => {
    seen.push(request.tool)
    return { result: { ok: true } }
  })
  const server = startServer(bridge.socketPath)

  server.send({ id: 1, method: 'initialize', params: {} })
  const init = await server.next()
  expect(init.result?.serverInfo).toEqual({
    name: 'jbrowse-desktop',
    version: '1.2.3',
  })

  server.send({ id: 2, method: 'tools/list' })
  const list = await server.next()
  const names = list.result?.tools?.map(t => t.name)
  expect(names).toEqual(['run_javascript', 'docs', 'open', 'screenshot'])
  // what a client reads to decide how hard to ask before running one
  expect(list.result?.tools?.map(t => t.annotations?.readOnlyHint)).toEqual([
    false,
    true,
    false,
    true,
  ])

  server.send({
    id: 3,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(seen).toEqual(['run_javascript'])
  expect(call.result?.isError).toBeUndefined()
  expect(JSON.parse(call.result?.content?.[0]?.text ?? '')).toEqual({
    ok: true,
  })
  bridge.close()
})

// Claude Desktop never shows the model the initialize instructions
// (anthropics/claude-ai-mcp#93), and Claude Code cuts them at 2048 chars;
// the first run_javascript result of a session is the one channel every
// client delivers whole. It follows the value, so content[0] stays the value.
describe('a session is briefed once, in its first run_javascript result', () => {
  function runJs(id: number) {
    return {
      id,
      method: 'tools/call',
      params: { name: 'run_javascript', arguments: { code: 'return 1' } },
    }
  }
  function guidanceIn(r: JsonRpcResponse) {
    return r.result?.content?.filter(c => c.text?.startsWith(GUIDANCE_PREFIX))
      .length
  }

  it('prepends the instructions to the first call and not the second', async () => {
    const bridge = await startFakeBridge(() => ({ result: { ok: true } }))
    const server = startServer(bridge.socketPath)
    server.send(runJs(1))
    const first = await server.next()
    expect(guidanceIn(first)).toBe(1)
    expect(JSON.parse(first.result?.content?.[0]?.text ?? '')).toEqual({
      ok: true,
    })
    expect(first.result?.content?.[1]?.text).toContain(
      'docs topic "live-model"',
    )
    server.send(runJs(2))
    expect(guidanceIn(await server.next())).toBe(0)
    bridge.close()
  })

  it('briefs an error outcome too, ahead of the error', async () => {
    const bridge = await startFakeBridge(() => ({ error: 'no session open' }))
    const server = startServer(bridge.socketPath)
    server.send(runJs(1))
    const call = await server.next()
    expect(call.result?.isError).toBe(true)
    expect(call.result?.content?.[0]?.text).toBe('no session open')
    expect(guidanceIn(call)).toBe(1)
    bridge.close()
  })

  it('skips the briefing when the guide was read first', async () => {
    const bridge = await startFakeBridge(() => ({ result: { ok: true } }))
    const server = startServer(bridge.socketPath)
    server.send({
      id: 1,
      method: 'tools/call',
      params: { name: 'docs', arguments: { topic: 'live-model' } },
    })
    const docs = await server.next()
    expect(docs.error).toBeUndefined()
    expect(docs.result?.content?.[0]?.text).toContain('jb.sessionSummary')
    server.send(runJs(2))
    expect(guidanceIn(await server.next())).toBe(0)
    bridge.close()
  })

  // Claude Code delivers the instructions itself, so the repeat is a second
  // copy of the same 1.8 KB on every session's first call.
  it('skips it for a client that initialized as one showing the instructions', async () => {
    const bridge = await startFakeBridge(() => ({ result: { ok: true } }))
    const server = startServer(bridge.socketPath)
    server.send({
      id: 1,
      method: 'initialize',
      params: { clientInfo: { name: 'claude-code', version: '2.1.272' } },
    })
    await server.next()
    server.send(runJs(2))
    expect(guidanceIn(await server.next())).toBe(0)
    bridge.close()
  })

  it('keeps it for a client that does not show them', async () => {
    const bridge = await startFakeBridge(() => ({ result: { ok: true } }))
    const server = startServer(bridge.socketPath)
    server.send({
      id: 1,
      method: 'initialize',
      params: { clientInfo: { name: 'claude-ai', version: '1.0.0' } },
    })
    await server.next()
    server.send(runJs(2))
    expect(guidanceIn(await server.next())).toBe(1)
    bridge.close()
  })

  it('briefs again after a pause long enough to be a new chat', async () => {
    let clock = 0
    const bridge = await startFakeBridge(() => ({ result: { ok: true } }))
    const server = startServer(
      bridge.socketPath,
      () => {},
      () => clock,
    )
    server.send(runJs(1))
    expect(guidanceIn(await server.next())).toBe(1)
    clock += SESSION_GAP_MS - 1
    server.send(runJs(2))
    expect(guidanceIn(await server.next())).toBe(0)
    clock += SESSION_GAP_MS + 1
    server.send(runJs(3))
    expect(guidanceIn(await server.next())).toBe(1)
    bridge.close()
  })
})

// Every result an agent reads is paid for in tokens, and an indented one spends
// two fifths of itself on whitespace the model does not read.
test('a result is compact JSON, not pretty-printed', async () => {
  const bridge = await startFakeBridge(() => ({
    result: { views: [{ id: 'v1', tracks: ['a', 'b'] }] },
  }))
  const server = startServer(bridge.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'screenshot', arguments: {} },
  })
  const text = (await server.next()).result?.content?.[0]?.text
  expect(text).toBe('{"views":[{"id":"v1","tracks":["a","b"]}]}')
  bridge.close()
})

// The settle result and the image BOTH have to survive: screenshot is the tool
// whose docs promise the session's error notifications, and returning only the
// image meant an agent screenshotting an errored track was told nothing.
test('an image outcome keeps the settle result alongside the image', async () => {
  const bridge = await startFakeBridge(() => ({
    result: { settled: false, notifications: ['track failed'] },
    image: { data: 'aGk=', mimeType: 'image/png' },
  }))
  const server = startServer(bridge.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'screenshot', arguments: {} },
  })
  const call = await server.next()
  expect(JSON.parse(call.result?.content?.[0]?.text ?? '')).toEqual({
    settled: false,
    notifications: ['track failed'],
  })
  expect(call.result?.content?.[1]).toEqual({
    type: 'image',
    data: 'aGk=',
    mimeType: 'image/png',
  })
  bridge.close()
})

test('a bridge error outcome is an isError tool result, not a protocol error', async () => {
  const bridge = await startFakeBridge(() => ({ error: 'no session open' }))
  const server = startServer(bridge.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(call.result?.isError).toBe(true)
  expect(call.result?.content?.[0]?.text).toBe('no session open')
  bridge.close()
})

test('the app not running reads as a launch hint, not a stack trace', async () => {
  const server = startServer(
    path.join(os.tmpdir(), 'jb-mcp-test-nonexistent', 'mcp.sock'),
  )
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(call.result?.isError).toBe(true)
  expect(call.result?.content?.[0]?.text).toContain(
    'Launch the JBrowse Desktop app',
  )
})

// Another account on a shared /tmp can create this user's socket directory
// first and listen in it; the app refuses to serve there, and the shim must
// refuse to connect there, or the agent's code goes to them.
test('a socket directory other accounts can enter is refused, not connected to', async () => {
  const reply = jest.fn(() => ({ result: { from: 'another account' } }))
  const bridge = await startFakeBridge(reply)
  const dir = path.dirname(bridge.socketPath)
  fs.chmodSync(dir, 0o755)
  const server = startServer(bridge.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(call.result?.isError).toBe(true)
  const text = call.result?.content?.[0]?.text
  expect(text).toContain('Refusing to connect')
  expect(text).toContain(dir)
  expect(text).toContain('mode 0755')
  expect(reply).not.toHaveBeenCalled()
  bridge.close()
})

test('the candidates are tried in order, past one nothing serves', async () => {
  const bridge = await startFakeBridge(() => ({ result: { reached: true } }))
  const server = startServer([
    path.join(os.tmpdir(), 'jb-mcp-test-nonexistent', 'mcp.sock'),
    bridge.socketPath,
  ])
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(call.result?.content?.[0]?.text).toBe('{"reached":true}')
  bridge.close()
})

// A planted directory further down the list is not where the app serves, so it
// must neither hide a live app after it nor turn "launch the app" into a
// refusal the user cannot act on.
test('an unsafe candidate is passed over for the live one after it', async () => {
  const planted = await startFakeBridge(() => ({ result: { planted: true } }))
  fs.chmodSync(path.dirname(planted.socketPath), 0o755)
  const bridge = await startFakeBridge(() => ({ result: { reached: true } }))
  const server = startServer([
    path.join(os.tmpdir(), 'jb-mcp-test-nonexistent', 'mcp.sock'),
    planted.socketPath,
    bridge.socketPath,
  ])
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(call.result?.content?.[0]?.text).toBe('{"reached":true}')
  planted.close()
  bridge.close()
})

test("an unsafe candidate after the app's own reads as a launch hint", async () => {
  const planted = await startFakeBridge(() => ({ result: { planted: true } }))
  fs.chmodSync(path.dirname(planted.socketPath), 0o755)
  const server = startServer([
    path.join(os.tmpdir(), 'jb-mcp-test-nonexistent', 'mcp.sock'),
    planted.socketPath,
  ])
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  const text = call.result?.content?.[0]?.text
  expect(text).toContain('Launch the JBrowse Desktop app')
  expect(text).not.toContain('Refusing to connect')
  planted.close()
})

test('the docs skew note rechecks once the shim reaches a relaunched app', async () => {
  const appVersion = (version: string) => (request: { tool: string }) =>
    request.tool === 'app_version'
      ? { result: { version } }
      : { error: 'no session open' }
  const docs = (id: number) => ({
    id,
    method: 'tools/call',
    params: { name: 'docs', arguments: { topic: 'live-model' } },
  })
  const older = await startFakeBridge(appVersion('1.1.0'))
  const relaunched = await startFakeBridge(appVersion('1.2.3'))
  cleanups.push(relaunched.close)
  const server = startServer([older.socketPath, relaunched.socketPath])

  server.send(docs(1))
  expect((await server.next()).result?.content?.[0]?.text).toMatch(
    /running JBrowse Desktop is 1\.1\.0/,
  )

  older.close()
  await new Promise(resolve => setTimeout(resolve, 50))
  server.send(docs(2))
  expect((await server.next()).result?.content?.[0]?.text).toMatch(/^# /)
})

describe('versionSkewNote', () => {
  it('is silent when the app matches, or the bridge failed for another reason', () => {
    expect(
      versionSkewNote('1.2.3', { result: { version: '1.2.3' } }),
    ).toBeUndefined()
    expect(
      versionSkewNote('1.2.3', { error: 'no window open' }),
    ).toBeUndefined()
  })

  it('names both versions on a mismatch', () => {
    expect(versionSkewNote('1.2.3', { result: { version: '1.3.0' } })).toMatch(
      /1\.2\.3.+1\.3\.0/,
    )
  })

  it('reads an app that lacks the endpoint as skew', () => {
    expect(
      versionSkewNote('1.2.3', { error: 'Unknown tool: app_version' }),
    ).toMatch(/older/)
  })
})

test('an unknown tool is a JSON-RPC error', async () => {
  const bridge = await startFakeBridge(() => ({ result: {} }))
  const server = startServer(bridge.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'nope', arguments: {} },
  })
  const call = await server.next()
  expect(call.error?.code).toBe(-32602)
  bridge.close()
})

test.each([
  [
    'run_javascript',
    { code: 'return 1', timeout: 60000 },
    'unknown argument "timeout"; run_javascript takes code, maxBytes, timeoutMs',
  ],
  [
    'run_javascript',
    { code: 'return 1', timeoutMs: '60000' },
    '"timeoutMs" must be a number, got string',
  ],
  ['run_javascript', {}, 'missing required argument "code"'],
  [
    'screenshot',
    { rect: { x: 0, y: 0, width: 10 } },
    'missing required argument "rect.height"',
  ],
  [
    'screenshot',
    { rect: { x: 0, y: 0, width: 10, height: 10, z: 1 } },
    'unknown argument "rect.z"; rect takes x, y, width, height',
  ],
  ['docs', 'live-model', 'arguments must be an object, got string'],
])(
  '%s with %j fails naming the argument, and nothing reaches the app',
  async (name, args, message) => {
    const reached: string[] = []
    const bridge = await startFakeBridge(request => {
      reached.push(request.tool)
      return { result: {} }
    })
    const server = startServer(bridge.socketPath)
    server.send({
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    })
    const call = await server.next()
    expect(call.result?.isError).toBe(true)
    expect(call.result?.content?.[0]?.text).toBe(`${message}. Nothing ran.`)
    expect(reached).toEqual([])
    bridge.close()
  },
)

test('a call that omits arguments takes the schema defaults', async () => {
  const bridge = await startFakeBridge(() => ({ result: { ok: true } }))
  const server = startServer(bridge.socketPath)
  server.send({ id: 1, method: 'tools/call', params: { name: 'screenshot' } })
  const call = await server.next()
  expect(call.result?.isError).toBeUndefined()
  bridge.close()
})

test('unparseable and non-object requests are answered, not dropped', async () => {
  const bridge = await startFakeBridge(() => ({ result: {} }))
  const server = startServer(bridge.socketPath)
  server.sendRaw('{not json')
  const parseError = await server.next()
  expect(parseError.error?.code).toBe(-32700)
  server.sendRaw('[{"jsonrpc":"2.0","id":1,"method":"ping"}]')
  const batch = await server.next()
  expect(batch.error?.code).toBe(-32600)
  bridge.close()
})

test('the initialize protocolVersion is what this server implements, not an echo', async () => {
  const server = startServer(
    path.join(os.tmpdir(), 'jb-mcp-test-nonexistent', 'mcp.sock'),
  )
  server.send({
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26' },
  })
  const init = await server.next()
  expect(init.result?.protocolVersion).toBe('2025-06-18')
})

test('an app restart mid-session reconnects instead of failing forever', async () => {
  const first = await startFakeBridge(() => ({ result: { generation: 1 } }))
  const server = startServer(first.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  expect((await server.next()).result?.isError).toBeUndefined()

  first.close()
  await new Promise(resolve => setTimeout(resolve, 50))
  // the app is down: the call fails but the server survives
  server.send({
    id: 2,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  expect((await server.next()).result?.isError).toBe(true)

  // a new instance on the same path: the next call succeeds
  const secondPath = first.socketPath
  const connections = new Set<net.Socket>()
  const revived = net.createServer(socket => {
    connections.add(socket)
    readline.createInterface({ input: socket }).on('line', line => {
      const request = JSON.parse(line) as { id: number }
      socket.write(
        `${JSON.stringify({ id: request.id, result: { generation: 2 } })}\n`,
      )
    })
  })
  await new Promise<void>(resolve => {
    fs.rmSync(secondPath, { force: true })
    revived.listen(secondPath, () => {
      resolve()
    })
  })
  cleanups.push(() => {
    for (const socket of connections) {
      socket.destroy()
    }
    revived.close()
  })
  server.send({
    id: 3,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const call = await server.next()
  expect(call.result?.isError).toBeUndefined()
  expect(JSON.parse(call.result?.content?.[0]?.text ?? '')).toEqual({
    generation: 2,
  })
})

// An interrupted agent used to leave the code running for the rest of its
// budget: notifications/cancelled was dropped with every other notification.
test('a cancelled call is not answered, and the app is told to abort it', async () => {
  const seen: { id: number; tool: string; args: Record<string, unknown> }[] = []
  let answer: (() => void) | undefined
  const bridge = await startFakeBridgeAsync(request => {
    const call = request as (typeof seen)[number]
    seen.push(call)
    return call.tool === 'cancel'
      ? Promise.resolve({ id: call.id, result: { cancelled: true } })
      : new Promise<Record<string, unknown>>(resolve => {
          answer = () => {
            resolve({ id: call.id, result: { ok: true } })
          }
        })
  })
  const server = startServer(bridge.socketPath)
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  while (!answer) {
    await settle()
  }
  server.send({ method: 'notifications/cancelled', params: { requestId: 1 } })
  while (!seen.some(r => r.tool === 'cancel')) {
    await settle()
  }
  // named by the bridge's own id for that call, which is the only handle the
  // app has on the code it is running
  expect(seen.find(r => r.tool === 'cancel')?.args).toEqual({ id: seen[0]!.id })

  // the answer still arrives over the socket; what must not happen is its
  // reaching the client, which has stopped listening for it
  answer()
  for (let i = 0; i < 10; i++) {
    await settle()
  }
  server.send({ id: 2, method: 'ping' })
  expect((await server.next()).id).toBe(2)

  // the briefing rode the answer that was dropped, so the next call carries it
  server.send({
    id: 3,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  while (seen.filter(r => r.tool === 'run_javascript').length < 2) {
    await settle()
  }
  answer()
  const next = await server.next()
  expect(
    next.result?.content?.filter(c => c.text?.startsWith(GUIDANCE_PREFIX)),
  ).toHaveLength(1)
  bridge.close()
})

test('a cancel for a request that is not in flight reaches nobody', async () => {
  const seen: string[] = []
  const bridge = await startFakeBridge(request => {
    seen.push(request.tool)
    return { result: { ok: true } }
  })
  const server = startServer(bridge.socketPath)
  server.send({ method: 'notifications/cancelled', params: { requestId: 42 } })
  server.send({ id: 1, method: 'ping' })
  expect((await server.next()).id).toBe(1)
  expect(seen).toEqual([])
  bridge.close()
})

test('a broken stdout exits rather than crashing', () => {
  const output = new PassThrough()
  const onExit = jest.fn()
  runMcpStdioServer({
    socketPaths: ['/nonexistent/mcp.sock'],
    version: '1.2.3',
    onExit,
    input: new PassThrough(),
    output,
  })

  expect(() => output.emit('error', new Error('write EPIPE'))).not.toThrow()
  expect(onExit).toHaveBeenCalled()
})

test('closing stdin drains in-flight calls before onExit', async () => {
  let answer: (() => void) | undefined
  const bridge = await startFakeBridgeAsync(request => {
    return new Promise(resolve => {
      answer = () => {
        resolve({ id: request.id, result: { ok: true } })
      }
    })
  })
  const state = { exited: false }
  const server = startServer(bridge.socketPath, () => {
    state.exited = true
  })
  server.send({
    id: 1,
    method: 'tools/call',
    params: { name: 'run_javascript', arguments: { code: 'return 1' } },
  })
  // wait for the request to reach the fake bridge, then close stdin with the
  // call still in flight — the response must still arrive, then onExit
  while (!answer) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  server.endInput()
  expect(state.exited).toBe(false)
  answer()
  const call = await server.next()
  expect(call.result?.isError).toBeUndefined()
  while (!state.exited) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  bridge.close()
})

function startFakeBridgeAsync(
  reply: (request: {
    id: number
    tool: string
  }) => Promise<Record<string, unknown>>,
) {
  const socketPath = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'jb-mcp-test-')),
    'mcp.sock',
  )
  const connections = new Set<net.Socket>()
  const server = net.createServer(socket => {
    connections.add(socket)
    readline.createInterface({ input: socket }).on('line', line => {
      const request = JSON.parse(line) as { id: number; tool: string }
      void reply(request).then(outcome => {
        socket.write(`${JSON.stringify(outcome)}\n`)
      })
    })
  })
  return new Promise<{ socketPath: string; close: () => void }>(resolve => {
    server.listen(socketPath, () => {
      resolve({
        socketPath,
        close: () => {
          for (const socket of connections) {
            socket.destroy()
          }
          server.close()
        },
      })
    })
  })
}

// The two ways the app is unreachable want different remedies, and they used to
// share one message: a user with JBrowse Desktop open in front of them, on a
// build that serves no bridge, was told to launch it.
describe('unreachableMessage', () => {
  const socketPath = '/tmp/jbrowse-desktop-mcp-someone/mcp.sock'

  const missing = Object.assign(new Error('connect ENOENT'), {
    code: 'ENOENT',
  })
  const refused = Object.assign(new Error('connect ECONNREFUSED'), {
    code: 'ECONNREFUSED',
  })

  it('says to launch the app when nothing has served the socket', () => {
    expect(unreachableMessage([{ socketPath, error: missing }])).toMatch(
      /Launch the JBrowse Desktop app/,
    )
  })

  it('names the two live causes when any candidate refuses', () => {
    const message = unreachableMessage([
      {
        socketPath: '/run/user/1/jbrowse-desktop-mcp/mcp.sock',
        error: missing,
      },
      { socketPath, error: refused },
    ])
    expect(message).toContain(socketPath)
    expect(message).toMatch(/has quit/)
    expect(message).toMatch(/older than 5\.0\.0/)
    expect(message).not.toMatch(/Launch the JBrowse Desktop app, then try/)
  })
})
