import { withSuffix } from '@jbrowse/add-track-core'
import { objectHash } from '@jbrowse/core/util'
import {
  generateProblemTrackConf,
  generateUnknownTrackConf,
} from '@jbrowse/core/util/tracks'

import { htmlLink, htmlPage, hubBaseUrl, makeLoc } from './util.ts'

import type { HubLocation } from './util.ts'
import type { RaStanza, TrackDbFile } from '@gmod/ucsc-hub'

// stanzas that only group other tracks; never emitted as tracks themselves. A
// `view` stanza groups too, but only by being named as a parent: ENCODE's
// integrative hub also sets `view` on every data track
const parentTrackKeys = new Set(['superTrack', 'compositeTrack', 'container'])

// a track's container name, dropping the trailing `on`/`off` visibility flag
function parentName(stanza: RaStanza | undefined) {
  return stanza?.data.parent?.split(/\s+/)[0]
}

// the container stanzas above a track, root-first, for building its folder path.
// `seen` guards against a malformed hub whose parent links form a cycle
function ancestorStanzas(trackDb: TrackDbFile, trackName: string) {
  const ancestors: RaStanza[] = []
  const seen = new Set([trackName])
  let name = parentName(trackDb.data[trackName])
  while (name && !seen.has(name)) {
    seen.add(name)
    const stanza = trackDb.data[name]
    if (stanza) {
      ancestors.push(stanza)
    }
    name = parentName(stanza)
  }
  return ancestors.reverse()
}

function spaced(text: string) {
  return text.replaceAll('_', ' ')
}

/**
 * A track's subgroups as metadata: its `subGroups view=Signal cell=K562`
 * against the composite's `subGroupN cell Cell_Line K562=K562 …` definitions,
 * as `{ 'Cell Line': 'K562' }`, with UCSC's underscores read as spaces.
 */
export function subGroupMetadata(settings: Record<string, string>) {
  const definitions = new Map(
    Object.entries(settings)
      .filter(([key]) => /^subGroup\d+$/.test(key))
      .map(([, value]) => {
        const [name = '', title = name, ...tags] = value.trim().split(/\s+/)
        const labels = new Map(
          tags.map(tag => {
            const [id = '', label = id] = tag.split('=')
            return [id, spaced(label)]
          }),
        )
        return [name, { title: spaced(title), labels }] as const
      }),
  )
  return Object.fromEntries(
    (settings.subGroups ?? '')
      .trim()
      .split(/\s+/)
      .flatMap(pair => {
        const [name = '', id = ''] = pair.split('=')
        const definition = definitions.get(name)
        return definition && id
          ? [[definition.title, definition.labels.get(id) ?? spaced(id)]]
          : []
      }),
  )
}

export function generateTracks({
  trackDb,
  trackDbLoc,
  assemblyName,
}: {
  trackDb: TrackDbFile
  trackDbLoc: HubLocation
  assemblyName: string
}) {
  // a track's `html` description page, like its `bigDataUrl`, is relative to the
  // trackDb file, so both resolve against the same base
  const trackDbBaseUrl = hubBaseUrl(trackDbLoc)
  const parents = new Set(
    Object.values(trackDb.data).map(stanza => parentName(stanza)),
  )
  const leaves = Object.entries(trackDb.data).filter(
    ([trackName, track]) =>
      !parents.has(trackName) &&
      !Object.keys(track.data).some(k => parentTrackKeys.has(k)),
  )
  const searchedTrack = searchedTrackName(trackDb, leaves)
  return leaves
    .map(([trackName, track]) => {
      // the track's own settings over those it inherits from its containers
      const settings = trackDb.settings(trackName)
      // folder path: the UCSC track `group` (broadest), then each ancestor
      // container's shortLabel root-first
      const category = [
        settings.group,
        ...ancestorStanzas(trackDb, trackName).map(p => p.data.shortLabel),
      ].filter((f): f is string => !!f)
      return {
        metadata: {
          ...track.data,
          ...(track.data.html
            ? { html: htmlLink(track.data.html, trackDbBaseUrl) }
            : {}),
        },
        html: settings.html,
        subGroups: subGroupMetadata(settings),
        category,
        ...makeTrackConfig({
          settings,
          // UCSC inherits every setting but this one
          description: track.data.longLabel,
          category,
          trackDbLoc,
          searched: trackName === searchedTrack,
        }),
      }
    })
    .map(({ metadata, html, subGroups, ...r }) => {
      // hashed with the stanza spread across metadata and its page as the hub
      // names it, as earlier builds stored them, so a hub track keeps the id
      // links and saved sessions know it by
      const { textSearch: _, ...unsearched } = {
        textSearch: undefined,
        metadata,
        ...r,
      }
      return {
        ...r,
        // the stanza nests under `ucsc`, as genomes.jbrowse.org's configs
        // carry it, and its subgroups (cell line, antibody, view) are the
        // keys the track table groups and filters by
        metadata: {
          ...subGroups,
          ucsc: {
            ...metadata,
            ...(html ? { html: htmlLink(htmlPage(html), trackDbBaseUrl) } : {}),
          },
        },
        trackId: `ucsc-trackhub-${objectHash(unsearched)}`,
        assemblyNames: [assemblyName],
      }
    })
}

// bigGenePred rows are transcripts; BigBedAdapter groups them into genes by
// their shared value in `aggregateField`. Its default (geneName2) only holds for
// stock bigGenePred autoSql — GenArk's ncbiRefSeq redefines that column as the
// transcript accession, which is unique per row, so every gene ends up with a
// single isoform (no isoform collapse, no gene-glyph control). UCSC's own
// defaultLabelFields/labelFields name the gene column, e.g. name2 there.
function geneAggregateField(data: Record<string, string>) {
  const field = (data.defaultLabelFields ?? data.labelFields)?.split(',')[0]
  // `none` is UCSC's opt-out of labeling, not a column name
  return field === 'none' ? undefined : field
}

// A hub searches one track: its first gene track declaring `searchIndex`,
// GenArk's ncbiRefSeq or, without one, xenoRefGene. Searching every such track
// repeats each gene a few bases apart across RefSeq's subsets, reaches
// paralogs through other species' mRNAs, and waits on the slowest; GenArk's
// mouse hub has 11, and a two-letter prefix took 8.5s across them
function searchedTrackName(trackDb: TrackDbFile, leaves: [string, RaStanza][]) {
  return leaves.find(([trackName]) => {
    const settings = trackDb.settings(trackName)
    return (
      !!settings.searchIndex &&
      (settings.type ?? '').split(/\s+/)[0] === 'bigGenePred'
    )
  })?.[0]
}

// A track declaring `searchIndex` was built with those columns extra-indexed,
// so its names resolve with no index of ours; `searchTrix` adds UCSC's
// case-insensitive word index over them
function bigBedSearch(
  data: Record<string, string>,
  bigBedLocation: HubLocation,
  hubLocation: (path: string) => HubLocation,
) {
  const { searchTrix } = data
  return {
    type: 'BigBedTextSearchAdapter',
    bigBedLocation,
    ...(searchTrix
      ? {
          ixLocation: hubLocation(searchTrix),
          ixxLocation: hubLocation(withSuffix(searchTrix, 'x')),
        }
      : {}),
  }
}

// UCSC's BED12-as-gene heuristic misfires on these: they use blocks and thick
// start/end for shapes that are not transcripts, so splitting them into
// CDS/UTR subfeatures invents structure that isn't there.
const nonGeneBed12Suffixes = ['tandemDups', 'gapOverlap']

// UCSC base track type -> JBrowse track type + adapter. bigWig is matched before
// the generic big* (bigBed) fallback, since it too starts with "big".
function trackTypeAndAdapter({
  baseType,
  data,
  bigDataUrl,
  location,
  indexLocation,
  hubLocation,
  searched,
}: {
  baseType: string
  data: Record<string, string>
  bigDataUrl: string
  location: HubLocation
  indexLocation: (fallback: string) => HubLocation
  hubLocation: (path: string) => HubLocation
  searched: boolean
}) {
  if (baseType === 'bam') {
    return {
      type: 'AlignmentsTrack',
      adapter: {
        type: 'BamAdapter',
        bamLocation: location,
        index: { location: indexLocation(withSuffix(bigDataUrl, '.bai')) },
      },
    }
  } else if (baseType === 'cram') {
    return {
      type: 'AlignmentsTrack',
      adapter: {
        type: 'CramAdapter',
        cramLocation: location,
        craiLocation: indexLocation(withSuffix(bigDataUrl, '.crai')),
      },
    }
  } else if (baseType === 'bigWig') {
    return {
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', bigWigLocation: location },
    }
  } else if (baseType === 'vcfTabix' || baseType === 'vcfPhasedTrio') {
    return {
      type: 'VariantTrack',
      adapter: {
        type: 'VcfTabixAdapter',
        vcfGzLocation: location,
        index: { location: indexLocation(withSuffix(bigDataUrl, '.tbi')) },
      },
    }
  } else if (baseType === 'hic') {
    return {
      type: 'HicTrack',
      adapter: { type: 'HicAdapter', hicLocation: location },
    }
  } else if (baseType.startsWith('big')) {
    const aggregateField =
      baseType === 'bigGenePred' ? geneAggregateField(data) : undefined
    const trackName = data.track ?? ''
    return {
      type: 'FeatureTrack',
      adapter: {
        type: 'BigBedAdapter',
        bigBedLocation: location,
        ...(aggregateField ? { aggregateField } : {}),
        ...(nonGeneBed12Suffixes.some(suffix => trackName.endsWith(suffix))
          ? { geneHeuristic: { enabled: false } }
          : {}),
      },
      ...(searched
        ? {
            textSearch: {
              adapter: bigBedSearch(data, location, hubLocation),
            },
          }
        : {}),
    }
  } else {
    // unsupported: peptideMapping, gvf, ld2, narrowPeak, wig, wigMaf, halSnake,
    // bed, bed5FloatScore, bedGraph, bedRnaElements, broadPeak, coloredExon
    return undefined
  }
}

function makeTrackConfig({
  settings: data,
  description,
  category,
  trackDbLoc,
  searched,
}: {
  settings: Record<string, string>
  description: string | undefined
  category: string[]
  trackDbLoc: HubLocation
  searched: boolean
}) {
  const bigDataUrl = data.bigDataUrl || ''
  const bigDataIdx = data.bigDataIndex || ''
  const name =
    (data.shortLabel || '') + (bigDataUrl.includes('xeno') ? ' (xeno)' : '')

  let baseType = data.type?.split(/\s+/)[0] || ''
  if (baseType === 'bam' && bigDataUrl.toLowerCase().endsWith('cram')) {
    baseType = 'cram'
  }

  const { config, refusal } = trackOrRefusal(() =>
    trackTypeAndAdapter({
      baseType,
      data,
      bigDataUrl,
      location: makeLoc(bigDataUrl, trackDbLoc),
      indexLocation: fallback => makeLoc(bigDataIdx, trackDbLoc, fallback),
      hubLocation: path => makeLoc(path, trackDbLoc),
      searched,
    }),
  )
  return refusal !== undefined
    ? generateProblemTrackConf(name, category, 'Unsupported', refusal)
    : config
      ? { name, description, ...config }
      : generateUnknownTrackConf(name, baseType, category)
}

// a track whose files cannot be located, such as a non-web url in a hub on the
// web, is shown as a problem track rather than failing its whole genome
function trackOrRefusal(make: () => ReturnType<typeof trackTypeAndAdapter>) {
  try {
    return { config: make(), refusal: undefined }
  } catch (e) {
    return {
      config: undefined,
      refusal: e instanceof Error ? e.message : String(e),
    }
  }
}
