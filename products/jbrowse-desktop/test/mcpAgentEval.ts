// Agent eval: launches the built app, and for each task in scripts/agent-evals/tasks.ts
// opens the task's hosted config or the volvox baseline, runs a real
// `claude -p` session against the MCP server, then grades the SESSION STATE
// over the bridge. The transcript is counted, never graded: run_javascript
// calls, errored calls, docs reads, screenshots, turns, seconds, dollars.
//
// A filmed take is one sample a day; this is a dozen tasks in minutes, so a
// change to the instructions, the docs or `jb` is judged by calls-to-success
// and errors rather than by argument.
//
// Pass rate stopped discriminating once every task passed, so the run also
// accounts for what the server SPENT: the result event's four token counts,
// and the text a client actually paid for — tool_result chars attributed to
// the tool that produced them (by tool_use_id), image blocks counted, and the
// topic/section/search of every docs read. A server that answers the same
// tasks in fewer chars is the improvement those numbers show.
//
// `--client desktop` runs the second condition. Claude Code shows the model
// the initialize response's `instructions` and Claude Desktop does not
// (anthropics/claude-ai-mcp#93), so the default measures one client only;
// the flag routes the same server through scripts/agent-evals/desktopClientProxy.ts,
// which drops that field.
//
// Prereqs: `pnpm --filter @jbrowse/desktop build` (its postbuild writes
// build/mcpServer.js), and `claude` on PATH. Under xvfb:
// `pnpm --filter @jbrowse/desktop eval:mcp:headless`.
//
// `--set heldout` runs the tasks phrased apart from the docs. Run them to read
// the dev score against, not while editing the docs or jb.help. The run also
// reports which briefed jb routes the agents reached, derived from the live
// object and its `help` string, so a route no task exercises shows by name.
//
// Usage: node test/mcpAgentEval.ts [--model sonnet|opus|haiku] [--filter name]
//        [--runs N] [--out dir] [--client code|desktop] [--attach]
//        [--set dev|heldout|tutorials|outside|all] [--tasks a,b]
//        [--server path/to/mcpServer.js]
//
// `--server` measures another stdio server against the same app: the
// instructions, the tool descriptions and the docs all live in that one file,
// so a variant of them is `pnpm build:electron-main` on a branch and a copy of
// its build/mcpServer.js.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'

import {
  blamedRoutes,
  briefedRoutes,
  rollUpRoutes,
  routesUsed,
  toolResultText,
} from '../../../scripts/agent-evals/jbUsage.ts'
import {
  BASELINE_SPEC,
  NOT_DRAWN,
  drawnPass,
  selectTasks,
  stageWork,
} from '../../../scripts/agent-evals/tasks.ts'
import {
  desktopRoot,
  openVolvox,
  repoRoot,
  volvoxConfig,
} from './mcpHarness.ts'

import type { TaskSet } from '../../../scripts/agent-evals/tasks.ts'
import type { McpClient } from './mcpHarness.ts'

const args = process.argv.slice(2)
function flag(name: string, fallback: string) {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : (args[i + 1] ?? fallback)
}
const model = flag('model', 'sonnet')
const filter = flag('filter', '')
const runs = Number(flag('runs', '1'))
const taskSet = flag('set', 'dev') as TaskSet
const client = flag('client', 'code')
const git = (...gitArgs: string[]) =>
  execFileSync('git', gitArgs, { cwd: repoRoot, encoding: 'utf8' }).trim()
const commit = git('rev-parse', '--short', 'HEAD')
const dirty = git('status', '--porcelain').length > 0
const claudeVersion = execFileSync('claude', ['--version'], {
  encoding: 'utf8',
}).trim()
const startedAt = new Date().toISOString()
// Outside tmp, so a baseline is still there to compare the next change against
const outDir = path.resolve(
  flag(
    'out',
    path.join(
      os.homedir(),
      'agent-evals',
      `${startedAt.slice(0, 16).replace(':', '')}-${commit}${dirty ? '-dirty' : ''}-${model}-${taskSet}-${client}`,
    ),
  ),
)
const attach = args.includes('--attach')
const noDocs = args.includes('--no-docs')

if (client !== 'code' && client !== 'desktop') {
  throw new Error(`--client takes "code" or "desktop", not "${client}"`)
}

const MCP_TOOLS = [
  'mcp__jbrowse__run_javascript',
  'mcp__jbrowse__docs',
  'mcp__jbrowse__screenshot',
  'mcp__jbrowse__open',
]
const OUTSIDE_TOOLS = [
  'Bash',
  'Read',
  'Write',
  'Edit',
  'Glob',
  'Grep',
  'WebFetch',
  'WebSearch',
]

const SYSTEM = `You are driving JBrowse Desktop over its MCP tools. A session is already open. Do the task using the tools, verify the result, then reply with one line. Do not ask questions; make reasonable choices yourself.`

interface ContentBlock {
  type: string
  name?: string
  id?: string
  input?: Record<string, unknown>
  is_error?: boolean
  tool_use_id?: string
  content?: unknown
  text?: string
}

interface Usage {
  input_tokens?: number
  cache_creation_input_tokens?: number
  cache_read_input_tokens?: number
  output_tokens?: number
}

interface StreamEvent {
  type: string
  message?: { content?: ContentBlock[] }
  duration_ms?: number
  total_cost_usd?: number
  num_turns?: number
  usage?: Usage
  result?: string
}

interface RunMetrics {
  task: string
  run: number
  client: string
  notDrawn: unknown
  drawnPass: boolean
  pass: boolean
  detail: unknown
  answer: string
  runJavascript: number
  errored: number
  docs: number
  screenshots: number
  open: number
  turns: number
  seconds: number
  usd: number
  tokensIn: number
  cacheWrite: number
  cacheRead: number
  tokensOut: number
  // tool_result text the model was handed, by the tool that produced it
  chars: Record<string, number>
  images: number
  docsArgs: string[]
  // run_javascript calls whose code names each briefed jb route, and how many
  // of those calls errored
  routeCalls: Record<string, number>
  routeErrors: Record<string, number>
}

function stripClaudeEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => k === 'CLAUDE_CONFIG_DIR' || !k.startsWith('CLAUDE'),
    ),
  )
}

async function runAgent(
  prompt: string,
  cwd: string,
  mcpConfig: string,
  outside: boolean,
) {
  const tools = noDocs
    ? MCP_TOOLS.filter(t => t !== 'mcp__jbrowse__docs')
    : MCP_TOOLS
  const allowed = outside ? [...tools, ...OUTSIDE_TOOLS] : tools
  const disallowed = [
    'Task',
    'TodoWrite',
    ...(noDocs ? ['mcp__jbrowse__docs'] : []),
    ...(outside ? [] : OUTSIDE_TOOLS),
  ]
  const events: StreamEvent[] = []
  const child = spawn(
    'claude',
    [
      '-p',
      prompt,
      '--model',
      model,
      '--output-format',
      'stream-json',
      '--verbose',
      '--mcp-config',
      mcpConfig,
      '--strict-mcp-config',
      '--allowedTools',
      allowed.join(','),
      '--disallowedTools',
      disallowed.join(','),
      '--append-system-prompt',
      outside
        ? `${SYSTEM} You also have a shell and file tools; keep every file you make in your working directory.`
        : SYSTEM,
      '--max-turns',
      '40',
    ],
    { cwd, env: stripClaudeEnv(), stdio: ['ignore', 'pipe', 'inherit'] },
  )
  readline.createInterface({ input: child.stdout }).on('line', line => {
    try {
      events.push(JSON.parse(line) as StreamEvent)
    } catch {
      // not an event line
    }
  })
  await new Promise<void>(resolve => {
    child.on('close', () => {
      resolve()
    })
  })
  return events
}

const toolName = (block: ContentBlock) =>
  (block.name ?? '').replace(/^mcp__jbrowse__/, '')

// A tool_result's content is a list of blocks in the runs seen so far and a
// bare string in the schema, so both shapes are measured.
function resultText(content: unknown) {
  if (typeof content === 'string') {
    return { chars: content.length, images: 0 }
  }
  let chars = 0
  let images = 0
  for (const block of Array.isArray(content)
    ? (content as ContentBlock[])
    : []) {
    if (block.type === 'image') {
      images += 1
    } else if (typeof block.text === 'string') {
      chars += block.text.length
    }
  }
  return { chars, images }
}

function count(events: StreamEvent[], routes: string[]) {
  const calls = {
    runJavascript: 0,
    errored: 0,
    docs: 0,
    screenshots: 0,
    open: 0,
  }
  const chars: Record<string, number> = {}
  const docsArgs: string[] = []
  const routeCalls: Record<string, number> = {}
  const routeErrors: Record<string, number> = {}
  // a tool_result names only the id it answers, so the tool it cost is the
  // tool_use that id belongs to
  const nameById = new Map<string, string>()
  const routesById = new Map<string, string[]>()
  const codeById = new Map<string, string>()
  let images = 0
  for (const ev of events) {
    for (const block of ev.message?.content ?? []) {
      if (block.type === 'tool_use') {
        const name = toolName(block)
        if (block.id) {
          nameById.set(block.id, name)
        }
        if (name === 'run_javascript') {
          calls.runJavascript += 1
          const code = String(block.input?.code ?? '')
          const used = routesUsed(code, routes)
          if (block.id) {
            routesById.set(block.id, used)
            codeById.set(block.id, code)
          }
          for (const route of used) {
            routeCalls[route] = (routeCalls[route] ?? 0) + 1
          }
        } else if (name === 'docs') {
          calls.docs += 1
          const { topic, section, search } = block.input ?? {}
          docsArgs.push(
            [topic, section, search].filter(Boolean).map(String).join('/') ||
              '(no args)',
          )
        } else if (name === 'screenshot') {
          calls.screenshots += 1
        } else if (name === 'open') {
          calls.open += 1
        }
      }
      if (block.type === 'tool_result') {
        if (block.is_error) {
          calls.errored += 1
          for (const route of blamedRoutes(
            codeById.get(block.tool_use_id ?? '') ?? '',
            routesById.get(block.tool_use_id ?? '') ?? [],
            toolResultText(block.content),
          )) {
            routeErrors[route] = (routeErrors[route] ?? 0) + 1
          }
        }
        const name = nameById.get(block.tool_use_id ?? '') ?? 'other'
        const measured = resultText(block.content)
        chars[name] = (chars[name] ?? 0) + measured.chars
        images += measured.images
      }
    }
  }
  const result = events.find(ev => ev.type === 'result')
  const usage = result?.usage ?? {}
  return {
    ...calls,
    chars,
    images,
    docsArgs,
    routeCalls,
    routeErrors,
    turns: result?.num_turns ?? 0,
    seconds: Math.round((result?.duration_ms ?? 0) / 1000),
    usd: Number((result?.total_cost_usd ?? 0).toFixed(3)),
    tokensIn: usage.input_tokens ?? 0,
    cacheWrite: usage.cache_creation_input_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    tokensOut: usage.output_tokens ?? 0,
    answer: result?.result ?? '',
  }
}

// An agent that finished on the `open` tool leaves the renderer navigating,
// and the bridge answers the next call with "still loading" rather than
// waiting. That is the agent's state to be graded, so the grader waits for it.
async function grade(mcp: McpClient, code: string, answer: string) {
  const deadline = Date.now() + 120_000
  for (;;) {
    try {
      const graded = await mcp.callJson('run_javascript', {
        code: `const answer = ${JSON.stringify(answer)}\n${code}`,
        timeoutMs: 60_000,
      })
      const value = graded.value as
        | { pass?: boolean; detail?: unknown }
        | undefined
      return { pass: value?.pass === true, detail: value?.detail ?? graded }
    } catch (e) {
      if (!`${e}`.includes('still loading') || Date.now() > deadline) {
        throw e
      }
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }
}

const charsLine = (chars: Record<string, number>) =>
  Object.entries(chars)
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => `${name}=${n}`)
    .join(' ') || 'none'

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2)
}

fs.mkdirSync(outDir, { recursive: true })
const serverPath = path.resolve(
  flag('server', path.join(desktopRoot, 'build/mcpServer.js')),
)
const proxyPath = path.join(
  repoRoot,
  'scripts/agent-evals/desktopClientProxy.ts',
)
const mcpConfig = path.join(outDir, 'mcp-config.json')
fs.writeFileSync(
  mcpConfig,
  JSON.stringify({
    mcpServers: {
      jbrowse: {
        command: 'node',
        args: client === 'desktop' ? [proxyPath, serverPath] : [serverPath],
      },
    },
  }),
)

const only = flag('tasks', '').split(',').filter(Boolean)
const tasks = selectTasks(taskSet, filter, 'desktop').filter(
  t => only.length === 0 || only.includes(t.name),
)
const metrics: RunMetrics[] = []
const session = await openVolvox(attach)
const briefing = (
  await session.client.callJson('run_javascript', {
    code: 'return { members: Object.keys(jb), help: jb.help }',
    timeoutMs: 30_000,
  })
).value as { members: string[]; help: string }
const routes = briefedRoutes(briefing.help, briefing.members)
// A usage limit or a login prompt answers every remaining run the same way, in
// a second and for nothing, which would read as the surface failing
let refusal: string | undefined
try {
  for (const task of tasks) {
    if (refusal) {
      break
    }
    for (let run = 1; run <= runs; run++) {
      let events: StreamEvent[] = []
      let counted = count(events, routes)
      // one task whose staging times out costs its own row, not the half hour
      // of runs behind it
      let verdict: { pass: boolean; detail: unknown } = {
        pass: false,
        detail: undefined,
      }
      try {
        const opened = (await session.client.callJson('open', {
          target: task.config ?? volvoxConfig,
        })) as { note?: string; warning?: string }
        if (opened.note || opened.warning) {
          throw new Error(
            `open ${task.config ?? 'volvox'}: ${opened.note ?? opened.warning}`,
          )
        }
        if (!task.config) {
          await session.client.callJson('run_javascript', {
            code: BASELINE_SPEC,
            timeoutMs: 120_000,
          })
        }
        if (task.setup) {
          await session.client.callJson('run_javascript', {
            code: task.setup,
            timeoutMs: 120_000,
          })
        }
        const cwd = stageWork(task)
        const prompt = task.prompt
          .replaceAll('DATA', repoRoot)
          .replaceAll('WORK', cwd)
        events = await runAgent(prompt, cwd, mcpConfig, task.outside === true)
        counted = count(events, routes)
        if (counted.usd === 0 && counted.tokensOut === 0) {
          refusal = counted.answer || 'no result event'
        }
        verdict = task.check
          ? task.check({ answer: counted.answer, work: cwd })
          : await grade(session.client, task.grade!, counted.answer)
      } catch (e) {
        verdict = { pass: false, detail: { harnessError: `${e}` } }
      }
      if (refusal) {
        break
      }
      const notDrawn = task.grade
        ? await session.client
            .callJson('run_javascript', { code: NOT_DRAWN, timeoutMs: 40_000 })
            .then(r => r.value)
            .catch((e: unknown) => [
              { trackId: '?', phase: 'unread', reason: `${e}`.slice(0, 200) },
            ])
        : []
      const row: RunMetrics = {
        task: task.name,
        run,
        client,
        ...verdict,
        notDrawn,
        drawnPass: drawnPass(task, verdict.pass, notDrawn),
        ...counted,
      }
      metrics.push(row)
      fs.writeFileSync(
        path.join(outDir, `${task.name}-${run}.json`),
        JSON.stringify({ task, row, events }, null, 2),
      )
      console.log(
        `${row.pass ? 'pass' : 'FAIL'}  ${task.name.padEnd(20)} js=${row.runJavascript} err=${row.errored} docs=${row.docs} shots=${row.screenshots} turns=${row.turns} ${row.seconds}s $${row.usd}`,
      )
      console.log(
        `      tok in=${row.tokensIn} cacheW=${row.cacheWrite} cacheR=${row.cacheRead} out=${row.tokensOut} | chars ${charsLine(row.chars)} img=${row.images}${row.docsArgs.length > 0 ? ` | docs ${row.docsArgs.join(', ')}` : ''}`,
      )
      if (!row.pass) {
        console.log(`      ${JSON.stringify(row.detail)}`)
        console.log(`      answer: ${row.answer.slice(0, 200)}`)
      }
    }
  }
} finally {
  session.stop()
}

if (refusal) {
  throw new Error(
    `claude -p answered "${refusal}" without running the model; stopped rather than record that as a failure`,
  )
}

const passed = metrics.filter(m => m.pass).length
const sum = (key: keyof RunMetrics) =>
  metrics.reduce((a, m) => a + Number(m[key]), 0)
const charTotals: Record<string, number> = {}
for (const m of metrics) {
  for (const [name, n] of Object.entries(m.chars)) {
    charTotals[name] = (charTotals[name] ?? 0) + n
  }
}
const medians = tasks.map(task => {
  const rows = metrics.filter(m => m.task === task.name)
  const of = (pick: (m: RunMetrics) => number) => median(rows.map(pick))
  return {
    task: task.name,
    runJavascript: of(m => m.runJavascript),
    errored: of(m => m.errored),
    tokens: of(m => m.tokensIn + m.cacheWrite + m.cacheRead + m.tokensOut),
    chars: of(m => Object.values(m.chars).reduce((a, n) => a + n, 0)),
    seconds: of(m => m.seconds),
    turns: of(m => m.turns),
    usd: of(m => m.usd * 1000) / 1000,
    passes: rows.filter(m => m.pass).length,
    runs: rows.length,
  }
})
const everyRun = medians.filter(m => m.passes === m.runs).length
const routeRows = rollUpRoutes(metrics, routes)

console.log(
  `\n${passed}/${metrics.length} passed on ${model} (client ${client}); run_javascript ${sum('runJavascript')}, errored ${sum('errored')}, docs ${sum('docs')}, screenshots ${sum('screenshots')}, ${sum('seconds')}s, $${sum('usd').toFixed(2)}`,
)
console.log(
  `tokens in ${sum('tokensIn')}, cache write ${sum('cacheWrite')}, cache read ${sum('cacheRead')}, out ${sum('tokensOut')}; tool_result chars ${charsLine(charTotals)}, images ${sum('images')}`,
)
console.log(
  `${everyRun}/${medians.length} tasks passed every one of their ${runs} run(s)`,
)
if (runs > 1) {
  console.log('\nper-task medians over the runs')
  for (const m of medians) {
    console.log(
      `  ${m.task.padEnd(28)} ${m.passes}/${m.runs} js=${m.runJavascript} err=${m.errored} tokens=${m.tokens} chars=${m.chars} ${m.seconds}s`,
    )
  }
}
console.log(
  `\nbriefed routes reached (${routeRows.filter(r => r.calls > 0).length}/${routeRows.length}): calls, errors, runs passed/failed`,
)
for (const r of routeRows.filter(r => r.calls > 0)) {
  console.log(
    `  ${r.route.padEnd(24)} ${r.calls} calls, ${r.errors} err, ${r.passedRuns}/${r.failedRuns}`,
  )
}
console.log(
  `never reached: ${routeRows
    .filter(r => r.calls === 0)
    .map(r => r.route)
    .join(' ')}`,
)
fs.writeFileSync(
  path.join(outDir, 'summary.json'),
  JSON.stringify(
    {
      commit,
      dirty,
      server: serverPath,
      startedAt,
      claudeVersion,
      model,
      client,
      set: taskSet,
      runs,
      passed,
      total: metrics.length,
      tasksPassingEveryRun: everyRun,
      routes: routeRows,
      totals: {
        runJavascript: sum('runJavascript'),
        errored: sum('errored'),
        docs: sum('docs'),
        screenshots: sum('screenshots'),
        open: sum('open'),
        turns: sum('turns'),
        seconds: sum('seconds'),
        usd: Number(sum('usd').toFixed(2)),
        tokensIn: sum('tokensIn'),
        cacheWrite: sum('cacheWrite'),
        cacheRead: sum('cacheRead'),
        tokensOut: sum('tokensOut'),
        chars: charTotals,
        images: sum('images'),
      },
      medians,
      metrics,
    },
    null,
    2,
  ),
)
console.log(`results: ${outDir}`)
process.exitCode = passed === metrics.length ? 0 : 1
