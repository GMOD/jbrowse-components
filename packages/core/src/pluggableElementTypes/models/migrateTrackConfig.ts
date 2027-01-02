// Back-compat migration for track config snapshots. Kept out of
// baseTrackConfig.ts so the schema definition stays free of legacy-format
// handling.

import { mergeConfSettings } from '../../configuration/getConf.ts'
import { getConfigurationSchemaMetadata } from '../../configuration/schemaRegistry.ts'
import { liftRetiredSpellings } from '../../configuration/snapshotPreprocess.ts'

import type PluginManager from '../../PluginManager.ts'
import type DisplayType from '../DisplayType.ts'

// #region registry
interface DisplayConfigSnapshot {
  type?: string
  [key: string]: unknown
}
export interface TrackConfigSnapshot {
  displays?: DisplayConfigSnapshot[]
  [key: string]: unknown
}

// A data transform, not a component fold: each callback receives the previous
// callback's rewritten snapshot. The snapshot is already a defensive clone at
// every fire site, so a callback may return a mutated `snap` as well as a new
// object.
declare module '../../PluginManager.ts' {
  interface ExtensionPointRegistry {
    'Core-preProcessTrackConfig': {
      args: TrackConfigSnapshot
      result: TrackConfigSnapshot
    }
  }
}
// #endregion

const isBareEntry = (entry: DisplayConfigSnapshot) =>
  Object.keys(entry).every(k => k === 'type' || k === 'displayId')

/**
 * v4's `showTrack` copied a config entry's keys onto the display it opened, so
 * a display-state prop written in a config, a `posColor` say, drew as one in a
 * session did. The schema declares none of these, and what the entry spells in
 * a slot wins over them.
 */
function liftDisplayState(
  display: DisplayType,
  entry: DisplayConfigSnapshot,
  owner: string,
) {
  const { retiredState, configSchema } = display
  const meta = getConfigurationSchemaMetadata(configSchema)
  const keys = (retiredState?.keys ?? []).filter(
    key =>
      key in entry &&
      !(key in (meta?.definition ?? {})) &&
      !(key in (meta?.retired ?? {})),
  )
  if (!retiredState || keys.length === 0) {
    return entry
  }
  const state = new Set(keys)
  const pick = (wanted: boolean) =>
    Object.fromEntries(
      Object.entries(entry).filter(([key]) => state.has(key) === wanted),
    )
  return mergeConfSettings(
    configSchema,
    retiredState.lift(pick(true), owner),
    pick(false),
  )
}

interface Migrated {
  entry: DisplayConfigSnapshot
  type?: string
  rank: number
}

/**
 * One display entry as the display that draws it now, whether a track config's
 * `displays` or a launch wrote it: a retired type's settings through its
 * `migrate`, then the retired spellings and the display-state props.
 */
export function migrateDisplayEntry(
  pluginManager: PluginManager,
  trackId: unknown,
  entry: DisplayConfigSnapshot,
): Migrated {
  const { type, displayId } = entry
  const display =
    type === undefined
      ? undefined
      : pluginManager.resolveDisplayTypeRecord(type)
  if (!display) {
    return { entry, rank: 0 }
  }
  const retired =
    type === display.name
      ? undefined
      : display.retiredTypes.find(r => r.type === type)
  let next = entry
  if (retired) {
    next = {
      ...(retired.migrate?.(entry) ?? entry),
      type: display.name,
      ...(displayId === undefined
        ? {}
        : {
            displayId:
              displayId === `${String(trackId)}-${type}`
                ? `${String(trackId)}-${display.name}`
                : displayId,
          }),
    }
  }
  const owner = `Track "${String(trackId)}"`
  const meta = getConfigurationSchemaMetadata(display.configSchema)
  return {
    entry: liftDisplayState(
      display,
      meta ? liftRetiredSpellings(meta, next, owner) : next,
      owner,
    ),
    type: display.name,
    rank: isBareEntry(entry) || isBareEntry(next) ? 1 : retired ? 2 : 3,
  }
}

/**
 * Loads each display entry a retired type names as the display it retired
 * into, and rewrites every entry's retired spellings, as each DisplayType's
 * `retiredTypes` and `retiredState` and its config schema's `retired` declare. Runs on the track
 * config before the `Core-preProcessTrackConfig` handlers, which read the
 * current names, and before the display union, which refuses a retired value
 * where a schema's own `preProcessSnapshot` never runs.
 *
 * Entries that collapse onto one type become one: an entry written for this
 * display beats one written for a retired type, a `{ type, displayId }` stub,
 * or a retired entry that loads as one, yields to either, and among equals the
 * first wins. The survivor takes the first one's place and id, so the default
 * display and the references a session holds stay where they were.
 */
export function migrateRetiredDisplays(
  pluginManager: PluginManager,
  snap: TrackConfigSnapshot,
): TrackConfigSnapshot {
  const { displays, trackId } = snap
  if (!Array.isArray(displays) || displays.length === 0) {
    return snap
  }
  const migrated = displays.map(entry =>
    migrateDisplayEntry(pluginManager, trackId, entry),
  )
  if (
    migrated.every(
      (m, i) => m.entry === displays[i] && m.type === displays[i].type,
    ) &&
    new Set(migrated.map(m => m.type)).size === migrated.length
  ) {
    return snap
  }
  const winners = new Map<string, Migrated>()
  for (const m of migrated) {
    const best = m.type === undefined ? undefined : winners.get(m.type)
    if (m.type !== undefined && (!best || m.rank > best.rank)) {
      winners.set(m.type, m)
    }
  }
  const placed = new Set<string>()
  return {
    ...snap,
    displays: migrated.flatMap(m => {
      if (m.type === undefined) {
        return [m.entry]
      }
      if (placed.has(m.type)) {
        return []
      }
      placed.add(m.type)
      const winner = winners.get(m.type)!
      const displayId = m.entry.displayId ?? winner.entry.displayId
      return [
        winner === m || displayId === undefined
          ? winner.entry
          : { ...winner.entry, displayId },
      ]
    }),
  }
}

export interface LegacyDisplaySnapshot {
  type: string
  displayId?: string
  renderer?: { type: string; height?: unknown; [key: string]: unknown }
  [key: string]: unknown
}

// The GPU rewrite removed the per-display `renderer` sub-config (which carried
// color/height/etc.). Old configs still nest those values under `renderer`, so
// lift the renderer's props up onto the display, with `renderer.height`
// becoming the display's `featureHeight`. Also injects the `${trackId}-${type}`
// displayId fallback for displays that predate the identifier.
export function liftLegacyRendererConfig(
  d: LegacyDisplaySnapshot,
  trackId: string,
) {
  const displayId = d.displayId ?? `${trackId}-${d.type}`
  const { renderer, ...rest } = d
  if (renderer) {
    const {
      type: _rendererType,
      height: rendererHeight,
      ...rendererProps
    } = renderer
    return {
      ...rendererProps,
      ...(rendererHeight !== undefined
        ? { featureHeight: rendererHeight }
        : undefined),
      ...rest,
      displayId,
    }
  } else {
    return { ...rest, displayId }
  }
}
