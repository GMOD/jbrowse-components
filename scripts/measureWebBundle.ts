/**
 * What does jbrowse-web actually download before it can draw?
 *
 *   pnpm --filter @jbrowse/web build && pnpm measure-web-bundle
 *
 * Serves products/jbrowse-web/build, opens it in headless Chrome on two
 * volvox pages — an empty LinearGenomeView and one with four tracks of
 * different display types — records every script the browser fetched before
 * the app-ready marker (and the displays' drawn marks), and gzips those files
 * from disk. On-disk chunk sizes say nothing about which chunks a page load
 * pulls in; the network does. Then attributes the fetched bytes to packages
 * through the source maps, so a "why is X eager" has a first answer.
 *
 *   --files <prefix>   also list the individual source files under a prefix
 *                      (e.g. plugins/ or packages/core/) by estimated gzip share
 *   --time             time to the app-ready marker and to the drawn displays,
 *                      median of five loads, over an emulated 4 Mbps / 40 ms
 *                      link — the bytes only matter through this number.
 *                      Lighthouse was retired for it: it waits for a
 *                      network-quiet window this app never gives, and ran past
 *                      400 s on the empty page
 *   --build <dir>      measure another build directory (a second checkout)
 *   --check            fail if a page went over the size banked in
 *                      webBundleSizes.json, naming the packages that grew and
 *                      the modules it downloads twice. CI runs this
 *   --bank             write webBundleSizes.json
 *   --worker           split the fetched chunks by realm. A dedicated worker's
 *                      requests reach the page's own network events, so
 *                      `page.on('response')` cannot tell them apart; the server
 *                      can, from `Sec-Fetch-Dest: worker` and from a Referer
 *                      that is a chunk rather than the page
 */
import {
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

import puppeteer from 'puppeteer'

import { BASE_CHROME_ARGS } from '../products/jbrowse-capture/src/browser.ts'

const root = path.resolve(import.meta.dirname, '..')
const argAfter = (flag: string) =>
  process.argv.includes(flag)
    ? process.argv[process.argv.indexOf(flag) + 1]
    : undefined
const buildDir =
  argAfter('--build') ?? path.join(root, 'products/jbrowse-web/build')
const port = 8137
const filesPrefix = argAfter('--files')
const timing = process.argv.includes('--time')
const byRealm = process.argv.includes('--worker')
const checking = process.argv.includes('--check')
const banking = process.argv.includes('--bank')

interface PageSize {
  gzipKb: number
  packages: Record<string, number>
}
const bankFile = path.join(root, 'scripts/webBundleSizes.json')
const banked: Record<string, PageSize> = checking
  ? JSON.parse(readFileSync(bankFile, 'utf8'))
  : {}
const measured: Record<string, PageSize> = {}
const problems: string[] = []
// The same band as the examples site's measureEagerBundle.mjs: a dependency
// bump moves a page by a few KB, and a page far enough under has a win to bank
const OVER_KB = 10
const UNDER_KB = 25
// which realm asked for a path, filled by the server below
let workerFetched = new Set<string>()
let pageFetched = new Set<string>()

const scenarios = {
  emptyLGV: { url: '/?config=test_data/volvox/config.json', drawn: 0 },
  fourTracks: {
    url: '/?config=test_data/volvox/config.json&assembly=volvox&loc=ctgA:1-50000&tracks=volvox_alignments,volvox_microarray,gff3tabix_genes,volvox_test_vcf',
    drawn: 4,
  },
}

function gz(rel: string) {
  const file = path.join(buildDir, rel)
  return {
    raw: statSync(file).size,
    gzip: gzipSync(readFileSync(file), { level: 9 }).length,
  }
}

function packageOf(source: string) {
  const pnpm = [
    ...source.matchAll(
      /node_modules\/\.pnpm\/[^/]+\/node_modules\/((?:@[^/]+\/)?[^/]+)/g,
    ),
  ]
  const m = pnpm.length
    ? pnpm[pnpm.length - 1]
    : /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(source)
  return m
    ? `npm:${m[1]}`
    : source
        .replace(/^webpack:\/\/@jbrowse\/web\/\.\.\//, '')
        .split('/src/')[0]!
}

function attribute(chunks: { k: string; gzip: number }[]) {
  const byPkg = new Map<string, number>()
  const byFile = new Map<string, number>()
  const copies = new Map<string, number[]>()
  for (const { k, gzip } of chunks) {
    const mapFile = path.join(buildDir, `${k}.map`)
    if (!existsSync(mapFile)) {
      continue
    }
    const map = JSON.parse(readFileSync(mapFile, 'utf8')) as {
      sources: string[]
      sourcesContent?: (string | null)[]
    }
    const lengths = map.sources.map(
      (_, i) => map.sourcesContent?.[i]?.length ?? 0,
    )
    const total = lengths.reduce((a, b) => a + b, 0)
    map.sources.forEach((s, i) => {
      const share = total ? (lengths[i]! / total) * gzip : 0
      const pkg = packageOf(s)
      byPkg.set(pkg, (byPkg.get(pkg) ?? 0) + share)
      copies.set(s, [...(copies.get(s) ?? []), share])
      const rel = s.replace(/^webpack:\/\/@jbrowse\/web\/\.\.\//, '')
      if (filesPrefix && rel.startsWith(filesPrefix)) {
        byFile.set(rel, (byFile.get(rel) ?? 0) + share)
      }
    })
  }
  const twice = [...copies.values()].filter(shares => shares.length > 1)
  return {
    byPkg,
    byFile,
    twice: {
      modules: twice.length,
      bytes: twice
        .flatMap(shares => shares.slice(1))
        .reduce((a, b) => a + b, 0),
    },
  }
}

function checkPage(
  name: string,
  { gzipKb, packages }: PageSize,
  twice: { modules: number; bytes: number },
) {
  const was = banked[name]
  if (!was) {
    problems.push(`${name}: not in webBundleSizes.json`)
  } else if (gzipKb > was.gzipKb + OVER_KB) {
    const grew = Object.entries(packages)
      .map(([pkg, now]) => ({ pkg, now, before: was.packages[pkg] ?? 0 }))
      .filter(({ now, before }) => now - before >= 2)
      .sort((a, b) => b.now - b.before - (a.now - a.before))
      .map(({ pkg, now, before }) => `    ${pkg} ${before} -> ${now} KB`)
    problems.push(
      [
        `${name}: ${gzipKb} KB gzipped, over its ${was.gzipKb} KB. Grew:`,
        ...grew,
        `    ${twice.modules} modules (${kb(twice.bytes)}) are downloaded more than once`,
      ].join('\n'),
    )
  } else if (gzipKb < was.gzipKb - UNDER_KB) {
    problems.push(
      `${name}: ${gzipKb} KB gzipped, well under its ${was.gzipKb} KB. Bank the win`,
    )
  }
}

const kb = (b: number) => `${(b / 1024).toFixed(0)} KB`

const mimeTypes: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
}
// keep-alive HTTP/1.1, so a page that fetches more, smaller chunks is not
// charged a TCP handshake per chunk the way python's http.server would
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const referer = new URL(String(req.headers.referer ?? ''), 'http://localhost')
  const fromWorker =
    req.headers['sec-fetch-dest'] === 'worker' ||
    /\/static\/js\/.*\.js$/.test(referer.pathname)
  ;(fromWorker ? workerFetched : pageFetched).add(
    url.pathname.replace(/^\//, ''),
  )
  const file = path.join(
    buildDir,
    url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname),
  )
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
  if (existsSync(file) && statSync(file).isFile()) {
    const size = statSync(file).size
    const start = range ? Number(range[1]) : 0
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    res.writeHead(range ? 206 : 200, {
      'content-type':
        mimeTypes[path.extname(file)] ?? 'application/octet-stream',
      'content-length': end - start + 1,
      ...(range ? { 'content-range': `bytes ${start}-${end}/${size}` } : {}),
    })
    createReadStream(file, range ? { start, end } : {}).pipe(res)
  } else {
    res.writeHead(404)
    res.end()
  }
})
await new Promise<void>(resolve => server.listen(port, '127.0.0.1', resolve))

async function load(sc: { url: string; drawn: number }, throttle: boolean) {
  const page = await browser.newPage()
  if (throttle) {
    const client = await page.createCDPSession()
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 40,
      downloadThroughput: (4 * 1024 * 1024) / 8,
      uploadThroughput: (2 * 1024 * 1024) / 8,
    })
  }
  const fetched = new Set<string>()
  page.on('response', res => {
    const { pathname } = new URL(res.url())
    if (/\/static\/js\/.*\.js$/.test(pathname)) {
      fetched.add(pathname.replace(/^\//, ''))
    }
  })
  const errors: string[] = []
  page.on('pageerror', e => {
    errors.push(String(e))
  })
  const t0 = performance.now()
  await page.goto(`http://127.0.0.1:${port}${sc.url}`, {
    waitUntil: 'load',
    timeout: 120000,
  })
  await page.waitForSelector('[data-app-phase="ready"]', { timeout: 120000 })
  const ready = performance.now() - t0
  if (sc.drawn > 0) {
    await page.waitForFunction(
      (n: number) =>
        document.querySelectorAll('[data-display-drawn="true"]').length >= n,
      { timeout: 120000 },
      sc.drawn,
    )
  }
  const drawn = performance.now() - t0
  await new Promise(resolve => setTimeout(resolve, 2000))
  await page.close()
  return { fetched, errors, ready, drawn }
}

const median = (xs: number[]) =>
  [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

const browser = await puppeteer.launch({
  headless: true,
  args: BASE_CHROME_ARGS,
})
try {
  for (const [name, sc] of Object.entries(scenarios)) {
    if (timing) {
      const runs = []
      for (let i = 0; i < 5; i++) {
        runs.push(await load(sc, true))
      }
      console.log(
        `\n## ${name} over 4 Mbps / 40 ms, median of 5: app ready ${median(runs.map(r => r.ready)).toFixed(0)} ms${sc.drawn ? `, ${sc.drawn} displays drawn ${median(runs.map(r => r.drawn)).toFixed(0)} ms` : ''}`,
      )
    } else {
      workerFetched = new Set()
      pageFetched = new Set()
      const { fetched, errors } = await load(sc, false)
      const chunks = [...fetched]
        .map(k => ({ k, ...gz(k) }))
        .sort((a, b) => b.gzip - a.gzip)
      const gzip = chunks.reduce((a, c) => a + c.gzip, 0)
      const raw = chunks.reduce((a, c) => a + c.raw, 0)
      console.log(
        `\n## ${name}: ${chunks.length} chunks, ${kb(gzip)} gzipped (${kb(raw)} raw)${errors.length ? `, page errors: ${errors.join('; ')}` : ''}`,
      )
      for (const c of chunks.slice(0, 8)) {
        console.log(
          `  ${kb(c.gzip).padStart(8)}  ${c.k.replace('static/js/', '')}`,
        )
      }
      const { byPkg, byFile, twice } = attribute(chunks)
      console.log(
        `  ${twice.modules} modules (${kb(twice.bytes)}) downloaded more than once`,
      )
      measured[name] = {
        gzipKb: Math.round(gzip / 1024),
        packages: Object.fromEntries(
          [...byPkg]
            .map(([pkg, b]) => [pkg, Math.round(b / 1024)] as const)
            .filter(([, size]) => size > 0)
            .sort((a, b) => b[1] - a[1]),
        ),
      }
      if (checking) {
        checkPage(name, measured[name], twice)
      }
      console.log('  by package (estimated gzip share):')
      for (const [pkg, b] of [...byPkg]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 25)) {
        console.log(`  ${kb(b).padStart(8)}  ${pkg}`)
      }
      if (byRealm) {
        const worker = chunks.filter(c => workerFetched.has(c.k))
        const only = worker.filter(c => !pageFetched.has(c.k))
        console.log(
          `  the RPC worker realm fetched ${worker.length} of them (${kb(worker.reduce((a, c) => a + c.gzip, 0))}), ${only.length} of those the page never asks for (${kb(only.reduce((a, c) => a + c.gzip, 0))}):`,
        )
        for (const c of only.slice(0, 12)) {
          console.log(
            `  ${kb(c.gzip).padStart(8)}  ${c.k.replace('static/js/', '')}`,
          )
        }
        const { byPkg: workerPkg } = attribute(worker)
        for (const [pkg, b] of [...workerPkg]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)) {
          console.log(`  ${kb(b).padStart(8)}  ${pkg}`)
        }
      }
      if (filesPrefix) {
        console.log(`  files under ${filesPrefix}:`)
        for (const [f, b] of [...byFile]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 40)) {
          console.log(`  ${(b / 1024).toFixed(1).padStart(8)} KB  ${f}`)
        }
      }
    }
  }
} finally {
  await browser.close()
  server.close()
}

if (banking) {
  writeFileSync(bankFile, `${JSON.stringify(measured, null, 2)}\n`)
}
if (problems.length > 0) {
  console.error(
    `\njbrowse-web page size:\n${problems.join('\n')}\n\nWhere the growth is meant, run \`pnpm measure-web-bundle --bank\` on a fresh build and say why in the commit.`,
  )
  process.exitCode = 1
}
