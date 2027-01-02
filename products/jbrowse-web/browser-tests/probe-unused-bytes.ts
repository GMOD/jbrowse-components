/* eslint-disable no-console */
/**
 * Which source files ship bytes that a page load downloads and never runs?
 *
 *   NODE_ENV=production node scripts/build.ts
 *   node browser-tests/probe-unused-bytes.ts [emptyLGV fourTracks ...] [--top=N]
 *     [--json=out.json] [--prefix=plugins/alignments]
 *
 * Chrome's precise coverage on the page and every worker, unioned over realms
 * and over the scenarios named, mapped through the source maps. A file's `gz`
 * is what its never-run bytes cost inside their own chunk: the chunk gzipped
 * with and without them. Gzipping a file alone overstates repetitive code by
 * up to twice.
 *
 * Chrome is driven over a raw CDP socket: puppeteer attaches to every worker
 * too, and resumes it before coverage has started.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'

import { BASE_CHROME_ARGS } from '@jbrowse/browser-test-utils'
import puppeteer from 'puppeteer'

import { buildPath, startServer } from './server.ts'

const port = 3351
const config = 'config=test_data/volvox/config.json'
const at = `${config}&assembly=volvox&loc=ctgA:1-50000`
const scenarios: Record<string, { query: string; drawn: number }> = {
  shell: {
    query: 'config=test_data/volvox/config.json&session=none',
    drawn: 0,
  },
  emptyLGV: { query: config, drawn: 0 },
  wiggle: { query: `${at}&tracks=volvox_microarray`, drawn: 1 },
  alignments: { query: `${at}&tracks=volvox_alignments`, drawn: 1 },
  fourTracks: {
    query: `${at}&tracks=volvox_alignments,volvox_microarray,gff3tabix_genes,volvox_test_vcf`,
    drawn: 4,
  },
}

const flag = (name: string) =>
  process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const top = Number(flag('top') ?? 60)
const prefix = flag('prefix')
const named = process.argv.slice(2).filter(a => !a.startsWith('--'))
const names = named.length ? named : ['emptyLGV']

interface Cdp {
  send: (method: string, params?: object, sessionId?: string) => Promise<any>
  on: (fn: (method: string, params: any, sessionId?: string) => void) => void
}

async function connect(url: string): Promise<Cdp> {
  const ws = new WebSocket(url)
  const pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >()
  const listeners: ((m: string, p: any, s?: string) => void)[] = []
  let id = 0
  ws.addEventListener('message', e => {
    const msg = JSON.parse(String(e.data))
    if (msg.id === undefined) {
      for (const fn of listeners) {
        fn(msg.method, msg.params, msg.sessionId)
      }
    } else {
      const p = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) {
        p?.reject(new Error(msg.error.message))
      } else {
        p?.resolve(msg.result)
      }
    }
  })
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })
  return {
    send: (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params, sessionId }))
      }),
    on: fn => {
      listeners.push(fn)
    },
  }
}

async function launchChrome() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-coverage-'))
  const chrome = spawn(
    await puppeteer.executablePath(),
    [
      ...BASE_CHROME_ARGS,
      '--headless=new',
      '--window-size=1280,800',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  const url = await new Promise<string>((resolve, reject) => {
    let err = ''
    chrome.stderr.on('data', (d: Buffer) => {
      err += String(d)
      const m = /DevTools listening on (ws:\S+)/.exec(err)
      if (m) {
        resolve(m[1]!)
      }
    })
    chrome.on('exit', () => {
      reject(new Error(err))
    })
  })
  return {
    url,
    close: async () => {
      const gone = new Promise(resolve => chrome.on('exit', resolve))
      chrome.kill()
      await gone
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 })
    },
  }
}

// chunk file -> one byte per character, 1 where some realm ran it
type Ran = Map<string, Uint8Array>
const texts = new Map<string, string>()
function textOf(file: string) {
  const text =
    texts.get(file) ??
    fs.readFileSync(path.join(buildPath, 'static/js', file), 'utf8')
  texts.set(file, text)
  return text
}

function addCoverage(ran: Ran, scripts: any[]) {
  for (const { url, functions } of scripts) {
    const m = /\/static\/js\/([^/?]+\.js)$/.exec(url)
    if (m) {
      const file = m[1]!
      const len = textOf(file).length
      const here = new Uint8Array(len)
      // an inner range overrides the one around it
      const ranges = functions
        .flatMap((f: any) => f.ranges)
        .sort(
          (a: any, b: any) =>
            a.startOffset - b.startOffset || b.endOffset - a.endOffset,
        )
      for (const r of ranges) {
        here.fill(r.count > 0 ? 1 : 0, r.startOffset, r.endOffset)
      }
      const all = ran.get(file) ?? new Uint8Array(len)
      for (let i = 0; i < len; i++) {
        all[i]! |= here[i]!
      }
      ran.set(file, all)
    }
  }
}

async function cover(name: string, page: Ran, worker: Ran) {
  const { query, drawn } = scenarios[name]!
  const chrome = await launchChrome()
  try {
    const cdp = await connect(chrome.url)
    const workers: string[] = []
    const autoAttach = {
      autoAttach: true,
      waitForDebuggerOnStart: true,
      flatten: true,
    }
    const start = async (s: string) => {
      await cdp.send('Profiler.enable', {}, s)
      await cdp.send(
        'Profiler.startPreciseCoverage',
        { callCount: false, detailed: true },
        s,
      )
      await cdp.send('Target.setAutoAttach', autoAttach, s)
    }
    cdp.on((method, params) => {
      if (method === 'Target.attachedToTarget') {
        const s = params.sessionId
        if (params.targetInfo.type === 'worker') {
          workers.push(s)
          void start(s).then(() =>
            cdp.send('Runtime.runIfWaitingForDebugger', {}, s),
          )
        } else if (params.waitingForDebugger) {
          void cdp.send('Runtime.runIfWaitingForDebugger', {}, s)
        }
      }
    })
    const { targetId } = await cdp.send('Target.createTarget', {
      url: 'about:blank',
    })
    const { sessionId } = await cdp.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    })
    await start(sessionId)
    await cdp.send('Page.enable', {}, sessionId)
    await cdp.send(
      'Page.navigate',
      { url: `http://localhost:${port}/?${query}` },
      sessionId,
    )
    const ready =
      name === 'shell'
        ? `document.querySelector('#root *') && document.readyState === 'complete'`
        : `document.querySelector('[data-app-phase="ready"]') && document.querySelectorAll('[data-display-drawn="true"]').length >= ${drawn}`
    const deadline = Date.now() + 90_000
    for (;;) {
      const { result } = await cdp.send(
        'Runtime.evaluate',
        { expression: `!!(${ready})` },
        sessionId,
      )
      if (result.value) {
        break
      }
      if (Date.now() > deadline) {
        throw new Error(`${name}: never became ready`)
      }
      await new Promise(r => setTimeout(r, 200))
    }
    await new Promise(r => setTimeout(r, 2000))
    for (const [s, into] of [
      [sessionId, page] as const,
      ...workers.map(w => [w, worker] as const),
    ]) {
      const { result } = await cdp.send('Profiler.takePreciseCoverage', {}, s)
      addCoverage(into, result)
    }
    console.log(`${name}: ready, ${workers.length} worker(s) covered`)
  } finally {
    await chrome.close()
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const digit = new Int8Array(128)
for (let i = 0; i < B64.length; i++) {
  digit[B64.charCodeAt(i)] = i
}

/** source index per character of the chunk, -1 where the map names none */
function sourcePerChar(text: string, mappings: string) {
  const out = new Int32Array(text.length).fill(-1)
  let source = 0
  let lineStart = 0
  for (const line of mappings.split(';')) {
    const nl = text.indexOf('\n', lineStart)
    const lineEnd = nl === -1 ? text.length : nl + 1
    let col = 0
    let prevCol = 0
    let prevSource = -1
    for (const seg of line ? line.split(',') : []) {
      const fields: number[] = []
      let value = 0
      let shift = 0
      for (let i = 0; i < seg.length; i++) {
        const d = digit[seg.charCodeAt(i)]!
        value |= (d & 31) << shift
        shift += 5
        if (!(d & 32)) {
          fields.push(value & 1 ? -(value >> 1) : value >> 1)
          value = 0
          shift = 0
        }
      }
      col += fields[0]!
      out.fill(prevSource, lineStart + prevCol, lineStart + col)
      prevCol = col
      if (fields.length > 1) {
        source += fields[1]!
        prevSource = source
      } else {
        prevSource = -1
      }
    }
    out.fill(prevSource, lineStart + prevCol, lineEnd)
    lineStart = lineEnd
  }
  return out
}

const shortName = (s: string) => {
  const pnpm = s.lastIndexOf('node_modules/')
  return pnpm === -1
    ? s.replace(/^webpack:\/\/@jbrowse\/web\/(\.\.\/)*/, '')
    : `npm:${s.slice(pnpm + 'node_modules/'.length)}`
}
const gzipAsync = promisify(gzip)
const gz = async (s: string) => (await gzipAsync(s, { level: 9 })).length

interface Row {
  file: string
  min: number
  unused: number
  gz: number
  chunks: string[]
  /** realms that ran any of it */
  realms: string
}

async function report(page: Ran, worker: Ran) {
  const rows = new Map<string, Row>()
  let min = 0
  let unused = 0
  let gzAll = 0
  let gzUnused = 0
  const files = new Set([...page.keys(), ...worker.keys()])
  const coverChunk = async (file: string) => {
    const text = textOf(file)
    const map = JSON.parse(
      fs.readFileSync(path.join(buildPath, 'static/js', `${file}.map`), 'utf8'),
    ) as { sources: string[]; mappings: string }
    const src = sourcePerChar(text, map.mappings)
    const p = page.get(file)
    const w = worker.get(file)
    const dead = new Uint8Array(text.length)
    const perSource = new Map<
      number,
      { min: number; unused: number; page: boolean; worker: boolean }
    >()
    for (let i = 0; i < text.length; i++) {
      dead[i] = p?.[i] || w?.[i] ? 0 : 1
      const e = perSource.get(src[i]!) ?? {
        min: 0,
        unused: 0,
        page: false,
        worker: false,
      }
      e.min++
      e.unused += dead[i]!
      e.page ||= !!p?.[i]
      e.worker ||= !!w?.[i]
      perSource.set(src[i]!, e)
    }
    const without = (drop: (i: number) => boolean) => {
      const parts: string[] = []
      let from = 0
      for (let i = 0; i <= text.length; i++) {
        if (i === text.length || drop(i)) {
          if (i > from) {
            parts.push(text.slice(from, i))
          }
          from = i + 1
        }
      }
      return parts.join('')
    }
    const [whole, live] = await Promise.all([
      gz(text),
      gz(without(i => dead[i] === 1)),
    ])
    min += text.length
    gzAll += whole
    gzUnused += whole - live
    const sizes = new Map(
      await Promise.all(
        [...perSource]
          .filter(([, e]) => e.unused > 300)
          .map(
            async ([s]) =>
              [
                s,
                await gz(without(i => dead[i] === 1 && src[i] === s)),
              ] as const,
          ),
      ),
    )
    for (const [s, e] of perSource) {
      unused += e.unused
      const name = s === -1 ? '(unmapped)' : shortName(map.sources[s]!)
      if (!prefix || name.startsWith(prefix)) {
        const row = rows.get(name) ?? {
          file: name,
          min: 0,
          unused: 0,
          gz: 0,
          chunks: [],
          realms: '',
        }
        row.min += e.min
        row.unused += e.unused
        row.chunks.push(file)
        for (const r of ['page', 'worker'] as const) {
          if (e[r] && !row.realms.includes(r)) {
            row.realms += row.realms ? `+${r}` : r
          }
        }
        if (e.unused > 300) {
          row.gz += whole - sizes.get(s)!
        }
        rows.set(name, row)
      }
    }
  }
  await Promise.all([...files].map(coverChunk))
  return { rows: [...rows.values()], min, unused, gzAll, gzUnused, files }
}

const kb = (n: number) => (n / 1024).toFixed(1).padStart(8)

const server = await startServer(port)
const page: Ran = new Map()
const worker: Ran = new Map()
try {
  await Promise.all(names.map(name => cover(name, page, worker)))
} finally {
  server.close()
}
const { rows, min, unused, gzAll, gzUnused, files } = await report(page, worker)
console.log(
  `\n${names.join(' + ')}: ${files.size} chunks, ${kb(min)} KB minified (${kb(gzAll)} gz), never run ${kb(unused)} KB (${kb(gzUnused)} gz)`,
)
function rollup(key: (f: string) => string) {
  const by = new Map<string, { min: number; unused: number; gz: number }>()
  for (const r of rows) {
    const e = by.get(key(r.file)) ?? { min: 0, unused: 0, gz: 0 }
    e.min += r.min
    e.unused += r.unused
    e.gz += r.gz
    by.set(key(r.file), e)
  }
  return [...by].sort((a, b) => b[1].gz - a[1].gz)
}
const pkgOf = (f: string) =>
  f.startsWith('npm:')
    ? f
        .split('/')
        .slice(0, f.startsWith('npm:@') ? 2 : 1)
        .join('/')
    : f.split('/').slice(0, 2).join('/')
console.log('\n  min KB   unused       gz   package')
for (const [k, e] of rollup(pkgOf).slice(0, 30)) {
  console.log(`${kb(e.min)} ${kb(e.unused)} ${kb(e.gz)}   ${k}`)
}
console.log('\n  min KB   unused       gz   file (realms that ran it)')
for (const r of rows.sort((a, b) => b.gz - a.gz).slice(0, top)) {
  console.log(
    `${kb(r.min)} ${kb(r.unused)} ${kb(r.gz)}   ${r.file} (${r.realms || 'none'})${r.chunks.length > 1 ? ` x${r.chunks.length}` : ''}`,
  )
}
const json = flag('json')
if (json) {
  fs.writeFileSync(json, JSON.stringify(rows, null, 1))
}
