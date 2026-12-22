import fs from 'node:fs'

import {
  adapterTypesToTrackTypeMap,
  fileNameOf,
  formats,
  matchFormat,
  resolveIndexType,
  sidecarCandidateNames,
  trackTypeForAdapter,
} from '@jbrowse/add-track-core'

import type { AdapterSpec } from '@jbrowse/add-track-core'

interface UriLocation {
  uri: string
  locationType: 'UriLocation'
}

interface LocalPathLocation {
  localPath: string
  locationType: 'LocalPathLocation'
}

export type Location = UriLocation | LocalPathLocation

export interface Adapter {
  type: string
  [key: string]: unknown
}

// the specs that carry a location field, keyed by adapter type, so an explicit
// --adapterType can be resolved back to its file-layout spec
type LocFieldSpec = Extract<AdapterSpec, { locField: string }>

function hasLocField(spec: AdapterSpec): spec is LocFieldSpec {
  return 'locField' in spec
}

const adapterTypeToSpec: Record<string, LocFieldSpec> = {}
for (const { spec } of formats) {
  if (hasLocField(spec) && !adapterTypeToSpec[spec.adapterType]) {
    adapterTypeToSpec[spec.adapterType] = spec
  }
}

// `location` before and after the query of a URL whose path names a known file
function splitQuery(location: string) {
  const at = /^https?:/i.test(location) ? location.search(/[?#]/) : -1
  return at !== -1 && matchFormat(fileNameOf(location))
    ? { base: location.slice(0, at), query: location.slice(at) }
    : { base: location, query: '' }
}

/**
 * The sidecar actually sitting beside `location`, or the conventional name when
 * none of the spellings is there — so a missing index still reports the file
 * that was expected, and `--load` still names it.
 *
 * Probed with `existsSync`, which is false for every candidate of a URL and so
 * leaves a remote track with exactly the conventional guess it had before this
 * existed. A remote `.csi` still wants `--indexFile`.
 *
 * A URL's query follows the index's name as it does the file's, so
 * `x.bam?raw=1` has `x.bam.bai?raw=1`. Where the path names no known file the
 * query may be what does (`get?file=x.bam`), and the suffix goes at the end.
 */
export function siblingSidecar(location: string, suffix: string) {
  const { base, query } = splitQuery(location)
  const candidates = sidecarCandidateNames(base, suffix)
  return candidates.find(c => fs.existsSync(c)) ?? `${candidates[0]}${query}`
}

interface SpecContext {
  location: string
  index?: string
  bed1?: string
  bed2?: string
  makeLocation: (l: string) => Location
}

// builds the adapter object and the list of source files for a spec in one
// place, so the config it writes and the files add-track copies can never drift
function buildFromSpec(
  spec: AdapterSpec,
  { location, index, bed1, bed2, makeLocation }: SpecContext,
): { adapter: Adapter; files: (string | undefined)[] } {
  switch (spec.kind) {
    case 'single':
      return {
        adapter: {
          type: spec.adapterType,
          [spec.locField]: makeLocation(location),
        },
        files: [location],
      }
    case 'indexed': {
      const idx = index || siblingSidecar(location, spec.suffix)
      return {
        adapter: {
          type: spec.adapterType,
          [spec.locField]: makeLocation(location),
          index: {
            location: makeLocation(idx),
            // the type follows the file that was CHOSEN, not the one the user
            // typed, so a detected `.csi` is opened as one
            indexType: resolveIndexType(idx, spec.indexType),
          },
        },
        files: [location, idx],
      }
    }
    case 'sidecar': {
      const sidecars = spec.sidecars.map(s => ({
        field: s.field,
        path: s.fromIndex && index ? index : siblingSidecar(location, s.suffix),
      }))
      return {
        adapter: {
          type: spec.adapterType,
          [spec.locField]: makeLocation(location),
          ...Object.fromEntries(
            sidecars.map(s => [s.field, makeLocation(s.path)]),
          ),
        },
        files: [location, ...sidecars.map(s => s.path)],
      }
    }
    case 'anchors':
      return {
        adapter: {
          type: spec.adapterType,
          [spec.locField]: makeLocation(location),
          bed1Location: bed1 ? makeLocation(bed1) : undefined,
          bed2Location: bed2 ? makeLocation(bed2) : undefined,
        },
        files: [location, bed1, bed2],
      }
    case 'unsupported':
      return { adapter: { type: 'UNSUPPORTED' }, files: [] }
  }
}

export function makeLocationProtocol(protocol: string) {
  return (location: string): Location => {
    if (protocol === 'uri') {
      return { uri: location, locationType: 'UriLocation' }
    }
    if (protocol === 'localPath') {
      return { localPath: location, locationType: 'LocalPathLocation' }
    }
    throw new Error(`invalid protocol ${protocol}`)
  }
}

// resolves the file-layout spec that both the adapter config and the copied
// file set derive from, honoring an explicit --adapterType. `typeOverride` is
// the label to stamp on the adapter when the extension's layout is reused under
// a different adapter type.
function resolveSpec(
  location: string,
  adapterType?: string,
): { spec?: AdapterSpec; typeOverride?: string } {
  const spec = matchFormat(fileNameOf(location))?.spec
  if (adapterType) {
    const known = adapterTypeToSpec[adapterType]
    if (known) {
      // explicit --adapterType resolves back to its known file layout
      return { spec: known }
    } else if (spec) {
      // unknown adapter type on a recognized extension: reuse that extension's
      // file layout (location field + any sidecar/index files) under the new
      // type name, so e.g. --adapterType MyPAFAdapter on a .paf keeps its
      // pafLocation instead of dropping the file. Override with --config if the
      // custom adapter uses a different field.
      return { spec, typeOverride: adapterType }
    } else {
      // custom adapter type on an unrecognized extension: no layout to reuse
      return { typeOverride: adapterType }
    }
  } else {
    return { spec }
  }
}

// derives the track adapter and the raw source files together from one spec, so
// the config written and the files add-track copies can never drift. mapLocation
// turns a raw source path into the location the adapter stores (relative path +
// protocol wrapper); the returned files stay raw for the copy step.
export function guessTrack({
  location,
  index,
  bed1,
  bed2,
  adapterType,
  mapLocation,
}: {
  location: string
  index?: string
  bed1?: string
  bed2?: string
  adapterType?: string
  mapLocation: (l: string) => Location
}): { adapter: Adapter; files: (string | undefined)[] } {
  const { spec, typeOverride } = resolveSpec(location, adapterType)
  if (spec) {
    const { adapter, files } = buildFromSpec(spec, {
      location,
      index,
      bed1,
      bed2,
      makeLocation: mapLocation,
    })
    return {
      adapter: typeOverride ? { ...adapter, type: typeOverride } : adapter,
      files,
    }
  }
  return { adapter: { type: typeOverride ?? 'UNKNOWN' }, files: [] }
}

/** The adapter a file's name says, without looking for its index. */
export function adapterTypeByName(file: string) {
  const spec = matchFormat(fileNameOf(file))?.spec
  return spec && 'adapterType' in spec ? spec.adapterType : undefined
}

export function guessTrackType(adapterType: string, location?: string): string {
  return (
    trackTypeForAdapter(adapterType, location && fileNameOf(location)) ||
    'FeatureTrack'
  )
}

// the synteny adapters are exactly those mapping to a SyntenyTrack, so derive
// the set instead of maintaining a second hand-written list that can drift
export const syntenyAdapterTypes = new Set(
  Object.entries(adapterTypesToTrackTypeMap)
    .filter(([, trackType]) => trackType === 'SyntenyTrack')
    .map(([adapterType]) => adapterType),
)
