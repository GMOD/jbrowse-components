// Opens the track configs the docs print, and fails one that shows an error or
// has no features where its page looks.
//
// check-config-blocks proves a config has the right shape. It cannot see a file
// that holds other chromosome names, a `column` the file lacks, or a file that
// moved: each of those loads quietly and draws an empty track.
//
// A page's `addtrack` fences that name real files go into one config, with the
// page's own `addassembly` fences and `plugins`. What the page leaves out comes
// from the config its figures open, then from the hub genomes.jbrowse.org has
// under that assembly's name. A track opens at its fence's `loc=` and then where
// the page's figures are, and passes at the first place it has data. The app is
// the build of `main` the docs link to.
//
// A track with no place to open, or whose file server is not answering, is
// listed and does not fail.
//
// It reads some 200 public files, so it runs on ada with the monthly tutorial
// builds and not in a docs check:
//
//   node scripts/render-doc-configs.ts [page ...]

import { createServer } from 'node:http'

import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'

import { addRelativeUris } from '../../packages/add-track-core/src/relativeUris.ts'
import { genomeConfigUrl } from '../../packages/launch-args/src/genome.ts'
import { openJBrowse } from '../../products/jbrowse-capture/src/index.ts'
import { fenceMeta } from '../src/lib/derive-session-url.ts'
import { figureLiveRefs } from '../src/lib/liveLinks.generated.ts'
import { isAddassembly, isAddtrack } from '../src/lib/remark-config-cli-tabs.ts'
import { decodeSpecUrl } from '../src/lib/spec-recipe/decode.ts'
import { docsMatching, figureTags } from './check-utils.ts'
import { docRelative, docsDir } from './paths.ts'

interface Named {
  name: string
}
interface Track {
  trackId: string
  assemblyNames: string[]
}
interface Config {
  assemblies: Named[]
  tracks: Track[]
  plugins: Named[]
}
interface Place {
  assembly: string
  loc: string
}

const APP = 'https://jbrowse.org/code/jb2/main/'
const FIGURE_PLACES = 8
const PAGES_AT_ONCE = 4

function parseJson(text: string) {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

const urlsIn = (json: string) =>
  [...json.matchAll(/"(https?:\/\/[^"]+)"/g)].map(m => m[1]!)

// every file a config names: a string under a key that takes one
function filesIn(node: unknown, key = ''): string[] {
  return typeof node === 'string'
    ? /(uri|location|sizes|aliases|cytobands|wigs)$/i.test(key)
      ? [node]
      : []
    : typeof node === 'object' && node !== null
      ? Object.entries(node).flatMap(([k, v]) =>
          filesIn(v, Array.isArray(node) ? key : k),
        )
      : []
}

// `my.bam` and `https://example.com/…` stand for the reader's own file
const isReal = (file: string) =>
  /^https?:/.test(file) &&
  !/example\.|yourhost|localhost|^https?:\/\/(\w+\.)?my/.test(file)

function namesRealFiles(config: unknown) {
  const files = filesIn(config)
  return files.length > 0 && files.every(isReal)
}

// every `{ assembly, loc }` in a session spec, whatever view nests it
function placesIn(node: unknown): Place[] {
  if (typeof node !== 'object' || node === null) {
    return []
  }
  const { assembly, loc } = node as Partial<Place>
  return [
    ...(typeof assembly === 'string' &&
    typeof loc === 'string' &&
    /^[^:\s]+:[\d,]+(-|\.\.)[\d,]+$/.test(loc)
      ? [{ assembly, loc }]
      : []),
    ...Object.values(node).flatMap(placesIn),
  ]
}

function readPage(text: string) {
  const own: Config = { assemblies: [], tracks: [], plugins: [] }
  const fencePlaces: Place[] = []
  const mixed: string[] = []
  visit(unified().use(remarkParse).parse(text), 'code', node => {
    const json = node.lang === 'json' ? parseJson(node.value) : undefined
    if (json && isAddtrack(node) && !namesRealFiles(json)) {
      if (filesIn(json).some(isReal)) {
        mixed.push(String(json.trackId))
      }
    } else if (json && isAddtrack(node)) {
      const track = json as unknown as Track
      own.tracks.push(track)
      const { assembly = track.assemblyNames[0]!, loc } = fenceMeta(node.meta)
      if (loc) {
        fencePlaces.push({ assembly, loc })
      }
    } else if (json && isAddassembly(node) && namesRealFiles(json)) {
      own.assemblies.push(json as unknown as Named)
    }
    if (Array.isArray(json?.plugins)) {
      own.plugins.push(...(json.plugins as Named[]))
    }
  })
  const figures = figureTags(text).flatMap(({ attrs: { src } }) => {
    const id = src?.replace(/^\/img\//, '').replace(/\.\w+$/, '')
    const link = id === undefined ? undefined : figureLiveRefs[id]
    const decoded = link === undefined ? undefined : decodeSpecUrl(link)
    return decoded ? [decoded] : []
  })
  return {
    own,
    mixed,
    places: [
      ...fencePlaces,
      ...figures.flatMap(f => placesIn(f.spec)).slice(0, FIGURE_PLACES),
    ],
    figureConfigs: [
      ...new Set(
        figures.flatMap(f => (f.config ? [new URL(f.config, APP).href] : [])),
      ),
    ],
  }
}

const fetched = new Map<string, Promise<Partial<Config>>>()

function fetchConfig(url: string) {
  const had = fetched.get(url)
  if (had) {
    return had
  }
  const got = fetch(url, { signal: AbortSignal.timeout(30_000) }).then(
    async r => {
      if (r.status === 404 || r.status === 403) {
        return {}
      }
      if (!r.ok) {
        throw new Error(`${r.status} for ${url}`)
      }
      const config = (await r.json()) as Partial<Config>
      addRelativeUris(config, new URL(url))
      return config
    },
  )
  fetched.set(url, got)
  got.catch(() => fetched.delete(url))
  return got
}

async function pageConfig(page: ReturnType<typeof readPage>): Promise<Config> {
  const wanted = new Set(page.own.tracks.flatMap(t => t.assemblyNames))
  const assemblies = new Map(page.own.assemblies.map(a => [a.name, a]))
  const plugins = new Map(page.own.plugins.map(p => [p.name, p]))
  for (const url of [
    ...page.figureConfigs,
    ...[...wanted].map(genomeConfigUrl),
  ]) {
    const config = await fetchConfig(url)
    for (const a of config.assemblies ?? []) {
      if (wanted.has(a.name) && !assemblies.has(a.name)) {
        assemblies.set(a.name, a)
      }
    }
    for (const p of config.plugins ?? []) {
      if (!plugins.has(p.name)) {
        plugins.set(p.name, p)
      }
    }
  }
  return {
    // one page shows a track more than once, as it builds the config up
    tracks: page.own.tracks.map((t, i) => ({
      ...t,
      trackId: `${t.trackId}~${i}`,
    })),
    assemblies: [...assemblies.values()],
    plugins: [...plugins.values()],
  }
}

// The app comes through this server too: Chrome keeps a page on jbrowse.org from
// reading a config off localhost.
function serve(configs: Map<string, Config>) {
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    const config = configs.get(decodeURIComponent(pathname))
    if (config) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(config))
    } else {
      appFile(pathname).then(
        ({ status, type, body }) => {
          res.writeHead(status, { 'content-type': type })
          res.end(body)
        },
        () => {
          res.writeHead(502)
          res.end()
        },
      )
    }
  })
  return new Promise<{ url: string; close: () => void }>(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      resolve({
        url: `http://localhost:${port}/`,
        close: () => server.close(),
      })
    })
  })
}

interface AppFile {
  status: number
  type: string
  body: Uint8Array
}

const appFiles = new Map<string, Promise<AppFile>>()

function appFile(pathname: string) {
  const had = appFiles.get(pathname)
  if (had) {
    return had
  }
  const got = fetch(new URL(`.${pathname}`, APP), {
    signal: AbortSignal.timeout(30_000),
  }).then(async r => {
    if (r.status >= 500) {
      throw new Error(`${r.status} for ${pathname}`)
    }
    return {
      status: r.status,
      type: r.headers.get('content-type') ?? 'application/octet-stream',
      body: new Uint8Array(await r.arrayBuffer()),
    }
  })
  appFiles.set(pathname, got)
  got.catch(() => appFiles.delete(pathname))
  return got
}

// '' for a track with features, else what is wrong with it here
async function openAt(
  instance: string,
  config: string,
  place: Place,
  trackIds: string[],
) {
  const opened = await openJBrowse({
    instance,
    config,
    assembly: place.assembly,
    loc: place.loc,
    tracks: trackIds,
    // else one that does not open fails every track beside it
    trackIds: [],
    allowUnsettled: true,
    timeout: 30_000,
  })
  try {
    return await opened.page.evaluate(async wanted => {
      const { jb } = globalThis as unknown as {
        jb: {
          sessionSummary: () => {
            views: {
              tracks?: {
                trackId: string
                phase?: string
                error?: string
                renderError?: string
                notices?: string[]
              }[]
            }[]
          }
          getFeatures: (a: { trackId: string }) => Promise<unknown[]>
        }
      }
      const shown = jb.sessionSummary().views[0]?.tracks ?? []
      return Promise.all(
        wanted.map(async trackId => {
          const track = shown.find(t => t.trackId === trackId)
          if (!track) {
            return 'did not open'
          }
          const wrong =
            track.error ?? track.renderError ?? track.notices?.join('; ')
          if (wrong) {
            return wrong
          }
          if (track.phase === 'tooLarge') {
            return ''
          }
          if (track.phase) {
            return `still ${track.phase}`
          }
          try {
            const features = await jb.getFeatures({ trackId })
            return features.length > 0 ? '' : 'no features'
          } catch (e) {
            // a refusal over size has data behind it, and a contact matrix has
            // no features to list, so for these the drawing is all there is to ask
            return /region too large|contact matrix|not a feature adapter/.test(
              String(e),
            )
              ? ''
              : String(e)
          }
        }),
      )
    }, trackIds)
  } finally {
    await opened.browser.close()
  }
}

const silentHosts = new Set<string>()

// The first server of a track, or of its genome, that says nothing. A server is
// asked once a page and left alone for the rest of the run once it is silent:
// UCSC's stops answering a machine that asks it for too much, and asking again
// keeps it that way.
async function silentHost(
  track: Track,
  config: Config,
  asked: Map<string, Promise<boolean>>,
) {
  const urls = urlsIn(
    JSON.stringify([
      track,
      config.assemblies.filter(a => track.assemblyNames.includes(a.name)),
    ]),
  )
  for (const url of urls) {
    const { host } = new URL(url)
    if (!silentHosts.has(host)) {
      const answers = asked.get(host) ?? serverAnswers(url)
      asked.set(host, answers)
      if (!(await answers)) {
        silentHosts.add(host)
      }
    }
    if (silentHosts.has(host)) {
      return host
    }
  }
  return undefined
}

function serverAnswers(url: string) {
  return fetch(url, {
    headers: { range: 'bytes=0-99' },
    signal: AbortSignal.timeout(15_000),
  }).then(
    async r => {
      await r.body?.cancel()
      return true
    },
    () => false,
  )
}

async function runPage(
  rel: string,
  page: ReturnType<typeof readPage>,
  config: Config,
  instance: string,
  configUrl: string,
) {
  const said = new Map<string, string[]>(
    config.tracks.map(t => [t.trackId, []]),
  )
  const passed = new Set<string>()
  const asked = new Map<string, Promise<boolean>>()
  const silent = new Map(
    await Promise.all(
      config.tracks.map(
        async t => [t.trackId, await silentHost(t, config, asked)] as const,
      ),
    ),
  )
  const places = [
    ...new Map(page.places.map(p => [`${p.assembly} ${p.loc}`, p])).values(),
  ]
  for (const assembly of new Set(places.map(p => p.assembly))) {
    for (const place of places.filter(p => p.assembly === assembly)) {
      const left = config.tracks.filter(
        t =>
          t.assemblyNames.includes(assembly) &&
          !silent.get(t.trackId) &&
          !passed.has(t.trackId),
      )
      if (left.length) {
        const results = await openAt(
          instance,
          configUrl,
          place,
          left.map(t => t.trackId),
        ).catch((e: unknown) => left.map(() => String(e).slice(0, 220)))
        console.log(
          `  ${rel} ${place.loc}: ${results.map(r => r || 'ok').join(' | ')}`,
        )
        for (const [i, { trackId: id }] of left.entries()) {
          if (results[i] === '') {
            passed.add(id)
          } else {
            said.get(id)!.push(`${place.loc}: ${results[i]}`)
          }
        }
        // a server that went quiet since is not asked again at the next place
        const again = new Map<string, Promise<boolean>>()
        for (const track of left.filter(t => !passed.has(t.trackId))) {
          silent.set(track.trackId, await silentHost(track, config, again))
        }
      }
    }
  }
  return config.tracks.map(t => ({
    track: `${rel} ${t.trackId.replace(/~\d+$/, '')}`,
    passed: passed.has(t.trackId),
    said: said.get(t.trackId)!,
    silent: silent.get(t.trackId),
  }))
}

const only = process.argv.slice(2)
const pages = docsMatching(docsDir, /```json addtrack/)
  .map(({ file, text }) => ({ rel: docRelative(file), page: readPage(text) }))
  .filter(
    ({ rel, page }) =>
      page.own.tracks.length > 0 &&
      (only.length === 0 || only.some(o => rel.includes(o))),
  )
if (pages.length === 0) {
  throw new Error(
    `no page with a track config to open matches ${only.join(' ')}`,
  )
}
const configs = new Map<string, Config>()
const server = await serve(configs)
const results: Awaited<ReturnType<typeof runPage>> = []
const queue = [...pages]
await Promise.all(
  Array.from({ length: PAGES_AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const path = `/doc-configs/${next.rel}.json`
      const got = await pageConfig(next.page)
        .then(config => {
          configs.set(path, config)
          return runPage(
            next.rel,
            next.page,
            config,
            server.url,
            new URL(path, server.url).href,
          )
        })
        .catch((e: unknown) =>
          next.page.own.tracks.map(t => ({
            track: `${next.rel} ${t.trackId}`,
            passed: false,
            said: [String(e)],
            silent: undefined,
          })),
        )
      results.push(...got)
      console.log(
        `${next.rel}: ${got.filter(r => r.passed).length} of ${got.length}`,
      )
    }
  }),
)
server.close()

const mixed = pages.flatMap(({ rel, page }) =>
  page.mixed.map(id => `  ${rel} ${id}`),
)
if (mixed.length) {
  console.log(
    `\nThese ${mixed.length} name a placeholder beside a real file, so were not opened:`,
  )
  console.log(mixed.join('\n'))
}
const unplaced = results.filter(
  r => !r.passed && !r.silent && r.said.length === 0,
)
const silent = results.filter(r => r.silent)
const failed = results.filter(r => !r.passed && r.said.length > 0 && !r.silent)
if (unplaced.length) {
  console.log(
    `\nNo fence or figure says where to open these ${unplaced.length}:`,
  )
  console.log(unplaced.map(r => `  ${r.track}`).join('\n'))
}
if (silent.length) {
  console.log(
    `\nA server did not answer for these ${silent.length}, so run them again:`,
  )
  console.log(silent.map(r => `  ${r.track}: ${r.silent}`).join('\n'))
}
if (failed.length) {
  console.error(`\n${failed.length} drew nothing or showed an error:`)
  for (const r of failed) {
    console.error(`  ${r.track}\n${r.said.map(s => `    ${s}`).join('\n')}`)
  }
  process.exitCode = 1
}
console.log(
  `\n${results.filter(r => r.passed).length} of ${results.length} tracks have features`,
)
