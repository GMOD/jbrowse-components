// A figure's live link is `?config=…&session=spec-<url-encoded JSON>`. Decoding
// it recovers the exact session spec that produced the screenshot, so anything
// derived from it (the JSON we show, the click-path we describe) is generated
// from the same source of truth as the image and cannot drift from it.

import { pageUrlParams } from '../../../../packages/core/src/util/sessionParam.ts'

export interface SpecTrack {
  trackId: string
  [field: string]: unknown
}

export type SpecTrackEntry = string | SpecTrack

export interface SpecView {
  type?: string
  assembly?: string
  loc?: string
  // a synteny view nests these per level: (SpecTrackEntry | SpecTrackEntry[])[]
  tracks?: (SpecTrackEntry | SpecTrackEntry[])[]
  views?: SpecView[]
  [field: string]: unknown
}

export interface SessionSpec {
  views?: SpecView[]
  sessionTracks?: SpecTrack[]
  [field: string]: unknown
}

export interface DecodedSpec {
  // origin + path of the live instance, e.g. https://jbrowse.org/code/jb2/main/
  base: string
  // the `config=` value as authored: a repo-relative test_data path or an
  // absolute URL to a hosted config
  config: string
  spec: SessionSpec
}

export function decodeSpecUrl(url: string): DecodedSpec | undefined {
  const qIndex = url.search(/[?#]/)
  if (qIndex === -1) {
    return undefined
  }
  const params = new URLSearchParams(url.slice(qIndex + 1))
  const session = params.get('session')
  if (!session?.startsWith('spec-')) {
    return undefined
  }
  try {
    return {
      base: url.slice(0, qIndex),
      config: params.get('config') ?? '',
      spec: JSON.parse(session.slice('spec-'.length)) as SessionSpec,
    }
  } catch {
    // a non-spec session (share link, encoded snapshot) has nothing to explain
    return undefined
  }
}

// A live link's `config` resolved against the app it opens, which names the
// hosted copy of a `test_data/` config the link carries relative
export function specConfigUrl(link: string) {
  try {
    const config = pageUrlParams(new URL(link)).get('config')
    return config ? new URL(config, link).href : undefined
  } catch {
    return undefined
  }
}

export function specTrackId(entry: SpecTrackEntry): string {
  return typeof entry === 'string' ? entry : entry.trackId
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The settings a track entry carries beyond its identity — every one of these is
// a UI control the reader would otherwise have to find by hand.
//
// A spec may write those settings inline on the track entry or nested under
// `displaySnapshot`; both forms reach the same display. Flattening the nested
// one here mirrors `normalizeTrackInit` in core (packages/core/src/util/
// tracks.ts), down to its precedence — an explicit `displaySnapshot` key wins
// over an inline key of the same name. Without this the whole snapshot is one
// opaque leaf, so every setting inside it reads as a gap even when the field
// already has a click-path, and the two spellings of one figure describe
// themselves differently.
//
// A graph track's `pane` is flattened the same way: its keys are the graph's
// settings, each one a control of its own. So is each band object of the
// alignments, MAF and variant displays (`coverage`, `junctions`,
// `variants`, ...), the feature display's `transcripts` and a row display's
// `axis`, to one entry per member under its dotted path, `coverage.show`. An `encoding` object, the display's or a band's, gives one
// entry per channel, `encoding.color` and `readConnections.encoding.strokeWidth`. A
// `filter` list stays one entry, which its recipe reads entry by entry.
export function specTrackSettings(entry: SpecTrackEntry): [string, unknown][] {
  if (typeof entry === 'string') {
    return []
  }
  const { trackId, displaySnapshot, ...inline } = entry
  const { pane, ...display } = {
    ...inline,
    ...(isPlainObject(displaySnapshot) ? displaySnapshot : {}),
  }
  return Object.entries({
    ...display,
    ...(isPlainObject(pane) ? pane : {}),
  }).flatMap(([key, value]) => settingEntries(key, value))
}

/** A display settings object as the per-field walk reads it. */
export function flatSettings(settings: Record<string, unknown>) {
  return Object.entries(settings).flatMap(([key, value]) =>
    settingEntries(key, value),
  )
}

function settingEntries(key: string, value: unknown): [string, unknown][] {
  return key === 'encoding' && isPlainObject(value)
    ? channelEntries(key, value)
    : key === 'rows' && isPlainObject(value)
    ? rowsEntries(value)
    : BAND_OBJECTS.has(key) && isPlainObject(value)
    ? bandEntries(key, value)
    : [[key, value]]
}

// The row axis's members, the row height and the row colors are menu rows of
// their own; the rest of `rows` is the arrangement its one step reads.
function rowsEntries(rows: Record<string, unknown>): [string, unknown][] {
  const { axis, step, color, colors, ...arrangement } = rows
  const members = { step, color, colors }
  return [
    ...(Object.keys(arrangement).length > 0
      ? [['rows', arrangement] as [string, unknown]]
      : []),
    ...Object.entries(members).flatMap(([member, value]): [string, unknown][] =>
      value === undefined ? [] : [[`rows.${member}`, value]],
    ),
    ...(isPlainObject(axis)
      ? Object.entries(axis).map(
          ([member, value]): [string, unknown] => [`rows.axis.${member}`, value],
        )
      : []),
  ]
}

function channelEntries(
  prefix: string,
  encoding: Record<string, unknown>,
): [string, unknown][] {
  return Object.entries(encoding).map(([channel, value]) => [
    `${prefix}.${channel}`,
    value,
  ])
}

/**
 * A view's settings as the per-field walk reads them: one per channel, and a
 * graph view's `spec` as a track's settings are.
 */
export function viewSettingEntries(view: Record<string, unknown>) {
  return Object.entries(view).flatMap(([key, value]): [string, unknown][] =>
    key === 'encoding' && isPlainObject(value)
      ? channelEntries(key, value)
      : key === 'spec' && isPlainObject(value)
        ? flatSettings(value)
        : [[key, value]],
  )
}

/** The inverse of `flatSettings`, for a predicate the plugin owns. */
export function nestedSettings(entries: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  const band = (name: string) => {
    const held = out[name]
    return isPlainObject(held) ? held : (out[name] = {}) as Record<string, unknown>
  }
  for (const [key, value] of Object.entries(entries)) {
    const [head = key, ...path] = key.split('.')
    if (key === 'readConnections' && typeof value === 'string') {
      Object.assign(
        band(key),
        value === 'off'
          ? { show: false }
          : { show: true, mark: value === 'cloud' ? 'rule' : 'link' },
      )
    } else if (path.length === 0) {
      // a copy, which a later dotted member is written into rather than the
      // caller's object
      out[key] = isPlainObject(value)
        ? { ...value, ...(isPlainObject(out[key]) ? out[key] : {}) }
        : value
    } else {
      let node = band(head)
      for (const segment of path.slice(0, -1)) {
        node = isPlainObject(node[segment])
          ? (node[segment])
          : (node[segment] = {})
      }
      node[path.at(-1)!] = value
    }
  }
  return out
}

const BAND_OBJECTS = new Set([
  'coverage',
  'pileup',
  'junctions',
  'readConnections',
  'conservation',
  'alignments',
  'legend',
  'ribbons',
  'data',
  'axis',
  'genotypes',
  'connectors',
  'layout',
  'nodes',
  'bubbles',
  'genes',
  'deletions',
  'sites',
  'paths',
  'transcripts',
])

// A band's `show` and `mark` are the "Per-read arcs" and "Read cloud" checkboxes,
// which tick one at a time, so they come out as one `readConnections` entry.
function bandEntries(
  band: string,
  members: Record<string, unknown>,
): [string, unknown][] {
  const { show, mark, ...rest } = members
  // The checkboxes are the menu's words: a `rule` is the read cloud,
  // a `link` (the default) the arcs.
  const markType = isPlainObject(mark) ? mark.type : mark
  const drawn: [string, unknown][] =
    band === 'readConnections' && show !== undefined
      ? [[band, show === true ? (markType === 'rule' ? 'cloud' : 'arc') : 'off']]
      : [
          ...(show !== undefined
            ? [[`${band}.show`, show] as [string, unknown]]
            : []),
          ...(mark !== undefined
            ? [[`${band}.mark`, mark] as [string, unknown]]
            : []),
        ]
  return [
    ...drawn,
    ...Object.entries(rest).flatMap(([member, value]): [string, unknown][] =>
      member === 'encoding' && isPlainObject(value)
        ? channelEntries(`${band}.encoding`, value)
        : [[`${band}.${member}`, value]],
    ),
  ]
}

// The display a track entry names, when it names one — inline as `type` or
// inside `displaySnapshot`, the nested one winning for the same reason
// specTrackSettings flattens that way.
export function specDisplayType(entry: SpecTrackEntry): string | undefined {
  if (typeof entry === 'string') {
    return undefined
  }
  const nested = isPlainObject(entry.displaySnapshot)
    ? entry.displaySnapshot.type
    : undefined
  if (typeof nested === 'string') {
    return nested
  }
  return typeof entry.type === 'string' ? entry.type : undefined
}

// A synteny view nests its tracks one level deeper — `tracks: [[trackId]]`, one
// row per pair of adjacent views — so flatten before treating entries as tracks
// (indexing an array as an object otherwise yields "0" as a field name).
export function specTracks(view: SpecView): SpecTrackEntry[] {
  return (view.tracks ?? []).flatMap(entry =>
    Array.isArray(entry) ? entry : [entry],
  )
}

// Every track a view opens, its rows' included.
export function openedTrackIds(view: SpecView): string[] {
  return [
    ...specTracks(view).map(specTrackId),
    ...(view.views ?? []).flatMap(openedTrackIds),
  ]
}
