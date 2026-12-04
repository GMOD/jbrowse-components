// Browser-agent eval: the desktop eval's twin for jbrowse-web driven through
// the Claude in Chrome extension. For each task in tasks.ts it opens the
// task's hosted config or the volvox baseline in the page, runs a real
// `claude -p --chrome` session, then grades the PAGE STATE through the bridge
// pageBridge.ts injects into the served build. The transcript is counted,
// never graded.
//
// What differs from the desktop eval is what the browser client is: no docs
// tool (the docs site is allowed in a new tab), a 45 s budget per evaluation,
// results clipped at 1,000 characters or blocked whole, and `window.jb`
// found by the agent rather than handed to it. By default the agent gets one
// line saying window.jb exists, the way the side-panel clip tells a viewer;
// `--guide` appends the live-model guide as system prompt, the condition
// webDemo.mjs filmed.
//
// Prereqs: `pnpm --filter @jbrowse/web build`; Chrome running with the Claude
// extension signed in, on a display; `claude` on PATH with a direct login (an
// API key disables the Chrome integration). The device id comes from the
// extension's list_connected_browsers; pass --device, or it is discovered by
// one probe session.
//
// Usage: node scripts/agent-evals/webAgentEval.ts [--device id] [--model m]
//        [--filter name] [--tasks a,b] [--runs N] [--out dir] [--build dir]
//        [--guide] [--set dev|heldout|tutorials|outside|all]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

import {
  blamedRoutes,
  briefedRoutes,
  rollUpRoutes,
  routesUsed,
  toolResultText,
} from './jbUsage.ts'
import { servePageBridge } from './pageBridge.ts'
import {
  BASELINE_SPEC,
  NOT_DRAWN,
  drawnPass,
  selectTasks,
  stageWork,
} from './tasks.ts'

import type { EvalTask, TaskSet } from './tasks.ts'

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
)
const args = process.argv.slice(2)
function flag(name: string, fallback: string) {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : (args[i + 1] ?? fallback)
}
const model = flag('model', 'sonnet')
const filter = flag('filter', '')
const runs = Number(flag('runs', '1'))
const taskSet = flag('set', 'dev') as TaskSet
const buildDir = path.resolve(
  flag('build', path.join(repoRoot, 'products/jbrowse-web/build')),
)
const outDir = path.resolve(
  flag('out', path.join(os.tmpdir(), `jbrowse-web-agent-eval-${Date.now()}`)),
)
const withGuide = args.includes('--guide')
let deviceId = flag('device', '')

if (!fs.existsSync(path.join(buildDir, 'index.html'))) {
  throw new Error(
    `no jbrowse-web build at ${buildDir}: pnpm --filter @jbrowse/web build`,
  )
}

const CONFIG = 'test_data/volvox/config.json'

interface StreamEvent {
  type: string
  message?: {
    content?: {
      type: string
      id?: string
      name?: string
      input?: { action?: string; text?: string }
      tool_use_id?: string
      content?: unknown
      is_error?: boolean
    }[]
  }
  duration_ms?: number
  total_cost_usd?: number
  num_turns?: number
  result?: string
}

function stripClaudeEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => k === 'CLAUDE_CONFIG_DIR' || !k.startsWith('CLAUDE'),
    ),
  )
}

function claudeChrome(
  prompt: string,
  systemPrompt: string,
  cwd: string,
  maxTurns: number,
  outside: boolean,
) {
  const shellTools = 'Bash,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch'
  const events: StreamEvent[] = []
  const child = spawn(
    'claude',
    [
      '-p',
      prompt,
      '--chrome',
      '--model',
      model,
      '--output-format',
      'stream-json',
      '--verbose',
      '--allowedTools',
      `mcp__claude-in-chrome,ToolSearch${outside ? `,${shellTools}` : ''}`,
      '--disallowedTools',
      `Task,TodoWrite${outside ? '' : `,${shellTools}`}`,
      '--append-system-prompt',
      systemPrompt,
      '--max-turns',
      String(maxTurns),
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
  return new Promise<StreamEvent[]>(resolve => {
    child.on('close', () => {
      resolve(events)
    })
  })
}

async function discoverDevice(cwd: string) {
  const events = await claudeChrome(
    'Call list_connected_browsers and reply with ONLY the raw JSON it returned.',
    'You are a probe. Make the one tool call asked for and reply with its raw result.',
    cwd,
    4,
    false,
  )
  const text = events.find(ev => ev.type === 'result')?.result ?? ''
  const found = /"deviceId"\s*:\s*"([^"]+)"/.exec(text)
  if (!found) {
    throw new Error(
      `could not read a deviceId from the probe's answer: ${text.slice(0, 300)}`,
    )
  }
  return found[1]!
}

// a new tab in the running Chrome, which is the one route to a page without a
// debugger of our own; the bridge then reports the page polling
function openTab(url: string) {
  spawn('google-chrome', ['--profile-directory=Default', url], {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, DISPLAY: process.env.DISPLAY ?? ':0' },
  }).unref()
}

function count(events: StreamEvent[], routes: string[]) {
  const calls = {
    javascript: 0,
    navigate: 0,
    screenshots: 0,
    other: 0,
    errored: 0,
    truncated: 0,
    blocked: 0,
    helpReads: 0,
  }
  const routeCalls: Record<string, number> = {}
  const routeErrors: Record<string, number> = {}
  const routesById = new Map<string, string[]>()
  const codeById = new Map<string, string>()
  for (const ev of events) {
    for (const block of ev.message?.content ?? []) {
      if (block.type === 'tool_use') {
        const name = (block.name ?? '').replace(/^mcp__claude-in-chrome__/, '')
        if (name === 'javascript_tool') {
          calls.javascript += 1
          const code = block.input?.text ?? ''
          const used = routesUsed(code, routes)
          routesById.set(block.id ?? '', used)
          codeById.set(block.id ?? '', code)
          if (code.includes('jb.help')) {
            calls.helpReads += 1
          }
          for (const route of used) {
            routeCalls[route] = (routeCalls[route] ?? 0) + 1
          }
        } else if (name === 'navigate') {
          calls.navigate += 1
        } else if (
          name.includes('screenshot') ||
          (name === 'computer' &&
            (block.input?.action ?? 'screenshot') === 'screenshot')
        ) {
          calls.screenshots += 1
        } else {
          calls.other += 1
        }
      }
      if (block.type === 'tool_result') {
        const text = toolResultText(block.content)
        const used = routesById.get(block.tool_use_id ?? '')
        const code = codeById.get(block.tool_use_id ?? '') ?? ''
        if (used && !code.includes('jb.help') && text.includes('[TRUNCATED]')) {
          calls.truncated += 1
        }
        if (used && text.includes('[BLOCKED:')) {
          calls.blocked += 1
        }
        if (block.is_error) {
          calls.errored += 1
          for (const route of blamedRoutes(code, used ?? [], text)) {
            routeErrors[route] = (routeErrors[route] ?? 0) + 1
          }
        }
      }
    }
  }
  const result = events.find(ev => ev.type === 'result')
  return {
    ...calls,
    routeCalls,
    routeErrors,
    turns: result?.num_turns ?? 0,
    seconds: Math.round((result?.duration_ms ?? 0) / 1000),
    usd: Number((result?.total_cost_usd ?? 0).toFixed(3)),
    answer: result?.result ?? '',
  }
}

fs.mkdirSync(outDir, { recursive: true })
const cwd = fs.mkdtempSync(
  path.join(os.tmpdir(), 'jbrowse-web-agent-eval-cwd-'),
)
const bridge = await servePageBridge(buildDir)
const appUrlFor = (task: EvalTask) =>
  `${bridge.url}?config=${task.config ?? CONFIG}`
console.log(`serving ${buildDir} at ${bridge.url}`)

if (!deviceId) {
  deviceId = await discoverDevice(cwd)
  console.log(`connected browser ${deviceId}`)
}

const guide = withGuide
  ? `\n\n# Reference for the jb library\n${fs.readFileSync(path.join(repoRoot, 'website/docs/agents_live_model.md'), 'utf8')}`
  : ''
const systemPromptFor = (appUrl: string, outside: boolean) =>
  `You are driving JBrowse Web, a genome browser, through the Claude in Chrome tools. The JBrowse tab is already open at ${appUrl} in the only connected browser, whose deviceId is ${deviceId}: call select_browser with it before the first browser action and do not ask which browser to use. The page exposes a helper library on window.jb; evaluate jb.help for the contract, then orient with jb.sessionSummary(). javascript_tool returns the last expression of the code you pass. Do the task, verify the result, then reply with one line. Do not ask questions; ${outside ? 'you also have a shell and file tools, so keep every file you make in your working directory. JBrowse Web in the browser cannot read local file paths.' : 'you may read the JBrowse docs at https://jbrowse.org/jb2/docs/ in a new tab and close it when done, but do the task only in the JBrowse tab you were given; do not open other sites.'}${guide}`

// The tab the agent drove is reloaded at the config so every task starts from
// the same page; a tab the agent left on another origin has no bridge to
// reload through, so a new one is opened beside it. Either way the reset
// waits for a load newer than itself, never for a fixed sleep.
async function resetPage(task: EvalTask) {
  const appUrl = appUrlFor(task)
  const before = Date.now()
  const page = bridge.current()
  if (page) {
    await bridge
      .evaluate(`location.assign(${JSON.stringify(appUrl)})`, {
        page,
        timeoutMs: 5000,
      })
      .catch(() => {})
  } else {
    openTab(appUrl)
  }
  await bridge.waitForPage(60_000, before)
  await evaluateLive(
    `for (let i = 0; i < 200 && !window.jb; i++) { await new Promise(r => setTimeout(r, 250)) }
     if (!window.jb) { throw new Error('window.jb never appeared') }
     return true`,
    70_000,
  )
  if (!task.config) {
    await evaluateLive(BASELINE_SPEC, 120_000)
  }
}

// The page polls between jobs, so a call right after a long job finds no live
// page until the next poll lands.
async function evaluateLive(code: string, timeoutMs: number) {
  const page = await bridge.waitForPage(30_000)
  return bridge.evaluate(code, { timeoutMs, page })
}

interface RunMetrics {
  task: string
  run: number
  pass: boolean
  notDrawn: unknown
  drawnPass: boolean
  detail: unknown
  answer: string
  javascript: number
  navigate: number
  screenshots: number
  other: number
  errored: number
  truncated: number
  blocked: number
  helpReads: number
  routeCalls: Record<string, number>
  routeErrors: Record<string, number>
  turns: number
  seconds: number
  usd: number
}

const only = flag('tasks', '').split(',').filter(Boolean)
const tasks = selectTasks(taskSet, filter, 'web').filter(
  t => only.length === 0 || only.includes(t.name),
)
const metrics: RunMetrics[] = []
let routes: string[] = []
try {
  for (const task of tasks) {
    for (let run = 1; run <= runs; run++) {
      await resetPage(task)
      if (routes.length === 0) {
        const briefing = (await evaluateLive(
          'return { members: Object.keys(jb), help: jb.help }',
          30_000,
        )) as { members: string[]; help: string }
        routes = briefedRoutes(briefing.help, briefing.members)
      }
      if (task.setup) {
        await evaluateLive(task.setup, 120_000)
      }
      const work = stageWork(task)
      const prompt = task.prompt
        .replaceAll('DATA', bridge.url.replace(/\/$/, ''))
        .replaceAll('WORK', work)
      const events = await claudeChrome(
        prompt,
        systemPromptFor(appUrlFor(task), task.outside === true),
        work,
        40,
        task.outside === true,
      )
      const counted = count(events, routes)
      let verdict: { pass: boolean; detail: unknown }
      try {
        if (task.check) {
          verdict = task.check({ answer: counted.answer, work })
        } else {
          const graded = (await bridge.evaluate(task.grade!, {
            answer: counted.answer,
          })) as { pass?: boolean; detail?: unknown } | null
          verdict = { pass: graded?.pass === true, detail: graded?.detail }
        }
      } catch (e) {
        verdict = {
          pass: false,
          detail: `grader threw: ${e instanceof Error ? e.message : String(e)}`,
        }
      }
      const notDrawn = task.grade
        ? await bridge.evaluate(NOT_DRAWN).catch((e: unknown) => [
            {
              trackId: '?',
              phase: 'unread',
              reason: String(e).slice(0, 200),
            },
          ])
        : []
      const row: RunMetrics = {
        task: task.name,
        run,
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
        `${row.pass ? 'pass' : 'FAIL'}  ${task.name.padEnd(20)} js=${row.javascript} nav=${row.navigate} shots=${row.screenshots} other=${row.other} err=${row.errored} clipped=${row.truncated} blocked=${row.blocked} help=${row.helpReads} turns=${row.turns} ${row.seconds}s $${row.usd}`,
      )
      if (!row.pass) {
        console.log(`      ${JSON.stringify(row.detail)}`)
        console.log(`      answer: ${row.answer.slice(0, 200)}`)
      }
    }
  }
} finally {
  bridge.close()
}

const passed = metrics.filter(m => m.pass).length
const sum = (key: keyof RunMetrics) =>
  metrics.reduce((a, m) => a + Number(m[key]), 0)
console.log(
  `\n${passed}/${metrics.length} passed on ${model} in Chrome${withGuide ? ' with the guide' : ''}; javascript ${sum('javascript')}, navigate ${sum('navigate')}, screenshots ${sum('screenshots')}, errored ${sum('errored')}, clipped ${sum('truncated')}, blocked ${sum('blocked')}, help reads ${sum('helpReads')}, ${sum('seconds')}s, $${sum('usd').toFixed(2)}`,
)
fs.writeFileSync(
  path.join(outDir, 'summary.json'),
  JSON.stringify(
    {
      model,
      guide: withGuide,
      routes: rollUpRoutes(metrics, routes),
      metrics,
    },
    null,
    2,
  ),
)
console.log(`results: ${outDir}`)
process.exitCode = passed === metrics.length ? 0 : 1
