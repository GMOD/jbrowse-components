import {
  getConfigurationSchemaMetadata,
  liftRetiredSpellings,
  mergeConfSettings,
} from '@jbrowse/core/configuration'
import { isPlainObject } from '@jbrowse/core/util'

import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  DisplayEntry,
  DisplayType,
  RetiredDisplayType,
} from '@jbrowse/core/pluggableElementTypes'

/**
 * Loads an old session's display instances as the displays this build
 * registers, reading what each DisplayType declares: a `retiredTypes` entry
 * renames the instance and supplies the settings its old picture needs, and
 * `retiredState` lifts the props an old instance carried that are config slots
 * now. Every display also gets `heightPreConfig`, the per-instance height
 * before `height` was a slot.
 *
 * An instance holds no config, so what it lifts is written into the config it
 * points at: a `sessionTracks` entry in place, or a `trackConfigDeltas` entry
 * for a track whose base is the config.json. Config nodes need nothing here;
 * the track config's own preprocessor loads a retired type wherever one
 * hydrates.
 */

interface Resolved {
  display: DisplayType
  retired?: RetiredDisplayType
}

type Resolve = (type: unknown) => Resolved | undefined

function resolverFor(pluginManager: PluginManager): Resolve {
  const byName = new Map<string, Resolved>()
  for (const display of pluginManager.getDisplayElements()) {
    byName.set(display.name, { display })
    for (const retired of display.retiredTypes) {
      byName.set(retired.type, { display, retired })
    }
  }
  return type => (typeof type === 'string' ? byName.get(type) : undefined)
}

/**
 * Every display-instance key an old session may carry and have honoured, by
 * display type, `*` for any display, so `jbrowse validate` reports one as
 * stale rather than dead.
 */
export function migratedDisplayInstanceKeys(pluginManager: PluginManager) {
  return {
    '*': ['heightPreConfig'],
    ...Object.fromEntries(
      pluginManager
        .getDisplayElements()
        .flatMap(d =>
          d.retiredState ? [[d.name, [...d.retiredState.keys]]] : [],
        ),
    ),
  } as Record<string, string[]>
}

interface ExtractedDisplaySettings {
  trackConfigId: string
  displayId: string
  displayType: string
  settings: DisplayEntry
  implied?: DisplayEntry
}

function migrateDisplay(
  display: Record<string, unknown>,
  trackConfigId: string | undefined,
  resolve: Resolve,
  collected: ExtractedDisplaySettings[],
) {
  const resolved = resolve(display.type)
  if (!resolved) {
    return display
  }
  const { display: displayType, retired } = resolved
  const state = displayType.retiredState
  const shed = ['heightPreConfig', ...(state?.keys ?? [])].filter(
    k => k in display,
  )
  if (!retired && shed.length === 0) {
    if (trackConfigId) {
      collected.push({
        trackConfigId,
        displayId: `${trackConfigId}-${displayType.name}`,
        displayType: displayType.name,
        settings: {},
      })
    }
    return display
  }
  const configuration =
    display.configuration ??
    (trackConfigId && `${trackConfigId}-${displayType.name}`)
  if (typeof configuration !== 'string') {
    return { ...display, type: displayType.name }
  }
  const meta = getConfigurationSchemaMetadata(displayType.configSchema)
  const owner = trackConfigId && `Track "${trackConfigId}"`
  const lifted: DisplayEntry = {
    ...state?.lift(display, owner),
    ...(typeof display.heightPreConfig === 'number' && meta?.definition.height
      ? { height: display.heightPreConfig }
      : {}),
  }
  const migrated = retired?.migrate?.(lifted) ?? lifted
  const settings = meta ? liftRetiredSpellings(meta, migrated, owner) : migrated
  const displayId =
    retired && configuration === `${trackConfigId}-${retired.type}`
      ? `${trackConfigId}-${displayType.name}`
      : configuration
  if (trackConfigId) {
    collected.push({
      trackConfigId,
      displayId,
      displayType: displayType.name,
      settings,
      implied: retired?.migrate?.({}),
    })
  }
  const rest = { ...display }
  for (const key of shed) {
    delete rest[key]
  }
  return { ...rest, type: displayType.name, configuration: displayId }
}

function migrateTrack(
  track: unknown,
  resolve: Resolve,
  collected: ExtractedDisplaySettings[],
): unknown {
  if (!isPlainObject(track) || !Array.isArray(track.displays)) {
    return track
  }
  const trackConfigId =
    typeof track.configuration === 'string' ? track.configuration : undefined
  const displays = track.displays as unknown[]
  const next = displays.map(d =>
    isPlainObject(d) ? migrateDisplay(d, trackConfigId, resolve, collected) : d,
  )
  return next.some((d, i) => d !== displays[i])
    ? { ...track, displays: next }
    : track
}

function migrateView(
  view: Record<string, unknown>,
  resolve: Resolve,
  collected: ExtractedDisplaySettings[],
): Record<string, unknown> {
  let result = view
  const { tracks, views } = view
  if (Array.isArray(tracks)) {
    const next = tracks.map(t => migrateTrack(t, resolve, collected))
    if (next.some((t, i) => t !== tracks[i])) {
      result = { ...result, tracks: next }
    }
  }
  // a synteny view's panels are views of their own
  if (Array.isArray(views)) {
    const next = views.map(v =>
      isPlainObject(v) ? migrateView(v, resolve, collected) : v,
    )
    if (next.some((v, i) => v !== views[i])) {
      result = { ...result, views: next }
    }
  }
  return result
}

// The entry the settings belong to is the one under their id, unless its type
// loads as another display, else the one whose type loads as the same display: a
// session track still spelling the retired type holds it under the retired
// type's id.
function mergeSettingsIntoTrackConfig(
  track: Record<string, unknown>,
  { trackConfigId, displayId, displayType, settings }: ExtractedDisplaySettings,
  resolve: Resolve,
): Record<string, unknown> {
  const list = Array.isArray(track.displays)
    ? (track.displays as unknown[])
    : []
  const index = [
    (d: unknown) =>
      isPlainObject(d) &&
      d.displayId === displayId &&
      (d.type === undefined || resolve(d.type)?.display.name === displayType),
    (d: unknown) =>
      isPlainObject(d) && resolve(d.type)?.display.name === displayType,
  ]
    .map(matches => list.findIndex(matches))
    .find(i => i !== -1)
  // an entry of another type may hold the id
  const freeId = list.some(d => isPlainObject(d) && d.displayId === displayId)
    ? `${trackConfigId}-${displayType}`
    : displayId
  const displays =
    index === undefined
      ? [...list, { type: displayType, displayId: freeId, ...settings }]
      : list.map((d, i) =>
          i === index && isPlainObject(d)
            ? mergeConfSettings(
                resolve(displayType)?.display.configSchema,
                d,
                settings,
              )
            : d,
        )
  return { ...track, displays }
}

function hides(entry: DisplayEntry | undefined, key: string) {
  const part = entry?.[key]
  return isPlainObject(part) && part.show === false
}

function shows(entry: DisplayEntry, key: string) {
  const part = entry[key]
  return isPlainObject(part) && part.show === true
}

function offByDefault(display: DisplayType | undefined, key: string) {
  const part =
    display &&
    getConfigurationSchemaMetadata(display.configSchema)?.definition[key]
  const show = getConfigurationSchemaMetadata(part)?.definition.show
  return isPlainObject(show) && show.defaultValue === false
}

// A track's displays of one type share one config, so a part one of them drew
// stays shown, and reads chained in one stay chained. A retired type among them
// makes the session an older release's, where an instance saying nothing of a
// part drew it unless it is off by default.
function keepShownParts(
  collected: ExtractedDisplaySettings[],
  resolve: Resolve,
) {
  return collected.map(extracted => {
    const { trackConfigId, displayType } = extracted
    const peers = collected.filter(
      p => p.trackConfigId === trackConfigId && p.displayType === displayType,
    )
    const implied = new Set(peers.flatMap(p => Object.keys(p.implied ?? {})))
    const settings = { ...extracted.settings }
    for (const key of Object.keys(settings).filter(k => hides(settings, k))) {
      const silentlyShown =
        implied.has(key) && !offByDefault(resolve(displayType)?.display, key)
      if (
        peers.some(
          p =>
            shows(p.settings, key) ||
            (silentlyShown && !hides(p.settings, key)),
        )
      ) {
        const { show: _, ...rest } = settings[key] as DisplayEntry
        settings[key] = rest
      }
    }
    return {
      ...extracted,
      settings: peers.some(p => p.settings.unit === 'chain')
        ? { ...settings, unit: 'chain' }
        : settings,
    }
  })
}

function applyExtractedSettings(
  snapshot: Record<string, unknown>,
  collected: ExtractedDisplaySettings[],
  resolve: Resolve,
): Record<string, unknown> {
  const extractions = keepShownParts(collected, resolve).filter(
    e => Object.keys(e.settings).length > 0,
  )
  if (extractions.length === 0) {
    return snapshot
  }
  const sessionTracks = Array.isArray(snapshot.sessionTracks)
    ? [...(snapshot.sessionTracks as unknown[])]
    : []
  const sessionTrackIndex = new Map(
    sessionTracks.map((t, i) => [isPlainObject(t) ? t.trackId : undefined, i]),
  )
  const deltas: Record<string, unknown> = isPlainObject(
    snapshot.trackConfigDeltas,
  )
    ? { ...snapshot.trackConfigDeltas }
    : {}
  let sessionTracksChanged = false
  let deltasChanged = false
  for (const extracted of extractions) {
    const { trackConfigId } = extracted
    const index = sessionTrackIndex.get(trackConfigId)
    const sessionTrack = index === undefined ? undefined : sessionTracks[index]
    if (index !== undefined && isPlainObject(sessionTrack)) {
      sessionTracks[index] = mergeSettingsIntoTrackConfig(
        sessionTrack,
        extracted,
        resolve,
      )
      sessionTracksChanged = true
    } else {
      const existing = deltas[trackConfigId]
      deltas[trackConfigId] = mergeSettingsIntoTrackConfig(
        isPlainObject(existing) ? existing : { trackId: trackConfigId },
        extracted,
        resolve,
      )
      deltasChanged = true
    }
  }
  return {
    ...snapshot,
    ...(sessionTracksChanged ? { sessionTracks } : {}),
    ...(deltasChanged ? { trackConfigDeltas: deltas } : {}),
  }
}

/**
 * Returns the snapshot by identity when nothing in it is retired, which is
 * every session this build wrote.
 *
 * An app session holds `views`; a single-view embedded product's session holds
 * one `view`, and a share link written by either reaches both.
 */
export function migrateSessionSnapshot(
  snapshot: Record<string, unknown>,
  pluginManager: PluginManager,
): Record<string, unknown> {
  const { views, view } = snapshot
  const many = Array.isArray(views)
  if (!many && !isPlainObject(view)) {
    return snapshot
  }
  const resolve = resolverFor(pluginManager)
  const collected: ExtractedDisplaySettings[] = []
  let result = snapshot
  if (many) {
    const next = views.map(v =>
      isPlainObject(v) ? migrateView(v, resolve, collected) : v,
    )
    if (next.some((v, i) => v !== views[i])) {
      result = { ...result, views: next }
    }
  }
  if (isPlainObject(view)) {
    const next = migrateView(view, resolve, collected)
    if (next !== view) {
      result = { ...result, view: next }
    }
  }
  return applyExtractedSettings(result, collected, resolve)
}
