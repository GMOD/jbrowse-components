// jbrowse-web's loader and app-core's parseSessionSpecUrl, which Desktop opens a
// pasted link with, both read a link through readLinkSession. These hold the two
// to one answer from the address bar and the absolute url on, config and session
// name included, and hold parseSessionSpecUrl to refusing what only a browser
// can open.

import { parseSessionSpecUrl, type ParsedSessionSpec } from '@jbrowse/app-core'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { when } from 'mobx'

import SessionLoader from './SessionLoader.ts'
import { createSessionLoaderFromUrl } from './createSessionLoader.ts'
import { resolveConfigPath } from './resolveConfigPath.ts'

jest.mock('./makeWorkerInstance', () => () => {})

// The comparable meaning of a link: what session it opens, stripped of the two
// parsers' different internal shapes. Everything here is a claim BOTH make.
interface Resolved {
  configUrl: string | undefined
  views: unknown[]
  sessionTracks: unknown[]
  sessionConnections: unknown[]
  sessionName: string | undefined
  notice: string | undefined
  hubUrl: string | undefined
}

function setUrl(url: string) {
  window.history.replaceState(null, '', url)
}

// `config` is the one field the two legitimately represent differently, and the
// test rather than the parsers reconciles it: app-core resolves it against the
// instance the link points at, because its caller is outside that instance and
// needs something fetchable; web keeps the raw param because it fetches
// relative to itself. Same rule for the `none` sentinel on both sides, which is
// the part worth comparing — a parser that started treating `none` as a path
// would fetch `<instance>/none`.
function resolveConfigUrl(config: string | undefined) {
  return config === 'none'
    ? undefined
    : new URL(resolveConfigPath(config), window.location.href).href
}

function fromAppCore(url: string): Resolved {
  const { configUrl, spec, sessionName, notice, hubUrl }: ParsedSessionSpec =
    parseSessionSpecUrl(url)
  return {
    configUrl,
    notice,
    hubUrl,
    views: spec.views,
    sessionTracks: spec.sessionTracks ?? [],
    sessionConnections: spec.sessionConnections ?? [],
    sessionName,
  }
}

function fromJbrowseWeb(): Resolved {
  const loader = createSessionLoaderFromUrl(0)
  const { link } = loader
  const common = {
    configUrl: resolveConfigUrl(loader.configPath),
    sessionName: loader.sessionName,
  }
  if (link.type === 'spec') {
    const { spec, notice, hubUrl } = link
    return {
      ...common,
      notice,
      hubUrl,
      views: spec.views,
      sessionTracks: spec.sessionTracks ?? [],
      sessionConnections: spec.sessionConnections ?? [],
    }
  }
  throw new Error(`jbrowse-web resolved this to "${link.type}"`)
}

function bothResolve(url: string) {
  setUrl(url)
  const web = fromJbrowseWeb()
  // the absolute form, which is what an external holder of the link has
  const core = fromAppCore(window.location.href)
  return { web, core }
}

const TRACK =
  '[{"type":"FeatureTrack","trackId":"url_track","name":"URL track","assemblyNames":["volvox"],"adapter":{"type":"FromConfigAdapter","features":[]}}]'

describe('the two URL parsers agree', () => {
  test.each([
    ['the loc/assembly shorthand', '/?assembly=volvox&loc=ctgA:1-100'],
    [
      'the shorthand with tracks and a config',
      '/?config=test_data/volvox/config.json&assembly=volvox&loc=ctgA:1-100&tracks=a,b',
    ],
    [
      'the shorthand with every view flag',
      '/?assembly=volvox&loc=ctgA:1-100&nav=false&tracklist=true&highlight=ctgA:1-50',
    ],
    ['&regions= without a loc', '/?assembly=volvox&regions=ctgA,ctgB'],
    [
      '&sessionTracks= on the shorthand',
      `/?assembly=volvox&sessionTracks=${TRACK}`,
    ],
    ['a hub', '/?config=none&hubURL=https://example.com/hub.txt'],
    [
      'a hub with a place to open at',
      '/?config=none&hubURL=https://example.com/hub.txt&assembly=hubAsm&loc=chr1:1-100',
    ],
    [
      'a hub with a loc but no assembly',
      '/?config=none&hubURL=https://example.com/hub.txt&loc=chr1:1-100',
    ],
    [
      'a hub with sessionTracks',
      `/?config=none&hubURL=https://example.com/hub.txt&assembly=hubAsm&sessionTracks=${TRACK}`,
    ],
    [
      'two hubs',
      '/?config=none&hubURL=https://a.example/hub.txt,https://b.example/hub.txt',
    ],
    [
      'an empty hubURL, which is no hub rather than a blank one',
      '/?assembly=volvox&loc=ctgA:1-100&hubURL=',
    ],
    [
      'a session spec',
      '/?session=spec-{"views":[{"type":"LinearGenomeView","assembly":"volvox"}]}',
    ],
    [
      'a session spec with every top-level array',
      '/?config=none&session=spec-{"views":[],"sessionTracks":[{"trackId":"t"}],"sessionConnections":[{"connectionId":"c"}],"sessionAssemblies":[{"name":"a"}]}',
    ],
    [
      '&sessionName=',
      '/?assembly=volvox&loc=ctgA:1-100&sessionName=My%20Analysis',
    ],
    [
      'params in the hash fragment rather than the query string',
      '/#config=none&hubURL=https://example.com/hub.txt&assembly=hubAsm&loc=chr1:1-100',
    ],
    [
      'a spec in the hash fragment',
      '/#session=spec-{"views":[{"type":"DotplotView"}]}',
    ],
  ])('on %s', (_name, url) => {
    const { web, core } = bothResolve(url)
    expect(web).toEqual(core)
  })

  // the shorthand is the branch that ranks below the hub in both, so a link
  // carrying both must navigate INSIDE the hub in both rather than replacing it
  test('a hub outranks the shorthand in both', () => {
    const { web, core } = bothResolve(
      '/?config=none&hubURL=https://example.com/hub.txt&assembly=hubAsm&loc=chr1:1-100',
    )
    expect(web).toEqual(core)
    expect(core.sessionConnections).toHaveLength(1)
    expect(core.views).toHaveLength(1)
  })
})

// Where they differ on purpose. Each of these is a link jbrowse-web can open
// and nothing outside it can, so app-core refuses rather than resolving it to
// something subtly different — and the refusal has to name the reason, since it
// is what the person pasting the link reads.
describe('the disagreements are deliberate', () => {
  test('a spec with its own assemblies and no config= loads config.json only in web', () => {
    const { web, core } = bothResolve(
      '/?session=spec-{"views":[],"sessionAssemblies":[{"name":"a"}]}',
    )
    expect(web.configUrl).toBe('http://localhost/config.json')
    expect(core.configUrl).toBeUndefined()
  })

  test.each([
    // the first three hand over a whole session, which parseSessionSnapshotUrl
    // reads instead
    ['a share session', '/?session=share-abc&password=xyz', 'share'],
    ['an encoded session', '/?session=encoded-abc', 'encoded'],
    ['a json session snapshot', '/?session=json-{"session":{}}', 'json'],
    [
      'a local session, which lives in this browser',
      '/?session=local-abc',
      'local',
    ],
  ])('app-core refuses %s as a spec', (_name, url, kind) => {
    setUrl(url)
    expect(() => parseSessionSpecUrl(window.location.href)).toThrow(
      new RegExp(`"${kind}"`),
    )
  })

  test('app-core refuses &extendSession=true, naming the param to remove', () => {
    setUrl('/?assembly=volvox&loc=ctgA:1-100&extendSession=true')
    expect(() => parseSessionSpecUrl(window.location.href)).toThrow(
      /extendSession=true/,
    )
  })

  // ...and jbrowse-web does handle it, by navigating the config's own
  // defaultSession. The asymmetry is the point: app-core builds a spec, and a
  // spec replaces the session rather than navigating one the config supplied.
  test('jbrowse-web handles &extendSession=true by extending the default session', () => {
    setUrl('/?assembly=volvox&loc=ctgA:1-100&extendSession=true')
    expect(createSessionLoaderFromUrl(0).link.type).toBe('extend')
  })

  test.each(['/?config=test_data/volvox/config.json', '/?loc=', '/?assembly='])(
    '%s, a default session in jbrowse-web, is refused with a usable message',
    url => {
      setUrl(url)
      expect(() => parseSessionSpecUrl(window.location.href)).toThrow(
        /no session in it/,
      )
      expect(createSessionLoaderFromUrl(0).link.type).toBe('default')
    },
  )
})

async function bootSnackbar() {
  const loader = SessionLoader.create({
    ...getSnapshot(createSessionLoaderFromUrl(0)),
    configSnapshot: {
      configuration: {
        rpc: { defaultDriver: 'MainThreadRpcDriver' },
        analytics: { enabled: false },
      },
    },
  })
  loader.activate(() => {})
  await when(() => !!loader.pluginManager)
  return loader.pluginManager!.rootModel?.session
}

function appCoreError(url: string) {
  try {
    parseSessionSpecUrl(url)
  } catch (e) {
    return `${e}`
  }
  throw new Error(`app-core accepted ${url}`)
}

describe('a malformed link', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test.each([
    [
      'a spec with no views',
      '/?session=spec-{"sessionConnections":[{"connectionId":"c"}]}',
    ],
    ['a spec that is not JSON', '/?session=spec-{oops'],
    [
      'a session naming no known format beside a view',
      '/?session=abcdefg&assembly=volvox&loc=ctgA:1-100',
    ],
    [
      'sessionTracks that is not JSON',
      '/?assembly=volvox&loc=ctgA:1-100&sessionTracks=[{bad',
    ],
    [
      'sessionTracks that is not a list',
      '/?assembly=volvox&loc=ctgA:1-100&sessionTracks={"a":1}',
    ],
  ])('%s: web reports what app-core reports', async (_name, url) => {
    setUrl(url)
    const expected = appCoreError(window.location.href)
    const { link } = createSessionLoaderFromUrl(0)
    expect(link.type === 'error' && `${link.error}`).toBe(expected)
    const session = await bootSnackbar()
    expect(session).toMatchObject({
      snackbarMessages: [
        expect.objectContaining({
          message: expect.stringContaining(
            expected.replace(/: SyntaxError.*/, ''),
          ),
        }),
      ],
    })
    expect(session).toMatchObject({
      snackbarMessages: [
        expect.objectContaining({
          message: expect.not.stringContaining('..'),
        }),
      ],
    })
  })

  test('sessionTracks that is not JSON beside extendSession falls back to the default session and says so', async () => {
    setUrl(
      '/?extendSession=true&assembly=volvox&loc=ctgA:1-100&sessionTracks=[{bad',
    )
    expect(await bootSnackbar()).toMatchObject({
      snackbarMessages: [
        expect.objectContaining({
          message: expect.stringContaining(
            '"sessionTracks" in that link isn\'t valid JSON',
          ),
        }),
      ],
    })
  })
})
