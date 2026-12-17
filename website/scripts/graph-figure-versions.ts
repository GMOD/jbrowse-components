// Which graph plugin release drew each graph figure. The figures load the
// plugin from jbrowse.org's `latest/` (check-live-configs.ts says why), so a
// store step that moves it stales every graph figure at once, and nothing in
// this repo changes when it does. The url renderer records the release a
// figure's page loaded in graph-figures.json, beside figures.lock, and
// check-graph-figures.ts names the figures drawn by a release older than the
// hosted one. Kept free of the capture's browser imports, which the check does
// not load.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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
// the paper's 10.6.0, or `local` when SCREENSHOT_URL_OVERRIDES served a build
// from disk; `version` is the release it resolved to.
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
    track.type === 'GraphTrack' ||
    PLUGIN_TYPES.has(track.adapter?.type ?? '')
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
  return [
    ...[...PLUGIN_TYPES, 'GraphTrack'].map(type => `"${type}"`),
    ...tracks.filter(drawnByPlugin).map(track => `"${track.trackId}"`),
  ].some(needle => session.includes(needle))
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

export async function resolveGraphFigureVersion(
  url: string,
): Promise<GraphFigureVersion> {
  const overrides = Object.keys(
    JSON.parse(process.env.SCREENSHOT_URL_OVERRIDES ?? '{}') as object,
  )
  if (overrides.some(prefix => url.startsWith(prefix))) {
    return { loaded: 'local', version: 'local' }
  }
  const loaded = pluginRelease(url)!
  return {
    loaded,
    version: loaded === 'latest' ? await hostedLatestVersion() : loaded,
  }
}

export function readGraphFigureVersions(): Record<string, GraphFigureVersion> {
  return fs.existsSync(GRAPH_FIGURE_VERSIONS)
    ? JSON.parse(fs.readFileSync(GRAPH_FIGURE_VERSIONS, 'utf8'))
    : {}
}

export function recordGraphFigureVersion(
  name: string,
  version: GraphFigureVersion,
) {
  const all = { ...readGraphFigureVersions(), [name]: version }
  const sorted = Object.fromEntries(
    Object.entries(all).sort(([a], [b]) => a.localeCompare(b, 'en')),
  )
  fs.writeFileSync(
    GRAPH_FIGURE_VERSIONS,
    `${JSON.stringify(sorted, null, 2)}\n`,
  )
}
