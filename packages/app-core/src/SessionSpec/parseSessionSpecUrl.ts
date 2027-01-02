import {
  isObject,
  sessionParamKind,
  sessionParamPayload,
} from '@jbrowse/core/util'
import { parseProtocolUrl } from '@jbrowse/core/util/jbrowseProtocol'

import { readAllQueryParams } from '../queryParams.ts'
import {
  buildLgvInitFromParams,
  hubConnectionSpec,
  readHubUrlParam,
} from './lgvUrlInit.ts'

import type { LgvUrlInit } from './lgvUrlInit.ts'
import type { SessionSpec } from './loadSessionSpec.ts'
import type { ViewSpec } from './types.ts'

// Reads a JBrowse Web URL (the kind the website's figure links and the share
// button hand out). readLinkSession says what session it asks for: jbrowse-web
// calls it on its own address bar, and the parse* readers below call it for a
// link Desktop was handed, whole or inside a `jbrowse://` one.

export interface ParsedSessionSpec {
  // absolute, or undefined when the session needs no config
  configUrl?: string
  spec: Omit<SessionSpec, 'sessionName'>
  sessionName?: string
  // what the link asked for that the spec cannot carry, for the caller to show
  // on the session it opens
  notice?: string
  // the first `&hubURL=`, which names the session
  hubUrl?: string
  // the JBrowse Web page the link points at, which the spec's relative files are
  // relative to
  pageUrl: string
}

// A `jbrowse://open?url=<web link>` wrapper carries a JBrowse Web url for
// Desktop's protocol handler to unwrap. Every page that offers an "Open in
// Desktop" button puts that link right next to the plain web one — the docs'
// figure dialogs, genomes.jbrowse.org — so the link someone copies and pastes
// into "Open JBrowse Web link..." is as often this as the url inside it. It
// parses as a perfectly good URL whose query has no `session`, which reported
// "that link has no session in it" about a link that does. Unwrap it instead,
// with the parser Desktop's protocol handler uses.
function unwrapProtocolUrl(url: URL) {
  const inner = parseProtocolUrl(url.href)
  return inner ? new URL(inner) : url
}

// A relative config (e.g. `test_data/volvox/config.json`) is served by the
// instance the link points at, so it resolves there. `config=none` is
// jbrowse-web's "load no config at all" sentinel (loadBoot), not a path.
function resolveConfig(config: string | undefined, url: URL) {
  return config && config !== 'none'
    ? new URL(config, url.href).href
    : undefined
}

/** The session a link asks for, one of these whatever else it carries */
export type LinkSession =
  | {
      type: 'spec'
      spec: SessionSpec
      // what the link asked for that the spec cannot carry, shown on the
      // session it opens
      notice?: string
      // the first `&hubURL=`, which names the session
      hubUrl?: string
    }
  // the `session=` value, prefix included, of a session the link hands over
  // whole: carried in it (`encoded-`, `json-`) or stored behind it (`share-`)
  | { type: 'imported'; session: string }
  // a session saved in the browser that made the link
  | { type: 'local'; id: string }
  // the config's defaultSession with the link's params layered onto it
  | {
      type: 'extend'
      init: LgvUrlInit
      sessionTracks?: Record<string, unknown>[]
    }
  // the config's defaultSession, and what the link asked for that it lacks
  | { type: 'default'; notice?: string }
  | { type: 'error'; error: unknown }

/**
 * Reads the session a link asks for, in the order the "Launch precedence"
 * section of website/docs/urlparams.md gives. A malformed link is an `error`
 * rather than a throw.
 */
export function readLinkSession(params: URLSearchParams): LinkSession {
  try {
    const session = params.get('session')
    return session ? readSessionParam(session) : readShorthand(params)
  } catch (error) {
    return { type: 'error', error }
  }
}

function readSessionParam(session: string): LinkSession {
  const kind = sessionParamKind(session)
  const payload = sessionParamPayload(session)
  if (!kind) {
    throw new Error(`Unrecognized URL session format: "${session}"`)
  }
  return kind === 'spec'
    ? { type: 'spec', spec: parseSessionSpec(payload) }
    : kind === 'local'
      ? { type: 'local', id: payload }
      : { type: 'imported', session }
}

function readShorthand(params: URLSearchParams): LinkSession {
  const init = buildLgvInitFromParams(params)
  const hubURL = readHubUrlParam(params.get('hubURL') ?? undefined)
  // a hub brings its own assemblies and tracks, so the rest of the link
  // navigates inside it
  if (hubURL.length) {
    return {
      type: 'spec',
      ...hubLinkSpec(hubURL, init, readSessionTracks(params)),
    }
  }
  if (params.get('extendSession') === 'true') {
    const sessionTracks = readSessionTracks(params)
    return Object.keys(init).length || sessionTracks?.length
      ? { type: 'extend', init, sessionTracks }
      : { type: 'default' }
  }
  // the rest of the shorthand only modifies a view, so none of it opens one
  return init.loc || init.assembly
    ? {
        type: 'spec',
        spec: {
          sessionTracks: readSessionTracks(params),
          views: [lgvSpec(init)],
        },
      }
    : { type: 'default', notice: unappliedParamsNotice(init, params) }
}

function unappliedParamsNotice(
  { tracks, regions, highlight, nav, tracklist }: LgvUrlInit,
  params: URLSearchParams,
) {
  const unapplied = Object.entries({
    tracks,
    regions,
    highlight,
    nav: nav === false,
    tracklist,
    sessionTracks: params.get('sessionTracks'),
  }).flatMap(([key, asked]) => (asked ? [`&${key}=`] : []))
  return unapplied.length
    ? `${unapplied.join(', ')} in this link needs &assembly= or &loc= to open a view with, or &extendSession=true to apply to the default session, so the default session was opened without it.`
    : undefined
}

/**
 * The spec a `&hubURL=` link describes. A track hub is a session connection;
 * `&sessionTracks=` registers beside it, so `&tracks=` can name one.
 *
 * The rest of the shorthand becomes a view only with an assembly. The launcher
 * resolves everything against one, and a hub's assemblies are genome ids only
 * the hub carries, so `&loc=` alone has nothing to launch against. An empty
 * `views` is what makes loadSessionSpec register the connection non-silently,
 * so the hub opens at its own defaultPos — the best guess available without a
 * name — and the notice says why the link's params were not applied.
 * loadLinkSpec names the session after `hubUrl`, the link's first hub.
 */
export function hubLinkSpec(
  hubURL: string[],
  init: Omit<ViewSpec, 'type'>,
  sessionTracks?: Record<string, unknown>[],
) {
  const carried = Object.keys(init).map(key => `&${key}=`)
  return {
    spec: {
      sessionConnections: hubURL.map(hubConnectionSpec),
      sessionTracks,
      views: init.assembly ? [lgvSpec(init)] : [],
    },
    notice:
      !init.assembly && carried.length
        ? `${carried.join(', ')} alongside &hubURL= also needs &assembly=, naming one of the hub genomes; the hub was opened at its own default location.`
        : undefined,
    hubUrl: hubURL[0],
  }
}

// The init keys are LGV `InitState` ones the LaunchView-LinearGenomeView
// extension point partitions for itself; ViewSpec carries only what every view
// type has, which is why this spreads rather than naming them.
function lgvSpec(init: Omit<ViewSpec, 'type'>): ViewSpec {
  return { type: 'LinearGenomeView', ...init }
}

function readSessionTracks(params: URLSearchParams) {
  return parseSessionTracks(params.get('sessionTracks') ?? undefined)
}

function isTrackConfigList(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value)
}

/**
 * A link's `&sessionTracks=` value: track configs the link's views can then
 * name by id
 */
export function parseSessionTracks(sessionTracks: string | undefined) {
  if (!sessionTracks) {
    return undefined
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(sessionTracks)
  } catch (e) {
    throw new Error(`The "sessionTracks" in that link isn't valid JSON: ${e}`, {
      cause: e,
    })
  }
  if (!isTrackConfigList(parsed)) {
    throw new Error(
      'The "sessionTracks" in that link is not a list of track configurations.',
    )
  }
  return parsed
}

// `views: []` is legitimate and deliberate — it opens a session showing the
// import form (several docs figures are exactly that). Only a spec with no views
// *key* is malformed, and would otherwise build an empty session that reads as a
// silent failure.
function isSessionSpec(value: unknown): value is SessionSpec {
  return isObject(value) && Array.isArray(value.views)
}

/** The JSON after a link's `session=spec-` */
export function parseSessionSpec(payload: string) {
  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch (e) {
    throw new Error(`The session spec in that link isn't valid JSON: ${e}`, {
      cause: e,
    })
  }
  if (!isSessionSpec(parsed)) {
    throw new Error(
      'The session spec in that link has no "views" list, so there is nothing to open.',
    )
  }
  return parsed
}

export interface ParsedSessionSnapshotUrl {
  configUrl: string
  /** the `session=` value as it is in the link, prefix included, undecoded */
  session: string
  /** a `share-` link's key; the share service never sees it */
  password?: string
  sessionName?: string
  /** the JBrowse Web page the link points at, which a relative shareURL is relative to */
  pageUrl: string
}

/**
 * The session snapshot a link hands over whole — carried in it (`encoded-…`,
 * `json-…`) or stored by the share service under the id it names (`share-…`) —
 * with the config it applies to. Undefined for any other link.
 *
 * A link with no `config=` means the instance's own `config.json`, as it does
 * to the JBrowse Web page the link points at. A snapshot names assemblies and
 * tracks by id and holds none of them, so there is always a config to fetch.
 */
export function parseSessionSnapshotUrl(
  input: string,
): ParsedSessionSnapshotUrl | undefined {
  let url: URL
  try {
    url = unwrapProtocolUrl(new URL(input.trim()))
  } catch {
    return undefined
  }
  const params = readAllQueryParams(url)
  const link = readLinkSession(params)
  return link.type === 'imported'
    ? {
        configUrl: new URL(params.get('config') ?? 'config.json', url.href)
          .href,
        session: link.session,
        password: params.get('password') ?? undefined,
        sessionName: params.get('sessionName') ?? undefined,
        pageUrl: url.href,
      }
    : undefined
}

export interface ParsedConfigUrl {
  configUrl: string
  sessionName?: string
  /** what the link asked for that the config's session cannot take */
  notice?: string
}

/**
 * The config a link opens when it asks for no session of its own: a url whose
 * path ends in .json is one itself (a hub's config.json, or a
 * genomes.jbrowse.org per-assembly file), and a JBrowse Web link naming only
 * `config=` opens that config's defaultSession, as web does. Undefined for any
 * other link.
 */
export function parseConfigUrl(input: string): ParsedConfigUrl | undefined {
  let url: URL
  try {
    url = unwrapProtocolUrl(new URL(input.trim()))
  } catch {
    return undefined
  }
  const params = readAllQueryParams(url)
  const link = readLinkSession(params)
  const configUrl = url.pathname.endsWith('.json')
    ? url.href
    : resolveConfig(params.get('config') ?? undefined, url)
  return link.type === 'default' && configUrl
    ? {
        configUrl,
        sessionName: params.get('sessionName') ?? undefined,
        notice: link.notice,
      }
    : undefined
}

/**
 * The session spec a link carries or its shorthand describes, and the config it
 * opens on. With no `config=` that is the instance's own `config.json`, as in
 * web, except for a spec that brings its own assemblies. Throws for any other
 * link, saying why.
 */
export function parseSessionSpecUrl(input: string): ParsedSessionSpec {
  let url: URL
  try {
    url = unwrapProtocolUrl(new URL(input.trim()))
  } catch {
    throw new Error(`Not a URL: ${input}`)
  }

  const params = readAllQueryParams(url)
  const link = readLinkSession(params)
  if (link.type !== 'spec') {
    throw specRefusal(link)
  }
  const { spec, notice, hubUrl } = link
  return {
    configUrl: resolveConfig(
      params.get('config') ||
        (spec.sessionAssemblies?.length ? undefined : 'config.json'),
      url,
    ),
    spec,
    notice,
    hubUrl,
    sessionName: params.get('sessionName') ?? undefined,
    pageUrl: url.href,
  }
}

function specRefusal(link: Exclude<LinkSession, { type: 'spec' }>) {
  switch (link.type) {
    case 'error':
      return link.error
    case 'local':
      return new Error(
        'This is a "local" session link, which names a session saved in the browser that made it, so only that browser can open it. Session-spec links (&session=spec-...) work here.',
      )
    case 'imported':
      return new Error(
        `This "${sessionParamKind(link.session)}" link hands over a whole session, not a session spec.`,
      )
    // a spec replaces the session rather than navigating one the config
    // supplies, so opening the view alone would drop the default session's
    // curated tracks without saying so
    case 'extend':
      return new Error(
        `That link uses "&extendSession=true", which layers what it asks for onto a defaultSession that only the JBrowse Web instance it points at can supply.${
          link.init.loc || link.init.assembly
            ? ' Remove that parameter to open just the view the link describes.'
            : ''
        }`,
      )
    case 'default':
      return new Error(
        'That link has no session in it. Copy a JBrowse Web link that contains "&session=spec-...", or one with "&assembly=" and "&loc=".',
      )
  }
}
