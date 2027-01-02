import { existsSync } from 'node:fs'
import path from 'node:path'

import {
  displayDefaultSlots,
  displayDefaultsForTrackType,
} from '@jbrowse/config-validator/displayDefaultKeys'
import { mergeBySlots } from '@jbrowse/config-validator/liftConfig'
import { slotsDeclarePath, suggestKey } from '@jbrowse/config-validator/suggest'
import { syntenyAdapterTypes } from '@jbrowse/launch-args'

import { isRecord } from '../../isRecord.ts'
import { isURL } from '../../types/common.ts'
import { parseCommaSeparatedString } from '../../utils.ts'
import { parseJsonFlag } from './validators.ts'

import type { Track } from '../../base.ts'

// where the config in `configDir` finds `p`: beside itself once a load mode puts
// it there, and otherwise wherever the user pointed. An index not written yet
// goes where its `dataFile` does.
export function mapLocationForFiles({
  p,
  load,
  subDir = '',
  configDir,
  dataFile = p,
}: {
  p: string
  load?: string
  subDir?: string
  configDir: string
  dataFile?: string
}) {
  return !p || !load || isURL(p)
    ? p
    : load === 'inPlace'
      ? inPlaceLocation(p, configDir, existsSync(p) ? p : dataFile)
      : path.posix.join(subDir, path.basename(p))
}

// A relative path naming a file from the working directory, respelt from
// `configDir`. One the config's folder already resolves is kept.
function inPlaceLocation(p: string, configDir: string, file: string) {
  const respell =
    !path.isAbsolute(p) &&
    existsSync(file) &&
    !existsSync(path.resolve(configDir, file))
  return respell
    ? path.relative(configDir, p).split(path.sep).join(path.posix.sep)
    : p
}

type Json = Record<string, unknown>

// Plain objects merge key by key; arrays and scalars in `override` replace.
export function deepMerge<T extends Json>(base: T, override: Json): T {
  const merged: Json = { ...base }
  for (const [key, value] of Object.entries(override)) {
    const existing = merged[key]
    merged[key] =
      isRecord(existing) && isRecord(value) ? deepMerge(existing, value) : value
  }
  return merged as T
}

export function buildTrackConfig({
  trackType,
  trackId,
  name,
  assemblyNames,
  category,
  description,
  configObj = {},
  adapter,
}: {
  trackType: string
  trackId: string
  name: string
  assemblyNames: string
  category?: string
  description?: string
  configObj?: Record<string, unknown>
  adapter: { type: string; [key: string]: unknown }
}): Track {
  return deepMerge(
    {
      type: trackType,
      trackId,
      name,
      adapter,
      category: category ? parseCommaSeparatedString(category) : undefined,
      assemblyNames: parseCommaSeparatedString(assemblyNames),
      description,
    },
    configObj,
  )
}

// Fold the --color / --height convenience flags and any --displayDefaults JSON
// into one displayDefaults object, layered over a displayDefaults already
// present in --config as the app layers them (`mergeBySlots`). Precedence:
// --config < --displayDefaults < typed flags, so the most specific flag a user
// reaches for wins. Returns undefined when nothing was supplied, so the track
// omits displayDefaults entirely.
//
// Takes `trackType` so it can refuse a key none of that track's displays
// declares: expandTrackConfigShorthand drops an unmatched key with a console
// warning, and the command otherwise wrote the dead setting and exited 0.
export function mergeDisplayDefaults({
  configObj,
  color,
  height,
  displayDefaults,
  trackType,
}: {
  configObj?: Record<string, unknown>
  color?: string
  height?: string
  displayDefaults?: string
  trackType: string
}): Record<string, unknown> | undefined {
  const fromJson = displayDefaults
    ? parseJsonFlag(displayDefaults, '--displayDefaults')
    : {}
  const existing = isRecord(configObj?.displayDefaults)
    ? configObj.displayDefaults
    : {}
  const typed: Record<string, unknown> = {}
  if (height !== undefined) {
    const pixels = Number(height)
    if (!(Number.isFinite(pixels) && pixels > 0)) {
      throw new Error(`--height must be a number of pixels, got "${height}"`)
    }
    typed.height = pixels
  }
  const slots = displayDefaultSlots(trackType)
  const merged = mergeBySlots(mergeBySlots(existing, fromJson, slots), typed)
  // the constant replaces the color whole, a field written before it included
  if (color !== undefined) {
    merged.encoding = { ...encodingOf(merged), color: { value: color } }
  }
  if (Object.keys(merged).length === 0) {
    return undefined
  }
  checkDisplayDefaultKeys(merged, trackType)
  return merged
}

function encodingOf(settings: Record<string, unknown>) {
  const { encoding } = settings
  return isRecord(encoding) ? encoding : {}
}

// An unknown track type accepts everything: it is a plugin's, and this manifest
// is only the core plugins'.
//
// The message names the display where the track offers exactly one, and the
// track otherwise: the keys checked are the union over its displays, so
// naming one of several would send the reader to look in the wrong place.
function checkDisplayDefaultKeys(
  merged: Record<string, unknown>,
  trackType: string,
) {
  const { displayTypes, keys, misnamed } =
    displayDefaultsForTrackType(trackType)
  if (keys.length === 0) {
    return
  }
  const unknown = Object.keys(merged).filter(key => !keys.includes(key))
  if (unknown.length > 0) {
    const declarer =
      displayTypes.length === 1 ? displayTypes[0] : `any ${trackType} display`
    throw new Error(
      unknown
        .map(key => {
          const hit = suggestKey(key, keys, misnamed, members =>
            slotsDeclarePath(displayDefaultSlots(trackType), members),
          )
          return `"${key}" is not a setting ${declarer} declares${hit ? `, did you mean ${hit}?` : ''}`
        })
        .join('\n'),
    )
  }
}

export function addSyntenyAssemblyNames(
  adapter: { type: string; [key: string]: unknown },
  assemblyNames?: string,
): { type: string; [key: string]: unknown } {
  if (syntenyAdapterTypes.has(adapter.type)) {
    return {
      ...adapter,
      assemblyNames: parseCommaSeparatedString(assemblyNames),
    }
  }
  return adapter
}
