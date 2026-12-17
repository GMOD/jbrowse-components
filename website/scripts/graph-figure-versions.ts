// Which graph plugin release drew each graph figure and tour. The figures
// load the plugin from jbrowse.org's `latest/` or through a store ref
// (check-live-configs.ts says why), so a store step that moves it stales every
// graph figure at once, and
// nothing in this repo changes when it does. The url renderer and the tour
// filmer record the release a page loaded in graph-figures.json, and
// check-graph-figures.ts names the figures drawn by a release older than the
// hosted one. Kept free of the capture's browser imports, which the check does
// not load.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Page } from 'puppeteer'

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
)

export const GRAPH_FIGURE_VERSIONS = path.join(
  repoRoot,
  'website/scripts/graph-figures.json',
)

export const PLUGIN_ROOT =
  'https://jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/'

// `loaded` is the url's release segment, `latest` or a pinned version such as
// the paper's 10.6.0; `store` when the config names the plugin as a store ref
// (`storePlugin`, as demos/hprc does), which loads the store's current build;
// or `local` when SCREENSHOT_URL_OVERRIDES served a build from disk. `version`
// is the release it resolved to.
export interface GraphFigureVersion {
  loaded: string
  version: string
}

// The release segment of a plugin bundle url, or undefined for any other url.
export function pluginRelease(url: string) {
  return url.startsWith(PLUGIN_ROOT)
    ? url.slice(PLUGIN_ROOT.length).split('/')[0]
    : undefined
}

const STORE_ROOT = 'https://jbrowse.org/plugin-store/'

// Watches a page for the first graph plugin bundle it loads, and returns a
// reader for the release that bundle was. A store ref loads a url that names a
// version, as a pinned config does, but it floats with the store; the store
// manifest is read before the bundle only for a ref, so that read tells the
// two apart.
export function watchGraphPluginRelease(page: Page) {
  let storeRead = false
  let loaded: { url: string; viaStore: boolean } | undefined
  page.on('request', req => {
    const url = req.url()
    if (url.startsWith(STORE_ROOT)) {
      storeRead = true
    } else if (!loaded && pluginRelease(url) !== undefined) {
      loaded = { url, viaStore: storeRead }
    }
  })
  return () =>
    loaded ? resolveGraphFigureVersion(loaded.url, loaded.viaStore) : undefined
}

// The plugin's own view and display types. A figure that only loads the plugin
// through its config, a synteny figure on the E. coli pangenome for one, does
// not move when the plugin does.
const PLUGIN_TYPES = new Set([
  'GraphGenomeView',
  'GraphKeyView',
  'LinearGraphDisplay',
  'GeneLaneDisplay',
  'MinigraphBubbleAdapter',
  'GbzBaseSyntenyAdapter',
])

// A track drawn by the plugin: a GraphTrack, whose display it registers, or a
// track reading one of its adapters.
function drawnByPlugin(track: { type?: string; adapter?: { type?: string } }) {
  return (
    track.type === 'GraphTrack' || PLUGIN_TYPES.has(track.adapter?.type ?? '')
  )
}

// Whether a figure's session draws with the plugin: it names one of its
// types, holds a GraphTrack of its own, or opens a config track the plugin
// draws. A config on jbrowse.org's demos is read
// from its copy under demos/.
export function figureDrawsGraphPlugin(url: string) {
  const params = new URLSearchParams(url.slice(url.indexOf('?') + 1))
  const config = params
    .get('config')
    ?.replace(/^https:\/\/jbrowse\.org\/demos\//, 'demos/')
  const file =
    config && !config.startsWith('http') ? path.join(repoRoot, config) : ''
  if (!file || !fs.existsSync(file)) {
    return false
  }
  const text = fs.readFileSync(file, 'utf8')
  if (!text.includes(PLUGIN_ROOT)) {
    return false
  }
  const session = params.get('session') ?? ''
  const { tracks = [] } = JSON.parse(text) as {
    tracks?: (Parameters<typeof drawnByPlugin>[0] & { trackId?: string })[]
  }
  return (
    sessionDrawsGraphPlugin(session) ||
    tracks
      .filter(drawnByPlugin)
      .some(track => session.includes(`"${track.trackId}"`))
  )
}

// Whether a session's JSON names one of the plugin's types or a GraphTrack.
// A tour reads it off the live session once filmed, since several add their
// graph track mid-tour: a shown track there carries its display's type.
export function sessionDrawsGraphPlugin(session: string) {
  return [...PLUGIN_TYPES, 'GraphTrack'].some(type =>
    session.includes(`"${type}"`),
  )
}

// A tour's key in graph-figures.json, apart from the figures as its files
// are under static/media/.
export function tourKey(name: string) {
  return `media/${name}`
}

let latest: Promise<string> | undefined

export function hostedLatestVersion() {
  latest ??= fetch(`${PLUGIN_ROOT}latest/package.json`).then(async res => {
    if (!res.ok) {
      throw new Error(`${PLUGIN_ROOT}latest/package.json: HTTP ${res.status}`)
    }
    return ((await res.json()) as { version: string }).version
  })
  return latest
}

async function resolveGraphFigureVersion(
  url: string,
  viaStore: boolean,
): Promise<GraphFigureVersion> {
  const overrides = Object.keys(
    JSON.parse(process.env.SCREENSHOT_URL_OVERRIDES ?? '{}') as object,
  )
  if (overrides.some(prefix => url.startsWith(prefix))) {
    return { loaded: 'local', version: 'local' }
  }
  const release = pluginRelease(url)!
  return {
    loaded: viaStore ? 'store' : release,
    version: release === 'latest' ? await hostedLatestVersion() : release,
  }
}

export function readGraphFigureVersions(): Record<string, GraphFigureVersion> {
  return fs.existsSync(GRAPH_FIGURE_VERSIONS)
    ? JSON.parse(fs.readFileSync(GRAPH_FIGURE_VERSIONS, 'utf8'))
    : {}
}

// jb-shoot films tours in parallel processes over one checkout, so a write
// takes a lock file; one left by a crash goes after ten seconds.
function withLock(body: () => void) {
  const lock = `${GRAPH_FIGURE_VERSIONS}.lock`
  const pause = new Int32Array(new SharedArrayBuffer(4))
  let fd: number | undefined
  while (fd === undefined) {
    try {
      fd = fs.openSync(lock, 'wx')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw e
      }
      const held = fs.statSync(lock, { throwIfNoEntry: false })
      if (held && Date.now() - held.mtimeMs > 10_000) {
        fs.rmSync(lock, { force: true })
      }
      Atomics.wait(pause, 0, 0, 50)
    }
  }
  try {
    body()
  } finally {
    fs.closeSync(fd)
    fs.rmSync(lock, { force: true })
  }
}

export function recordGraphFigureVersion(
  name: string,
  version: GraphFigureVersion,
) {
  withLock(() => {
    const all = { ...readGraphFigureVersions(), [name]: version }
    const sorted = Object.fromEntries(
      Object.entries(all).sort(([a], [b]) => a.localeCompare(b, 'en')),
    )
    fs.writeFileSync(
      GRAPH_FIGURE_VERSIONS,
      `${JSON.stringify(sorted, null, 2)}\n`,
    )
  })
}
