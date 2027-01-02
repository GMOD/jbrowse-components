import {
  matchFormat,
  trackTypeForAdapter,
  withSuffix,
} from '@jbrowse/add-track-core'
import { objectHash } from '@jbrowse/core/util'
import { localFileRefusal } from '@jbrowse/core/util/io'
import {
  generateProblemTrackConf,
  generateUnknownTrackConf,
  generateUnsupportedTrackConf,
} from '@jbrowse/core/util/tracks'

import { atPath, resolvePath } from '../location.ts'

import type { Feature, Track } from './types.ts'
import type { AdapterSpec } from '@jbrowse/add-track-core'
import type { FileLocation } from '@jbrowse/core/util/types'

interface Jb2Track {
  trackId: string
  name: string
  description?: string
  category?: string[]
  adapter?: Jb2Adapter
  type?: string
  displays?: { type: string; displayId: string; mark: string }[]
}

interface Jb2Adapter {
  [key: string]: unknown
  type: string
  features?: ReturnType<typeof jb2Feature>[]
  bamLocation?: FileLocation
  cramLocation?: FileLocation
  craiLocation?: FileLocation
  fastaLocation?: FileLocation
  faiLocation?: FileLocation
  gziLocation?: FileLocation
  twoBitLocation?: FileLocation
  bigWigLocation?: FileLocation
  bigBedLocation?: FileLocation
  vcfGzLocation?: FileLocation
  gffLocation?: FileLocation
  gffGzLocation?: FileLocation
  gtfLocation?: FileLocation
  bedLocation?: FileLocation
  bedGzLocation?: FileLocation
  index?: { location: FileLocation; indexType?: string }
  rootUrlTemplate?: FileLocation
}

/**
 * The JBrowse 2 adapter each JBrowse 1 storeClass becomes, keyed by the part
 * after `JBrowse/Store/`. This is the only JBrowse-1-specific knowledge here:
 * which location field an adapter stores its file under, and what it names the
 * index or sidecar beside it, comes from `@jbrowse/add-track-core`'s format
 * table — the one the add-track form and the CLI already read. A hand-written
 * branch per store is what let one of three sequence stores drift into calling
 * its track a `SequenceTrack`, a type JBrowse does not register.
 */
const unindexedFasta = matchFormat('', 'IndexedFastaAdapter')?.unindexed

const STORE_ADAPTERS: Record<string, string | AdapterSpec | undefined> = {
  'SeqFeature/BAM': 'BamAdapter',
  'SeqFeature/CRAM': 'CramAdapter',
  'SeqFeature/NCList': 'NCListAdapter',
  'SeqFeature/BigWig': 'BigWigAdapter',
  BigWig: 'BigWigAdapter',
  'SeqFeature/BigBed': 'BigBedAdapter',
  'SeqFeature/VCFTabix': 'VcfTabixAdapter',
  'SeqFeature/GFF3': 'Gff3Adapter',
  'SeqFeature/GFF3Tabix': 'Gff3TabixAdapter',
  'SeqFeature/GTF': 'GtfAdapter',
  'SeqFeature/BED': 'BedAdapter',
  'SeqFeature/BEDTabix': 'BedTabixAdapter',
  'SeqFeature/TwoBit': 'TwoBitAdapter',
  'SeqFeature/IndexedFasta': 'IndexedFastaAdapter',
  'SeqFeature/BgzipIndexedFasta': 'BgzipFastaAdapter',
  'SeqFeature/UnindexedFasta': unindexedFasta && {
    kind: 'single',
    ...unindexedFasta,
  },
}

// JBrowse 1 stores JBrowse 2 has no adapter for. The value names the format in
// the placeholder track the reader gets instead.
const NO_ADAPTER: Record<string, string> = {
  'SeqFeature/VCFTribble': 'VCFTribble',
  'SeqFeature/StaticChunked': 'StaticChunked',
  'Sequence/StaticChunked': 'StaticChunked',
}

/**
 * `mark` is a slot on LinearWiggleDisplay, not on the track — a track-level
 * one is a key JBrowse does not declare, and is ignored.
 */
function wiggleDisplays(jb1TrackConfig: Track, jb2TrackConfig: Jb2Track) {
  const mark = jb1TrackConfig.type?.endsWith('Density')
    ? 'rect'
    : jb1TrackConfig.type?.endsWith('XYPlot')
      ? 'bar'
      : undefined
  return mark
    ? [
        {
          type: 'LinearWiggleDisplay',
          displayId: `${jb2TrackConfig.trackId}-LinearWiggleDisplay`,
          mark,
        },
      ]
    : undefined
}

/**
 * `dataDir` is the data directory as `fetchJb1` resolved it: each file the
 * track names becomes a location of the same kind, so a local data directory
 * gives local files and a URL one keeps its internet account. A track that
 * cannot be converted is listed as an unsupported one, saying why.
 */
export function convertTrackConfig(
  jb1TrackConfig: Track,
  dataDir: FileLocation,
): Jb2Track {
  try {
    const conf = convertTrack(jb1TrackConfig, dataDir)
    const refusal = localFileRefusal(conf, dataDir)
    if (refusal) {
      throw new Error(refusal)
    }
    return conf
  } catch (e) {
    console.error(e)
    return generateProblemTrackConf(
      text(jb1TrackConfig.key) ?? text(jb1TrackConfig.label) ?? 'unnamed',
      [],
      'Unsupported',
      `${e}`,
    )
  }
}

// a tracks.conf value that looks like a number is read as one
function text(value: unknown) {
  return value ? `${value}` : undefined
}

function convertTrack(jb1TrackConfig: Track, dataDir: FileLocation): Jb2Track {
  const jb2TrackConfig: Jb2Track = {
    trackId: objectHash(jb1TrackConfig),
    name: text(jb1TrackConfig.key) ?? text(jb1TrackConfig.label) ?? 'unnamed',
  }

  const { metadata } = jb1TrackConfig
  const description = text(metadata?.description) ?? text(metadata?.Description)
  if (description) {
    jb2TrackConfig.description = description
  }

  const category = text(jb1TrackConfig.category) ?? text(metadata?.category)
  jb2TrackConfig.category = category ? category.split(/\s*\/\s*/) : []

  const unsupported = (detail: string) =>
    generateUnsupportedTrackConf(
      jb2TrackConfig.name,
      detail,
      jb2TrackConfig.category,
    )

  const { storeClass } = jb1TrackConfig
  if (!jb1TrackConfig.urlTemplate) {
    if (!storeClass?.endsWith('FromConfig')) {
      const trackIdentifier = jb1TrackConfig.key || jb1TrackConfig.label
      console.warn(
        `Could not import JBrowse1 track "${trackIdentifier}" because it does not have a "urlTemplate" or is not a "FromConfig" track`,
      )
      return unsupported(trackIdentifier)
    }
    return generateFromConfigTrackConfig(jb1TrackConfig, jb2TrackConfig)
  }

  const resolve = (urlTemplate: string) => resolvePath(dataDir, urlTemplate)
  const urlTemplate = resolve(jb1TrackConfig.urlTemplate)
  const fileName = urlTemplate.split(/[?#]/)[0]!
  const loc = (path: string) => atPath(dataDir, path)

  const key = storeClass?.replace(/^JBrowse\/Store\//, '')
  const noAdapter = key === undefined ? undefined : NO_ADAPTER[key]
  if (noAdapter) {
    return unsupported(`${noAdapter} (${urlTemplate})`)
  }

  // JBrowse 1 named an override for a sidecar after its own suffix, so `.bai`
  // is `baiUrlTemplate` and `.gzi` is `gziUrlTemplate`
  const named = (suffix: string) =>
    jb1TrackConfig[`${suffix.slice(1)}UrlTemplate`] as string | undefined

  const beside = (suffix: string) => {
    const override = named(suffix)
    return loc(override ? resolve(override) : withSuffix(urlTemplate, suffix))
  }

  const entry =
    key === undefined
      ? undefined
      : typeof STORE_ADAPTERS[key] === 'string'
        ? matchFormat(fileName, STORE_ADAPTERS[key])?.spec
        : STORE_ADAPTERS[key]

  // an unrecognized storeClass, or none, falls back to what the filename says
  const spec = entry ?? matchFormat(fileName)?.spec
  if (!spec || spec.kind === 'unsupported') {
    return spec
      ? unsupported(urlTemplate)
      : generateUnknownTrackConf(
          jb2TrackConfig.name,
          urlTemplate,
          jb2TrackConfig.category,
        )
  }

  const adapter: Jb2Adapter = {
    type: spec.adapterType,
    [spec.locField]: loc(urlTemplate),
  }
  if (spec.kind === 'indexed') {
    const csi = jb1TrackConfig.csiUrlTemplate
    adapter.index =
      !named(spec.suffix) && csi
        ? { location: loc(resolve(csi)), indexType: 'CSI' }
        : { location: beside(spec.suffix) }
  } else if (spec.kind === 'sidecar') {
    for (const { field, suffix } of spec.sidecars) {
      adapter[field] = beside(suffix)
    }
  }
  jb2TrackConfig.adapter = adapter

  jb2TrackConfig.type =
    trackTypeForAdapter(spec.adapterType, fileName) ?? 'FeatureTrack'

  if (jb2TrackConfig.type === 'QuantitativeTrack') {
    jb2TrackConfig.displays = wiggleDisplays(jb1TrackConfig, jb2TrackConfig)
  }

  return jb2TrackConfig
}

function generateFromConfigTrackConfig(
  jb1TrackConfig: Track,
  jb2TrackConfig: Jb2Track,
): Jb2Track {
  const features = (jb1TrackConfig.features ?? []).map(jb2Feature)
  return {
    ...jb2TrackConfig,
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features },
  }
}

function jb2Feature({ seq_id, ...rest }: Feature) {
  return {
    ...rest,
    refName: seq_id,
    uniqueId: `${seq_id}:${rest.start}-${rest.end}:${rest.name ?? ''}`,
  }
}
