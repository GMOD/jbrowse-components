// v4.3.0's synteny `colorBy` modes and the field each paints now; `default`
// paints no field
const V4_FIELDS: Record<string, string | undefined> = {
  default: undefined,
  strand: 'strand',
  query: 'query',
  identity: 'identity',
  meanQueryIdentity: 'identity',
  mappingQuality: 'mapq',
}

type Snap = Record<string, unknown>

function isSnap(value: unknown): value is Snap {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// `channel` under `encoding`, unless the snapshot already writes one
function withChannel(snap: Snap, channel: string, value: unknown) {
  const encoding = isSnap(snap.encoding) ? snap.encoding : {}
  return value === undefined || encoding[channel] !== undefined
    ? snap
    : { ...snap, encoding: { ...encoding, [channel]: value } }
}

function liftColorBy(snap: Snap) {
  if (!('colorBy' in snap)) {
    return snap
  }
  const { colorBy, ...rest } = snap
  const field = typeof colorBy === 'string' ? V4_FIELDS[colorBy] : undefined
  return withChannel(rest, 'color', field === undefined ? undefined : { field })
}

// `alpha` is the constant of `encoding.opacity`
function liftAlpha(snap: Snap) {
  if (!('alpha' in snap)) {
    return snap
  }
  const { alpha, ...rest } = snap
  return withChannel(
    rest,
    'opacity',
    typeof alpha === 'number' ? alpha : undefined,
  )
}

// `minAlignmentLength` is a `filter` lower bound on `length`. On the view itself it is
// the betas' spelling, lifted while the hosted demo configs still carry it.
function liftMinLength(snap: Snap) {
  if (!('minAlignmentLength' in snap)) {
    return snap
  }
  const { minAlignmentLength, ...rest } = snap
  return {
    ...rest,
    filter:
      rest.filter ??
      (typeof minAlignmentLength === 'number'
        ? [{ field: 'length', gte: minAlignmentLength }]
        : undefined),
  }
}

function dropTrackSelectorType(snap: Snap) {
  const { trackSelectorType, ...rest } = snap
  return 'trackSelectorType' in snap ? rest : snap
}

function liftIndels(snap: Snap) {
  if (!('drawCigar' in snap)) {
    return snap
  }
  const { drawCigar, ...rest } = snap
  return rest.indels !== undefined || drawCigar !== false
    ? rest
    : { ...rest, indels: { show: false } }
}

// A read-vs-reference view's own track configs, which v4.3.0 listed on the view
// and its tracks named by id; each rides on its track now (ADR-084)
function liftViewTrackConfigs(snap: Snap) {
  if (!('viewTrackConfigs' in snap)) {
    return snap
  }
  const { viewTrackConfigs, ...rest } = snap
  const byId = new Map(
    (Array.isArray(viewTrackConfigs) ? viewTrackConfigs : [])
      .filter(isSnap)
      .map(conf => [conf.trackId, conf]),
  )
  const withConfigs = (tracks: unknown[]) =>
    tracks.map(track => {
      const conf = isSnap(track) ? byId.get(track.configuration) : undefined
      return isSnap(track) && conf ? { ...track, configuration: conf } : track
    })
  return {
    ...rest,
    ...(Array.isArray(rest.tracks) ? { tracks: withConfigs(rest.tracks) } : {}),
    ...(Array.isArray(rest.levels)
      ? {
          levels: rest.levels.map((level: unknown) =>
            isSnap(level) && Array.isArray(level.tracks)
              ? { ...level, tracks: withConfigs(level.tracks) }
              : level,
          ),
        }
      : {}),
  }
}

// the displays a v4.3.0 session held these settings on: each level's tracks on
// a linear synteny view, the view's own tracks on a dotplot
function displaySnapshots(snap: Snap) {
  const levels = Array.isArray(snap.levels) ? snap.levels : []
  const tracks = [
    ...levels.flatMap(level =>
      isSnap(level) && Array.isArray(level.tracks) ? level.tracks : [],
    ),
    ...(Array.isArray(snap.tracks) ? snap.tracks : []),
  ]
  return tracks.flatMap(track =>
    isSnap(track) && Array.isArray(track.displays)
      ? track.displays.filter(isSnap)
      : [],
  )
}

const DISPLAY_SETTINGS = ['colorBy', 'alpha', 'minAlignmentLength'] as const

/**
 * #api
 * The view keys `liftSyntenyViewSettings` converts or drops, which the linear
 * synteny and dotplot views name as their launch keys' `passThrough` so a
 * validator accepts them.
 */
export const LIFTED_VIEW_KEYS = [
  'colorBy',
  'alpha',
  'drawCigar',
  'trackSelectorType',
  'viewTrackConfigs',
] as const

/**
 * #api
 * The display keys `liftSyntenyViewSettings` moves onto the view, by display
 * type, for a validator reading a v4.3.0 session.
 */
export const LIFTED_DISPLAY_KEYS: Record<string, readonly string[]> = {
  LinearSyntenyDisplay: DISPLAY_SETTINGS,
  DotplotDisplay: DISPLAY_SETTINGS,
}

function liftDisplaySettings(snap: Snap) {
  const displays = displaySnapshots(snap)
  const lifted = Object.fromEntries(
    DISPLAY_SETTINGS.flatMap(key => {
      const display = displays.find(d => d[key] !== undefined)
      return display && snap[key] === undefined ? [[key, display[key]]] : []
    }),
  )
  return Object.keys(lifted).length > 0 ? { ...lifted, ...snap } : snap
}

/**
 * #api
 * A linear synteny or dotplot view snapshot's v4.3.0 settings, lifted onto the
 * view: `colorBy` (a mode string), `alpha` and `minAlignmentLength` sat on each
 * synteny display, and land as `encoding.color`, `encoding.opacity` and a
 * `filter` predicate on `length`.
 * An older genomes-portal launch link puts the mode string on the view
 * itself, which lifts the same way. The dotplot's own `drawCigar` lands as
 * the `indels` part. `trackSelectorType`, which every v2.10–v4.3.0 view saved
 * and nothing read, drops. A read-vs-reference view's `viewTrackConfigs` move
 * onto the tracks that name them.
 */
export function liftSyntenyViewSettings(snap: Snap | undefined) {
  return snap
    ? dropTrackSelectorType(
        liftIndels(
          liftMinLength(
            liftAlpha(
              liftColorBy(liftDisplaySettings(liftViewTrackConfigs(snap))),
            ),
          ),
        ),
      )
    : snap
}
