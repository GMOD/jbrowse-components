import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { repoRoot } from '../../../scripts/paths.ts'
import { currentAdapterType, expandTrackShorthand } from '../infer-track.ts'
import { specTracks } from './decode.ts'
import { displayTable } from './displayTable.generated.ts'
import { defaultDisplayIn } from './displays.ts'
import { hostedConfigs } from './hostedConfigs.generated.ts'

import type { SpecTrackEntry, SpecView } from './decode.ts'

// A spec's bare `"tracks": ["ncbi_gff_hg19"]` resolves at build time into the
// track's real name and file type — the two things a reader needs to do the
// same with a file of their own — from the config's copy in this repo:
// `test_data/…`, or `demos/…` for a jbrowse.org/demos config, which
// scripts/deploy-demo.sh deploys only from that copy. Any other hosted config
// reads the tracks figures name off `hostedConfigs.generated.ts`, which
// `pnpm gen:hosted-configs` fetches, so the site build fetches nothing.

export interface RawAdapter {
  type?: string
  [field: string]: unknown
}

export interface RawTrack {
  trackId: string
  name?: string
  uri?: string
  type?: string
  assemblyNames?: string[]
  adapter?: RawAdapter
  displays?: { type?: string; [field: string]: unknown }[]
  displayDefaults?: Record<string, unknown>
}

export interface RawAssembly {
  name: string
  displayName?: string
  sequence?: { trackId?: string; adapter?: RawAdapter }
}

export interface RawConfig {
  assemblies?: RawAssembly[]
  tracks?: RawTrack[]
}

export interface HostedConfig extends RawConfig {
  absent: string[]
  // every trackId of a default config, which a fence's track must not repeat
  allTrackIds?: string[]
}

export interface TrackInfo {
  trackId: string
  name: string
  // e.g. AlignmentsTrack
  type: string
  // e.g. CramAdapter
  adapterType: string
  // the display types the track config declares, in order
  declaredDisplayTypes: string[]
  // absent from a hosted config's snapshot
  assemblyNames?: string[]
  // a graph track on a walk file (`walksUri`)
  readsWalks: boolean
}

export interface AssemblyInfo {
  name: string
  displayName: string
  adapterType: string
}

const DEMOS_URL = 'https://jbrowse.org/demos/'

export function repoConfigPath(config: string) {
  const path = config.startsWith(DEMOS_URL)
    ? `demos/${config.slice(DEMOS_URL.length)}`
    : config
  return existsSync(join(repoRoot, path)) ? path : undefined
}

const cache = new Map<string, RawConfig | undefined>()

function readConfig(config: string): RawConfig | undefined {
  if (!cache.has(config)) {
    const path = repoConfigPath(config)
    let parsed: RawConfig | undefined
    try {
      parsed = path
        ? (JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as RawConfig)
        : hostedConfigs[config]
    } catch {
      parsed = undefined
    }
    cache.set(config, parsed)
  }
  return cache.get(config)
}

function sequenceTrack(
  assemblies: RawAssembly[] | undefined,
  trackId: string,
): RawTrack | undefined {
  const assembly = assemblies?.find(
    a => (a.sequence?.trackId ?? `${a.name}-ReferenceSequenceTrack`) === trackId,
  )
  return assembly
    ? {
        trackId,
        name: `Reference sequence (${assembly.name})`,
        type: 'ReferenceSequenceTrack',
        adapter: assembly.sequence?.adapter,
      }
    : undefined
}

// A session track written as `{ uri }` names its track and adapter types only
// through the file the uri points at, as the app's own shorthand does.
function shorthandTypes(track: RawTrack) {
  const { type, adapter } = expandTrackShorthand({ ...track })
  return {
    type: typeof type === 'string' ? type : undefined,
    adapterType:
      typeof adapter === 'object' &&
      adapter !== null &&
      'type' in adapter &&
      typeof adapter.type === 'string'
        ? adapter.type
        : undefined,
  }
}

export function lookupRawTrack(
  config: string,
  trackId: string,
  sessionTracks?: RawTrack[],
) {
  const raw = readConfig(config)
  return (
    sessionTracks?.find(t => t.trackId === trackId) ??
    raw?.tracks?.find(t => t.trackId === trackId) ??
    sequenceTrack(raw?.assemblies, trackId)
  )
}

// A bare `{ type }` entry the track would open as anyway is no config of its own
export function ownDisplayConfig(
  { displays = [], displayDefaults }: RawTrack,
  info: TrackInfo | undefined,
  viewType: string | undefined,
) {
  const copies = displays.map(({ displayId, ...display }) => display)
  const set = copies.filter(d => Object.keys(d).some(key => key !== 'type'))
  const opens = (list: { type?: string }[]) =>
    info && viewType ? opensAs(info, viewType, list) : undefined
  const kept =
    opens(set) !== undefined && opens(set) === opens(copies) ? set : copies
  return {
    ...(kept.length ? { displays: kept } : {}),
    ...(displayDefaults && Object.keys(displayDefaults).length
      ? { displayDefaults }
      : {}),
  }
}

export function ownDisplaySettings(
  track: RawTrack | undefined,
  displayType: string | undefined,
) {
  const canonical = canonicalDisplayType(displayType)
  const declared = canonical
    ? track?.displays?.find(
        display => canonicalDisplayType(display.type) === canonical,
      )
    : undefined
  const { type, displayId, ...settings } = {
    ...track?.displayDefaults,
    ...declared,
  }
  return settings
}

export function lookupTrack(
  config: string,
  trackId: string,
  sessionTracks?: RawTrack[],
): TrackInfo | undefined {
  const track = lookupRawTrack(config, trackId, sessionTracks)
  const shorthand = track ? shorthandTypes(track) : undefined
  return track
    ? {
        trackId,
        name: track.name ?? trackId,
        type: track.type ?? shorthand?.type ?? '',
        adapterType: track.adapter?.type ?? shorthand?.adapterType ?? '',
        declaredDisplayTypes: (track.displays ?? [])
          .map(d => d.type)
          .filter(t => typeof t === 'string'),
        readsWalks: typeof track.adapter?.walksUri === 'string',
        ...(track.assemblyNames ? { assemblyNames: track.assemblyNames } : {}),
      }
    : undefined
}

// The display a view of `viewType` opens the track as when the spec names none.
export function defaultDisplay(track: TrackInfo | undefined, viewType: string) {
  return track ? defaultDisplayIn(displayTable, track, viewType) : undefined
}

export function opensAs(
  info: TrackInfo,
  viewType: string,
  displays: { type?: string }[] = [],
) {
  return defaultDisplay(
    {
      ...info,
      declaredDisplayTypes: displays
        .map(d => d.type)
        .filter(type => typeof type === 'string'),
    },
    viewType,
  )
}

// A retired display type name as the one that answers to it now
export function canonicalDisplayType(type: string | undefined) {
  return type ? (displayTable.displayAliases[type] ?? type) : undefined
}

// The view type a spec view's rows (`views`) open as.
export function rowViewType(viewType: string | undefined) {
  return viewType ? displayTable.views[viewType]?.rowType : undefined
}

// Every track entry of a spec's views and their rows, with the view type each
// opens in.
export function viewTrackEntries(
  views: SpecView[] = [],
  parentType?: string,
): { entry: SpecTrackEntry; viewType: string | undefined }[] {
  return views.flatMap(view => {
    const viewType = view.type ?? rowViewType(parentType)
    return [
      ...specTracks(view).map(entry => ({ entry, viewType })),
      ...viewTrackEntries(view.views, viewType),
    ]
  })
}

export function lookupAssembly(
  config: string,
  name: string,
): AssemblyInfo | undefined {
  const assembly = readConfig(config)?.assemblies?.find(a => a.name === name)
  return assembly
    ? {
        name,
        displayName: assembly.displayName || name,
        adapterType: assembly.sequence?.adapter?.type ?? '',
      }
    : undefined
}

// What a reader would have to supply to build the same track from their own
// data. Keyed by adapter type so it stays accurate as adapters are added —
// an unknown adapter degrades to generic wording instead of a wrong file
// extension.
const FILE_KINDS: Record<string, string> = {
  BamAdapter: 'a BAM file (.bam + .bai)',
  CramAdapter: 'a CRAM file (.cram + .crai)',
  VcfTabixAdapter: 'a bgzip-compressed, tabix-indexed VCF (.vcf.gz + .tbi)',
  VcfAdapter: 'a VCF file (.vcf)',
  BcfAdapter: 'a BCF file (.bcf + .csi)',
  Gff3TabixAdapter: 'a bgzip-compressed, tabix-indexed GFF3 (.gff.gz + .tbi)',
  Gff3Adapter: 'a GFF3 file (.gff3)',
  GtfAdapter: 'a GTF file (.gtf)',
  BedTabixAdapter: 'a bgzip-compressed, tabix-indexed BED (.bed.gz + .tbi)',
  BedAdapter: 'a BED file (.bed)',
  BedpeAdapter: 'a BEDPE file (.bedpe)',
  BedGraphTabixAdapter:
    'a bgzip-compressed, tabix-indexed bedGraph (.bedgraph.gz + .tbi)',
  BedGraphAdapter: 'a bedGraph file (.bedgraph)',
  GtfTabixAdapter: 'a bgzip-compressed, tabix-indexed GTF (.gtf.gz + .tbi)',
  SamAdapter: 'a SAM file (.sam)',
  GWASAdapter: 'tabix-indexed GWAS results (.txt.gz + .tbi)',
  PlinkLDTabixAdapter: 'a tabix-indexed PLINK LD file (.ld.gz + .tbi)',
  PlinkLDAdapter: 'a PLINK LD file (.ld)',
  StarFusionAdapter: 'a STAR-Fusion predictions file (.tsv)',
  MultiWiggleAdapter: 'one BigWig file (.bw) per row',
  ChromSizesAdapter: 'a .chrom.sizes file',
  NCListAdapter: 'a JBrowse 1 NCList (trackData.json)',
  BigWigAdapter: 'a BigWig file (.bw)',
  BigBedAdapter: 'a BigBed file (.bb)',
  HicAdapter: 'a Hi-C file (.hic)',
  PAFAdapter: 'a PAF file (.paf), of two genomes or several PanSN-named ones',
  PIFAdapter:
    'a bgzip-indexed PAF (.pif.gz + .tbi), of two genomes or several PanSN-named ones',
  MCScanBlocksAdapter: 'an MCScan .blocks file plus one BED per genome',
  MCScanAnchorsAdapter: 'an MCScan .anchors file plus one BED per genome',
  MCScanSimpleAnchorsAdapter:
    'an MCScan .anchors.simple file plus one BED per genome',
  DeltaAdapter: 'a MUMmer .delta file',
  ChainAdapter: 'a UCSC .chain file',
  MashMapAdapter: 'a MashMap output file',
  BlastTabularAdapter: 'a BLAST tabular file',
  MafTabixAdapter: 'a bgzip-compressed, tabix-indexed MAF (.maf.gz + .tbi)',
  BigMafAdapter: 'a BigMaf file (.bb)',
  BgzipMafAdapter: 'a bgzip-compressed MAF with its .tai index',
  TwoBitAdapter: 'a .2bit genome',
  IndexedFastaAdapter: 'an indexed FASTA (.fa + .fai)',
  BgzipFastaAdapter: 'a bgzip-compressed FASTA (.fa.gz + .fai + .gzi)',
  GenbankAdapter: 'a GenBank flat file (.gb, .gbk)',
  FromConfigAdapter: 'features defined inline in the config',
  GfaTabixAdapter:
    'a graph indexed by gfa-to-tabix (.segs.bed.gz or .graph.bed.gz)',
  MinigraphBubbleAdapter: 'minigraph bubbles as a tabix-indexed BED',
}

export function fileKind(adapterType: string): string | undefined {
  return FILE_KINDS[currentAdapterType(adapterType)]
}

export function trackFileKind({ adapterType, readsWalks }: TrackInfo) {
  return readsWalks
    ? 'haplotype walks from gfa-to-tabix (.walks.gz + .idx)'
    : fileKind(adapterType)
}
