// Reports which plugins in the published store still work against this build of
// the ABI, by reading the bundles rather than their source. Also the one
// refresher of `website/plugins.json`, the snapshot the public store page is
// prerendered from, since this is the run that already has the manifest.
//
//   node scripts/check-published-plugins.ts
//   node scripts/check-published-plugins.ts --json
//   node scripts/check-published-plugins.ts --check
//   node scripts/check-published-plugins.ts --write
//
// Needs the network, so it is not a test and cannot ride `pnpm autogen`.
// Run it before tagging, and again after any affected plugin is rebuilt.
//
// **`--check` against a committed baseline is what makes it schedulable.** Both
// sides of the answer move without a commit here: a plugin author rebuilds, or
// the store gains an entry. So the useful signal is not "does anything break"
// (something usually does) but "did the answer change since anyone last looked",
// and abi-watch.yml runs `--check` weekly for exactly that. `--write` refreshes
// the baseline and the site snapshot; commit them with a message saying which
// plugin moved and why.
//
// The baseline is also the only committed copy of a number the release
// announcement quotes. It said "one of the fourteen breaks against this build:
// Apollo, on BaseTooltip, isContainedWithin and getParentRenderProps", which
// nothing in the repo could confirm — the same shape of claim as the six typed
// figures that this release's draft got wrong.
//
// A break here is not automatically ours to fix. The two shapes read very
// differently:
//
//   `<module>#<name>` -- a name the host stopped serving. Nobody is going to
//   rebuild the bundle that reads it, so this one is ours by default, and the
//   fix is usually to put the name back. Not always: `renderToStaticMarkup`
//   went back and was reverted in 76cb54165d, because serving it on the main
//   thread alone would have made `@jbrowse/core/util` the one ABI module that
//   is neither wholly shared nor wholly UI, permanently, for one name.
//
//   `worker eval: ...` -- the bundle threw evaluating against the worker's
//   realm. If the message is a missing global (`document`, `window`), the plugin
//   reads the DOM at module scope and no ABI change can help: the worker calls
//   `load`, not `loadSettled`, so this takes the worker down. Only the plugin
//   can fix it.
//
// Ideogram 2.0.0's throw is a bare `window` read at module scope, plugin-side.
// Apollo's store bundle is its JBrowse 4 line, which reads `document` at module
// scope (v4's worker stubbed it) and refuses any JBrowse but 4.x from
// `configure()`. Its JBrowse 5 build comes from the `v2` branch of
// GMOD/Apollo3, so an Apollo row here is expected until that branch publishes,
// and is not ours to trace.
//
// Why bundles: a plugin externalizes `@jbrowse/core/*`, so at runtime a bare
// import is a property read on the host's JBrowseExports. Nothing about that is
// visible in the plugin's source, its types, or its build -- a name we dropped
// just becomes `undefined` inside a build nobody is going to make again. So the
// only honest check is what the shipped bytes actually reach for.
//
// Reading is half of it. Each bundle is also *evaluated* against jbrowse-web's
// RPC worker export map (`workerReExports.generated.ts`, built here with
// esbuild, behind the same missing-module error PluginLoader raises), since a plugin loads in the worker too and a UI stub of the wrong shape --
// `Vs.makeStyles is not a function` -- or a module-scope `document` read is a
// NetworkError in the browser and error-pages every session naming the plugin.
//
// The distinction that matters, and that grepping the bundle for a name gets
// wrong: several plugins *bundle* core helpers (react-msaview carries a pile of
// deep imports, multilevel-linear-view2 vendors the whole util barrel), so the
// name appears in the bundle while being resolved locally. Only a read off an
// identifier that traces back to a JBrowseExports lookup can break.
// The served ABI is read from list.ts (the module paths) and
// reExports.generated.json (the names in each), not from modules.ts: that
// module's graph reaches .tsx, which node's type stripping will not load.
// Both are written by scripts/generateReExports.ts from the same run.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'

import { build } from 'esbuild'

import reExportsList from '../packages/core/src/ReExports/list.ts'
import { loudOnMissingModule } from '../packages/core/src/ReExports/registry.ts'
import { hostReads, unservedReads } from './pluginHostReads.ts'

import type { AbiManifest } from './pluginHostReads.ts'

const STORE = 'https://jbrowse.org/plugin-store/v2/plugins.json'

interface StorePlugin {
  name: string
  packageName?: string
  url?: string
  umdUrl?: string
  esmUrl?: string
  versions?: {
    pluginVersion?: string
    jbrowseRange?: string
    url?: string
    esmUrl?: string
  }[]
}

const read = (f: string) =>
  JSON.parse(fs.readFileSync(`packages/core/src/ReExports/${f}`, 'utf8'))

// Names the previous release served that this build does not, per module. A
// module this build does not serve at all is reported as `module <key>` below
// instead.
function removedNames() {
  const previous = read('abiPreviousRelease.json') as {
    modules: Record<string, string[]>
  }
  const current = read('reExports.generated.json') as {
    modules: Record<string, { names: string[] }>
  }
  const out: Record<string, Set<string>> = {}
  for (const [mod, names] of Object.entries(previous.modules)) {
    const entry = current.modules[mod]
    if (!entry) {
      continue
    }
    const served = new Set(entry.names)
    const gone = names.filter(n => !served.has(n))
    if (gone.length > 0) {
      out[mod] = new Set(gone)
    }
  }
  return out
}

// alias -> module, for every identifier in the bundle that resolves to a
// JBrowseExports lookup. Two bundler shapes:
//   esbuild  `X=N((a,b)=>{b.exports=JBrowseExports["mod"]})`, then `Y=w(X())`
//   rollum   `define([...deps], function(...params))`, positional
function hostAliases(src: string) {
  const aliases: Record<string, string> = {}
  const shims: Record<string, string> = {}
  const shimRe =
    /[,;{(\s]([A-Za-z0-9_$]+)\s*=\s*[A-Za-z0-9_$]+\(\([^)]*\)=>\{[^}]*?\.exports\s*=\s*JBrowseExports\[\s*"([^"]+)"\s*\]/g
  for (const m of src.matchAll(shimRe)) {
    shims[m[1]!] = m[2]!
    aliases[m[1]!] = m[2]!
  }
  const nsRe =
    /[,;{(\s]([A-Za-z0-9_$]+)\s*=\s*[A-Za-z0-9_$]+\(\s*([A-Za-z0-9_$]+)\(\)\s*(?:,\s*\d+\s*)?\)/g
  for (const m of src.matchAll(nsRe)) {
    const mod = shims[m[2]!]
    if (mod) {
      aliases[m[1]!] = mod
    }
  }
  const deps = /define\(\[([^\]]*)\]/.exec(src)
  const params = /\}\(this,\s*\(?function\s*\(([^)]*)\)/.exec(src)
  if (deps && params) {
    const d = deps[1]!
      .split(',')
      .map(s => s.trim().replaceAll(/^["']|["']$/g, ''))
    const p = params[1]!.split(',').map(s => s.trim())
    d.forEach((mod, i) => {
      if (p[i]) {
        aliases[p[i]] = mod
      }
    })
  }
  return aliases
}

async function workerExports() {
  const outfile = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'jbrowse-worker-exports-')),
    'workerModules.mjs',
  )
  await build({
    entryPoints: ['products/jbrowse-web/src/workerReExports.generated.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'warning',
  })
  const mod = (await import(outfile)) as { default: Record<string, unknown> }
  return loudOnMissingModule({ ...mod.default })
}

// What the worker's `importScripts` does to the bundle: the worker's export map
// and no DOM, but this realm's intrinsics: MST's `types.late` swallows the TDZ
// error of a self-referencing model by `instanceof ReferenceError`, which a
// fresh `vm` context's own `ReferenceError` fails. The UMD wrapper assigns onto
// `this`.
function evaluateInWorkerRealm(
  src: string,
  JBrowseExports: Record<string, unknown>,
) {
  const realm: Record<string, unknown> = {
    JBrowseExports,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    TextEncoder,
    TextDecoder,
    URL,
    URLSearchParams,
    Blob,
    fetch,
    AbortController,
    performance,
    crypto,
  }
  realm.self = realm
  realm.globalThis = realm
  try {
    const run: (
      self: unknown,
      global: unknown,
      exports: unknown,
      ...hidden: undefined[]
    ) => void = vm.runInThisContext(
      `(function (self, globalThis, JBrowseExports, global, process, Buffer, window, document) {${src}\n})`,
      { filename: 'plugin.umd.js' },
    )
    run.call(realm, realm, realm, JBrowseExports)
    return undefined
  } catch (e) {
    return `worker eval: ${e instanceof Error ? e.message : String(e)}`
  }
}

// An ES module plugin's entry and every chunk it reaches, by url: esbuild's
// code splitting puts each host lookup in whichever chunk reads it, and the
// entry alone would hide the view a menu item lazy-loads.
async function esmSources(url: string) {
  const sources = new Map<string, string>()
  const queue = [url]
  while (queue.length > 0) {
    const next = queue.pop()!
    if (sources.has(next)) {
      continue
    }
    const r = await fetch(next)
    if (!r.ok) {
      throw new Error(`HTTP ${r.status} fetching ${next}`)
    }
    const text = await r.text()
    sources.set(next, text)
    for (const m of text.matchAll(
      /(?:\bfrom|\bimport\s*\(?)\s*["'](\.{1,2}\/[^"']+)["']/g,
    )) {
      queue.push(new URL(m[1]!, next).href)
    }
  }
  return sources
}

const removed = removedNames()
const manifest = read('reExports.generated.json') as AbiManifest
const served = new Set(reExportsList)
const worker = await workerExports()
const res = await fetch(STORE)
if (!res.ok) {
  throw new Error(`HTTP ${res.status} fetching ${STORE}`)
}
const { plugins } = (await res.json()) as { plugins: StorePlugin[] }

const report: {
  plugin: string
  ranges: string[]
  breaks: string[]
}[] = []
// What each ES module plugin reads off the host, committed so that
// check-plugin-reads.ts can refuse a removal offline. A UMD bundle has no
// entry: rollup's positional factory is not traced, and the 4.3.0 removals
// above are what can break one.
const pluginReads: Record<string, string[]> = {}

for (const p of plugins) {
  const url = p.url ?? p.umdUrl ?? p.versions?.at(-1)?.url
  const esmUrl = p.esmUrl ?? p.versions?.at(-1)?.esmUrl
  if (!url && !esmUrl) {
    report.push({
      plugin: p.name,
      ranges: [],
      breaks: ['no url in store entry'],
    })
    continue
  }
  let src: string
  let esm: Map<string, string> | undefined
  if (url) {
    const r = await fetch(url)
    if (!r.ok) {
      report.push({
        plugin: p.name,
        ranges: [],
        breaks: [`HTTP ${r.status} fetching bundle`],
      })
      continue
    }
    src = await r.text()
  } else {
    try {
      esm = await esmSources(esmUrl!)
      src = [...esm.values()].join('\n')
    } catch (e) {
      report.push({
        plugin: p.name,
        ranges: [],
        breaks: [e instanceof Error ? e.message : String(e)],
      })
      continue
    }
  }
  const breaks: string[] = []

  // a module the host does not serve at all: the lookup throws naming it, so
  // the plugin fails to load
  for (const mod of new Set(src.match(/JBrowseExports\[\s*"[^"]+"/g) ?? [])) {
    const name = /"([^"]+)/.exec(mod)![1]!
    if (!served.has(name)) {
      breaks.push(`module ${name}`)
    }
  }
  if (esm) {
    // Against everything this build serves, not the 4.3.0 removals: a v5
    // plugin reads display-kit and render-core, which 4.3.0 never had.
    const reads = hostReads(esm, esmUrl!)
    pluginReads[p.name] = reads
    breaks.push(
      ...unservedReads(reads, manifest).filter(r =>
        served.has(r.slice(0, r.lastIndexOf('#'))),
      ),
    )
  } else {
    for (const [alias, mod] of Object.entries(hostAliases(src))) {
      for (const name of removed[mod] ?? []) {
        const used = new RegExp(
          `[(,\\s.]${alias.replaceAll('$', '\\$')}\\.${name}\\b`,
        )
        if (used.test(src)) {
          breaks.push(`${mod}#${name}`)
        }
      }
    }
  }
  // A UMD bundle is what the worker's importScripts runs; an ES module is
  // imported instead, which this script realm cannot do, so only its text is read
  const evalError = url ? evaluateInWorkerRealm(src, worker) : undefined
  if (evalError) {
    breaks.push(evalError)
  }
  report.push({
    plugin: p.name,
    ranges: [...new Set((p.versions ?? []).map(v => v.jbrowseRange ?? '*'))],
    breaks: [...new Set(breaks)].sort(),
  })
}

// Sorted, so a store that reorders its list is not a change. Only the fields
// that carry meaning: a version bump on a plugin that still breaks the same way
// is not news, and putting it in here would make the weekly run cry wolf.
const BASELINE = 'packages/core/src/ReExports/publishedPluginBreaks.json'
const READS = 'packages/core/src/ReExports/publishedPluginReads.json'
const readsShape = () =>
  `${JSON.stringify(
    Object.fromEntries(
      Object.entries(pluginReads).sort(([a], [b]) => a.localeCompare(b, 'en')),
    ),
    null,
    2,
  )}\n`

// The website's plugin-store page is prerendered from a committed copy of this
// same manifest, so nothing about a docs build touches the network. Nothing
// refreshed it: by 2026-09 it still listed six v4 plugins the store had dropped
// (three of them since vendored into core) and was missing three it had gained.
// Refreshed from the fetch this script already makes, and checked by the same
// weekly run, since the drift and the breaks have one cause — an author
// publishing — and one moment to look.
const SITE_LIST = 'website/plugins.json'
const siteShape = () => `${JSON.stringify({ plugins }, null, 2)}\n`
const baselineShape = () =>
  `${JSON.stringify(
    [...report]
      .sort((a, b) => a.plugin.localeCompare(b.plugin, 'en'))
      .map(({ plugin, breaks }) => ({ plugin, breaks })),
    null,
    2,
  )}\n`

// Compared parsed, not as text: `--write` emits JSON.stringify's one-entry-per-
// line arrays and the repo's formatter collapses the short ones back, so a
// string compare called every refreshed baseline out of date -- and printed no
// per-plugin line to say why, since nothing had actually moved.
const sameContent = (a: string, b: string) => {
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b))
  } catch {
    return false
  }
}

function checkSiteList() {
  const fresh = siteShape()
  const committed = fs.existsSync(SITE_LIST)
    ? fs.readFileSync(SITE_LIST, 'utf8')
    : ''
  if (sameContent(fresh, committed)) {
    return true
  }
  const names = (src: string) => {
    try {
      return new Set(
        (JSON.parse(src) as { plugins: StorePlugin[] }).plugins.map(
          p => p.name,
        ),
      )
    } catch {
      return new Set<string>()
    }
  }
  const [was, now] = [names(committed), names(fresh)]
  const gone = [...was].filter(n => !now.has(n))
  const added = [...now].filter(n => !was.has(n))
  console.error(`${SITE_LIST} is out of date:`)
  if (gone.length > 0) {
    console.error(`  no longer in the store: ${gone.join(', ')}`)
  }
  if (added.length > 0) {
    console.error(`  new in the store: ${added.join(', ')}`)
  }
  if (gone.length === 0 && added.length === 0) {
    console.error('  same entries, changed contents')
  }
  return false
}

// A plugin release moves what it reads, and the offline gate only knows the
// committed copy, so a stale one is a removal nobody is stopped from making.
function checkReads() {
  const committed = fs.existsSync(READS)
    ? (JSON.parse(fs.readFileSync(READS, 'utf8')) as Record<string, string[]>)
    : {}
  let same = true
  for (const plugin of new Set([
    ...Object.keys(committed),
    ...Object.keys(pluginReads),
  ])) {
    const was = new Set(committed[plugin])
    const now = new Set(pluginReads[plugin])
    const added = [...now].filter(r => !was.has(r))
    const dropped = [...was].filter(r => !now.has(r))
    if (added.length > 0 || dropped.length > 0) {
      if (same) {
        console.error(`${READS} is out of date:`)
      }
      same = false
      console.error(
        `  ${plugin}: ${[...added.map(r => `+${r}`), ...dropped.map(r => `-${r}`)].join(', ')}`,
      )
    }
  }
  return same
}

if (process.argv.includes('--write')) {
  fs.writeFileSync(BASELINE, baselineShape())
  console.log(`wrote ${BASELINE}`)
  fs.writeFileSync(READS, readsShape())
  console.log(`wrote ${READS}`)
  fs.writeFileSync(SITE_LIST, siteShape())
  console.log(`wrote ${SITE_LIST}`)
} else if (process.argv.includes('--check')) {
  const readsOk = checkReads()
  const siteOk = checkSiteList() && readsOk
  const fresh = baselineShape()
  const committed = fs.existsSync(BASELINE)
    ? fs.readFileSync(BASELINE, 'utf8')
    : ''
  if (sameContent(fresh, committed) && siteOk) {
    const broken = report.filter(r => r.breaks.length > 0)
    console.log(
      `unchanged: ${broken.length} of ${report.length} break against this build`,
    )
  } else {
    // Guarded, so a run where only the site listing moved does not print a
    // heading naming the baseline and then no line under it.
    if (!sameContent(fresh, committed)) {
      // Both directions matter, and the good one more: a plugin that stopped
      // breaking means an author rebuilt, which is the moment to drop it from
      // the upgrade advice in the release notes.
      const was = new Map<string, string[]>(
        (committed ? JSON.parse(committed) : []).map(
          (r: { plugin: string; breaks: string[] }) => [r.plugin, r.breaks],
        ),
      )
      const now = new Map(report.map(r => [r.plugin, r.breaks]))
      console.error(`${BASELINE} is out of date:`)
      for (const plugin of new Set([...was.keys(), ...now.keys()])) {
        const before = was.get(plugin)
        const after = now.get(plugin)
        if (JSON.stringify(before) !== JSON.stringify(after)) {
          console.error(
            `  ${plugin}: ${before === undefined ? '(not in the store before)' : before.join(', ') || 'ok'}` +
              ` -> ${after === undefined ? '(gone from the store)' : after.join(', ') || 'ok'}`,
          )
        }
      }
    }
    console.error(
      '\nRefresh with `node scripts/check-published-plugins.ts --write`',
    )
    process.exit(1)
  }
} else if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2))
} else {
  for (const { plugin, ranges, breaks } of report) {
    const tag = breaks.length > 0 ? 'BREAKS' : 'ok'
    console.log(
      `${tag.padEnd(7)} ${plugin.padEnd(22)} range=${ranges.join(',') || '-'}  ${breaks.join(', ')}`,
    )
  }
  const broken = report.filter(r => r.breaks.length > 0)
  console.log(
    `\n${broken.length} of ${report.length} break against this build.`,
  )
  // A store entry declaring `*` is offered to every JBrowse version, so a broken
  // plugin is still presented as compatible. Pinning lives in the separate
  // GMOD/jbrowse-plugin-list repo.
  const unpinned = broken.filter(r => r.ranges.every(x => x === '*'))
  if (unpinned.length > 0) {
    console.log(
      `${unpinned.length} of those declare jbrowseRange "*", so the store still offers them: ${unpinned.map(r => r.plugin).join(', ')}`,
    )
  }
}
